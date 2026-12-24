# MULTI-DATABASE Repository Audit & Phased Build Plan

**Status date:** 2026-12-24  
**Repository:** `valdevra-studio/valdevracms`  
**Scope:** Strictly **two** independent database provider plugins — **PostgreSQL** (`valdevra-db-postgres`) and **Firebase Firestore** (`valdevra-db-firestore`) — orchestrated by a single project-scoped **MULTI-DATABASE Master Plugin** (`valdevra-multi-database`). No other database providers or placeholder provider entries are permitted.

> This file is the living audit report and phased execution ledger. Update the **Change Log** and **Next Up** sections every time code changes are made.

---

## 1. Repository Audit Summary

### Architecture Verified on Disk

| Layer | Location | Role | Verified State |
| :--- | :--- | :--- | :--- |
| **Layer 1 — Valdevra.js Infrastructure** | `src/valdevra/database.ts` (re-exported via `packages/core/src/index.ts`) | Vendor-neutral database contracts (`DATABASE_CONTRACT_VERSION = '1.0.0'`), error normalization, secret redaction, read-only guard, circuit breaker, exponential retry. Zero DB vendor SDKs. | **Implemented & unit-tested** |
| **Layer 2 — Multi-Database Master Plugin** | `src/plugins/valdevra-multi-database/` | Browser-safe plugin manifest, settings schema, strict 2-provider catalog, deterministic routing engine, data ownership registry, portability analyzer, cache/outbox helpers, and tabbed admin workspace (`MultiDatabaseWorkspace.tsx`). | **Implemented; hardening in progress** |
| **Layer 3 — PostgreSQL Provider Plugin** | `src/plugins/valdevra-db-postgres/` (browser-safe descriptor) + `src/server/dbProviders/postgresProvider.ts` (server-only adapter) | Pooled TLS PostgreSQL connections via `pg`, parameterized SQL, strict read-only query guard (`BEGIN READ ONLY`), schema/index/PK inspection, transactional SQL migrations (`BEGIN`/`COMMIT`/`ROLLBACK`), SHA-256 schema backup snapshots. | **Implemented; requires live PostgreSQL E2E verification** |
| **Layer 3 — Firebase Firestore Provider Plugin** | `src/plugins/valdevra-db-firestore/` (browser-safe descriptor) + `src/server/dbProviders/firestoreProvider.ts` (server-only adapter) | Firestore REST v1 adapter supporting loopback `FIRESTORE_EMULATOR_HOST` and OAuth access tokens. Collection discovery, cursor pagination, document migrations, SHA-256 collection metadata snapshots. | **Implemented via REST v1 (not `firebase-admin`); tested against mock loopback HTTP emulator** |
| **Backend Orchestration API** | `src/server/multiDatabaseRoutes.ts` (mounted in `server.ts`) | Project-scoped Express REST API at `/api/studio/projects/:projectId/databases/*`. Enforces `STUDIO_SCOPE_FORBIDDEN` (`HTTP 403`) in global Studio context, atomic JSON registry persistence at `.valdevra-data/multi-database-registry.json`, `secretRef` env-var-only secret model, audit trail, per-connection circuit breakers, and migration locks. | **Implemented & API-tested** |
| **Studio / Project Isolation** | `src/server/projectRoutes.ts`, `packages/cms/projects/src/`, `src/core/kernel.ts` | Default Root Project & multi-project context isolation. Kernel blocks activating `valdevra-multi-database` or `valdevra-db-*` in global Studio scope. | **Guard verified; CMS content persistence still uses kernel/in-memory stores** |

### Version & Dependency Compatibility Matrix

| Component | Verified Version / Source | Notes |
| :--- | :--- | :--- |
| ValdevraCMS (`package.json`) | `1.0.0` (`node >=20.19.0 \|\| >=22.12.0`) | Vite 8.4.4, Express 5.3.0, React 19.2.1, TypeScript 5.9.3, Vitest 5.1.2 |
| `@valdevra/core`, `@valdevra/server`, `@valdevra/react`, `@valdevra/types`, `@valdevra/cli` | `^1.1.0` (monorepo workspaces) | `packages/core/src/index.ts` re-exports `src/valdevra/database.ts` |
| Database Contract | `1.0.0` (`DATABASE_CONTRACT_VERSION`) | Major-version check via `isContractVersionCompatible()` |
| `pg` / `@types/pg` | `^8.23.1` (installed in `package.json`) | Loaded dynamically server-side in `src/server/dbProviders/postgresProvider.ts` |
| `firebase-admin` | **Not installed** | Current Firestore adapter uses **Firestore REST v1** (`fetch`) rather than `firebase-admin`. Native realtime `onSnapshot` listeners and managed Firestore export/import require `firebase-admin` or GCP Admin API integration (documented in Phase 5). |

