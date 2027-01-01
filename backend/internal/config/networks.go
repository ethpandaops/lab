//nolint:tagliatelle // superior snake-case yo.
package config

import (
	"context"
	"fmt"
	"net/url"
	"time"

	"github.com/ethpandaops/lab/backend/internal/cartographoor"
	"github.com/sirupsen/logrus"
	"gopkg.in/yaml.v3"
)

// LocalOverridesConfig defines per-table routing overrides for hybrid mode.
// When set, requests for the specified tables are routed to the local target
// while all other tables use the default (external) TargetURL.
type LocalOverridesConfig struct {
	TargetURL string   `yaml:"target_url"` // Local cbt-api URL
	Tables    []string `yaml:"tables"`     // Tables to route locally
}

// Date is a day (YYYY-MM-DD, its start in UTC) or an RFC 3339 time. Helm quotes dates, and yaml.v3 only reads a quoted
// one as a time when it is a full RFC 3339 time.
type Date struct {
	time.Time
}

// UnmarshalYAML reads the date from its text, quoted or not.
func (d *Date) UnmarshalYAML(value *yaml.Node) error {
	for _, layout := range []string{time.RFC3339, time.DateOnly} {
		if parsed, err := time.Parse(layout, value.Value); err == nil {
			d.Time = parsed

			return nil
		}
	}

	return fmt.Errorf("line %d: %q is not a date such as 2027-01-27 or 2027-01-26T14:40:23Z", value.Line, value.Value)
}

// PlannedFork dates a consensus fork the network's fork schedule does not have yet.
type PlannedFork struct {
	Name         string `yaml:"name"`                   // Consensus name, such as "heze"
	Date         Date   `yaml:"date"`                   // A day, or a time once the epoch is known
	Confirmed    bool   `yaml:"confirmed,omitempty"`    // Whether the date is agreed. Otherwise it is a target
	Alternatives []Date `yaml:"alternatives,omitempty"` // Other dates discussed. Those at one position in several forks belong together
}

// NetworkConfig defines a single network's configuration.
// When used in config.yaml, all fields except Name are optional.
// Cartographoor values are used as defaults, config.yaml provides overrides.
type NetworkConfig struct {
	Name           string                `yaml:"name"`                      // Required: "mainnet", "sepolia", etc.
	Enabled        *bool                 `yaml:"enabled,omitempty"`         // Optional: Whether this network is active
	TargetURL      string                `yaml:"target_url,omitempty"`      // Optional: Backend CBT API URL
	DisplayName    string                `yaml:"display_name,omitempty"`    // Optional: Human-readable name
	ChainID        *int64                `yaml:"chain_id,omitempty"`        // Optional: Numeric chain ID
	GenesisTime    *int64                `yaml:"genesis_time,omitempty"`    // Optional: Unix timestamp
	GenesisDelay   *int64                `yaml:"genesis_delay,omitempty"`   // Optional: Genesis delay in seconds
	LocalOverrides *LocalOverridesConfig `yaml:"local_overrides,omitempty"` // Optional: Hybrid-mode per-table routing
	PlannedForks   []PlannedFork         `yaml:"planned_forks,omitempty"`   // Optional: Dates of forks not in the fork schedule
}

// FeatureSettings defines settings for a single feature.
// Features are enabled by default for all networks unless explicitly disabled.
type FeatureSettings struct {
	Path             string   `yaml:"path"`                        // Feature path (e.g., "/ethereum/data-availability/das-custody")
	DisabledNetworks []string `yaml:"disabled_networks,omitempty"` // Networks where this feature is disabled
}

// Validate validates a network configuration.
func (n *NetworkConfig) Validate() error {
	if n.Name == "" {
		return fmt.Errorf("network name cannot be empty")
	}

	for _, fork := range n.PlannedForks {
		if fork.Name == "" || fork.Date.IsZero() {
			return fmt.Errorf("network %s: planned_forks need a name and a date", n.Name)
		}
	}

	// Skip target_url validation for disabled networks
	// (they might be cartographoor overrides with only enabled: false)
	if n.Enabled != nil && !*n.Enabled {
		return nil
	}

	// If target_url is not set, it's expected to come from cartographoor
	if n.TargetURL == "" {
		return nil
	}

	// Validate URL format if provided
	parsedURL, err := url.Parse(n.TargetURL)
	if err != nil {
		return fmt.Errorf("network %s: invalid target_url: %w", n.Name, err)
	}

	if parsedURL.Scheme != "http" && parsedURL.Scheme != "https" {
		return fmt.Errorf("network %s: target_url must use http or https scheme", n.Name)
	}

	// Validate local_overrides if set
	if err := n.validateLocalOverrides(); err != nil {
		return err
	}

	return nil
}

