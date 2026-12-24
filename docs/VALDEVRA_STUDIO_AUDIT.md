# Valdevra Studio & Projects — Architecture Audit & Phased Build Plan

**Status date:** 2026-12-24  
**Repository:** `valdevra-studio/valdevracms`  
**Scope:** Transform ValdevraCMS into a professional Multi-Project Web Application Development Studio by **preserving and extending** the existing Valdevra.js framework, microkernel, theme system, plugin system, and Multi-Database plugin (strictly PostgreSQL & Firebase Firestore).

> This document is the living audit report and phased plan for Valdevra Studio & Projects. Update the **Change Log**, **Implementation Inventory**, and **What to Do Next** whenever changes are made.

---

## 1. Existing Architecture Audit (Actual Source Code)

| System | Existing Source Location | Current Status | Key Findings |
| :--- | :--- | :--- | :--- |
| **Projects Core Contracts** | `packages/cms/projects/src/types.ts` | Already implemented | Strong types for projects, roles, permissions, domains, DNS, environments, deployments, backups, audit events, and blueprints. |
| **Project Registry & Guards** | `packages/cms/projects/src/registry.ts` | Already implemented | Idempotent `ensureDefaultRootProject`, protected Root Project reassignment, delete/archive guards, `hasProjectPermission` helper. |
| **Domain & Path Routing** | `packages/cms/projects/src/routing.ts` | Already implemented | Priority resolver (`/admin` → `/api` → custom/subdomain → path → root → 404), reserved slug validation, cache & storage path scoping helpers. |
| **Application Blueprints** | `packages/cms/projects/src/blueprints.ts` | Already implemented | 7 extensible blueprints (`editorial-review`, `corporate-website`, `ecommerce-store`, `saas-application`, `blog-minimal`, `community-portal`, `custom-application`). |
| **Kernel Project Isolation** | `src/core/kernel.ts` (lines 7381–8040) | Partially implemented | Isolated `projectData` buckets and context switching work, **but** several operations fabricated success (`verifyProjectDomain`, `addProjectDnsRecord`, `triggerProjectDeployment`, `createProjectApiKey` using `Math.random()`), and `addProjectDomain` lacked cross-project conflict checking. |
| **Studio Backend API** | `src/server/projectRoutes.ts` | Partially implemented | Routes mounted at `/api/studio/*`, **but** state was in-memory only (lost on restart), lacked server-side RBAC enforcement, and lacked DNS TXT lookup, member, API key, and health endpoints. |
| **Database Layer** | `src/valdevra/database.ts`, `src/server/multiDatabaseRoutes.ts`, `src/server/dbProviders/*` | Implemented (hardened) | Strictly 2 providers (PostgreSQL & Firestore), `STUDIO_SCOPE_FORBIDDEN` guard, `secretRef` env-var model, atomic JSON registry. See `docs/MULTI_DATABASE_REPOSITORY_AUDIT.md`. |
| **Admin Navigation & Routes** | `src/core/routes.ts`, `src/components/admin/AdminShell.tsx`, `AdminRouter.tsx` | Already implemented | First-class Projects & Domains navigation, project-scoped URLs (`/admin/projects/:id/*`), header `ProjectSwitcher`. |
| **Studio UI Views** | `src/components/admin/projects/*.tsx` | Partially implemented | Clean views exist, **but**: `CreateProjectWizard` defaulted to nonexistent blueprint `'marketing-website'` and truncated plugins to 12; `ProjectsStudioView` `mode="domains"` rendered project cards instead of a Central Domain Registry; `ProjectOperationsView` surfaced fabricated DNS/SSL/deployment statuses and lacked restore confirmation, env var editing, and role permission visibility. |
| **Authentication & Sessions** | `src/core/kernel.ts` / `src/server/valdevraServer.ts` | Partially implemented | Client kernel has user roles/permissions; server-side authenticated session middleware for `/api/studio/*` still requires full production identity provider hookup. |
| **DNS & Hosting Providers** | `DNS_ADAPTER_REGISTRY`, `HOSTING_ADAPTER_REGISTRY` | Requires external infrastructure | Registry descriptors exist for Cloudflare, Route 53, DigitalOcean, VPS, Container, Edge, and local Valdevra Runtime. Live external provider credentials/APIs are not configured; real `node:dns/promises` TXT verification is supported for DNS ownership checks. |
| **Deployment Pipeline** | `kernel.ts`, `ProjectOperationsView.tsx` | Partially implemented | Local runtime manifest validation is real; remote container/VPS/edge builds and live TLS provisioning require external infrastructure and must be reported honestly as `pending-external`. |
| **CMS Persistence Cutover** | `projectRoutes.ts` vs `multiDatabaseRoutes.ts` | Missing | Project Studio metadata & content currently persist to JSON (after this turn) rather than routed per-project PostgreSQL/Firestore repositories (Phase 6 of Multi-Database plan). |
| **Automated Tests** | `packages/cms/projects/src/projects.test.ts`, `src/core/__tests__/projects-isolation.vitest.test.ts` | Partially implemented | Basic kernel & API isolation tests exist; missing persistence-restart, server RBAC, domain conflict, real DNS honesty, API key hashing, and honest deployment tests. |
| **Documentation** | `docs/` | Partially implemented | Multi-Database & Framework docs exist; no central Studio audit/roadmap file existed until now. |

