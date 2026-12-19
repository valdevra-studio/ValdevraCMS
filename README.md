# ValdevraCMS

**ValdevraCMS** (ValdevraCMS Pro) is a modular, npm-workspaces monorepo Content Management System built exclusively on **[Valdevra.js](https://github.com/valdevra-studio/valdevra.js) (`v1.1.0`)**, extracting reusable CMS subsystems into **19 independent `@valdevra-cms/*` packages** alongside a frozen `@cmsvaldevra/sdk` extension boundary, hot-swappable themes, and capability-enforced plugins.

## Project Identity

- **Project Name:** ValdevraCMS
- **Repository:** `github.com/valdevra/ValdevraCMS`
- **Exclusive Web Framework:** [Valdevra.js](https://github.com/valdevra-studio/valdevra.js) `v1.1.0` (`@valdevra/core`, `@valdevra/react`, `@valdevra/server`, `@valdevra/cli`, `@valdevra/types`) — zero Next.js
- **Modular CMS Ecosystem:** `19` publishable ESM packages under `@valdevra-cms/*` (`packages/cms/*`)
- **Extension Contract:** `@cmsvaldevra/sdk` (`v1.0.0`)
- **Runtime Requirements:** Node.js `^20.19.0 || >=22.12.0`, TypeScript `5.9+`, React `19`
- **License:** MIT

## Architecture Highlights

- **Modular NPM Package Ecosystem (`@valdevra-cms/*`):** Independent packages for kernel orchestration, validation & security auditing, storage adapters, content & revisions, custom content types, media, navigation, SEO, permissions, users, themes, hooks/extensions, cache, scheduler, config, logger, API contracts, and Valdevra.js runtime adapters.
- **Microkernel & Capability Security:** Built-in and external plugins receive a frozen, capability-gated API proxy (`settings:read`, `content:write`, `ui:slots`, `hooks:read`, `storage:write`, etc.). Partial registrations on failed activation roll back transactionally.
- **Fault-Isolated Surfaces:** Separate Admin (`[data-valdevra-surface="admin"]`) and Frontend (`[data-valdevra-surface="frontend"]`) token boundaries, wrapped in per-slot and per-route `ValdevraErrorBoundary` isolation with Safe Mode recovery (`/admin?safeMode=true`).
- **Hot-Swappable Themes & Mandatory Slots:** Ships with 11 compliant themes (`valdevra-cine-review`, `valdevra-store-pro`, `valdevra-editorial-pro`, `valdevra-minimal`, `valdevra-obsidian`, `valdevra-atelier-serif`, `valdevra-midnight-ink`, `valdevra-nordic-slate`, `valdevra-swiss-grid`, `valdevra-vermilion-press`, `valdevra-core-theme`) implementing all 6 standard `ValdevraSlot` zones.
- **Extensible Plugin & Core Pro Mesh:** Ships with unified **ValdevraCMS Core Pro** (`valdevra-core-pro`), 16 Core SDK Pro modules (`src/core-plugins/*`), and 31 user-installable catalog plugins (`src/plugins/*`).
- **Valdevra.js Full-Stack Runtime:** Declarative server pages, SSR endpoint (`/api/valdevra/ssr`), health & runtime introspection (`/api/health`, `/api/cms/runtime`), OpenAPI 3.1 schema (`/api/valdevra/openapi.json`), generated TypeScript client (`/api/valdevra/sdk.ts`), `robots.txt`, and `sitemap.xml`.

## @valdevra-cms/* Package Catalog

| Layer | Packages |
|---|---|
| **Foundation** | `@valdevra-cms/shared`, `@valdevra-cms/validation`, `@valdevra-cms/logger`, `@valdevra-cms/config`, `@valdevra-cms/cache`, `@valdevra-cms/scheduler` |
| **Data & Access** | `@valdevra-cms/storage`, `@valdevra-cms/permissions`, `@valdevra-cms/users` |
| **CMS Domains** | `@valdevra-cms/content-types`, `@valdevra-cms/content`, `@valdevra-cms/media`, `@valdevra-cms/navigation`, `@valdevra-cms/seo`, `@valdevra-cms/themes`, `@valdevra-cms/extensions` |
| **Kernel & Runtime** | `@valdevra-cms/core`, `@valdevra-cms/api`, `@valdevra-cms/valdevra` |

See [docs/ECOSYSTEM.md](docs/ECOSYSTEM.md), [docs/PACKAGE_DEPENDENCY_GRAPH.md](docs/PACKAGE_DEPENDENCY_GRAPH.md), [docs/VERSIONING_AND_RELEASE.md](docs/VERSIONING_AND_RELEASE.md), and [docs/NPM_PUBLISHING_READINESS.md](docs/NPM_PUBLISHING_READINESS.md) for architecture and package details.

## Quick Start

```bash
# Install dependencies
npm install

# Build workspace packages (@valdevra/* facades + 19 @valdevra-cms/* packages)
npm run build:packages

# Start development server (Express + Valdevra.js + Vite middleware on port 3000)
npm run dev

# Build production client bundle
npm run build

# Start production server
NODE_ENV=production npm start
```

## Monorepo & Verification Commands

```bash
# Monorepo package checks
npm run deps:check          # Topological DAG & zero-cycle verification
npm run build:packages      # Build ESM + .d.ts artifacts for all workspace packages
npm run typecheck:packages  # TypeScript --noEmit across all 19 CMS packages
npm run test:packages       # Run independent tsx --test suites per CMS package
npm run pack:verify         # Pack tarballs & verify external install + tsc + execution
npm run release:check       # Validate manifests, docs, licenses, changelogs & dist/

# Root CMS application checks
npm run typecheck
npm run lint
npm test
npx tsx --test src/core/__tests__/*.test.ts src/valdevra/valdevra.test.ts packages/cli/src/cli.test.ts packages/core/src/core.test.ts packages/types/src/types.test.ts packages/server/src/server.test.ts packages/react/src/react.test.tsx
npm run valdevra -- doctor
npm run valdevra -- audit
```

## Repository Layout

```text
├── server.ts                        # Valdevra.js + Express entrypoint (port 3000)
├── valdevra.config.ts               # Declarative Valdevra.js configuration
├── packages/
│   ├── types|core|react|server|cli/ # Valdevra.js v1.1.0 framework packages (@valdevra/*)
│   └── cms/                         # 19 independent publishable @valdevra-cms/* packages
├── examples/                        # Runnable headless & Valdevra.js server examples
├── tools/                           # Monorepo build, tarball verification & release scripts
├── docs/                            # Framework, SDK, ecosystem, DAG & release documentation
└── src/
    ├── valdevra/                    # Valdevra.js v1.1.0 runtime core modules
    ├── core/                        # Microkernel bridge & browser persistence adapters
    ├── sdk/                         # Frozen @cmsvaldevra/sdk contract & React extension kits
    ├── server/                      # Thin host server delegation to @valdevra-cms/valdevra
    ├── modules/                     # Core modules (core-pro, core-content, core-admin)
    ├── core-plugins/                # 16 Core SDK Pro modules docked into Core Pro
    ├── plugins/                     # 31 capability-isolated CMS plugins
    ├── themes/                      # 11 hot-swappable themes + shared block/review components
    └── components/                  # Admin Studio workspace & Frontend storefront renderer
```

## Environment Variables

Copy `.env.example` as needed:

- `PORT` — HTTP server listening port (default: `3000`)
- `NODE_ENV` — Runtime mode (`development` | `production` | `test`)
- `APP_URL` — Public application origin URL when hosted behind a reverse proxy

## Extension SDK Rules

Every theme and plugin must strictly obey the `@cmsvaldevra/sdk` boundary documented in [docs/VALDEVRA_SDK_GUIDE.md](docs/VALDEVRA_SDK_GUIDE.md):

1. Keep the standard `src/plugins/<id>/` or `src/themes/<id>/` folder layout with `export default` in `index.tsx`.
2. Import **only** from `@cmsvaldevra/sdk`, `react`, `zod`, and `lucide-react` (never `src/core/*`, `src/modules/*`, or sibling extensions).
3. Perform **zero** raw external network requests (`fetch`, `XMLHttpRequest`, `WebSocket`, `axios`) or unsafe execution (`eval`, `new Function`, unsanitized HTML).
4. Pass all 6 local pre-install verification gates cleanly before installation.

## Contributing & Security

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening pull requests.
- Report security vulnerabilities following [SECURITY.md](SECURITY.md).
