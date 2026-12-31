package proxy

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httputil"
	"net/url"
	"sync"
	"time"

	"github.com/sirupsen/logrus"

	"github.com/ethpandaops/lab/backend/internal/cartographoor"
	"github.com/ethpandaops/lab/backend/internal/config"
	"github.com/ethpandaops/lab/backend/internal/wallclock"
)

// Proxy manages network-based reverse proxying.
type Proxy struct {
	config       *config.Config
	proxies      map[string]*httputil.ReverseProxy
	proxyURLs    map[string]string
	logger       logrus.FieldLogger
	mu           sync.RWMutex
	provider     cartographoor.Provider
	wallclockSvc *wallclock.Service

	// Local override proxies for hybrid mode (per-table routing)
	localProxies   map[string]*httputil.ReverseProxy // network → local proxy
	localProxyURLs map[string]string                 // network → local URL
	localTables    map[string]map[string]bool        // network → set of table names

	// Periodic sync lifecycle
	syncTicker *time.Ticker
	stopChan   chan struct{}
	wg         sync.WaitGroup
}

// New creates a new proxy service with pre-configured ReverseProxy instances.
func New(
	logger logrus.FieldLogger,
	cfg *config.Config,
	provider cartographoor.Provider,
	wallclockSvc *wallclock.Service,
) (*Proxy, error) {
	p := &Proxy{
		config:         cfg,
		proxies:        make(map[string]*httputil.ReverseProxy),
		proxyURLs:      make(map[string]string),
		localProxies:   make(map[string]*httputil.ReverseProxy),
		localProxyURLs: make(map[string]string),
		localTables:    make(map[string]map[string]bool),
		logger:         logger.WithField("component", "proxy"),
		provider:       provider,
		wallclockSvc:   wallclockSvc,
		stopChan:       make(chan struct{}),
	}

	// Initial sync: build merged network list and create proxies
	// Uses cartographoor-first, config-overlay approach.
	if err := p.SyncNetworks(context.Background()); err != nil {
		// Don't error - proxy still usable with whatever loaded
		p.logger.WithError(err).Warn("Initial network sync failed")
	}

	// Start periodic sync if provider available
	if provider != nil {
		p.startPeriodicSync()
	}

	return p, nil
}

// ServeHTTP implements http.Handler interface.
func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Extract network from path
	network, remainingPath, err := ExtractNetwork(r.URL.Path)
	if err != nil {
		p.logger.WithFields(logrus.Fields{
			"path":  r.URL.Path,
			"error": err.Error(),
		}).Warn("Invalid path format")

		p.writeJSONError(w, http.StatusBadRequest, "invalid path format", "")

		return
	}

	p.mu.RLock()
	proxy, exists := p.proxies[network]
	localProxy := p.localProxies[network]
	localTableSet := p.localTables[network]
	p.mu.RUnlock()

	if !exists {
		// Check if network is configured but disabled
		networkCfg, err := p.config.GetNetworkByName(network)
		if err == nil && networkCfg.Enabled != nil && !*networkCfg.Enabled {
			p.logger.WithField("network", network).Debug("Network is disabled")

			p.writeJSONError(w, http.StatusServiceUnavailable, "network disabled", network)

			return
		}

		// Network not found in config
		p.logger.WithField("network", network).Debug("Network not found")

		p.writeJSONError(w, http.StatusNotFound, "network not found", network)

		return
	}

	// Check if this request should be routed to local proxy (hybrid mode)
	tableName := ExtractTableName(remainingPath)
	selectedProxy := proxy

	if localProxy != nil && localTableSet[tableName] {
		selectedProxy = localProxy

		p.logger.WithFields(logrus.Fields{
			"method":  r.Method,
			"network": network,
			"table":   tableName,
			"path":    r.URL.Path,
		}).Debug("Routing to local proxy (hybrid override)")
	} else {
		p.logger.WithFields(logrus.Fields{
			"method":  r.Method,
			"network": network,
			"path":    r.URL.Path,
		}).Debug("Proxying request")
	}

	// Forward request to selected backend
	// Proxy targets are pre-configured from admin config, not user input.
	selectedProxy.ServeHTTP(w, r)
}

