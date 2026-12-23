# MULTI-DATABASE Master Plugin

The **MULTI-DATABASE** Master Plugin brings project-scoped enterprise database orchestration to **ValdevraCMS** and **Valdevra.js** across three cleanly separated layers:

1. **Layer A — Valdevra.js Core (`src/valdevra/database.ts`, exported via `@valdevra/core`)**
   - Zero external dependencies, zero database drivers, browser/edge/Node safe.
   - Defines `DATABASE_CONTRACT_VERSION = '1.0.0'`, `DatabaseProvider`, `DatabaseCapabilities`, `DatabaseConnectionConfig`, `DatabaseHealth`, `DatabaseMigrationRecord`, `DatabaseBackupRecord`, `ValdevraDatabaseError`, `redactSensitiveText`, `normalizeDatabaseError`, `assertWritableConnection`, `DatabaseCircuitBreaker`, and `withDatabaseRetry`.

2. **Layer B — Multi-Database Master Plugin (`src/plugins/valdevra-multi-database/`)**
   - Browser-safe orchestration plugin, provider catalog, deterministic module routing engine, data ownership registry, portability analyzer, and tabbed project admin workspace (`MultiDatabaseWorkspace`).
   - Strictly **project-scoped**: cannot be installed or activated in the global Studio context. Both the CMS kernel (`activatePlugin`) and Express backend (`/api/studio/databases*` and `/api/studio/projects/studio/databases*`) enforce `STUDIO_SCOPE_FORBIDDEN` (`HTTP 403`).

3. **Layer C — Independent Database Provider Plugins**
   - **Browser-safe plugin manifests** (`src/plugins/valdevra-db-postgres/`, `src/plugins/valdevra-db-firestore/`): contain only descriptors, capabilities, and config schemas — never Node drivers or secrets.
   - **Server-only real adapters** (`src/server/dbProviders/postgresProvider.ts`, `src/server/dbProviders/firestoreProvider.ts`):
     - **PostgreSQL (`valdevra-db-postgres`)**: uses `pg` `Pool` server-side with TLS mode selection, pool limits, statement timeouts, parameterized SQL, read-only transaction enforcement (`BEGIN READ ONLY`), schema/table/column/index inspection, transactional SQL migrations (`BEGIN`/`COMMIT`/`ROLLBACK`), and SHA-256 backup snapshots.
     - **Google Cloud Firestore (`valdevra-db-firestore`)**: lightweight Firestore REST v1 adapter supporting loopback `FIRESTORE_EMULATOR_HOST` testing and GCP REST access tokens server-side. Collection discovery, cursor pagination, and explicit document-oriented migration notes (SQL DDL and relational joins do not apply).
   - **Planned Official Providers** (visible in catalog as `planned`, never installable or faked): MySQL, MariaDB, SQLite, MongoDB, and Redis (explicitly positioned for caching, queues, and ephemeral state — **not** as a primary CMS database replacement).

## Environment Variables (Server-Only)

Connections store **secretRef** environment variable names only — plaintext passwords, tokens, and connection strings are rejected from request payloads and never returned to browsers.

Allowed `secretRef` prefixes: `VALDEVRA_`, `DATABASE_`, `POSTGRES_`, `PG`, `FIRESTORE_`, `GCP_`.

- `VALDEVRA_DB_POSTGRES_URL` — PostgreSQL connection string for server-side `pg` pool.
- `VALDEVRA_FIRESTORE_ACCESS_TOKEN` — Short-lived OAuth access token for Firestore REST v1 calls.
- `FIRESTORE_EMULATOR_HOST` — Optional loopback emulator (`127.0.0.1:8080`) when `useEmulator` is enabled.

## Project Admin Route & API Surface

- **Project Admin UI**: `/admin/projects/:projectId/databases` (accessible inside every project, including Default Project, under **Deploy & Infra → MULTI-DATABASE**).
- **Project API Base**: `/api/studio/projects/:projectId/databases`
  - `GET /overview`
  - `POST /providers/:providerId/install` | `POST /providers/:providerId/toggle` | `DELETE /providers/:providerId`
  - `POST /connections` | `PATCH /connections/:connId` | `DELETE /connections/:connId`
  - `POST /connections/:connId/test` | `POST /connections/:connId/set-primary` | `POST /connections/:connId/rotate-secret`
  - `PUT /routing` | `PUT /ownership`
  - `GET /connections/:connId/explore` | `POST /connections/:connId/query`
  - `POST /migrations/run` (supports `dryRun`, enforces per-connection lock)
  - `POST /backups` | `POST /backups/:backupId/restore` (requires `CONFIRM_RESTORE:<projectId>` for production targets)
  - `POST /portability/analyze`
  - `GET /audit`

## Operational Safety Rules

- Only tested, `healthy`, writable connections can be promoted to primary.
- Uninstalling a provider or deleting a connection never deletes external database data; uninstalling a provider with active connections is blocked.
- All health checks, query latencies, migrations, and backup hashes come from real executed operations — never fabricated metrics.
- Project database registries persist atomically to `.valdevra-data/multi-database-registry.json` (storing only non-secret metadata and `secretRef` env var names, never credentials).
- Use `createProjectCacheNamespace(projectId, env)` for project-isolated TTL caching with tag invalidation and stampede deduplication, and `ProjectOutboxLedger` for idempotent cross-database workflows with retry/dead-letter/compensation tracking (never claiming distributed ACID transactions across separate databases).

## Building a Third-Party Provider Plugin

Implement `DatabaseProvider` from `@valdevra/core` (`contractVersion: '1.0.0'`), provide accurate `DatabaseCapabilities`, keep Node drivers strictly in server-only modules, and register the provider via `extraProviders` when mounting `mountMultiDatabaseRoutes`.