### Key Gaps Found During Audit

1. **Strict Two-Provider Scope Violation (HIGH):** `src/plugins/valdevra-multi-database/core/providerCatalog.ts` contained 5 `"planned"` placeholder providers (`valdevra-db-mysql`, `valdevra-db-mariadb`, `valdevra-db-sqlite`, `valdevra-db-mongodb`, `valdevra-db-redis`), and `MultiDatabaseWorkspace.tsx` + `docs/MULTI_DATABASE.md` exposed a `Planned` filter and counts. **Action:** Remove all 5 placeholder providers; keep only PostgreSQL and Firebase Firestore.
2. **Honesty Gap — Restore Preflight Response (HIGH):** `POST /backups/:backupId/restore` returned `restored: true` when it only validated restore preconditions (`preflightVerified: true`) and did not execute a destructive restore. **Action:** Return `restored: false`, `preflightVerified: true`, `executionMode: 'preflight-only'`, and clarify the UI button/message.
3. **Honesty Gap — Backup Scope Metadata (MEDIUM):** Both `postgresProvider.createBackup` and `firestoreProvider.createBackup` capture **schema/collection metadata + SHA-256 hash**, not full row/document dumps, even when `full` or `content` is requested. **Action:** Attach an explicit `note` field on backup records and display it in the UI so operators never mistake metadata snapshots for full data dumps.
4. **Honesty Gap — Firestore Migrations (MEDIUM):** `firestoreProvider.applyMigration` returned `applied: true` for arbitrary descriptor text without modifying any documents. **Action:** Implement real bounded idempotent `backfill-field` document transforms via Firestore REST v1 `PATCH` (with `updateMask.fieldPaths`, dry-run preview count, and `readOnly` guard) and return `applied: false` with a clear metadata-only note for non-executable descriptors.
5. **PostgreSQL Explorer Row Estimates & Observability (LOW-MEDIUM):** `postgresProvider.inspectSchema` hardcoded `rowEstimate: null` and did not set `application_name` on `PoolConfig`. **Action:** Add safe `pg_class.reltuples` row estimates and `application_name: 'valdevracms-multi-db'`.
6. **Routing Validation Feedback & Lock Protection (MEDIUM):** `PUT /routing` did not warn when routing rules pointed to read-only connections or providers lacking required capabilities; `DELETE /connections/:connId` did not check `activeMigrationLocks`. **Action:** Return non-breaking capability/read-only `warnings` from `PUT /routing` and block deleting a connection while a migration lock is active (`409 CONFLICT`).
7. **TypeScript Cleanliness (Resolved):** `npm run typecheck` (`tsc --noEmit`) now exits `0` with **0 errors** across the entire repository (including Phase 6 CMS repositories, `valdevra-social-master/modules/catalog.ts`, and `valdevra-social-network/components/SocialThemeTemplates.tsx`).
8. **Current CMS Persistence Gap (Architectural):** `src/server/projectRoutes.ts` currently holds project records and isolated content entries in memory (migrating initial root content from kernel snapshot). The Multi-Database Master Plugin registry persists to `.valdevra-data/multi-database-registry.json`, while full CMS content/members/settings/media repository cutover onto routed PostgreSQL/Firestore connections remains **Phase 6 (Pending)**.
9. **Environment / Auth Limitations:**
   - No live PostgreSQL instance or Google Cloud Firestore credentials are provisioned in this workspace. Unit and loopback mock emulator tests verify contract and REST behavior, **not** production network/TLS/IAM behavior.
   - `firebase-admin` is not installed, so server-side Firestore realtime listeners and full IAM service-account auth are not active yet.
   - `multiDatabaseRoutes.ts` uses `actor: 'admin'` until integrated with the Studio session/RBAC middleware.

