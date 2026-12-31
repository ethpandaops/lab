//nolint:tagliatelle // superior snake-case yo.
package config

import (
	"fmt"
	"net"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/ethpandaops/lab/backend/internal/cartographoor"
	"gopkg.in/yaml.v3"
)

// Config represents the complete application configuration.
type Config struct {
	Server        ServerConfig         `yaml:"server"`
	Redis         RedisConfig          `yaml:"redis"`
	Leader        LeaderConfig         `yaml:"leader"`
	Networks      []NetworkConfig      `yaml:"networks"`
	Features      []FeatureSettings    `yaml:"features"`
	Cartographoor cartographoor.Config `yaml:"cartographoor"`
	Bounds        BoundsConfig         `yaml:"bounds"`
	RateLimiting  RateLimitingConfig   `yaml:"rate_limiting"`
	Headers       HeadersConfig        `yaml:"headers"`
	Download      DownloadConfig       `yaml:"download"`
}

// ServerConfig contains HTTP server settings.
type ServerConfig struct {
	Port            int           `yaml:"port"`
	Host            string        `yaml:"host"`
	ReadTimeout     time.Duration `yaml:"read_timeout"`
	WriteTimeout    time.Duration `yaml:"write_timeout"`
	ShutdownTimeout time.Duration `yaml:"shutdown_timeout"`
	LogLevel        string        `yaml:"log_level"`
}

// RedisConfig holds Redis client configuration.
type RedisConfig struct {
	Address      string        `yaml:"address"`
	Password     string        `yaml:"password"`
	DB           int           `yaml:"db"`
	DialTimeout  time.Duration `yaml:"dial_timeout"`
	ReadTimeout  time.Duration `yaml:"read_timeout"`
	WriteTimeout time.Duration `yaml:"write_timeout"`
	PoolSize     int           `yaml:"pool_size"`

	// MasterName, when set, makes lab-backend ask the Sentinels at
	// SentinelAddresses for the primary instead of connecting to Address.
	MasterName        string   `yaml:"master_name"`
	SentinelAddresses []string `yaml:"sentinel_addresses"`
}

// LeaderConfig holds leader election configuration.
type LeaderConfig struct {
	LockKey       string        `yaml:"lock_key"`
	LockTTL       time.Duration `yaml:"lock_ttl"`
	RenewInterval time.Duration `yaml:"renew_interval"`
	RetryInterval time.Duration `yaml:"retry_interval"`
}

// BoundsConfig holds bounds service configuration.
type BoundsConfig struct {
	RefreshInterval time.Duration `yaml:"refresh_interval"` // How often to refresh bounds
	RequestTimeout  time.Duration `yaml:"request_timeout"`  // HTTP request timeout
	BoundsTTL       time.Duration `yaml:"bounds_ttl"`       // Redis TTL for bounds data (0 = no expiration)
}

// RateLimitingConfig holds rate limiting configuration.
type RateLimitingConfig struct {
	Enabled     bool            `yaml:"enabled"`
	FailureMode string          `yaml:"failure_mode"` // "fail_open" or "fail_closed"
	ExemptIPs   []string        `yaml:"exempt_ips"`   // CIDR ranges to whitelist
	Rules       []RateLimitRule `yaml:"rules"`
}

// RateLimitRule defines a single rate limit rule.
type RateLimitRule struct {
	Name        string        `yaml:"name"`
	PathPattern string        `yaml:"path_pattern"` // Regex pattern
	Limit       int           `yaml:"limit"`        // Max requests
	Window      time.Duration `yaml:"window"`       // Time window
}

// HeadersConfig holds HTTP headers configuration.
type HeadersConfig struct {
	Policies []HeaderPolicy `yaml:"policies"`
}

// HeaderPolicy defines headers to set for matching request paths.
type HeaderPolicy struct {
	Name        string            `yaml:"name"`         // Policy name for logging/debugging
	PathPattern string            `yaml:"path_pattern"` // Regex pattern to match request paths
	Headers     map[string]string `yaml:"headers"`      // Headers to set (key: value)
}