// createReverseProxy creates and configures a ReverseProxy for a target URL.
func (p *Proxy) createReverseProxy(
	targetURL string,
	networkName string,
) (*httputil.ReverseProxy, error) {
	// Parse target URL
	target, err := url.Parse(targetURL)
	if err != nil {
		return nil, fmt.Errorf("invalid target URL: %w", err)
	}

	// Create custom Transport with connection pooling
	transport := &http.Transport{
		MaxIdleConns:          100,
		MaxIdleConnsPerHost:   10,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:   10 * time.Second,
		ResponseHeaderTimeout: 30 * time.Second,
		ExpectContinueTimeout: 1 * time.Second,
	}

	// Create ReverseProxy with Rewrite function and response modification
	proxy := &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			// Set target URL
			r.SetURL(target)
			// Enable X-Forwarded-* headers
			r.SetXForwarded()

			// Rewrite path to remove network segment
			rewrittenPath, err := RewritePath(r.In.URL.Path)
			if err != nil {
				p.logger.WithFields(logrus.Fields{
					"network": networkName,
					"path":    r.In.URL.Path,
					"error":   err.Error(),
				}).Error("Failed to rewrite path")

				return
			}

			r.Out.URL.Path = rewrittenPath

			// The backend serves its spec at /openapi.yaml, outside /api/v1. Fetch it
			// uncompressed so ModifyResponse can rewrite its paths for this network.
			if rewrittenPath == openAPIPath {
				r.Out.URL.Path = backendOpenAPIPath
				r.Out.Header.Del("Accept-Encoding")
			}

			// Transform query parameters (slot_* to slot_start_time_*)
			originalQuery := r.In.URL.RawQuery
			transformedQuery := transformQueryParams(
				p.logger,
				networkName,
				p.wallclockSvc,
				originalQuery,
			)
			r.Out.URL.RawQuery = transformedQuery

			// Log transformation if query changed
			if originalQuery != transformedQuery {
				p.logger.WithFields(logrus.Fields{
					"network":     networkName,
					"original":    originalQuery,
					"transformed": transformedQuery,
				}).Debug("Transformed slot filters to slot_start_date_time")
			}
		},
		ModifyResponse: func(r *http.Response) error {
			if r.Request.URL.Path == backendOpenAPIPath && r.StatusCode == http.StatusOK {
				return rewriteOpenAPIPaths(r, networkName)
			}

			return nil
		},
		Transport: transport,
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			p.logger.WithFields(logrus.Fields{
				"network":     networkName,
				"target_url":  target.String(),
				"error":       err.Error(),
				"method":      r.Method,
				"path":        r.URL.Path,
				"remote_addr": r.RemoteAddr,
			}).Error("Backend error")

			p.writeJSONError(w, http.StatusBadGateway, "backend unavailable", networkName)
		},
	}

	return proxy, nil
}

// startPeriodicSync starts the background sync goroutine.
func (p *Proxy) startPeriodicSync() {
	// Use cartographoor refresh interval for proxy sync
	// Default to 5 minutes if not configured
	interval := p.config.Cartographoor.RefreshInterval
	if interval == 0 {
		interval = 5 * time.Minute
	}

	p.syncTicker = time.NewTicker(interval)
	p.wg.Add(1)

	go p.syncLoop()

	p.logger.WithField("refresh_interval", interval).Info("Started periodic network sync")
}

// stopPeriodicSync stops the background sync goroutine.
func (p *Proxy) stopPeriodicSync() {
	if p.syncTicker != nil {
		close(p.stopChan)

		p.syncTicker.Stop()
		p.wg.Wait()

		p.logger.Info("Stopped periodic network sync")
	}
}

