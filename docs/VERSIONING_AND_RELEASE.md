# Versioning, Changelog & Release Workflow

ValdevraCMS manages `@valdevra-cms/*` releases with strict SemVer discipline, reproducible builds, and human-gated publishing workflows.

## Versioning Policy

- **Current Baseline:** `1.0.0` across all 19 `@valdevra-cms/*` packages; `@valdevra/{types,core,react,server,cli}` at `1.1.0`.
- **SemVer Rules:**
  - **PATCH (`1.0.x`):** Bug fixes, security hardening, internal optimizations preserving public exports and schema compatibility.
  - **MINOR (`1.x.0`):** Backward-compatible new CMS APIs, helper utilities, or additive optional schema fields.
  - **MAJOR (`x.0.0`):** Breaking API signature removals, minimum Node.js bumps, or `@cmsvaldevra/sdk` contract changes.
- **No `workspace:*` Specifiers:** All internal cross-package dependencies declare standard npm SemVer ranges (e.g. `^1.0.0`) so `npm pack` produces directly installable tarballs.

## Local Pre-Release Checklist

Run every verification gate before tagging or publishing:

```bash
# 1. Verify topological DAG & zero circular dependencies
npm run deps:check

# 2. Build @valdevra/* framework facades + all 19 @valdevra-cms/* packages
npm run build:packages

# 3. Execute independent node:test/tsx suites inside each package
npm run test:packages

# 4. Pack all tarballs and verify install + tsc + runtime in an isolated /tmp consumer
npm run pack:verify

# 5. Validate package manifests, docs, licenses, changelogs, and dist artifacts
npm run release:check

# 6. Run full root CMS app verification
npm run typecheck
npm run lint
npm test
npm run valdevra -- doctor
npm run valdevra -- audit
npm run build
```

## Generating & Checking Changelogs

```bash
# Verify every package has CHANGELOG.md
node tools/release/generate-changelog.mjs --check

# Scaffold missing CHANGELOG.md headers if adding a new package
node tools/release/generate-changelog.mjs
```

## GitHub Actions Release Policy

- **CI (`packages-ci.yml`):** Automatically runs `deps:check`, `build:packages`, `test:packages`, `release:check`, `pack:verify`, `typecheck`, `lint`, and `test` on push and pull requests.
- **Release (`release-packages.yml`):** Runs **only** on manual `workflow_dispatch` (defaulting `dry_run: true`) or explicit version tags `v*`. It **never** auto-publishes on normal commits or pull requests, and actual npm publication requires explicit `dry_run: false` approval plus `NPM_TOKEN` with npm Provenance (`--provenance --access public`).
