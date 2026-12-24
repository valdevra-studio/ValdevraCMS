# Dashboard-First Configuration Platform — Repository Verification Audit

Date: 2026-12-24
Scope: `ValdevraCMS` (`@valdevra-cms/*`) and embedded `Valdevra.js` (`@valdevra/core` v1.1.0)

---

## 1. Existing Functionality Found
- **`@valdevra/core` (`src/valdevra/env.ts`)**: Provides `defineEnv()`, `createConfigStore()`, `diffConfig()`, `isSensitiveEnvKey()`, and `REDACTED_MARKER`. Already handles schema validation, provenance tracking, redaction, and layered config resolution inside `Valdevra.js`.
- **`@valdevra-cms/config` (`packages/cms/config/src/index.ts`)**: Version `1.0.0`, browser-safe package depending on `@valdevra-cms/shared` and `@valdevra-cms/validation`. Contains `DEFAULT_SITE_SETTINGS`, `normalizeSiteSettings()`, `validateSiteSettings()`, and `ExternalApiRegistry` (HTTPS public URL & method allowlist).
- **`src/server/runtimeEnvConfig.ts`**: Server-side registry and atomic JSON store (`.valdevra-data/studio-env-config.json`) classifying 19 backend env vars across `studio` and `project` scopes, enforcing auth/RBAC, rejecting sensitive/boot writes, and wiring effective lookups into `projectRoutes.ts`, `dnsAdapters.ts`, `aiRoutes.ts`, `firestoreProvider.ts`, and `firestoreCmsRepository.ts`.
- **`src/server/studioAuth.ts`**: Scrypt-hashed superadmin + multi-user member credentials, in-memory Bearer session tokens, monotonic `tokenVersion`, persisted `revokedUsers` tombstones, and timing equalization.
- **Dashboard UI**: `StudioEnvSettingsPanel` (`/admin/settings/environment`) and `ProjectEnvConfigPanel` (`/admin/projects/:id/settings`).

## 2. Missing Functionality Identified
1. **Declarative Plugin & Theme config contracts** inside `@valdevra-cms/config` (`configuration: { scope, variables[] }`).
2. **Environment Profiles** (`development`, `testing`, `staging`, `production`, `custom`) with activation, duplication, rename, side-by-side comparison, safe non-secret copying, and production confirmation guards.
3. **Full Variable CRUD** (create, edit, delete, enable/disable, duplicate, search, filter, sort, 15 predefined categories + custom, required/optional, defaults, validation rules, versioning).
4. **Configuration History & Rollback** with zero plaintext secrets stored in audit records.
5. **Safe JSON Import / Export** with schema validation, duplicate detection, scope enforcement, preview diff, and secret stripping on export.
6. **Unified Integration Manager** cards surfacing real server status & probe actions for the integrations actually present in the repository.
7. **Server-side AES-256-GCM encryption utility** (`src/server/configVaultCrypto.ts`) keyed exclusively from an external master key (`VALDEVRA_CONFIG_MASTER_KEY`).

