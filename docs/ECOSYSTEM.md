# ValdevraCMS Modular NPM Package Ecosystem

ValdevraCMS is architected as a modular **npm workspaces monorepo** extracting every reusable CMS subsystem into independent, framework-native `@valdevra-cms/*` packages designed exclusively around **[Valdevra.js](https://github.com/valdevra-studio/valdevra.js) (`v1.1.0`)**.

- **Web Application Framework:** Valdevra.js (`@valdevra/types`, `@valdevra/core`, `@valdevra/react`, `@valdevra/server`, `@valdevra/cli`) — zero Next.js, zero NestJS.
- **Publishable CMS Scope:** `@valdevra-cms/*` (`19` independent ESM + TypeScript declaration packages under `packages/cms/*`).
- **Workspace Protocol Rule:** All packages use standard SemVer ranges (`^1.0.0` / `^1.1.0`) rather than `workspace:*` so every tarball installs cleanly from npm or standalone packs.

## Package Catalog (19 Packages)

### Foundation Layer

| Package | Responsibility | Runtime Dependencies |
|---|---|---|
| `@valdevra-cms/shared` | Canonical domain types, SemVer helpers, HTML/URL sanitizers, `DisposalRegistry`, `BroadcastChannel` bridge, `withRetry`, `createRateLimiter`, `slugify`, integrity hashing, npm bridge metadata | `0` |
| `@valdevra-cms/validation` | Zod schemas (`PluginManifestSchema`, `ThemeManifestSchema`, `ContentEntrySchemaZod`, `ExternalPluginPackageSchema`, etc.), JSON Schema Draft 2020-12 builders, static permission & security auditor, extension folder validator, ZIP archive codec, HMAC-SHA256 signing, recursive payload scanner | `@valdevra-cms/shared`, `zod` |
| `@valdevra-cms/logger` | Ring-buffered structured CMS diagnostics logger and log query helpers | `@valdevra-cms/shared` |
| `@valdevra-cms/config` | Site settings defaults, validation, and runtime configuration resolution | `@valdevra-cms/shared`, `@valdevra-cms/validation` |
| `@valdevra-cms/cache` | Scoped LRU/TTL plugin cache with optional `@valdevra/core` backing `CacheAdapter` sync and content cache key builders | `@valdevra-cms/shared` |
| `@valdevra-cms/scheduler` | Bounded-concurrency background job queue (`createScopedTaskQueue`), error-contained timer scheduler (`createScopedScheduler`), and due scheduled-entry discovery | `@valdevra-cms/shared` |

### Data & Infrastructure Layer

| Package | Responsibility | Runtime Dependencies |
|---|---|---|
| `@valdevra-cms/storage` | Portable `IValdevraDataAdapter` implementations (`MemoryDataAdapter`, `IndexedDBAdapter`, `JsonFileDataAdapter`) with optimistic locking & revision support | `@valdevra-cms/shared`, `@valdevra-cms/validation` |
| `@valdevra-cms/permissions` | Capability guardrails (`assertPermission`), least-privilege RBAC role/permission resolver, and default role presets | `@valdevra-cms/shared` |
| `@valdevra-cms/users` | Headless user registry, role assignment, status management, and profile validation | `@valdevra-cms/shared`, `@valdevra-cms/permissions`, `@valdevra-cms/storage` |

### CMS Domain Layer

| Package | Responsibility | Runtime Dependencies |
|---|---|---|
| `@valdevra-cms/content-types` | Custom content-type registry (`post`, `page`, custom types), field validation, and slug prefix mapping | `@valdevra-cms/shared`, `@valdevra-cms/validation` |
| `@valdevra-cms/content` | Content CRUD lifecycle, draft/publish/schedule transitions, revision history & diff snapshots, and i18n field resolution | `@valdevra-cms/shared`, `@valdevra-cms/content-types`, `@valdevra-cms/storage` |
| `@valdevra-cms/media` | Media library service, metadata normalization, MIME & filename sanitization, and asset lookup | `@valdevra-cms/shared`, `@valdevra-cms/storage` |
| `@valdevra-cms/navigation` | Menu registry, nested/ordered navigation links, and path normalization | `@valdevra-cms/shared`, `@valdevra-cms/storage` |
| `@valdevra-cms/seo` | Article/WebSite JSON-LD builders, canonical/OpenGraph meta descriptors, `robots.txt`, and `sitemap.xml` generators | `@valdevra-cms/shared` |
| `@valdevra-cms/themes` | Headless theme registry, `--valdevra-*` token resolution, and WCAG 2.1 contrast & security auditor (`@valdevra-cms/themes/audit`) | `@valdevra-cms/shared`, `@valdevra-cms/validation` |
| `@valdevra-cms/extensions` | Isolated hook engine (`doAction`, `applyFilters`), plugin slot/command/route descriptor registry, and Core Pro verified npm bridge | `@valdevra-cms/shared`, `@valdevra-cms/validation`, `@valdevra-cms/cache`, `@valdevra-cms/scheduler` |

### Kernel, API & Framework Runtime Layer

| Package | Responsibility | Runtime Dependencies |
|---|---|---|
| `@valdevra-cms/core` | Headless CMS microkernel (`createValdevraKernel`), capability-enforced proxy (`@valdevra-cms/core/proxy`), `DisposalRegistry` (`@valdevra-cms/core/disposal`), and `@valdevra/core` DI tokens/signals (`@valdevra-cms/core/runtime`) | Foundation + Domain `@valdevra-cms/*` packages, `@valdevra/core`, `zod` |
| `@valdevra-cms/api` | Transport-agnostic CMS API handlers (`@valdevra-cms/api/endpoints`), OpenAPI schemas, and SSR/SSG proxy contracts (`@valdevra-cms/api/proxy`) | `@valdevra-cms/core`, `@valdevra-cms/shared`, `@valdevra-cms/validation`, `@valdevra-cms/content`, `@valdevra-cms/content-types`, `@valdevra-cms/media`, `@valdevra-cms/navigation`, `@valdevra-cms/themes`, `@valdevra-cms/users`, `@valdevra-cms/config` |
| `@valdevra-cms/valdevra` | Official Valdevra.js (`@valdevra/core` + `@valdevra/server`) CMS integration runtime, declarative routes (`@valdevra-cms/valdevra/pages`), Fetch adapter (`@valdevra-cms/valdevra/fetch`), and Express mount helper (`@valdevra-cms/valdevra/express`) | `@valdevra-cms/core`, `@valdevra-cms/api`, `@valdevra-cms/shared`, `@valdevra-cms/content`, `@valdevra-cms/seo`, `@valdevra/core`, `@valdevra/server` |

## Host Application Integration

The root ValdevraCMS Studio application (`src/` + `server.ts`) consumes these packages via npm workspaces and Vite/TypeScript aliases, adding:

- React 19 Admin Studio UI (`src/components/admin/*`) and Frontend Storefront (`src/components/frontend/*`)
- Frozen `@cmsvaldevra/sdk` extension contract (`src/sdk/`) re-exporting pure domain modules from `@valdevra-cms/*` alongside React UI wrappers
- 11 built-in compliant themes (`src/themes/*`), 31 built-in catalog plugins (`src/plugins/*`), and 16 Core SDK Pro modules (`src/core-plugins/*`)
