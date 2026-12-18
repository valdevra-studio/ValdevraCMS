# ValdevraCMS

**ValdevraCMS** (ValdevraCMS Pro) is an enterprise microkernel Content Management System built natively on **Valdevra.js**, featuring a frozen `@cmsvaldevra/sdk` extension boundary, hot-swappable themes, capability-enforced plugins, and a modular Core Pro engine.

## Project Identity

- **Project Name:** ValdevraCMS
- **Repository:** `github.com/valdevra/ValdevraCMS`
- **Runtime Framework:** [Valdevra.js](https://github.com/valdevra-studio/valdevra.js) `v1.1.0` (`@valdevra/core`, `@valdevra/react`, `@valdevra/server`, `@valdevra/cli`, `@valdevra/types`)
- **Extension Contract:** `@cmsvaldevra/sdk` (`v1.0.0`)
- **Runtime Requirements:** Node.js `^20.19.0 || >=22.12.0`, TypeScript `5.9+`, React `19`
- **License:** MIT

## Architecture Highlights

- **Microkernel & Capability Security:** Built-in and external plugins receive a frozen, capability-gated API proxy (`settings:read`, `content:write`, `ui:slots`, `hooks:read`, `storage:write`, etc.). Partial registrations on failed activation roll back transactionally.
- **Fault-Isolated Surfaces:** Separate Admin (`[data-valdevra-surface="admin"]`) and Frontend (`[data-valdevra-surface="frontend"]`) token boundaries, wrapped in per-slot and per-route `ValdevraErrorBoundary` isolation with Safe Mode recovery (`/admin?safeMode=true`).
- **Hot-Swappable Themes & Mandatory Slots:** Ships with 11 compliant themes (`valdevra-cine-review`, `valdevra-store-pro`, `valdevra-editorial-pro`, `valdevra-minimal`, `valdevra-obsidian`, `valdevra-atelier-serif`, `valdevra-midnight-ink`, `valdevra-nordic-slate`, `valdevra-swiss-grid`, `valdevra-vermilion-press`, `valdevra-core-theme`) implementing all 6 standard `ValdevraSlot` zones.
- **Extensible Plugin & Core Pro Mesh:** Ships with unified **ValdevraCMS Core Pro** (`valdevra-core-pro`), 16 Core SDK Pro modules (`src/core-plugins/*`), and 31 user-installable catalog plugins (`src/plugins/*`).
- **Valdevra.js Full-Stack Runtime:** Declarative server pages, SSR endpoint (`/api/valdevra/ssr`), health & runtime introspection (`/api/health`, `/api/cms/runtime`), OpenAPI 3.1 schema (`/api/valdevra/openapi.json`), generated TypeScript client (`/api/valdevra/sdk.ts`), `robots.txt`, and `sitemap.xml`.
- **Zero-Edit Drop-In Discovery:** Drop compliant themes into `src/themes/<id>/` or plugins into `src/plugins/<id>/` exporting `default` from `index.tsx` for automatic discovery via Vite `import.meta.glob` and `discoverWorkspaceExtensions`.

## Quick Start

```bash
# Install dependencies
npm install

# Start development server (Express + Valdevra.js + Vite middleware on port 3000)
npm run dev

# Build production client bundle
npm run build

# Start production server
NODE_ENV=production npm start
```

## Verification & CLI

```bash
# TypeScript strict check
npm run typecheck

# ESLint check
npm run lint

# Vitest unit/integration tests
npm test

# Node native test runner suites (kernel, routing, server migration, framework packages)
npx tsx --test src/core/__tests__/*.test.ts src/valdevra/valdevra.test.ts packages/cli/src/cli.test.ts packages/core/src/core.test.ts packages/types/src/types.test.ts packages/server/src/server.test.ts packages/react/src/react.test.tsx

# Valdevra CLI diagnostics & 12-check Pro audit
npm run valdevra -- doctor
npm run valdevra -- audit
npm run valdevra -- inspect
```

## Repository Layout

```text
├── server.ts                  # Valdevra.js + Express production & dev entrypoint (port 3000)
├── valdevra.config.ts         # Declarative Valdevra.js application configuration
├── index.html                 # SPA entry document & OpenGraph metadata
├── packages/                  # Embedded Valdevra.js v1.1.0 workspace packages (@valdevra/*)
├── public/assets/images/      # Local editorial & review static media assets
├── docs/VALDEVRA_FRAMEWORK.md # Authoritative valdevra-studio/valdevra.js v1.1.0 verification
├── docs/VALDEVRA_SDK_GUIDE.md # Authoritative @cmsvaldevra/sdk extension handbook
└── src/
    ├── valdevra/              # Official Valdevra.js v1.1.0 runtime core modules
    ├── core/                  # Microkernel, hook engine, compliance, security & IndexedDB/LS persistence
    ├── sdk/                   # Frozen @cmsvaldevra/sdk contract, auditor, sandbox, and standards
    ├── server/                # Valdevra.js server routes, SSR, OpenAPI, and middleware pipeline
    ├── modules/               # Core modules (core-pro, core-content, core-admin)
    ├── core-plugins/          # 16 Core SDK Pro modules docked into Core Pro
    ├── plugins/               # 31 capability-isolated CMS plugins
    ├── themes/                # 11 hot-swappable themes + shared block/review components
    ├── catalog/               # Curated + Vite auto-discovered plugin/theme catalogs
    └── components/            # Admin Studio workspace & Frontend storefront renderer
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
