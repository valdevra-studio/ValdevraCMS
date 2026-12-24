# MULTI-DATABASE Master Plugin

The **MULTI-DATABASE** Master Plugin brings project-scoped enterprise database orchestration to **ValdevraCMS** and **Valdevra.js** across three cleanly separated layers:

1. **Layer A — Valdevra.js Core (`src/valdevra/database.ts`, exported via `@valdevra/core`)**
   - Zero external dependencies, zero database drivers, browser/edge/Node safe.
   - Defines `DATABASE_CONTRACT_VERSION = '1.0.0'`, `DatabaseProvider`, `DatabaseCapabilities`, `DatabaseConnectionConfig`, `DatabaseHealth`, `DatabaseMigrationRecord`, `DatabaseBackupRecord`, `ValdevraDatabaseError`, `redactSensitiveText`, `normalizeDatabaseError`, `assertWritableConnection`, `DatabaseCircuitBreaker`, and `withDatabaseRetry`.

2. **Layer B — Multi-Database Master Plugin (`src/plugins/valdevra-multi-database/`)**
   - Browser-safe orchestration plugin, strict 2-provider catalog, deterministic module routing engine, data ownership registry, portability analyzer, and tabbed project admin workspace (`MultiDatabaseWorkspace`).
   - Strictly **project-scoped**: cannot be installed or activated in the global Studio context. Both the CMS kernel (`activatePlugin`) and Express backend (`/api/studio/databases*` and `/api/studio/projects/studio/databases*`) enforce `STUDIO_SCOPE_FORBIDDEN` (`HTTP 403`).

3. **Layer C — Independent Database Provider Plugins (Strictly Two Official Providers)**
   - **Browser-safe plugin manifests** (`src/plugins/valdevra-db-postgres/`, `src/plugins/valdevra-db-firestore/`): contain only descriptors, capabilities, and config schemas — never Node drivers or secrets.
   - **Server-only real adapters** (`src/server/dbProviders/postgresProvider.ts`, `src/server/dbProviders/firestoreProvider.ts`):
     - **PostgreSQL (`valdevra-db-postgres`)**: uses `pg` `Pool` server-side with `application_name: 'valdevracms-multi-db'`, TLS mode selection, pool limits, statement timeouts, parameterized SQL, read-only transaction enforcement (`BEGIN READ ONLY`), schema/table/column/index/PK inspection with `pg_class.reltuples` row estimates, transactional SQL migrations (`BEGIN`/`COMMIT`/`ROLLBACK`), and SHA-256 schema/index metadata snapshots.
     - **Google Cloud Firestore (`valdevra-db-firestore`)**: Firestore REST v1 adapter supporting loopback `FIRESTORE_EMULATOR_HOST` testing and GCP OAuth access tokens server-side (`firebase-admin` is not currently installed; see `docs/MULTI_DATABASE_REPOSITORY_AUDIT.md`). Supports collection discovery, sample fields, cursor pagination, bounded idempotent JSON `backfill-field` document migrations (dry-run preview + `PATCH` with `updateMask.fieldPaths`, capped to 100 docs), honest metadata-only reporting for non-executable descriptors, and SHA-256 collection metadata snapshots.
   - No other database providers or placeholder roadmap catalog entries are shipped. Future providers can still integrate cleanly through the `DatabaseProvider` contract and `extraProviders`.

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
  - `PUT /routing` (returns non-breaking `warnings` for capability/read-only mismatches) | `GET /routing/resolve?moduleId=...&operation=read|write` | `PUT /ownership` | `PUT /settings`
  - `GET /connections/:connId/explore` | `POST /connections/:connId/query` (supports optional `cursor` for pagination)
  - `POST /migrations/run` (supports `dryRun`, enforces per-connection lock and read-only guards, returns explicit `applied: boolean`)
  - `POST /backups` (validates scope allowlist and attaches transparent scope `note`) | `POST /backups/:backupId/restore` (`preflight-only` validator returning `restored: false, preflightVerified: true, executionMode: 'preflight-only'`; blocks cross-provider restores; requires `CONFIRM_RESTORE:<projectId>` for production targets) | `DELETE /backups/:backupId` (removes metadata record only)
  - `POST /portability/analyze`
  - `GET /audit` (supports optional `?status=` and `?targetType=` filters)

## Operational Safety Rules

- Only tested, `healthy`, writable connections can be promoted to primary; active primaries cannot be switched to read-only or `read-replica` via `PATCH`.
- Updating a connection's `options` or `secretRef` (including `rotate-secret`) re-validates configuration, resets its health status to `unknown`, clears `lastTestedAt`, and resets any open circuit breaker until re-tested.
- Deleting a connection while a migration lock is active is blocked with `409 CONFLICT`; deleting an active primary logs `connection.primary_deleted` without touching external database data.
- Disabling a provider blocks `set-primary`, `restore`, `test`, `explore`, `query`, `migrations/run`, `backups`, and `routing/resolve` for its connections with `503 PROVIDER_UNAVAILABLE`, skips disconnected read replicas during fallback routing, and reports them as `disconnected` in `test-all`.
- Health checks explicitly warn when a configured `secretRef` environment variable is missing on the server.
- Circuit breakers guard `explore`, `query`, `migrations/run`, and `backups`, opening after repeated infrastructure failures (policy/validation errors do not trip the breaker) until cooldown or explicit reset.
- `PUT /routing` merges updates onto the canonical 7-module set, preserves server-enforced `requiredCapabilities`, and returns warnings if a target connection is read-only or lacks a required capability.
- `POST /migrations/run` rejects whitespace-only fields, trims stored versions/names, caps migration and backup history at 200 entries in memory and on disk, and blocks duplicate live applications of an already-applied `(connectionId, version)` with `409 CONFLICT` while flagging checksum drift (allowing `dryRun: true`).
- Backup snapshots record schema/collection metadata, SHA-256 integrity hashes, and an explicit `note` clarifying scope — never claiming full row/document dumps. `POST /backups/:backupId/restore` performs preflight validation only (`restored: false, executionMode: 'preflight-only'`).
- Provider configuration validation enforces PostgreSQL `sslMode` and `poolMax` bounds, sets a bounded local timeout (`60s`) on PostgreSQL migrations, rejects empty migration statements, blocks dangerous PostgreSQL admin/file/lock/sequence functions in read-only explorer mode, maps Firestore HTTP `429` cleanly across health checks/explore/query/migrations, and discloses collection pagination caps.
- Uninstalling a provider or deleting a connection/backup record never deletes external database data; uninstalling a provider with active connections is blocked.
- Project database registries persist atomically to `.valdevra-data/multi-database-registry.json` (storing only non-secret metadata and `secretRef` env var names, never credentials) and reject prototype-pollution JSON keys on both ingestion and hydration.

## Audit & Phased Build Plan

See [`docs/MULTI_DATABASE_REPOSITORY_AUDIT.md`](./MULTI_DATABASE_REPOSITORY_AUDIT.md) for the verified repository audit, compatibility matrix, honest implementation ledger, and living 10-phase roadmap with next steps.

## Building a Third-Party Provider Plugin

Implement `DatabaseProvider` from `@valdevra/core` (`contractVersion: '1.0.0'`), provide accurate `DatabaseCapabilities`, keep Node drivers strictly in server-only modules, and register the provider via `extraProviders` when mounting `mountMultiDatabaseRoutes`.