---

## 2. Critical Bugs & Honesty Gaps Found

1. **Nonexistent Default Blueprint (`CreateProjectWizard.tsx`):** Defaulted to `'marketing-website'`, which does not exist in `BUILTIN_APPLICATION_BLUEPRINTS` (real ID: `'corporate-website'`).
2. **Truncated Plugin Picker (`CreateProjectWizard.tsx`):** Hard-sliced `plugins.slice(0, 12)` with no search bar, no required blueprint plugin locking, and no capability/permission metadata.
3. **Global Domain Takeover Gap (`kernel.ts:addProjectDomain`):** Did not check whether a custom domain or subdomain was already assigned to another project before adding it.
4. **Fabricated DNS Verification (`kernel.ts:verifyProjectDomain`):** Blindly marked `verified: true` and `sslStatus: 'active'` without performing a real DNS lookup or reporting failure.
5. **Fabricated DNS Propagation (`kernel.ts:addProjectDnsRecord`):** Saved new records immediately as `status: 'propagated'` instead of `'unverified'`.
6. **Fabricated Deployment Success & Duration (`kernel.ts:createProject` / `triggerProjectDeployment`):** Reported `status: 'succeeded'` with random `durationMs` (`980 + Math.random() * 640`) even for unconfigured external hosting targets (`vps`, `container`, `edge`).
7. **Weak API Key Entropy (`kernel.ts:createProjectApiKey`):** Used `Math.random()` instead of Web Crypto (`crypto.getRandomValues`).
8. **In-Memory-Only Server Store (`src/server/projectRoutes.ts`):** All Studio projects, content, metadata, and audit logs were lost on server restart.
9. **Missing Server-Side Project RBAC (`src/server/projectRoutes.ts`):** Did not enforce `projectMembers` role permissions on project mutation/read/delete routes.
10. **Domains View Gap (`ProjectsStudioView.tsx`):** `mode === 'domains'` duplicated project cards instead of displaying a **Central Domain Registry** across all projects.
11. **Operations UI Honesty & Usability (`ProjectOperationsView.tsx`):** No backup restore confirmation dialog, hardcoded green `health` text, no permission breakdown in `Users`, no public env-var editor in `Environments`, and no honest warnings for unconfigured external DNS/hosting adapters.

---

## 3. 12-Phase Build Plan & Current Progress

### Phase 1 — Repository & Architecture Audit *(Complete)*
- [x] Inspect `packages/cms/projects/src/*`, `src/server/projectRoutes.ts`, `src/core/kernel.ts` (lines 7375–8113), `src/core/routes.ts`, `server.ts`, and `src/components/admin/projects/*`.
- [x] Catalog actual bugs, security gaps, and fabricated statuses.
- [x] Create this living audit document (`docs/VALDEVRA_STUDIO_AUDIT.md`).