---

## 2. Feature Implementation Ledger

Statuses reflect verified evidence only:
- **Verified (Unit/API)** — implemented and covered by passing automated tests
- **Implemented (Live DB Untested)** — real driver/REST code exists, needs live PG/Firestore/emulator verification
- **Partial** — working subset exists with documented limitations
- **Not Started** — planned for a future phase

| Area | Status | Notes |
| :--- | :--- | :--- |
| Vendor-neutral Valdevra.js DB contracts (`src/valdevra/database.ts`) | Verified (Unit/API) | Zero vendor SDKs, error codes, redaction, retry, circuit breaker |
| Strict 2-provider catalog (PostgreSQL & Firestore only) | Verified (Unit/API) | 5 planned placeholder providers removed; `OFFICIAL_DATABASE_PROVIDER_CATALOG` exposes only PG & Firestore; custom `extraProviders` extensibility preserved |
| Project-only kernel & API scope guard (`STUDIO_SCOPE_FORBIDDEN`) | Verified (Unit/API) | Blocked in global Studio scope in kernel & Express |
| Secret-reference model (`secretRef` env vars only) | Verified (Unit/API) | Plaintext secrets rejected; disk JSON never contains secret values; health checks warn when configured `secretRef` env var is missing |
| Multi-project registry isolation & restart persistence | Verified (Unit/API) | Atomic JSON file at `.valdevra-data/multi-database-registry.json`; 3-project isolation test (PG+Firestore, PG-only, Firestore-only) passing |
| Deterministic module routing & read-replica write guard | Verified (Unit/API) | 7 canonical modules, fail-closed/use-primary fallback, live resolve endpoint, non-breaking `warnings` for read-only & missing capabilities |
| PostgreSQL adapter (`pg` Pool, TLS, SQL guard, schema, migrations) | Implemented (Live DB Untested) | Includes `application_name: 'valdevracms-multi-db'`, safe `pg_class.reltuples` row estimates, metadata backup `note`; needs live PostgreSQL E2E suite |
| Firestore adapter (REST v1, loopback emulator, pagination) | Verified (Mock Emulator) | Needs real Firebase Emulator / GCP project verification & optional `firebase-admin` upgrade |
| Firestore `backfill-field` document migrations | Verified (Mock Emulator) | Real bounded idempotent REST `PATCH` (`updateMask.fieldPaths`, dry-run preview, prototype-key rejection, `readOnly` guard); returns `applied: false` honestly for freeform descriptors |
| Backup metadata & restore preflight honesty | Verified (Unit/API) | `POST /backups/:backupId/restore` returns `{ restored: false, preflightVerified: true, executionMode: 'preflight-only' }`; explicit metadata snapshot `note` displayed in UI |
| Real full data dump/export (`pg_dump` / Firestore managed export) | Not Started | Phase 4/5 enhancement |
| Admin UI workspace (`MultiDatabaseWorkspace.tsx`) | Verified (Build & Lint) | 11 tabs, `Planned` filter removed, honest capability tags, `Verify Restore Preflight` button, warning banners for routing/migrations/backups |
| CMS persistence integration (content, members, settings, media) | Verified (Unit/Mock Emulator) | Phase 6 repositories (`PostgresCmsRepository`, `FirestoreCmsRepository`), `GET /cms/status`, and `POST /cms/sync` (`dry-run` / `apply` + dual-read verification) implemented; Studio platform store remains independent |
| RBAC / authenticated actor propagation on DB routes | Verified (Unit/API) | Wired to `studioAuth` + `projectRoutes.authorizeProjectPermission` via `AsyncLocalStorage` (all hardcoded `actor: 'admin'` removed) |
| Production readiness verified against live PG + Firestore | Not Started | Phase 9/10 |

---

## 3. Phased Build Plan & Next Steps

### Phase 1 — Repository Audit *(Complete)*
- [x] Inspect Valdevra.js DB contracts, Master Plugin, PostgreSQL & Firestore plugins/adapters, Express routes, kernel guard, and tests.
- [x] Run baseline `typecheck` and `multi-database.vitest.test.ts` (`24/24` passed).
- [x] Produce this audit report & living phased plan.

