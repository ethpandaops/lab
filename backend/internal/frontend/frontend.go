package frontend

import (
	"context"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"

	"github.com/sirupsen/logrus"

	"github.com/ethpandaops/lab/backend/internal/api"
	"github.com/ethpandaops/lab/backend/internal/bounds"
	"github.com/ethpandaops/lab/backend/internal/cartographoor"
	"github.com/ethpandaops/lab/backend/internal/version"
)

// Frontend serves static frontend files with caching and config injection.
type Frontend struct {
	fs                    fs.FS                  // Local filesystem containing built frontend assets
	routeCache            *RouteIndexCache       // Route-specific index cache with head injection
	configHandler         *api.ConfigHandler     // Handler for config data
	boundsProvider        bounds.Provider        // Provider for bounds data
	cartographoorProvider cartographoor.Provider // Provider for cartographoor data
	logger                logrus.FieldLogger
	done                  chan struct{}  // Signal to stop refresh loop
	wg                    sync.WaitGroup // Wait group for goroutines
}

// resolveFrontendDir returns the directory containing built frontend assets.
// Order of precedence: FRONTEND_DIR env var, web/frontend (container / make build),
// ../dist (unified repo root dist), then web/frontend as fallback.
func resolveFrontendDir() string {
	if dir := strings.TrimSpace(os.Getenv("FRONTEND_DIR")); dir != "" {
		return dir
	}

	candidates := []string{"web/frontend", filepath.Join("..", "dist")}
	for _, candidate := range candidates {
		if _, err := os.Stat(filepath.Join(candidate, indexFileName)); err == nil {
			return candidate
		}
	}

	return "web/frontend"
}

// New creates a new frontend server.
// Prewarms index.html into memory cache with route-specific head data injected.
// The cache is automatically refreshed when bounds or cartographoor data updates (event-driven).
func New(
	logger logrus.FieldLogger,
	configHandler *api.ConfigHandler,
	boundsProvider bounds.Provider,
	cartographoorProvider cartographoor.Provider,
) (*Frontend, error) {
	log := logger.WithField("component", "frontend")

	frontendDir := resolveFrontendDir()
	frontendFS := os.DirFS(frontendDir)

	log.WithField("dir", frontendDir).Info("Serving frontend from filesystem")

	// Fetch initial data
	ctx := context.Background()
	configData := configHandler.GetConfigData(ctx)
	boundsData := buildBoundsData(ctx, boundsProvider)
	versionData := version.GetWithFrontend()

	// Create route-specific cache
	routeCache := &RouteIndexCache{}
	if err := routeCache.PrewarmRoutes(log, frontendFS, configData, boundsData, versionData); err != nil {
		return nil, fmt.Errorf("failed to prewarm route cache: %w", err)
	}

	log.Info("Using route-specific caching with head.json data")

	return &Frontend{
		fs:                    frontendFS,
		routeCache:            routeCache,
		configHandler:         configHandler,
		boundsProvider:        boundsProvider,
		cartographoorProvider: cartographoorProvider,
		logger:                log,
		done:                  make(chan struct{}),
	}, nil
}

// Start starts the frontend server and background cache refresh listener.
func (f *Frontend) Start(ctx context.Context) error {
	f.logger.Info("Starting frontend cache refresh listener")

	// Start background refresh loop that listens for bounds update notifications
	f.wg.Add(1)

	go f.refreshLoop(ctx)

	return nil
}

// Stop stops the background cache refresh listener.
func (f *Frontend) Stop() error {
	f.logger.Info("Stopping frontend cache refresh listener")

	close(f.done)
	f.wg.Wait()

	return nil
}

// ServeHTTP handles frontend requests.
func (f *Frontend) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Clean path and remove leading slash
	cleanPath := path.Clean(r.URL.Path)
	if cleanPath == "/" {
		cleanPath = indexFileName
	} else {
		cleanPath = strings.TrimPrefix(cleanPath, "/")
	}

	// Special handling for index.html (root or explicit)
	if cleanPath == indexFileName || cleanPath == "" {
		f.serveIndex(w, r)

		return
	}

	// Try to serve static file
	file, err := f.fs.Open(cleanPath)
	if err != nil {
		if isStaticAssetPath(cleanPath) {
			// A missing asset must never get index.html: the path-based header policy gives it a
			// long cache lifetime, so a CDN would cache HTML under the asset URL. This happens
			// during rolling deploys when a pod is asked for another release's hashed bundle.
			f.logger.WithField("path", r.URL.Path).Debug("Static asset not found")

			w.Header().Set("Cache-Control", "no-store")
			http.NotFound(w, r)

			return
		}

		// File not found - fall back to index.html for SPA routing
		f.logger.WithFields(logrus.Fields{
			"path":    r.URL.Path,
			"cleaned": cleanPath,
		}).Debug("File not found, serving index.html for SPA routing")

		f.serveIndex(w, r)

		return
	}

	defer file.Close()

	// Get file info for size and modtime
	stat, err := file.Stat()
	if err != nil {
		f.logger.WithError(err).Error("Failed to stat file")

		http.Error(w, "Internal Server Error", http.StatusInternalServerError)

		return
	}

	// Serve file with appropriate cache headers
	f.setCacheHeaders(w, cleanPath)

	// Serve the file (ReadSeeker interface required for http.ServeContent)
	readSeeker, ok := file.(io.ReadSeeker)
	if !ok {
		f.logger.WithField("path", cleanPath).Error("File does not implement io.ReadSeeker")
		http.Error(w, "Internal Server Error", http.StatusInternalServerError)

		return
	}

	http.ServeContent(w, r, cleanPath, stat.ModTime(), readSeeker)
}