### Phase 2 — Project Core & Persistence *(Complete — JSON persistence active)*
- [x] Project registry, blueprints, routing precedence, root protection, lifecycle helpers.
- [x] Add atomic JSON disk persistence (`.valdevra-data/studio-projects.json`) in `src/server/projectRoutes.ts` so projects, content, members, DNS records, hashed API keys, and audit logs survive server restarts.
- [x] Add `updateProjectEnvVar` on kernel for safe non-secret public env vars.
- [x] Implement project-scoped CMS repository layer (`PostgresCmsRepository`, `FirestoreCmsRepository`), `GET /cms/status`, and `POST /cms/sync` (`dry-run` / `apply` + dual-read verification) keeping Studio platform persistence independent from project databases.
- [x] Surface `GET /cms/status` and `POST /cms/sync` inside `MultiDatabaseWorkspace.tsx` (`Routing & Ownership` tab) with dry-run table, confirmation-gated apply, and inline connection form validation hints.
- [x] Implement opt-in per-module read cutover (`studio-store` | `dual-read` | `database`) with `PUT /cms/read-mode` (`confirmCutover: true` + live read verification), `GET /cms/records/:moduleId`, parity/drift preview UI, and outage fallback reporting.
- **Next Up (future):** Verify dual-read & cutover against live PostgreSQL / Firebase Emulator instances.

### Phase 3 — Permissions & Security *(Complete for this slice)*
- [x] Role-permission matrix (`owner`, `admin`, `developer`, `editor`, `contributor`, `viewer`).
- [x] Enforce server-side `projectMembers` RBAC checks on `/api/studio/projects/:id/*` (denying unauthorized cross-project access with HTTP `403`).
- [x] Upgrade API key generation to Web Crypto / Node `crypto.randomBytes`, store SHA-256 digests only on server, never persist plaintext keys.
- [x] Enforce global domain uniqueness in `kernel.addProjectDomain` to prevent domain takeover.
- [x] Implement verified server-side session authentication (`src/server/studioAuth.ts`): salted `scrypt` password hashing, one-time first-run setup claim, `VALDEVRA_ADMIN_PASSCODE` env override, HMAC-SHA256 `Authorization: Bearer` tokens with server revocation on logout, brute-force rate limiting, and in-memory browser client (`src/core/studioAuthClient.ts` + `StudioAuthPanel.tsx`). Spoofed `x-valdevra-actor`/`x-valdevra-role` headers are ignored/rejected with HTTP `401` on the live server.
- **Next Up (future):** Add multi-user credential management (or OAuth/OIDC identity provider) so individual project members can sign in directly with per-user credentials.

### Phase 4 — Studio Administration *(Complete for this slice)*
- [x] First-class Projects & Domains navigation, `ProjectSwitcher`, `StudioDashboardView`, `ProjectsStudioView`, `ProjectOverviewView`.
- [x] Upgrade `ProjectsStudioView` `mode="domains"` into a genuine **Central Domain Registry** table across all projects.
- [x] Add Favorites filter, isolation badges, and full row actions (`Preview`, `Archive`, `Delete`) in list/compact views.
- [x] Add missing quick-module links (`DNS Records`, `Environments`, `API Keys`, `Monitoring`) and dynamic backup counts in `ProjectOverviewView`.
- [x] Show hierarchy clarity (`Studio → <slug>` / `Platform Studio`) and Favorites filter in `ProjectSwitcher`.

