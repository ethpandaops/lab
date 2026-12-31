# Releasing

## Stable release

Every push to `master` cuts the next patch release automatically (except pushes that only touch markdown, `.github/`, or `.claude/` files). Each release:

1. Computes the next `vX.Y.Z` tag and publishes a GitHub release from the pushed commit.
2. Builds the frontend (`dist/`) and Go backend (`backend/`, `linux/amd64` + `linux/arm64`) in parallel.
3. Publishes and attests a multi-arch distroless container image to `ghcr.io/ethpandaops/lab:<version>` (and `:latest`), attaches `lab-<tag>.tar.gz` / `lab-<tag>.zip` to the GitHub release, and mirrors the image to Docker Hub asynchronously.
4. Dispatches a `deploy-app` event to [platform](https://github.com/ethpandaops/platform) to bump staging and promote to production.

End to end from merge to live takes ~2 minutes.

Include `[skip release]` in the commit message (or squash-merge PR title) to opt a push out.

For a `minor`/`major` bump, run the [Release workflow](../../actions/workflows/release.yaml) manually (or `gh workflow run release.yaml -f bump=minor`). Publishing a release by hand through the GitHub UI also works — the release publish event runs the same workflow from the build step onwards.

## Alpha releases

Pushing to a `release/<name>` branch auto-tags and publishes a prerelease named `<name>-vX.Y.Z` with the same archives and container image (`ghcr.io/ethpandaops/lab:<version>-<name>` and `:<name>-latest`). Prereleases do **not** trigger a production deploy.