// staticAssetExtensions are file types the frontend build emits; SPA routes never end in them.
var staticAssetExtensions = map[string]struct{}{
	".js": {}, ".mjs": {}, ".css": {}, ".map": {}, ".json": {}, ".wasm": {},
	".png": {}, ".jpg": {}, ".jpeg": {}, ".gif": {}, ".svg": {}, ".webp": {}, ".avif": {}, ".ico": {},
	".woff": {}, ".woff2": {}, ".ttf": {}, ".eot": {}, ".txt": {}, ".xml": {}, ".webmanifest": {},
}

// isStaticAssetPath reports whether a cleaned, slash-less path names a static file rather than a SPA route.
func isStaticAssetPath(cleanPath string) bool {
	if strings.HasPrefix(cleanPath, "assets/") {
		return true
	}

	_, ok := staticAssetExtensions[strings.ToLower(path.Ext(cleanPath))]

	return ok
}

// serveIndex serves the cached index.html with injected config.
func (f *Frontend) serveIndex(w http.ResponseWriter, r *http.Request) {
	// Get the request path to determine which route cache to use
	route := r.URL.Path
	html := f.routeCache.GetForRoute(route)

	f.logger.WithFields(logrus.Fields{
		"route":          route,
		"content_length": len(html),
	}).Debug("Serving route-specific cached index.html")

	// Set content type for index.html
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)

	if _, err := w.Write(html); err != nil {
		f.logger.WithError(err).Error("Failed to write index.html response")
	}
}

// setCacheHeaders sets appropriate cache headers based on file type.
func (f *Frontend) setCacheHeaders(w http.ResponseWriter, filePath string) {
	// Determine content type
	ext := strings.ToLower(path.Ext(filePath))
	contentType := "application/octet-stream"

	switch ext {
	case ".html":
		contentType = "text/html; charset=utf-8"
	case ".css":
		contentType = "text/css; charset=utf-8"
	case ".js", ".mjs":
		contentType = "application/javascript; charset=utf-8"
	case ".txt":
		contentType = "text/plain; charset=utf-8"
	case ".xml":
		contentType = "application/xml; charset=utf-8"
	case ".map":
		contentType = "application/json; charset=utf-8"
	case ".webmanifest":
		contentType = "application/manifest+json; charset=utf-8"
	case ".wasm":
		contentType = "application/wasm"
	case ".webp":
		contentType = "image/webp"
	case ".avif":
		contentType = "image/avif"
	case ".json":
		contentType = "application/json; charset=utf-8"
	case ".png":
		contentType = "image/png"
	case ".jpg", ".jpeg":
		contentType = "image/jpeg"
	case ".gif":
		contentType = "image/gif"
	case ".svg":
		contentType = "image/svg+xml"
	case ".woff":
		contentType = "font/woff"
	case ".woff2":
		contentType = "font/woff2"
	case ".ttf":
		contentType = "font/ttf"
	case ".eot":
		contentType = "application/vnd.ms-fontobject"
	case ".ico":
		contentType = "image/x-icon"
	}

	w.Header().Set("Content-Type", contentType)
}

// refreshLoop listens for bounds and cartographoor update notifications and refreshes the cached index.html.
// This ensures the frontend cache stays in sync with data updates (event-driven).
func (f *Frontend) refreshLoop(ctx context.Context) {
	defer func() {
		if rec := recover(); rec != nil {
			f.logger.WithField("panic", rec).Error("Frontend refresh loop panicked")
		}

		f.wg.Done()
	}()

	// Get notification channels from providers
	var boundsNotifyChan <-chan struct{}
	if f.boundsProvider != nil {
		boundsNotifyChan = f.boundsProvider.NotifyChannel()
	}

	var cartographoorNotifyChan <-chan struct{}
	if f.cartographoorProvider != nil {
		cartographoorNotifyChan = f.cartographoorProvider.NotifyChannel()
	}

	for {
		select {
		case <-ctx.Done():
			return
		case <-f.done:
			return
		case <-boundsNotifyChan:
			// Bounds data has been updated, refresh the cache
			f.logger.Debug("Bounds updated, refreshing frontend cache")

			f.refreshCache(ctx)
		case <-cartographoorNotifyChan:
			// Cartographoor data has been updated, refresh the cache
			f.logger.Debug("Cartographoor updated, refreshing frontend cache")

			f.refreshCache(ctx)
		}
	}
}

// refreshCache fetches fresh config, bounds, and version data and updates the route cache.
func (f *Frontend) refreshCache(ctx context.Context) {
	f.logger.Debug("Refreshing frontend cache with latest config, bounds, and version data")

	// Fetch fresh data
	configData := f.configHandler.GetConfigData(ctx)
	boundsData := buildBoundsData(ctx, f.boundsProvider)
	versionData := version.GetWithFrontend()

	// Update route-specific cache
	if err := f.routeCache.Update(configData, boundsData, versionData); err != nil {
		f.logger.WithError(err).Error("Failed to update route cache")

		return
	}

	f.logger.Debug("Route cache refreshed successfully")
}

// buildBoundsData fetches all bounds and returns them in the format expected by the frontend.
func buildBoundsData(ctx context.Context, boundsProvider bounds.Provider) map[string]map[string]bounds.TableBounds {
	boundsData := make(map[string]map[string]bounds.TableBounds)

	if boundsProvider != nil {
		allBounds := boundsProvider.GetAllBounds(ctx)
		for network, data := range allBounds {
			if data != nil {
				boundsData[network] = data.Tables
			}
		}
	}

	return boundsData
}