// validateLocalOverrides validates the LocalOverrides config if present.
func (n *NetworkConfig) validateLocalOverrides() error {
	if n.LocalOverrides == nil {
		return nil
	}

	if n.LocalOverrides.TargetURL == "" {
		return fmt.Errorf(
			"network %s: local_overrides.target_url cannot be empty",
			n.Name,
		)
	}

	parsedURL, err := url.Parse(n.LocalOverrides.TargetURL)
	if err != nil {
		return fmt.Errorf(
			"network %s: invalid local_overrides.target_url: %w",
			n.Name, err,
		)
	}

	if parsedURL.Scheme != "http" && parsedURL.Scheme != "https" {
		return fmt.Errorf(
			"network %s: local_overrides.target_url must use http or https scheme",
			n.Name,
		)
	}

	if len(n.LocalOverrides.Tables) == 0 {
		return fmt.Errorf(
			"network %s: local_overrides.tables cannot be empty",
			n.Name,
		)
	}

	return nil
}

// GetNetworkByName looks up a network by name.
func (c *Config) GetNetworkByName(name string) (*NetworkConfig, error) {
	for i := range c.Networks {
		if c.Networks[i].Name == name {
			return &c.Networks[i], nil
		}
	}

	return nil, fmt.Errorf("network not found: %s", name)
}

// GetEnabledNetworks returns only enabled networks.
func (c *Config) GetEnabledNetworks() []NetworkConfig {
	enabled := make([]NetworkConfig, 0, len(c.Networks))
	for _, network := range c.Networks {
		// If Enabled is not set (nil), default to true
		// If Enabled is set, use its value
		if network.Enabled == nil || *network.Enabled {
			enabled = append(enabled, network)
		}
	}

	return enabled
}

// BuildMergedNetworkList creates merged network list: cartographoor base + config.yaml overlay.
// Priority: cartographoor is the source of truth, config.yaml provides overrides.
// Cartographoor provider already filters for healthy networks, so this just merges data.
func BuildMergedNetworkList(
	ctx context.Context,
	logger logrus.FieldLogger,
	cfg *Config,
	provider cartographoor.Provider,
) map[string]NetworkConfig {
	networks := make(map[string]NetworkConfig)

	// Step 1: Start with cartographoor networks (if available)
	// Store ALL metadata from cartographoor as the base layer
	if provider != nil {
		for name, net := range provider.GetActiveNetworks(ctx) {
			enabled := true
			networks[name] = NetworkConfig{
				Name:         net.Name,
				Enabled:      &enabled,
				TargetURL:    net.TargetURL,
				DisplayName:  net.DisplayName,
				ChainID:      &net.ChainID,
				GenesisTime:  &net.GenesisTime,
				GenesisDelay: &net.GenesisDelay,
			}
		}
	}

	// Step 2: Apply config.yaml overrides and additions
	for _, configNet := range cfg.Networks {
		if existing, exists := networks[configNet.Name]; exists {
			// Override cartographoor network with config.yaml values
			// Only override fields that are explicitly set in config.yaml.
			if configNet.Enabled != nil {
				existing.Enabled = configNet.Enabled
			}

			if configNet.TargetURL != "" {
				existing.TargetURL = configNet.TargetURL
			}

			if configNet.DisplayName != "" {
				existing.DisplayName = configNet.DisplayName
			}

			if configNet.ChainID != nil {
				existing.ChainID = configNet.ChainID
			}

			if configNet.GenesisTime != nil {
				existing.GenesisTime = configNet.GenesisTime
			}

			if configNet.GenesisDelay != nil {
				existing.GenesisDelay = configNet.GenesisDelay
			}

			if configNet.LocalOverrides != nil {
				existing.LocalOverrides = configNet.LocalOverrides
			}

			if configNet.PlannedForks != nil {
				existing.PlannedForks = configNet.PlannedForks
			}

			networks[configNet.Name] = existing
		} else {
			// Add standalone network (not in cartographoor)
			// For standalone networks, if Enabled is not set, default to true.
			if configNet.Enabled == nil {
				enabled := true
				configNet.Enabled = &enabled
			}

			networks[configNet.Name] = configNet
		}
	}

	// Step 3: Filter out disabled networks
	// Note: Cartographoor provider already filtered for healthy networks
	enabledNetworks := make(map[string]NetworkConfig)

	for name, network := range networks {
		// Skip disabled networks
		if network.Enabled != nil && !*network.Enabled {
			logger.WithField("network", name).Debug("Network disabled in config, skipping")

			continue
		}

		enabledNetworks[name] = network
	}

	return enabledNetworks
}