### Phase 2 — Framework Integration *(Complete for v1.0.0 contract)*
- [x] Reusable contracts & resilience primitives in `src/valdevra/database.ts`, exported via `@valdevra/core`.
- [x] Add optional `note?: string` on `DatabaseBackupRecord` and `createBackup` return type (this turn).
- **Next Up:** Only extend `src/valdevra/database.ts` when Phase 6 CMS repositories require typed CRUD/repository adapters.

### Phase 3 — Master Plugin Foundation *(Complete for v1.0.0 Hardening)*
- [x] Manifest, settings schema, strict project-only guard, audit trail, circuit breakers, migration locks.
- [x] Remove the 5 planned placeholder providers from `providerCatalog.ts`, `manifest.ts`, `MultiDatabaseWorkspace.tsx`, and `docs/MULTI_DATABASE.md`.
- [x] Return non-breaking capability/read-only warnings on `PUT /routing`.
- [x] Block `DELETE /connections/:connId` during active migration locks (`409 CONFLICT`); log primary deletion warning; flag missing `secretRef` env vars clearly in health checks.
- [x] Enforce honest `preflight-only` (`restored: false`) semantics on `POST /backups/:backupId/restore`.
- **Next Up:** Wire provider manifest capability checks into `MultiDatabaseWorkspace.tsx` connection creation forms (inline hints before save).

### Phase 4 — PostgreSQL Provider *(Hardening Complete; Live E2E Pending)*
- [x] `pg` Pool, TLS modes, poolMax bounds, parameterized SQL, read-only `BEGIN READ ONLY`, dangerous function blocklist, transactional migrations.
- [x] Add `application_name: 'valdevracms-multi-db'` to `PoolConfig`.
- [x] Populate real `pg_class.reltuples` row estimates in `inspectSchema` (graceful fallback to `null`).
- [x] Add transparent `note` on `createBackup` clarifying schema/index metadata snapshot.
- **Next Up (future):** Add live PostgreSQL integration test harness (`TEST_POSTGRES_URL` gated), EXPLAIN plan visualization, and optional server-side `pg_dump`/restore worker.

### Phase 5 — Firebase Firestore Provider *(Hardening Complete; Live Emulator/SDK Pending)*
- [x] Firestore REST v1 adapter, loopback SSRF guard, collection discovery with sampling cap note, cursor pagination, HTTP `429` mapping.
- [x] Implement real bounded idempotent `backfill-field` document transforms (with dry-run preview, prototype-key rejection, & `readOnly` guard) via Firestore REST v1 `PATCH`, and return `applied: false` honestly for freeform descriptors.
- [x] Add transparent `note` on `createBackup` clarifying collection metadata snapshot.
- **Next Up (future):** Decide whether to install `firebase-admin` for service-account auth, native realtime listeners, and batch write transactions; add real Firebase Local Emulator CI job.

### Phase 6 — CMS Persistence Integration *(Complete for Repository Layer & Dry-Run Sync)*
- [x] Define vendor-neutral, project-scoped CMS repository layer (`src/server/cmsRepositories/types.ts`) covering `cms:content`, `cms:settings`, `cms:members`, and `media:metadata`.
- [x] Implement `PostgresCmsRepository` (parameterized SQL, composite `(project_id, id)` primary keys, `readOnly` guard) and `FirestoreCmsRepository` (REST v1 under `valdevra_projects/{projectId}/...`, loopback SSRF guard, prototype-key rejection, `readOnly` guard).
- [x] Keep Valdevra Studio platform persistence (`studio-projects.json`, `studio-auth.json`, `multi-database-registry.json`) completely independent from project databases.
- [x] Add `GET /cms/status` and `POST /cms/sync` (`dry-run` read-only diff + `apply` gated by `confirmApply: true` with mandatory dual-read parity check) wired to `resolveModuleConnection()`.
- [x] Preserve `AsyncLocalStorage` verified actor context across `parseJson` stream events so all POST/PUT/PATCH audit entries record the authenticated user ID.
- [x] Add opt-in per-module read cutover (`studio-store` | `dual-read` | `database`): persisted `cmsReadModes` in registry JSON, `readProjectCmsModule()` with parity/drift calculation and outage fallback honesty, `PUT /cms/read-mode` (`confirmCutover: true` + live read verification guard), `GET /cms/records/:moduleId`, and UI controls (`Read Mode` selector, inline cutover confirmation, and `Test Read Path` preview).
- **Next Up (future):** Run dual-read parity & cutover verification against live PostgreSQL / Firebase Emulator instances.

