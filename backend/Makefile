# Load .env file if it exists
ifneq (,$(wildcard ./.env))
    include .env
    export
endif

# Build variables
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo "dev")
GIT_COMMIT ?= $(shell git rev-parse HEAD 2>/dev/null || echo "unknown")
BUILD_DATE ?= $(shell date -u +"%Y-%m-%dT%H:%M:%SZ")
LDFLAGS := -w -s \
           -X github.com/ethpandaops/lab/backend/internal/version.Version=$(VERSION) \
           -X github.com/ethpandaops/lab/backend/internal/version.GitCommit=$(GIT_COMMIT) \
           -X github.com/ethpandaops/lab/backend/internal/version.BuildDate=$(BUILD_DATE) \
           -X github.com/ethpandaops/lab/backend/internal/version.FrontendVersion=$(VERSION)

# Colors for output (use printf for cross-platform compatibility)
CYAN := \033[0;36m
GREEN := \033[0;32m
YELLOW := \033[0;33m
RED := \033[0;31m
RESET := \033[0m

.PHONY: all build setup-frontend clean run redis stop-redis test generate help

all: build

# Frontend configuration (defaults to repo root dist/ when present)
FRONTEND_SOURCE ?= ..
FRONTEND_TARGET ?= web/frontend
FRONTEND_VERSION_FILE ?= .tmp/frontend-version.txt

## build: Sync local frontend dist (if present) and build the lab-backend binary
build: setup-frontend
	@printf "$(CYAN)==> Building lab-backend...$(RESET)\n"
	@mkdir -p bin
	@go build -ldflags "$(LDFLAGS)" -o bin/lab-backend ./cmd/server
	@printf "$(GREEN)✓ Build complete!$(RESET)\n"
	@printf "$(GREEN)  Backend binary: bin/lab-backend$(RESET)\n"

## setup-frontend: Copy built frontend dist into web/frontend when present
setup-frontend:
	@mkdir -p .tmp
	@if [ -d "$(FRONTEND_SOURCE)/dist" ]; then \
		printf "$(CYAN)==> Copying local frontend from $(FRONTEND_SOURCE)/dist...$(RESET)\n"; \
		rm -rf $(FRONTEND_TARGET); \
		mkdir -p $(FRONTEND_TARGET); \
		cp -r $(FRONTEND_SOURCE)/dist/* $(FRONTEND_TARGET)/; \
		echo "dev" > $(FRONTEND_VERSION_FILE); \
		printf "$(GREEN)✓ Copied $(FRONTEND_SOURCE)/dist -> $(FRONTEND_TARGET)$(RESET)\n"; \
	else \
		printf "$(YELLOW)Note: $(FRONTEND_SOURCE)/dist not found; skipping frontend copy (run pnpm build at repo root to build it)$(RESET)\n"; \
	fi

## redis: Start Redis container for local development
redis:
	@docker rm -f lab-redis 2>/dev/null || true
	@docker run --name lab-redis -p 6379:6379 -d redis:7-alpine
	@printf "$(GREEN)✓ Redis started on localhost:6379$(RESET)\n"

## stop-redis: Stop and remove Redis container
stop-redis:
	@docker rm -f lab-redis 2>/dev/null || true
	@printf "$(GREEN)✓ Redis stopped$(RESET)\n"

## clean: Clean build artifacts and frontend copy
clean: stop-redis
	@printf "$(CYAN)==> Cleaning artifacts...$(RESET)\n"
	@rm -rf bin/ dist/ .tmp/ $(FRONTEND_TARGET)
	@go clean
	@printf "$(GREEN)✓ Clean complete$(RESET)\n"

## test: Run all tests
test:
	@printf "$(CYAN)==> Running unit tests...$(RESET)\n"
	@go test -race -failfast -coverprofile=coverage.out -covermode=atomic ./...
	@printf "$(GREEN)✓ Unit tests passed$(RESET)\n"

## generate: Generates mocks
generate:
	@printf "$(CYAN)==> Generating mocks...$(RESET)\n"
	@go generate ./...
	@printf "$(GREEN)✓ Mocks generated successfully$(RESET)\n"

## run: Build and run the server locally
run: redis build
	@printf "$(CYAN)==> Starting server...$(RESET)\n"
	@./bin/lab-backend -config config.yaml

## help: Display this help message
help:
	@printf "$(CYAN)lab backend Makefile$(RESET)\n"
	@printf "\n"
	@sed -n 's/^##//p' $(MAKEFILE_LIST) | column -t -s ':' | sed -e 's/^/ /'
	@printf "\n"