// Validate validates the configuration and sets defaults.
func (c *BoundsConfig) Validate() error {
	// Set defaults
	if c.RefreshInterval == 0 {
		c.RefreshInterval = 7 * time.Second
	}

	if c.RequestTimeout == 0 {
		c.RequestTimeout = 30 * time.Second
	}

	// Validate ranges
	if c.RefreshInterval < 5*time.Second {
		return fmt.Errorf(
			"refresh_interval must be at least 5 seconds, got %v",
			c.RefreshInterval,
		)
	}

	if c.RequestTimeout < 5*time.Second {
		return fmt.Errorf(
			"request_timeout must be at least 5 seconds, got %v",
			c.RequestTimeout,
		)
	}

	return nil
}

// HTTPClient returns a configured HTTP client for upstream requests.
func (c *BoundsConfig) HTTPClient() *http.Client {
	return &http.Client{
		Timeout: c.RequestTimeout,
	}
}

// Load loads configuration from a YAML file.
func Load(path string) (*Config, error) {
	// Read file
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read config file: %w", err)
	}

	// Parse YAML
	var cfg Config
	if err := decodeConfig(data, &cfg); err != nil {
		return nil, fmt.Errorf("failed to parse config: %w", err)
	}

	return &cfg, nil
}

var envVarPattern = regexp.MustCompile(`\$\{([^}:]+)(?::-([^}]*))?\}`)

// decodeConfig parses data, expands placeholders in scalar values (not
// mapping keys) and decodes the result into out. A ${VAR} without a default
// whose VAR is unset or empty is an error. A ${VAR:-default} uses the default
// when VAR is unset or empty.
func decodeConfig(data []byte, out any) error {
	var doc yaml.Node

	if err := yaml.Unmarshal(data, &doc); err != nil {
		return err
	}

	if doc.Kind == 0 {
		return nil
	}

	var missing []string

	expandNode(&doc, &missing)

	if len(missing) > 0 {
		return fmt.Errorf("config references unset or empty environment variables: %s", strings.Join(missing, ", "))
	}

	return doc.Decode(out)
}

func expandNode(n *yaml.Node, missing *[]string) {
	switch n.Kind {
	case yaml.ScalarNode:
		expanded := expandEnvVars(n.Value, missing)
		if expanded == n.Value {
			return
		}

		n.Value = expanded

		// The parser tagged the placeholder !!str; clearing the tag lets an
		// unquoted value resolve to int, bool, etc. as if written in the file.
		// A value that would resolve to null stays a string instead of
		// silently decoding as empty.
		if n.Style == 0 {
			n.Tag = ""

			if n.ShortTag() == "!!null" {
				n.Tag = "!!str"
			}
		}
	case yaml.MappingNode:
		for i := 1; i < len(n.Content); i += 2 {
			expandNode(n.Content[i], missing)
		}
	case yaml.DocumentNode, yaml.SequenceNode:
		for _, c := range n.Content {
			expandNode(c, missing)
		}
	}
}

func expandEnvVars(value string, missing *[]string) string {
	return envVarPattern.ReplaceAllStringFunc(value, func(match string) string {
		parts := envVarPattern.FindStringSubmatchIndex(match)
		name := match[parts[2]:parts[3]]

		if v := os.Getenv(name); v != "" {
			return v
		}

		if parts[4] >= 0 {
			return match[parts[4]:parts[5]]
		}

		if !slices.Contains(*missing, name) {
			*missing = append(*missing, name)
		}

		return ""
	})
}