### Phase 5 — Independent Themes & Plugins *(Complete for this slice)*
- [x] Independent per-project active theme, enabled/installed plugin lists, and plugin settings buckets in kernel.
- [x] Fix `CreateProjectWizard` default blueprint (`'corporate-website'`), remove `slice(0, 12)` truncation, add plugin search, auto-lock required blueprint plugins, and display version + capability/permission counts.
- [x] Add interactive permission-consent dialog inside `PluginsManagerView.tsx` before activating plugins declaring elevated permissions (`auth:read`, `content:read`, `storage:write`, `routes:admin`, `routes:public`, `services:register`, `hooks:write`).

### Phase 6 — Domains & DNS *(Complete for this slice)*
- [x] Subdomain, path-based, custom domain, and protected root-domain strategies + routing precedence resolver.
- [x] Implement real `POST /api/studio/projects/:id/domains/:domainId/verify` using `node:dns/promises` `resolveTxt` (honest failure when records are missing/mismatched; never fabricate `sslStatus: 'active'`).
- [x] Default new DNS records to `'unverified'` and show honest manual DNS instructions + recommended TXT records in UI.
- **Next Up (future):** Implement real optional Cloudflare / Route 53 / DigitalOcean API adapters behind encrypted server-side credentials.

### Phase 7 — Hosting & Environments *(Complete for this slice)*
- [x] 3 isolated environments (`development`, `staging`, `production`) with secret-key-names-only display.
- [x] Add public environment variable editor rejecting secret-like key names (`SECRET`, `PASSWORD`, `TOKEN`, `PRIVATE`, `CREDENTIAL`, `API_KEY`, `SIGNING_KEY`).
- [x] Add honest adapter status labels (`Local Runtime` / `Manual` vs `External — Unconfigured`).
- **Next Up (future):** Wire real container/VPS/edge deployment adapters when target infrastructure is provisioned.

### Phase 8 — Application Capabilities *(Partial — Existing)*
- [x] Extensible `ApplicationBlueprintRegistry` (7 built-in blueprints) and project-scoped Content, Media, Menus, Themes, Plugins, Databases.
- [x] Allow saving an existing project configuration as a custom reusable blueprint template (`kernel.saveProjectAsBlueprint`, `customBlueprints` persistence, `ProjectOverviewView` **Save as Blueprint** button, live `CreateProjectWizard` refresh).
- [x] Surface **Plugin-Registered Sections** inside `ProjectOverviewView.tsx` (sourced from `snapshot.adminMenuItems` filtered to active project plugins & user permissions) and fix honest deployment badge colors (`succeeded`, `pending-external`, `failed`).
- **Next Up (future):** Add sidebar sub-group links for plugin-registered sections inside `AdminShell.tsx`.

### Phase 9 — Deployment & Releases *(Complete — Honesty Fix Verified)*
- [x] Remove fabricated `Math.random()` deployment duration and fake external success.
- [x] Track real elapsed validation duration, real theme/plugin readiness checks (honestly fails preflight if active theme is not registered in runtime), and mark external hosting targets honestly as `executionMode: 'external-unconfigured'` / `status: 'pending-external'`.
- **Next Up (future):** Implement real build/release artifact pipeline and target health-check probes once CI/hosting targets are configured.

### Phase 10 — Backups & Monitoring *(Complete — Honesty Fix Verified)*
- [x] Isolated project backup snapshots & restore in kernel; Multi-Database schema metadata snapshots & preflight checks.
- [x] Add inline confirmation (`Cancel` / `Confirm Restore`) before restoring a project backup in UI.
- [x] Add `GET /api/studio/projects/:id/health` server endpoint and honest Monitoring panel (actual health color, real local counts, `Domains Verified` ratio, explicit `External Probes: Not Configured` indicator).
- **Next Up (future):** Add scheduled retention policies, offsite encrypted backup storage, and real uptime/error telemetry alerts.