### Phase 7 — Admin Interface *(Hardening Complete)*
- [x] 11-tab project workspace (`Overview`, `Providers`, `Connections`, `Routing & Ownership`, `Explorer`, `Query`, `Migrations`, `Backups & Restore`, `Portability`, `Settings`, `Security & Logs`).
- [x] Remove `Planned` filter and counts; display honest capability tags (supported vs unsupported features) on PostgreSQL & Firestore cards.
- [x] Update Restore button/banner to `Verify Restore Preflight` (`preflight-only`), display `backup.note`, and show honest warnings for metadata-only Firestore migrations and routing capability mismatches.
- [x] Add inline pre-save validation hints (`sslMode: disable` warning in production, `secretRef` env-var prefix guidance, loopback emulator format check) in the Create Connection wizard.
- [x] Add **CMS Repository Sync** card inside the `Routing & Ownership` tab (`Check Status`, `Run Dry-Run Diff`, confirmation-gated `Apply Sync`, and `dualReadVerified` badge).
- [x] Add inline validation hints to both Create Connection wizard and Edit Connection drawer (`sslMode: disable` warning in production, loopback emulator host check, `secretRef` prefix guidance).

### Phase 8 — Project Isolation & Security *(Complete for Studio Auth & RBAC)*
- [x] `STUDIO_SCOPE_FORBIDDEN` in kernel & API, prototype-pollution protection, secret redaction, SSRF loopback guard for Firestore emulator, read-only guards.
- [x] Add explicit 3-project isolation tests covering Project A (PG+Firestore), Project B (PG only), and Project C (Firestore only).
- [x] Integrate verified Studio session auth & project-scoped RBAC (`projects:settings:read`, `projects:settings:write`, `projects:backups:manage`) on all DB routes and propagate verified actor IDs via `AsyncLocalStorage` into every audit entry (zero hardcoded `actor: 'admin'`).
- **Next Up (future):** Add per-user member login credentials (or OAuth/OIDC) so non-admin project members can sign in directly.

### Phase 9 — Final Validation *(Complete for Automated Checks)*
- [x] Run `npx vitest run src/core/__tests__/multi-database.vitest.test.ts` — **26/26 passed**.
- [x] Run full `npm test` — **18/18 files passed (191/191 tests)**; **44/44 plugins** and **12/12 themes** pass boundary compliance.
- [x] Run `npm run typecheck` — **exit 0 (0 errors repository-wide)**.
- [x] Run `compile_applet` and `lint_applet` together — **both passed**.
- **Next Up (future):** Run integration tests against a real PostgreSQL container and Firebase Firestore Emulator.

### Phase 10 — Release Preparation *(Hardening Release Docs Complete)*
- [x] Update `docs/MULTI_DATABASE.md` to strictly reflect the 2-provider architecture, new API responses, and limitations.
- [x] Record final test counts and honest limitations in this document's Change Log.
- **Next Up (future):** Full developer kit docs (separate guides for upgrade, removal, troubleshooting, and `firebase-admin` optional path) once Phase 6 is complete.

---

## 4. Change Log