// syncLoop runs the periodic sync in background.
func (p *Proxy) syncLoop() {
	defer p.wg.Done()

	for {
		select {
		case <-p.syncTicker.C:
			if err := p.SyncNetworks(context.Background()); err != nil {
				p.logger.WithError(err).Error("Periodic network sync failed")
			}
		case <-p.stopChan:
			return
		}
	}
}

// SyncNetworks syncs proxy networks using cartographoor-first, config-overlay approach.
func (p *Proxy) SyncNetworks(ctx context.Context) error {
	// Build merged network list (cartographoor + config overlay)
	desiredNetworks := config.BuildMergedNetworkList(ctx, p.logger, p.config, p.provider)

	p.logger.WithField("count", len(desiredNetworks)).Debug("Syncing networks from merged config")

	// Track which networks should exist
	desiredNames := make(map[string]bool)

	// Add or update networks from merged list
	for name, networkCfg := range desiredNetworks {
		// Only process enabled networks
		if networkCfg.Enabled != nil && !*networkCfg.Enabled {
			p.logger.WithField("network", name).Debug("Network disabled, skipping")

			continue
		}

		desiredNames[name] = true

		// Check if network already exists
		p.mu.RLock()
		_, exists := p.proxies[name]
		p.mu.RUnlock()

		if exists {
			// Update existing network
			if err := p.UpdateNetwork(networkCfg); err != nil {
				p.logger.WithError(err).WithField("network", name).Error("Failed to update network")
			}
		} else {
			// Add new network
			if err := p.AddNetwork(networkCfg); err != nil {
				p.logger.WithError(err).WithField("network", name).Error("Failed to add network")
			}
		}
	}

	// Remove networks that are no longer desired
	p.mu.RLock()

	currentNetworks := make([]string, 0, len(p.proxies))
	for name := range p.proxies {
		currentNetworks = append(currentNetworks, name)
	}

	p.mu.RUnlock()

	for _, name := range currentNetworks {
		if !desiredNames[name] {
			p.logger.WithField("network", name).Info("Removing network no longer in config")
			p.RemoveNetwork(name)
		}
	}

	return nil
}

// NetworkCount returns the number of active network proxies.
func (p *Proxy) NetworkCount() int {
	p.mu.RLock()
	defer p.mu.RUnlock()

	return len(p.proxies)
}

// TargetURL returns the backend URL the proxy forwards the network's requests to.
func (p *Proxy) TargetURL(network string) (string, bool) {
	p.mu.RLock()
	defer p.mu.RUnlock()

	target, ok := p.proxyURLs[network]

	return target, ok
}

// Shutdown stops the proxy and cleans up resources.
func (p *Proxy) Shutdown() error {
	p.logger.Info("Shutting down proxy")
	p.stopPeriodicSync()

	return nil
}

// AddNetwork dynamically adds a new network proxy at runtime.
// Used by cartographoor when new devnets are discovered.
// Assumes network has already been health-checked by BuildMergedNetworkList.
func (p *Proxy) AddNetwork(network config.NetworkConfig) error {
	p.mu.Lock()
	defer p.mu.Unlock()

	// Create reverse proxy for this network
	proxy, err := p.createReverseProxy(network.TargetURL, network.Name)
	if err != nil {
		return fmt.Errorf("failed to create proxy for %s: %w", network.Name, err)
	}

	p.proxies[network.Name] = proxy
	p.proxyURLs[network.Name] = network.TargetURL

	// Set up local override proxy for hybrid mode
	if network.LocalOverrides != nil {
		if err := p.setupLocalProxy(network); err != nil {
			return fmt.Errorf("failed to create local proxy for %s: %w", network.Name, err)
		}
	}

	p.logger.WithFields(logrus.Fields{
		"network":    network.Name,
		"target_url": network.TargetURL,
	}).Info("Network proxy added")

	return nil
}