### Phase 11 — Security & Quality Assurance *(Complete — Verified)*
- [x] Expand `src/core/__tests__/projects-isolation.vitest.test.ts` (persistence restart, server RBAC `403`, hashed API keys, domain conflict, honest DNS TXT check, missing-theme failure, honest `pending-external` VPS deployment, env-var guardrail, `/health` `externalProbes`).
- [x] Verify tests, typecheck, build, and lint:
  - `npm test`: **18/18 files, 191/191 tests passed** (all 44/44 plugins and 12/12 themes compliant).
  - `npx tsx --test packages/cms/projects/src/projects.test.ts`: **5/5 passed**.
  - `compile_applet`: **succeeded**.
  - `lint_applet` (`eslint .`): **succeeded** (0 errors).
  - `npm run typecheck`: **exit 0 (0 errors repository-wide)**.

### Phase 12 — Documentation & Production Readiness *(Complete for this slice)*
- [x] Update Change Log, verified test counts, and remaining limitations in this document.
- **Next Up (future):** Full operational runbooks (session/JWT auth hookup, DNS provider credentials, hosting runner setup, PG/Firestore repository cutover).

---

## 4. What to Do Next (Prioritized Backlog)

1. **Live Database Verification (High):** Verify dual-read parity & cutover (`studio-store` → `dual-read` → `database`) against live PostgreSQL and Firebase Firestore Emulator instances.
2. **Multi-User Identity Provider (Medium):** Extend `src/server/studioAuth.ts` with per-user sign-in credentials (or OAuth/OIDC) so non-admin project members can authenticate directly alongside the Studio admin account.
3. **Optional External DNS & Hosting Adapters (Medium):** Add real server-side Cloudflare, Route 53, DigitalOcean, VPS, Container, and Edge adapters behind encrypted credentials + live TLS provisioning checks.
4. **Sidebar Plugin Navigation (Medium):** Also mirror plugin-registered project sections inside `AdminShell.tsx` left navigation alongside the overview panel.
5. **Offsite Backups & Live Monitoring Probes (Medium):** Add scheduled backup retention, offsite encrypted storage, and real uptime/TLS/error-rate probes with alerting.
6. **Resolved:** Outdated test assertions in `src/core/__tests__/standard-api.test.ts` and the `valdevra-multi-database` core-import boundary violation are now fixed (`18/18 files, 190/190 tests` green).

---

## 5. Change Log