## 3. Actual Environment Variable Dependency Map (A–G)
| Variable | Class | Scope | Management Boundary |
| :--- | :--- | :--- | :--- |
| `VALDEVRA_ROOT_DOMAIN` | A. Studio app config | Studio | Dashboard editable (non-secret) |
| `OLLAMA_BASE_URL` | A. Studio app config | Studio | Dashboard editable (non-secret) |
| `FIRESTORE_EMULATOR_HOST` | A. Studio app config | Studio | Dashboard editable (non-secret) |
| `VALDEVRA_CLOUDFLARE_ZONE_ID` | B. Project app config | Project | Dashboard editable (non-secret) |
| `VALDEVRA_ROUTE53_ZONE_ID` | B. Project app config | Project | Dashboard editable (non-secret) |
| `PORT` | F. Hosting/runtime boot | Studio | Read-only boot variable |
| `NODE_ENV` | F. Hosting/runtime boot | Studio | Read-only boot variable |
| `DISABLE_HMR` | G. Dev tooling | Studio | Read-only dev variable |
| `VALDEVRA_ADMIN_PASSCODE` | E. Infrastructure bootstrap | Studio | Server env only (read-only status) |
| `VALDEVRA_SESSION_SECRET` | E. Infrastructure bootstrap | Studio | Server env only (read-only status) |
| `VALDEVRA_CONFIG_MASTER_KEY` | E. Infrastructure bootstrap | Studio | Server env only (AES-256-GCM vault key) |
| `OPENAI_API_KEY` | E. Server secret credential | Studio | Server env only (read-only status) |
| `GEMINI_API_KEY` | E. Server secret credential | Studio | Server env only (read-only status) |
| `ANTHROPIC_API_KEY` | E. Server secret credential | Studio | Server env only (read-only status) |
| `VALDEVRA_CLOUDFLARE_API_TOKEN` | E. Server secret credential | Project | Server env only (read-only status) |
| `AWS_ACCESS_KEY_ID` | E. Server secret credential | Project | Server env only (read-only status) |
| `AWS_SECRET_ACCESS_KEY` | E. Server secret credential | Project | Server env only (read-only status) |
| `VALDEVRA_DIGITALOCEAN_TOKEN` | E. Server secret credential | Project | Server env only (read-only status) |
| `VALDEVRA_DB_POSTGRES_URL` | E. Infrastructure bootstrap | Project | Server env only (read-only status) |
| `VALDEVRA_FIRESTORE_ACCESS_TOKEN` | E. Server secret credential | Project | Server env only (read-only status) |

## 4. Actual Integrations Present in Repository
- **AI Providers (Studio)**: OpenAI (`OPENAI_API_KEY`), Google Gemini (`GEMINI_API_KEY`), Anthropic (`ANTHROPIC_API_KEY`), Ollama (`OLLAMA_BASE_URL`).
- **DNS Adapters (Project)**: Manual DNS (live TXT verify), Cloudflare (`VALDEVRA_CLOUDFLARE_API_TOKEN`, `VALDEVRA_CLOUDFLARE_ZONE_ID`), Route 53 detection (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `VALDEVRA_ROUTE53_ZONE_ID`), DigitalOcean detection (`VALDEVRA_DIGITALOCEAN_TOKEN`).
- **Database Providers (Project)**: PostgreSQL (`VALDEVRA_DB_POSTGRES_URL`), Firebase Firestore (`VALDEVRA_FIRESTORE_ACCESS_TOKEN` / `FIRESTORE_EMULATOR_HOST`).
- *Not currently implemented in repository*: SMTP/Resend/SendGrid email adapters, Stripe payment adapter, S3 storage adapter. No fake cards are fabricated for unimplemented providers.

## 5. Security Mechanisms & Policy Alignment
- Private API keys, bearer tokens, passwords, AWS keys, database URLs with credentials, and signing secrets remain strictly in server-side `process.env` and are **never** collected through browser input forms, echoed in HTTP responses, exported in JSON, or stored in plaintext config files.
- `src/server/configVaultCrypto.ts` provides standalone AES-256-GCM authenticated encryption with per-record random 96-bit IVs and HKDF key separation for server-side vault encryption whenever `VALDEVRA_CONFIG_MASTER_KEY` is provisioned externally.
- Every endpoint enforces authentication (`401`) before resource existence (`404`) and scope RBAC (`403`), sets `Cache-Control: no-store`, validates types/formats strictly, and requires `confirmProduction: true` before mutating the `production` profile.

## 6. Modifications Performed
- **Framework (`@valdevra/core`)**: Reused existing `createConfigStore()` / `defineEnv()` / `diffConfig()` as-is; zero breaking changes or version bumps.
- **CMS Package (`@valdevra-cms/config`)**: Added `src/environment.ts` with isomorphic schemas, profile/diff/validation/import-export helpers, and plugin/theme declarative config contracts.
- **Backend (`src/server/`)**: Added `configVaultCrypto.ts` (AES-256-GCM) and upgraded `runtimeEnvConfig.ts` to v2 store (automatic v1 migration) with full profile management, variable CRUD, versioning/rollback, validation reports, integration status aggregation, and safe import/export routes.
- **Dashboard (`src/components/admin/config/`)**: Built unified `EnvConfigWorkspace` shared by both **Valdevra Studio → Settings → Environment** and **Project → Settings → Environment & Secrets**.