// RemoveNetwork dynamically removes a network proxy at runtime.
// Used by cartographer in Phase 2 when devnets are retired.
func (p *Proxy) RemoveNetwork(networkName string) {
	p.mu.Lock()
	defer p.mu.Unlock()

	delete(p.proxies, networkName)
	delete(p.proxyURLs, networkName)
	delete(p.localProxies, networkName)
	delete(p.localProxyURLs, networkName)
	delete(p.localTables, networkName)

	p.logger.WithField("network", networkName).Info("Network proxy removed")
}

// UpdateNetwork dynamically updates a network proxy at runtime.
// Used by cartographer in Phase 2 when network URLs change.
// Assumes network has already been health-checked by BuildMergedNetworkList.
func (p *Proxy) UpdateNetwork(network config.NetworkConfig) error {
	p.mu.RLock()
	currentURL, exists := p.proxyURLs[network.Name]
	currentLocalURL := p.localProxyURLs[network.Name]
	p.mu.RUnlock()

	// Determine if local override URL changed
	newLocalURL := ""
	if network.LocalOverrides != nil {
		newLocalURL = network.LocalOverrides.TargetURL
	}

	mainChanged := !exists || currentURL != network.TargetURL
	localChanged := currentLocalURL != newLocalURL

	if !mainChanged && !localChanged {
		p.logger.WithFields(logrus.Fields{
			"network":    network.Name,
			"target_url": network.TargetURL,
		}).Debug("Network proxy unchanged, skipping update")

		return nil
	}

	p.mu.Lock()
	defer p.mu.Unlock()

	if mainChanged {
		proxy, err := p.createReverseProxy(network.TargetURL, network.Name)
		if err != nil {
			return fmt.Errorf("failed to update proxy for %s: %w", network.Name, err)
		}

		p.proxies[network.Name] = proxy
		p.proxyURLs[network.Name] = network.TargetURL
	}

	// Update local proxy state
	if localChanged {
		// Clean up old local proxy state
		delete(p.localProxies, network.Name)
		delete(p.localProxyURLs, network.Name)
		delete(p.localTables, network.Name)

		if network.LocalOverrides != nil {
			if err := p.setupLocalProxy(network); err != nil {
				return fmt.Errorf(
					"failed to update local proxy for %s: %w",
					network.Name, err,
				)
			}
		}
	}

	p.logger.WithFields(logrus.Fields{
		"network":    network.Name,
		"target_url": network.TargetURL,
	}).Info("Network proxy updated")

	return nil
}

// setupLocalProxy creates and stores a local reverse proxy for hybrid mode.
// Must be called with p.mu held.
func (p *Proxy) setupLocalProxy(network config.NetworkConfig) error {
	localProxy, err := p.createReverseProxy(
		network.LocalOverrides.TargetURL,
		network.Name+"-local",
	)
	if err != nil {
		return fmt.Errorf("create local reverse proxy: %w", err)
	}

	p.localProxies[network.Name] = localProxy
	p.localProxyURLs[network.Name] = network.LocalOverrides.TargetURL

	tableSet := make(map[string]bool, len(network.LocalOverrides.Tables))
	for _, table := range network.LocalOverrides.Tables {
		tableSet[table] = true
	}

	p.localTables[network.Name] = tableSet

	p.logger.WithFields(logrus.Fields{
		"network":      network.Name,
		"local_target": network.LocalOverrides.TargetURL,
		"local_tables": network.LocalOverrides.Tables,
	}).Info("Local override proxy configured for hybrid mode")

	return nil
}

// writeJSONError writes a JSON error response.
func (p *Proxy) writeJSONError(w http.ResponseWriter, statusCode int, message string, network string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)

	response := map[string]string{
		"error": message,
	}

	if network != "" {
		response["network"] = network
	}

	if err := json.NewEncoder(w).Encode(response); err != nil {
		p.logger.WithFields(logrus.Fields{
			"error":       err.Error(),
			"status_code": statusCode,
		}).Error("Failed to encode error response")
	}
}