// Validate validates the configuration.
func (c *Config) Validate() error {
	// Validate server config
	if c.Server.Port < 1 || c.Server.Port > 65535 {
		return fmt.Errorf("invalid server port: %d", c.Server.Port)
	}

	if c.Server.Host == "" {
		return fmt.Errorf("server host cannot be empty")
	}

	if c.Server.ReadTimeout <= 0 {
		return fmt.Errorf("read_timeout must be positive")
	}

	if c.Server.WriteTimeout <= 0 {
		return fmt.Errorf("write_timeout must be positive")
	}

	if c.Server.ShutdownTimeout <= 0 {
		return fmt.Errorf("shutdown_timeout must be positive")
	}

	// Validate log level
	validLogLevels := map[string]bool{
		"trace": true, "debug": true, "info": true,
		"warn": true, "error": true, "fatal": true, "panic": true,
	}
	if !validLogLevels[c.Server.LogLevel] {
		return fmt.Errorf("invalid log level: %s", c.Server.LogLevel)
	}

	// Redis is mandatory infrastructure
	if c.Redis.MasterName != "" {
		if len(c.Redis.SentinelAddresses) == 0 {
			return fmt.Errorf("redis.sentinel_addresses is required with redis.master_name")
		}
	} else if c.Redis.Address == "" {
		return fmt.Errorf("redis.address is required")
	}

	if c.Redis.DialTimeout <= 0 {
		return fmt.Errorf("redis.dial_timeout must be positive")
	}

	if c.Redis.PoolSize <= 0 {
		return fmt.Errorf("redis.pool_size must be positive")
	}

	// Leader election is mandatory infrastructure
	if c.Leader.LockKey == "" {
		return fmt.Errorf("leader.lock_key is required")
	}

	if c.Leader.LockTTL <= 0 {
		return fmt.Errorf("leader.lock_ttl must be positive")
	}

	if c.Leader.RenewInterval <= 0 {
		return fmt.Errorf("leader.renew_interval must be positive")
	}

	if c.Leader.RetryInterval <= 0 {
		return fmt.Errorf("leader.retry_interval must be positive")
	}

	// Validate individual network configs if any are provided
	networkNames := make(map[string]bool)

	for i, network := range c.Networks {
		if err := network.Validate(); err != nil {
			return fmt.Errorf("network %d: %w", i, err)
		}

		// Check for duplicate network names
		if networkNames[network.Name] {
			return fmt.Errorf("duplicate network name: %s", network.Name)
		}

		networkNames[network.Name] = true
	}

	// Validate cartographoor config
	if err := c.Cartographoor.Validate(); err != nil {
		return fmt.Errorf("cartographoor: %w", err)
	}

	// Validate bounds config
	if err := c.Bounds.Validate(); err != nil {
		return fmt.Errorf("bounds: %w", err)
	}

	// Validate rate limiting config
	if c.RateLimiting.Enabled {
		if err := c.validateRateLimiting(); err != nil {
			return fmt.Errorf("rate_limiting: %w", err)
		}
	}

	// Validate download proxy config
	if err := c.Download.Validate(); err != nil {
		return fmt.Errorf("download: %w", err)
	}

	return nil
}

func (c *Config) validateRateLimiting() error {
	if c.RateLimiting.FailureMode != "fail_open" && c.RateLimiting.FailureMode != "fail_closed" {
		return fmt.Errorf("failure_mode must be 'fail_open' or 'fail_closed'")
	}

	if len(c.RateLimiting.Rules) == 0 {
		return fmt.Errorf("rules must have at least one rule")
	}

	for i, rule := range c.RateLimiting.Rules {
		if rule.Name == "" {
			return fmt.Errorf("rules[%d].name is required", i)
		}

		if rule.PathPattern == "" {
			return fmt.Errorf("rules[%d].path_pattern is required", i)
		}

		if rule.Limit <= 0 {
			return fmt.Errorf("rules[%d].limit must be positive", i)
		}

		if rule.Window <= 0 {
			return fmt.Errorf("rules[%d].window must be positive", i)
		}

		// Validate regex pattern compiles
		if _, err := regexp.Compile(rule.PathPattern); err != nil {
			return fmt.Errorf("rules[%d].path_pattern invalid regex: %w", i, err)
		}
	}

	// Validate CIDR ranges
	for i, cidr := range c.RateLimiting.ExemptIPs {
		if _, _, err := net.ParseCIDR(cidr); err != nil {
			// Try parsing as single IP
			if net.ParseIP(cidr) == nil {
				return fmt.Errorf("exempt_ips[%d] invalid IP or CIDR: %s", i, cidr)
			}
		}
	}

	return nil
}