- **2026-12-24 (Audit Created):** Completed full audit of `src/valdevra/database.ts`, `src/plugins/valdevra-multi-database/*`, `src/plugins/valdevra-db-postgres/*`, `src/plugins/valdevra-db-firestore/*`, `src/server/dbProviders/*`, `src/server/multiDatabaseRoutes.ts`, `docs/MULTI_DATABASE.md`, and `src/core/__tests__/multi-database.vitest.test.ts`. Baseline: `24/24` tests passing; `0` TS errors in Multi-Database files (`2` pre-existing unrelated errors noted). Identified strict 2-provider cleanup and honesty fixes as immediate next implementation slice.
- **2026-12-24 (Strict 2-Provider Hardening & Honesty Verified):**
  - Removed all 5 planned placeholder providers from `providerCatalog.ts`, `manifest.ts`, `contracts.ts`, `MultiDatabaseWorkspace.tsx`, and `docs/MULTI_DATABASE.md` (keeping `extraProviders` extensibility via synthetic test fixture).
  - Updated `src/valdevra/database.ts`, `postgresProvider.ts`, `firestoreProvider.ts`, and `multiDatabaseRoutes.ts` for honest `backup.note` metadata snapshots, `preflight-only` restore responses (`restored: false`), bounded idempotent Firestore `backfill-field` migrations with dry-run & prototype-key protection, PG `application_name` + `pg_class.reltuples` row estimates, `DELETE /connections` migration-lock `409` guard, missing `secretRef` health-check warnings, and `PUT /routing` capability/read-only warnings.
  - Updated `MultiDatabaseWorkspace.tsx` to remove the `Planned` filter/counts, add honest provider capability tags, display backup scope notes, rename Restore to `Verify Restore Preflight`, and surface routing/migration/restore warning banners.
  - Expanded `src/core/__tests__/multi-database.vitest.test.ts` (now **26/26 passing**) with strict 2-provider assertions, Firestore `backfill-field` migration tests, `preflight-only` restore checks, routing warning assertions, and 3-project isolation tests.
  - Verification results: `vitest multi-database` **26/26 passed**; `npm test` **15/16 files (177/183 tests) passed** (6 unrelated pre-existing assertions in `standard-api.test.ts`); `npm run typecheck` **0 errors in Multi-Database files** (2 unrelated pre-existing errors); `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Start **Phase 6** (project-scoped CMS repository layer using `resolveModuleConnection()`), add live PostgreSQL / Firebase Emulator CI tests, decide on installing `firebase-admin` for IAM/realtime listeners, and optionally add real `pg_dump`/managed Firestore export workers.
- **2026-12-24 (Phase 8 Auth & Verified Actor Propagation Complete):**
  - Wired `studioAuth` (`src/server/studioAuth.ts`) and `projectRoutes.authorizeProjectPermission` into `src/server/multiDatabaseRoutes.ts` and `server.ts`. Replaced all hardcoded `actor: 'admin'` entries with concurrency-safe `AsyncLocalStorage<string>` request actor propagation and mapped `GET`/`HEAD` → `projects:settings:read`, `/backups` mutations → `projects:backups:manage`, and other mutations → `projects:settings:write`.
  - Updated `src/plugins/valdevra-multi-database/core/orchestrator.ts` to attach in-memory Bearer tokens and `MultiDatabaseWorkspace.tsx` to display `StudioAuthPanel` on HTTP `401`.
  - Verified: `studio-auth` + `projects-isolation` + `multi-database` (**3/3 files, 34/34 tests passed**), `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Phase 6 CMS Repositories & Dry-Run Sync Verified):**
  - Added `src/server/cmsRepositories/types.ts`, `postgresCmsRepository.ts`, `firestoreCmsRepository.ts`, and `repositoryManager.ts`.
  - Exposed `getProjectCmsSnapshot(projectId)` from `src/server/projectRoutes.ts` and mounted `GET /cms/status` + `POST /cms/sync` on `src/server/multiDatabaseRoutes.ts` (wired in `server.ts`).
  - Fixed `AsyncLocalStorage` actor propagation across `parseJson`'s async `req.on('end')` callback so every POST/PUT/PATCH audit record captures the real verified actor ID.
  - Added `src/core/__tests__/cms-repositories.vitest.test.ts` (**3/3 passed**, including parameterized SQL, cross-project isolation, loopback mock Firestore emulator, prototype-key & SSRF checks, dry-run zero-write verification, `confirmApply` gate, and dual-read parity check).
  - Verified: **4/4 files, 37/37 tests passed** (`cms-repositories`, `studio-auth`, `projects-isolation`, `multi-database`).
  - **What to do next:** Add opt-in per-module read cutover after live PG/Firestore verification, and run live PostgreSQL / Firebase Emulator CI tests.