- **2026-12-24 (Audit Created):** Audited actual Valdevra Studio & Projects source code across `packages/cms/projects/src/*`, `src/core/kernel.ts`, `src/core/routes.ts`, `src/server/projectRoutes.ts`, `server.ts`, and `src/components/admin/projects/*`. Identified 11 concrete bugs/honesty gaps.
- **2026-12-24 (Studio Hardening & Honesty Slice Verified):**
  - Fixed `packages/cms/projects/src/types.ts` (`lastCheckedAt`, `verificationError`, `'pending-external'`, `executionMode`).
  - Rewrote `src/server/projectRoutes.ts` with atomic JSON persistence (`.valdevra-data/studio-projects.json`), server-side RBAC (`403`), real `node:dns/promises` `resolveTxt` verification, member routes, SHA-256 hashed API key routes, `/health` with honest `externalProbes`, and `?projectId=` audit filtering.
  - Hardened `src/core/kernel.ts` (`createProject`, `addProjectDomain` global conflict check, honest `verifyProjectDomain`, `'unverified'` default DNS records, Web Crypto API keys, `updateProjectEnvVar` secret-name guardrail, honest `triggerProjectDeployment` with real elapsed time and theme/plugin registry checks).
  - Improved Studio UI across `CreateProjectWizard.tsx` (`'corporate-website'` default, full searchable plugin picker with locked required plugins), `ProjectsStudioView.tsx` (Central Domain Registry + Favorites + row actions), `ProjectOverviewView.tsx` (missing quick links), `ProjectSwitcher.tsx` (hierarchy + Favorites), `StudioDashboardView.tsx` (honest footer), and `ProjectOperationsView.tsx` (DNS TXT instructions, unconfigured provider warnings, deployment step details, public env-var editor, inline backup restore confirmation, honest monitoring health, role permission counts).
  - Fixed test blueprint ID in `packages/cms/projects/src/projects.test.ts` (`5/5` passed) and expanded `src/core/__tests__/projects-isolation.vitest.test.ts` (including both honest unregistered-theme failure and registered-theme `pending-external` VPS deployment).
  - Verified: `npx vitest run src/core/__tests__/projects-isolation.vitest.test.ts src/core/__tests__/multi-database.vitest.test.ts` (**32/32 passed**), `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Server Session Auth & Verified Actor Propagation Complete):**
  - Added `src/server/studioAuth.ts` (`scrypt` salted password hashing, one-time first-run claim stored at `.valdevra-data/studio-auth.json`, `VALDEVRA_ADMIN_PASSCODE` env override placeholder in `.env.example`, HMAC-SHA256 `Authorization: Bearer` tokens with ephemeral fallback signing key, logout revocation, per-IP rate limiting).
  - Wired `studioAuth` into `server.ts`, `src/server/projectRoutes.ts` (strictly rejects unauthenticated/spoofed headers with HTTP `401` and exports `authorizeProjectPermission`), and `src/server/multiDatabaseRoutes.ts` (`AsyncLocalStorage` request actor propagation replacing all hardcoded `actor: 'admin'` entries + project-scoped RBAC checks).
  - Added browser-safe in-memory token client `src/core/studioAuthClient.ts` (never touches `localStorage`/`sessionStorage`), attached Bearer headers in `orchestrator.ts` and `kernel.ts`, and added `src/components/admin/StudioAuthPanel.tsx` in `ProjectsStudioView.tsx` and `MultiDatabaseWorkspace.tsx` (auto-shown on `401`).
  - Added `src/core/__tests__/studio-auth.vitest.test.ts` (**2/2 passed**).
  - Verified: `npx vitest run src/core/__tests__/studio-auth.vitest.test.ts src/core/__tests__/projects-isolation.vitest.test.ts src/core/__tests__/multi-database.vitest.test.ts` (**3/3 files, 34/34 tests passed**), `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Phase 6 CMS Repository Layer & Dry-Run Sync Verified):**
  - Created `src/server/cmsRepositories/` (`types.ts`, `postgresCmsRepository.ts`, `firestoreCmsRepository.ts`, `repositoryManager.ts`) covering `cms:content`, `cms:settings`, `cms:members`, and `media:metadata` with parameterized SQL, composite `(project_id, id)` keys, Firestore REST v1 subcollection isolation, loopback SSRF & prototype-key protection, and `readOnly` write guards.
  - Added `GET /cms/status` and `POST /cms/sync` (`dry-run` / `apply` with `confirmApply: true` and dual-read verification) wired to `projectRoutes.getProjectCmsSnapshot`, and fixed `AsyncLocalStorage` actor preservation across `parseJson`.
  - Verified: **4/4 files, 37/37 tests passed** (`cms-repositories`, `studio-auth`, `projects-isolation`, `multi-database`), `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (CMS Sync UI & Connection Validation Hints Complete):**
  - Added typed `getCmsStatus` / `runCmsSync` in `orchestrator.ts`, inline pre-save PostgreSQL/Firestore connection hints, and the Phase 6 **CMS Repository Sync** UI card in `MultiDatabaseWorkspace.tsx` (`Routing & Ownership` tab).
  - Verified: `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Custom Blueprint Saving & Edit Connection Hints Complete):**
  - Added `customBlueprints?: ValdevraApplicationBlueprint[]` to `ValdevraPersistedState` (`src/sdk/types.ts`) and `KernelSnapshot` / `getSnapshot()` (`src/core/kernel.ts`), hydrated into `defaultBlueprintRegistry` on boot, with `project-blueprint-saved` audit action in `packages/cms/projects/src/types.ts`.
  - Added `kernel.saveProjectAsBlueprint(projectId, input)` (duplicate-safe slug numbering, theme/plugins/isolation/pages snapshot) and inline **Save as Blueprint** form inside `ProjectOverviewView.tsx`, with live refresh in `CreateProjectWizard.tsx`.
  - Added inline validation hints inside the Edit Connection drawer of `MultiDatabaseWorkspace.tsx`.
  - Verified: **4/4 files, 37/37 tests passed** (`projects-isolation`, `cms-repositories`, `studio-auth`, `multi-database`), `compile_applet` (**succeeded**), `lint_applet` (**succeeded**).
