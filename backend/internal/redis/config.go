package redis

import "time"

// Config holds Redis client configuration.
type Config struct {
	Address      string
	Password     string
	DB           int
	DialTimeout  time.Duration
	ReadTimeout  time.Duration
	WriteTimeout time.Duration
	PoolSize     int

	// MasterName, when set, connects to the primary that the Sentinels at
	// SentinelAddresses name, and follows it when they fail over; Address is
	// then unused. Password authenticates to both Redis and the Sentinels.
	MasterName        string
	SentinelAddresses []string
}