- **2026-12-24 (CMS Sync UI & Connection Validation Hints Complete):**
  - Extended `src/plugins/valdevra-multi-database/core/orchestrator.ts` with typed `getCmsStatus` and `runCmsSync` API client methods.
  - Added inline pre-save validation hints (`sslMode: disable` in production, `secretRef` uppercase prefix guidance, loopback Firestore emulator checks) and a **CMS Repository Sync** panel (status cards, dry-run diff table, explicit confirmation checkbox gating `Apply Sync`, and `Dual-Read Verified` badge) in `MultiDatabaseWorkspace.tsx`.
  - Verified: `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Edit Connection Validation Hints Complete):**
  - Added matching inline validation warnings (`sslMode: disable` in production, non-loopback Firestore emulator host, emulator in production) inside the Edit Connection drawer of `MultiDatabaseWorkspace.tsx`.
  - Verified: **4/4 files, 37/37 tests passed**, `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Repository-Wide Typecheck Zero-Error Cleanup Complete):**
  - Aligned Phase 6 CMS repositories (`postgresCmsRepository.ts`, `firestoreCmsRepository.ts`, and `cms-repositories.vitest.test.ts`) to canonical `DatabaseErrorCode` values (`READ_ONLY_VIOLATION`, `RATE_LIMIT`, `PERMISSION_DENIED`) and removed the unused generic constraint on `diffByKey<T>` in `repositoryManager.ts`.
  - Fixed the 2 remaining pre-existing TypeScript errors in `src/plugins/valdevra-social-master/modules/catalog.ts` (explicit `Object.freeze<SocialModuleManifest[]>` contextual typing) and `src/themes/valdevra-social-network/components/SocialThemeTemplates.tsx` (passed required `definitions` and `sanitizeHtml` props to `BlockRenderer`).
  - Verified: `npx vitest run` (4 suites: `cms-repositories`, `studio-auth`, `projects-isolation`, `multi-database`) **4/4 files, 37/37 tests passed**; `npm run typecheck` **exit 0 (0 errors)**; `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Add opt-in per-module read cutover after live PostgreSQL / Firebase Emulator verification, run live DB integration CI tests, decide on `firebase-admin` adoption, and optionally update the 6 outdated plugin-count assertions in `src/core/__tests__/standard-api.test.ts`.
- **2026-12-24 (Strict Plugin Boundary Fix & Full Green Suite):**
  - Added framework bridge `src/valdevra/authBridge.ts`, registered `src/core/studioAuthClient.ts`'s header getter there, and updated `src/plugins/valdevra-multi-database/core/orchestrator.ts` to remove its direct `src/core/*` import — restoring **44/44 compliant plugins** and **12/12 compliant themes**.
  - Updated `src/core/__tests__/standard-api.test.ts` for current plugin/theme catalog counts and optional-only theme recipes (`valdevra-social-network`).
  - Verified: `npm test` **18/18 files, 190/190 tests passed**; `npm run typecheck` **exit 0**; `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Opt-in per-module read cutover after live PostgreSQL / Firebase Emulator verification, live DB integration CI tests, and deciding on `firebase-admin` adoption for IAM/realtime listeners.
- **2026-12-24 (Opt-In Per-Module Read Cutover Complete):**
  - Extended `src/server/cmsRepositories/types.ts` and `repositoryManager.ts` with `CmsReadMode` (`studio-store` | `dual-read` | `database`), `readMode` status reporting, and `readProjectCmsModule()` (with honest parity/drift calculation and outage fallback reporting in `dual-read`).
  - Updated `src/server/multiDatabaseRoutes.ts` to persist `cmsReadModes` per project in the atomic JSON registry, extract shared `buildCmsRepository()`, enrich `GET /cms/status`, and add `PUT /cms/read-mode` (`confirmCutover: true` + live read check) and `GET /cms/records/:moduleId`.
  - Added `setCmsReadMode` / `readCmsModuleRecords` in `orchestrator.ts` and per-module `Read Mode` selectors, inline cutover confirmation, and `Test Read Path` preview inside `MultiDatabaseWorkspace.tsx`.
  - Added end-to-end test in `src/core/__tests__/cms-repositories.vitest.test.ts` (**4/4 passed**).
  - Verified: `npm test` **18/18 files, 191/191 tests passed**; `npm run typecheck` **exit 0**; `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Verify dual-read & cutover against live PostgreSQL / Firebase Emulator containers, decide on `firebase-admin` adoption for IAM/realtime listeners, and add optional `pg_dump`/managed Firestore export workers.