- **2026-12-24 (Repository-Wide Typecheck Zero-Error Cleanup Complete):**
  - Aligned Phase 6 CMS repositories (`postgresCmsRepository.ts`, `firestoreCmsRepository.ts`, and `cms-repositories.vitest.test.ts`) to canonical `DatabaseErrorCode` values (`READ_ONLY_VIOLATION`, `RATE_LIMIT`, `PERMISSION_DENIED`) and removed the unused generic constraint on `diffByKey<T>` in `repositoryManager.ts`.
  - Fixed the 2 remaining pre-existing TypeScript errors in `src/plugins/valdevra-social-master/modules/catalog.ts` (`Object.freeze<SocialModuleManifest[]>`) and `src/themes/valdevra-social-network/components/SocialThemeTemplates.tsx` (passed required `definitions` and `sanitizeHtml` props to `BlockRenderer`).
  - Verified: `npx vitest run` (4 suites) **4/4 files, 37/37 tests passed**; `npm run typecheck` **exit 0 (0 errors)**; `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Opt-in per-module read cutover after live PostgreSQL/Firestore testing, multi-user identity provider for non-admin members, external DNS/hosting adapters, plugin-registered project sidebar sections, offsite backups/live probes, and updating the 6 outdated assertions in `src/core/__tests__/standard-api.test.ts`.
- **2026-12-24 (Full Test Suite Green, Auth Bridge Boundary Fix, Permission Consent & Overview Polish):**
  - Created `src/valdevra/authBridge.ts` and registered `studioAuthClient`'s in-memory header provider so `src/plugins/valdevra-multi-database/core/orchestrator.ts` no longer imports from `src/core/*`, restoring **44/44 compliant plugins** and **12/12 compliant themes**.
  - Updated `src/core/__tests__/standard-api.test.ts` for current plugin/theme counts (44 plugins, 12 themes, 51 installable / 52 total catalog plugins, 7/49 default enabled) and pure optional-plugin recipes (`valdevra-social-network`).
  - Added interactive elevated-permission consent dialog in `PluginsManagerView.tsx`.
  - Fixed hardcoded emerald deployment badges (`succeeded`/`pending-external`/`failed`) and added **Plugin-Registered Sections** in `ProjectOverviewView.tsx`.
  - Verified: `npm test` **18/18 files, 190/190 tests passed**; `npm run typecheck` **exit 0**; `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Opt-in per-module read cutover after live PostgreSQL/Firestore verification, multi-user sign-in for non-admin project members, external DNS/hosting API adapters, mirroring plugin-registered sections into `AdminShell.tsx`, and offsite backups/live monitoring probes.
- **2026-12-24 (Opt-In Per-Module Read Cutover Complete):**
  - Added per-module `readMode` (`studio-store` | `dual-read` | `database`) across `src/server/cmsRepositories/` (`types.ts`, `repositoryManager.ts`), `src/server/multiDatabaseRoutes.ts` (persisted `cmsReadModes`, `PUT /cms/read-mode` with `confirmCutover: true` + live read check, `GET /cms/records/:moduleId`), `orchestrator.ts`, and `MultiDatabaseWorkspace.tsx` (`Read Mode` selector, inline cutover confirmation, and `Test Read Path` parity/drift preview).
  - Verified: `npm test` **18/18 files, 191/191 tests passed**; `npm run typecheck` **exit 0**; `compile_applet` **succeeded**; `lint_applet` **succeeded**.
  - **What to do next:** Live PostgreSQL/Firestore Emulator verification, multi-user sign-in for non-admin project members, external DNS/hosting adapters, mirroring plugin-registered sections into `AdminShell.tsx`, and offsite backups/live probes.



