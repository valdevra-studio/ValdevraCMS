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
  - `POST /connections/:connId/test` | `POST /connections/test-all` | `POST /connections/:connId/reset-circuit` | `POST /connections/:connId/set-primary` | `POST /connections/:connId/rotate-secret`
  - `PUT /routing` | `GET /routing/resolve?moduleId=...&operation=read|write` | `PUT /ownership` | `PUT /settings`
  - `GET /connections/:connId/explore` | `POST /connections/:connId/query` (supports optional `cursor` for pagination)
  - `POST /migrations/run` (supports `dryRun`, enforces per-connection lock and read-only guards)
  - `POST /backups` (validates scope allowlist) | `POST /backups/:backupId/restore` (blocks cross-provider restores; requires `CONFIRM_RESTORE:<projectId>` for production targets) | `DELETE /backups/:backupId` (removes metadata record only)
  - `POST /portability/analyze`
  - `GET /audit` (supports optional `?status=` and `?targetType=` filters)

## Operational Safety Rules

- Only tested, `healthy`, writable connections can be promoted to primary; active primaries cannot be switched to read-only or `read-replica` via `PATCH`.
- Updating a connection's `options` or `secretRef` (including `rotate-secret`) re-validates configuration, resets its health status to `unknown`, clears `lastTestedAt`, and resets any open circuit breaker until re-tested.
- Disabling a provider blocks `set-primary`, `restore`, `test`, `explore`, `query`, `migrations/run`, `backups`, and `routing/resolve` for its connections with `503 PROVIDER_UNAVAILABLE`, skips disconnected read replicas during fallback routing, and reports them as `disconnected` in `test-all`.
- Circuit breakers guard `explore`, `query`, `migrations/run`, and `backups`, opening after repeated infrastructure failures (policy/validation errors do not trip the breaker) until cooldown or explicit reset.
- `PUT /routing` merges updates onto the canonical 7-module set and preserves server-enforced `requiredCapabilities`; `PUT /ownership` rejects `project-database` without an owner connection.
- `POST /migrations/run` rejects whitespace-only fields, trims stored versions/names, caps migration and backup history at 200 entries in memory and on disk, and blocks duplicate live applications of an already-applied `(connectionId, version)` with `409 CONFLICT` while flagging checksum drift (allowing `dryRun: true`).
- Cross-provider backup restores are blocked with `409 CONFLICT`, read-only restore targets are blocked with `403 READ_ONLY_VIOLATION`, and production restore preflights require the explicit target-scoped confirmation token.
- Provider configuration validation enforces PostgreSQL `sslMode` and `poolMax` bounds, sets a bounded local timeout (`60s`) on PostgreSQL migrations, rejects empty migration statements, blocks dangerous PostgreSQL admin/file/lock/sequence functions (`lo_import`, `lo_export`, `lo_unlink`, `pg_terminate_backend`, `pg_advisory_lock`, `nextval`, `setval`, etc.) in read-only explorer mode, maps Firestore HTTP `429` cleanly across health checks/explore/query, and discloses collection pagination caps.
- Uninstalling a provider or deleting a connection/backup record never deletes external database data; uninstalling a provider with active connections is blocked.
- All health checks, query latencies, migrations, and backup hashes come from real executed operations — never fabricated metrics. Backup snapshots record schema/collection metadata and SHA-256 integrity hashes rather than claiming full document/row dumps.
- Project database registries persist atomically to `.valdevra-data/multi-database-registry.json` (storing only non-secret metadata and `secretRef` env var names, never credentials) and reject prototype-pollution JSON keys on both ingestion and hydration.
- Use `createProjectCacheNamespace(projectId, env, { maxEntries })` for project-isolated TTL caching with tag invalidation, bounded eviction, `pruneExpired()`, and race-safe stampede deduplication (invalidating an in-flight key never resurrects stale data), and `ProjectOutboxLedger` for idempotent cross-database workflows with validated keys, full UUID record IDs, and retry/dead-letter/compensation tracking (never claiming distributed ACID transactions across separate databases).

## Building a Third-Party Provider Plugin

Implement `DatabaseProvider` from `@valdevra/core` (`contractVersion: '1.0.0'`), provide accurate `DatabaseCapabilities`, keep Node drivers strictly in server-only modules, and register the provider via `extraProviders` when mounting `mountMultiDatabaseRoutes`.
