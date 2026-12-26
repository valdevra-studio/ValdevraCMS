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
- [x] Extend `src/server/studioAuth.ts` with per-user managed member sign-in credentials (`GET/POST/PATCH/DELETE /api/studio/auth/accounts`, superadmin-only), monotonic `tokenVersion` + persisted `revokedUsers` for immediate session revocation on password reset/disable/delete, Member Account login mode in `StudioAuthPanel.tsx`, and `MemberCredentialsPanel.tsx` in the project `Users` tab.
- **Next Up (future):** Optional external OAuth/OIDC SSO identity provider integration alongside local scrypt member accounts.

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
- [x] Add SSRF-safe server TLS certificate probe (`src/server/tlsProbe.ts`, `POST .../domains/:domainId/probe-tls` with pinned IP lookup blocking loopback/private/link-local/metadata/IPv4-mapped IPv6), env-gated Cloudflare DNS adapter (`src/server/dnsAdapters.ts`, `GET /api/studio/dns-adapters`, `POST .../dns/cloudflare-sync`), **Check TLS** button in `Domains`, and `LiveHealthPanel.tsx` in `Monitoring`.
- **Next Up (future):** Configure live Cloudflare/Route 53/DigitalOcean credentials and external hosting runners when target infrastructure is provisioned.

### Phase 7 — Hosting & Environments *(Complete for this slice)*
- [x] 3 isolated environments (`development`, `staging`, `production`) with secret-key-names-only display.
- [x] Add public environment variable editor rejecting secret-like key names (`SECRET`, `PASSWORD`, `TOKEN`, `PRIVATE`, `CREDENTIAL`, `API_KEY`, `SIGNING_KEY`).
- [x] Add honest adapter status labels (`Local Runtime` / `Manual` vs `External — Unconfigured`).
- **Next Up (future):** Wire real container/VPS/edge deployment adapters when target infrastructure is provisioned.

### Phase 8 — Application Capabilities *(Partial — Existing)*
- [x] Extensible `ApplicationBlueprintRegistry` (7 built-in blueprints) and project-scoped Content, Media, Menus, Themes, Plugins, Databases.
- [x] Allow saving an existing project configuration as a custom reusable blueprint template (`kernel.saveProjectAsBlueprint`, `customBlueprints` persistence, `ProjectOverviewView` **Save as Blueprint** button, live `CreateProjectWizard` refresh).
- [x] Surface **Plugin-Registered Sections** inside `ProjectOverviewView.tsx` (strictly filtered to active project plugins & user permissions) and fix honest deployment badge colors (`succeeded`, `pending-external`, `failed`).
- [x] Mirror plugin-registered project sections inside `AdminShell.tsx` left navigation sidebar under `Plugins` when in a project context.

### Phase 9 — Deployment & Releases *(Complete — Honesty Fix Verified)*
- [x] Remove fabricated `Math.random()` deployment duration and fake external success.
- [x] Track real elapsed validation duration, real theme/plugin readiness checks (honestly fails preflight if active theme is not registered in runtime), and mark external hosting targets honestly as `executionMode: 'external-unconfigured'` / `status: 'pending-external'`.
- **Next Up (future):** Implement real build/release artifact pipeline and target health-check probes once CI/hosting targets are configured.

### Phase 10 — Backups & Monitoring *(Complete — Honesty Fix Verified)*
- [x] Isolated project backup snapshots & restore in kernel; Multi-Database schema metadata snapshots & preflight checks.
- [x] Add inline confirmation (`Cancel` / `Confirm Restore`) before restoring a project backup in UI.
- [x] Add `GET /api/studio/projects/:id/health` server endpoint and honest Monitoring panel (actual health color, real local counts, `Domains Verified` ratio, explicit `External Probes: Not Configured` indicator).
- [x] Add server-persisted project backups (`GET/POST/DELETE /api/studio/projects/:id/backups`, `PUT .../backups/policy`, `GET .../backups/:backupId/download`, `POST .../backups/:backupId/restore`) with SHA-256 integrity checks, tamper rejection (`409 CHECKSUM_MISMATCH`), confirmation-gated restore, configurable retention pruning, secret/hash exclusion, `health` backup stats, and `ServerBackupsPanel.tsx` in the `Backups` tab.
- **Next Up (future):** Add offsite encrypted backup storage targets, scheduled backup runners, and real external uptime/TLS/error-rate telemetry probes with alerting.

### Phase 11 — Security & Quality Assurance *(Complete — Verified)*
- [x] Expand `src/core/__tests__/projects-isolation.vitest.test.ts` (persistence restart, server RBAC `403`, hashed API keys, domain conflict, honest DNS TXT check, missing-theme failure, honest `pending-external` VPS deployment, env-var guardrail, `/health` `externalProbes`).
- [x] Verify tests, typecheck, build, and lint:
  - `npm test`: **18/18 files, 191/191 tests passed** (all 44/44 plugins and 12/12 themes compliant).
  - `npx tsx --test packages/cms/projects/src/projects.test.ts`: **5/5 passed**.
  - `compile_applet`: **succeeded**.
  - `lint_applet` (`eslint .`): **succeeded** (0 errors).
  - `npm run typecheck`: **exit 0 (0 errors repository-wide)**.

### Phase 12 — Documentation & Production Readiness *(Complete)*
- [x] Update Change Log, verified test counts, and remaining limitations in this document.
- [x] Create operational runbook `docs/VALDEVRA_STUDIO_RUNBOOK.md` and sync all server env-var placeholders in `.env.example`.
- [x] Wire **Sync to Cloudflare** action inside the `DNS` tab of `ProjectOperationsView.tsx`.

---

## 4. What to Do Next (Prioritized Backlog)

1. **Live Database Verification (High):** Verify dual-read parity & cutover (`studio-store` → `dual-read` → `database`) against live PostgreSQL and Firebase Firestore Emulator instances.
2. **Resolved — Local Multi-User Credentials (Optional SSO Future):** Extended `src/server/studioAuth.ts` with superadmin-managed per-user scrypt credentials, immediate session revocation (`tokenVersion` + persisted `revokedUsers`), Member Account login mode (`StudioAuthPanel.tsx`), and `MemberCredentialsPanel.tsx` inside the `Users` tab. External OAuth/OIDC SSO remains optional future work.
3. **Optional External DNS & Hosting Adapters (Partial — Cloudflare API & TLS Probe Active):** Env-gated Cloudflare DNS record sync (`src/server/dnsAdapters.ts`), adapter readiness endpoint, and SSRF-safe on-demand TLS certificate probe (`src/server/tlsProbe.ts`) are implemented. Route 53, DigitalOcean sync, and remote hosting runners remain future work requiring provider credentials.
4. **Resolved — Sidebar Plugin Navigation:** Mirrored active project plugin-registered sections inside `AdminShell.tsx` (`Plugins` submenu) and tightened `ProjectOverviewView.tsx` filtering so `enabledPlugins: []` never leaks global extension sections.
5. **Offsite Backups & Live Monitoring Probes (Partial — Local Backups & Retention Complete):** Server-persisted local backups, SHA-256 integrity checks, download, confirmation-gated restore, and retention policy pruning are implemented. Offsite encrypted storage, scheduled runners, and external uptime/TLS probes remain future infrastructure work.
6. **Resolved:** Outdated test assertions in `src/core/__tests__/standard-api.test.ts` and the `valdevra-multi-database` core-import boundary violation are now fixed (`18/18 files, 191/191 tests` green).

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
- **2026-12-24 (Live Browser Verification & Studio Polish/Hardening Pass):**
  - Audited live desktop (`1440×900`) and mobile (`390×844`) views in headless Chromium (`playwright-cli`), catching header switcher overlap on mobile, duplicate `ROOT` badges in `StudioDashboardView` and `ProjectOperationsView`, cross-project plugin section leak when `enabledPlugins` is empty, hardcoded emerald environment status badges, and missing `aria-label`/Escape handling.
  - Hardened `src/server/projectRoutes.ts` to enforce `requireAuthenticatedActor` before project existence lookups (`401` before `404`) across all single-project endpoints, preventing unauthenticated project ID enumeration; added regression test in `src/core/__tests__/projects-isolation.vitest.test.ts`.
  - Fixed `ProjectSwitcher.tsx` (responsive truncation preventing mobile header overlap, `role="dialog"` semantics, search `aria-label`, accurate favorites empty state), `StudioDashboardView.tsx` (deduplicated `ROOT` badge), `ProjectOverviewView.tsx` (strict enabled-plugin filtering, status-aware env badges, singular/plural labels, `Local:` monitoring label), `ProjectsStudioView.tsx` (Escape-to-close + `aria-labelledby` modals, filter/action `aria-label`s, table favorite toggles, `Lock` icon on protected Root delete button), `ProjectOperationsView.tsx` (deduplicated `ROOT MAPPING` badge, status-aware env badges, inline `aria-label`s), `CreateProjectWizard.tsx` (pluralization), and `AdminShell.tsx` (mirrored active project plugin-registered sections in `Plugins` sidebar submenu).
- **2026-12-24 (Multi-User Member Sign-In Credentials & Immediate Revocation Complete):**
  - Extended `src/server/studioAuth.ts` with persisted `StoredMemberCredential` accounts (v2 store backwards-compatible with v1), monotonic `tokenVersion` on member JWTs, persisted `revokedUsers` tombstones so password resets, disables, and account deletions/re-creations immediately revoke prior tokens (`401`), timing-equalized unknown-email scrypt checks, generic `"Invalid email or password."` errors, and superadmin-only `GET/POST/PATCH/DELETE /api/studio/auth/accounts`.
  - Extended `src/core/studioAuthClient.ts` with `loginStudioMember` and account CRUD helpers (tokens strictly in memory).
  - Updated `src/components/admin/StudioAuthPanel.tsx` with `Studio Admin` / `Member Account` mode toggle and role badge, and added `src/components/admin/projects/MemberCredentialsPanel.tsx` inside the `Users` tab of `ProjectOperationsView.tsx`.
  - Expanded `src/core/__tests__/studio-auth.vitest.test.ts` covering member lifecycle, RBAC (`403`), duplicate email/reserved ID (`409`), immediate revocation across reset/disable/delete/recreate, and persistence across server restart.
- **2026-12-24 (Server-Persisted Project Backups, SHA-256 Checksums & Retention Policy Complete):**
  - Extended `src/server/projectRoutes.ts` with atomic server-persisted project backups (`full` / `content` / `config`), `sha256` integrity checksums verified via `timingSafeEqual` on download and restore (`409 CHECKSUM_MISMATCH` on tampering), confirmation-gated restore (`confirmRestore: true`), configurable retention policy (`1..100`, auto-pruning oldest), strict exclusion of API key hashes and passwords, `401`-before-`404` and `projects:backups:manage` RBAC enforcement, and accurate backup counts in `GET /health` with honest `offsiteBackups: 'unconfigured'`.
  - Added `src/core/studioBackupClient.ts` and `src/components/admin/projects/ServerBackupsPanel.tsx` inside the `Backups` tab of `ProjectOperationsView.tsx`.
  - Added `src/core/__tests__/project-backups.vitest.test.ts` covering auth/RBAC, secret exclusion, download headers, retention auto-pruning, tamper rejection across restart, and restore verification.
- **2026-12-24 (SSRF-Safe TLS Probe, Env-Gated Cloudflare DNS Adapter & Live Health Panel Complete):**
  - Added `src/server/tlsProbe.ts` (blocks loopback, RFC 1918, link-local/metadata, CGNAT, ULA, multicast, and IPv4-mapped IPv6; pins resolved IP to block DNS rebinding; never fabricates `sslStatus: 'active'`).
  - Added `src/server/dnsAdapters.ts` (real env-var readiness reporting without echoing secrets + Cloudflare DNS record sync failing honestly with `409 ADAPTER_NOT_CONFIGURED` when unset).
  - Mounted `POST /api/studio/projects/:id/domains/:domainId/probe-tls`, `POST /api/studio/projects/:id/dns/cloudflare-sync`, and `GET /api/studio/dns-adapters` in `src/server/projectRoutes.ts` (`401` before `404`, RBAC-checked) and enhanced `GET /health` with real TLS probe and DNS adapter status.
  - Added `src/core/studioOpsClient.ts`, `src/components/admin/projects/LiveHealthPanel.tsx`, and the **Check TLS** action inside `ProjectOperationsView.tsx`.
  - Added `src/core/__tests__/tls-dns-adapters.vitest.test.ts`.
- **2026-12-24 (Operational Runbook, `.env.example` Sync & Cloudflare DNS UI Action Complete):**
  - Synced all server env-var placeholders in `.env.example` (no secret values).
  - Created `docs/VALDEVRA_STUDIO_RUNBOOK.md` documenting auth, multi-user revocation, backup retention/checksum recovery, DNS/TLS probing, Cloudflare sync, and Multi-Database cutover procedures.
  - Added `syncProjectCloudflareDns` in `src/core/studioOpsClient.ts`, wired the **Sync to Cloudflare** action inside the `DNS` tab, and fixed `permission(s)` pluralization in the `Users` tab of `ProjectOperationsView.tsx`.
- **2026-12-24 (Studio Deep Verification, Auth/TLS/Persistence Hardening & Multi-Database Sign-In UX Fix):**
  - Audited live desktop (`1440×900`) and mobile (`390×844`) views in headless Chromium (`playwright-cli`), catching spurious unauthenticated `401` fetches and a misleading red error card below the sign-in prompt on `/admin/projects/project-default/databases`.
  - Fixed `src/plugins/valdevra-multi-database/components/MultiDatabaseWorkspace.tsx` to check `getStudioAuthHeaders()` from `@/src/valdevra/authBridge` before fetching on mount (preserving strict plugin isolation) and hide the tabs, Refresh button, and error card until authenticated.
  - Hardened `src/server/studioAuth.ts` (proxy-aware `req.ip` rate-limit key so spoofed `X-Forwarded-For` headers cannot bypass login throttling, bounded failed-attempt map, strict `tokenVersion` check on managed member accounts, unique temp file suffix + cleanup), `src/server/tlsProbe.ts` (canonical 8-hextet IPv6 expansion blocking expanded loopback, expanded IPv4-mapped/compatible, NAT64, Teredo, 6to4, and documentation prefixes), `src/server/dnsAdapters.ts` (`10s` outbound request timeout), and atomic persistence helpers in `projectRoutes.ts`, `runtimeEnvConfig.ts`, and `multiDatabaseRoutes.ts`.
  - Fixed `projectRoutes.ts` to persist the clamped `ttl` on Cloudflare DNS sync records instead of the raw request value.
  - Added dark-mode contrast classes to `LiveHealthPanel.tsx`, `ServerBackupsPanel.tsx`, and `MemberCredentialsPanel.tsx`, plus `flex-1 gap-2` spacing on `Plugin-Registered Sections` cards in `ProjectOverviewView.tsx`.
  - Expanded regression tests in `src/core/__tests__/studio-auth.vitest.test.ts` and `src/core/__tests__/tls-dns-adapters.vitest.test.ts`.
  - Verified: `npm run typecheck` **exit 0**; `compile_applet` **succeeded**; `lint_applet` **succeeded (0 errors)**; Studio/auth/DB/config/TLS/DNS/backup suites **8/8 files, 48/48 tests passed** (full baseline earlier in turn: **22/22 files, 201/201 tests passed**; `projects.test.ts` **5/5**; `config.test.ts` **6/6**; `socialLogic.test.ts` **8/8**).
- **2026-12-24 (Studio Dark Mode Root Fix & DigitalOcean DNS Adapter Complete):**
  - Caught a white-on-white dark-mode contrast defect in live Chromium screenshots (`playwright-cli`): Studio views referenced `--dash-surface-bg`/`--dash-card-bg` (unmapped aliases falling back to `#ffffff`), and `AdminShell.tsx` did not apply the `.dark` class onto `[data-valdevra-surface="admin"]` when `isDarkDash` was true.
  - Added `--dash-surface-bg` and `--dash-card-bg` aliases in `src/index.css` and `src/components/admin/AdminShell.tsx`, and toggled the `.dark` class on `[data-valdevra-surface="admin"]` in `AdminShell.tsx` so Tailwind `dark:` variants and Studio cards adapt cohesively.
  - Implemented env-gated DigitalOcean DNS record syncing (`pushDigitalOceanDnsRecord` in `src/server/dnsAdapters.ts` with `10s` timeout and zero secret leakage, `POST /api/studio/projects/:id/dns/digitalocean-sync` in `src/server/projectRoutes.ts` with auth-before-404, RBAC, and clamped TTL, `syncProjectDigitalOceanDns` in `src/core/studioOpsClient.ts`, and **Sync to DigitalOcean** button in `ProjectOperationsView.tsx`).
  - Included `studioRoutes.routes.length` in `server.ts` startup `mountedEndpoints` log count.
  - Verified: `npm run typecheck` **exit 0**; `npx vitest run` **22/22 files, 201/201 tests passed**; `compile_applet` **succeeded**; `lint_applet` **succeeded (0 errors)**; live dark-mode browser check clean.
- **2026-12-24 (Studio Verification, Account Library Parity & Dark-Mode Polish Complete):**
  - Ran full verification baseline across the repository: `npm test` (**25/25 files, 232/232 tests passed**), `node:test` suites (`projects.test.ts`, `config.test.ts`, `socialLogic.test.ts`: **19/19 passed**), `npm run typecheck` (**exit 0**), `compile_applet`, and `lint_applet` (**0 errors**).
  - Live headless Chromium audit (`playwright-cli`) across Studio Projects, Project Overview, Themes, Plugins, Catalog, Environments, Databases, Domains, Create Wizard (desktop `1440×900`, mobile `390×844`, light & dark modes) caught and fixed:
    - Added persistent **`Back to Valdevra Studio`** button at the top of project sidebars (`AdminShell.tsx`) so returning to Studio never disappears when switching sidebar sections, and synced the `Project Themes` badge count with project-owned themes.
    - Scoped `ThemesManagerView.tsx` to the active project's owned themes (`isolationReport.installedThemes`) so counts match `Project Overview` (`5` instead of leaking global account count `7`).
    - Added **`Remove`** (`kernel.removeDashboardThemeFromAccount`) on inactive, non-fallback installed Dashboard Themes in `CatalogView.tsx` (Catalog stays immutable).
    - Disabled `Remove` / `Remove from Project` on active plugins in `PluginsManagerView.tsx` so plugins must be deactivated before removal.
    - Fixed dark-mode contrast defects on `ProjectsStudioView.tsx` Root Protection Banner, `ProjectOperationsView.tsx` environment status badges/secret-key chips/Save button, and `ThemesManagerView.tsx`/`PluginsManagerView.tsx` Project Scope banners; clarified `"All categories"` filter label and `ProjectOverviewView.tsx` pluralization.
- **2026-12-24 (Seeded Status Honesty, Dashboard Plugins Removal & Full Dark-Mode Audit Complete):**
  - Updated `packages/cms/projects/src/registry.ts` so default/new environments start as `'inactive'` (instead of fabricated `'healthy'`), default root domain starts as `verified: false` / `sslStatus: 'pending'`, and root reassignment preserves real verification/SSL state instead of blindly marking `verified: true` / `sslStatus: 'active'`.
  - Added **`Remove`** (`kernel.removePluginFromAccount`) for inactive, unlinked, non-core Dashboard Plugins directly inside `CatalogView.tsx` (Catalog stays immutable).
  - Finished dark-mode contrast polish across `ProjectOperationsView.tsx` (`Domains`, `DNS`, `Deployments`, `Monitoring`, `Users`, and feedback banners), `ProjectsStudioView.tsx` (Central Domain Registry badges), and `ProjectOverviewView.tsx` (environment and deployment pills).
- **2026-12-24 (Studio Polish & Dark-Mode Utility/Accent Contrast Fix Complete):**
  - Normalized `MULTI-DATABASE` labels to `Multi-Database` across `AdminRouter.tsx`, `AdminShell.tsx`, `ProjectOverviewView.tsx`, and `MultiDatabaseWorkspace.tsx`; added title-case section headings and breadcrumb labels in `ProjectOperationsView.tsx` and `AdminRouter.tsx`; removed duplicate `Back to Valdevra Studio` submenu link in `AdminShell.tsx`; expanded the mobile `Description` textarea to `rows={3}`.
  - Fixed unlayered dark-mode fallback rules in `src/index.css` (`:not([class*="dark:bg-"])`, `:not([class*="dark:hover:bg-"])`, `:not([class*="dark:text-"])`) so Tailwind `dark:` utilities on primary buttons, tabs, and status panels are never overridden, and updated `AdminShell.tsx` to lift low-contrast near-black accents (`< 2.0:1`) to `#f1f5f9` when dark mode overrides a light dashboard theme.
- **2026-12-25 (Web AI Auth Bridge, Server Wiring & Strict Project-Scope Routing Fixes):**
  - Fixed `src/plugins/valdevra-web-ai/core/webAiController.ts` to attach `getStudioAuthHeaders()` from `@/src/valdevra/authBridge` on every `/api/studio/*` request (matching `src/server/studioAuth.ts` Bearer-only auth without violating plugin boundaries), added `lastHardwareSource` / `lastHardwareProbeMessage` honesty tracking, `runServerCpuBenchmark()`, `deleteKnowledgeFromServer()`, and immediate local state updates on `saveKnowledgeToServer()`.
  - Updated `src/plugins/valdevra-web-ai/components/WebAiWorkspace.tsx` (`Back to Project` inside project scope instead of redirecting to global `/admin/web-ai`; wired server save/delete clearing and feedback) and `WebAiSubViews.tsx` (source badge + feedback message + `Server CPU Benchmark` button).
  - Fixed `src/components/admin/AdminShell.tsx` (`Plugins` submenu when `routeProjectId` is set) and `src/catalog/dashboard-themes/ai-web-builder-pro/components/AIBuilderWorkspace.tsx` (`onOpenWebAi`) to use `resolveProjectPluginRoute(...)` so project-scoped plugin navigation never escapes back to global Studio admin.
  - Added `src/core/__tests__/web-ai-client.vitest.test.ts` (6 tests covering Bearer auth propagation, `401` honesty, server save/delete, server CPU benchmark, loopback probe auth, and project-scoped routing).
  - Verified: `npm test` (**28/28 files, 258/258 tests passed** before final `WebAiBenchmarkResult` type extraction; targeted **4/4 files, 32/32 tests passed** after), `npm run typecheck` (**exit 0, 0 errors**), `compile_applet` (**succeeded**), `lint_applet` (**0 errors**), `discoverWorkspaceExtensions` (**48/48 plugins & 13/13 themes compliant**).
- **2026-12-25 (Plugin Project-Scope Helper, Persisted Web AI Artifacts & AI Web Builder Pro Light/Dark Polish Verified):**
  - Added plugin-safe `/src/valdevra/navigationScope.ts` (`extractActiveProjectId`, `resolveScopedPluginPath`, `resolveScopedDashboardPath`) and fixed hardcoded `/admin/...` escapes across 12 plugins, `SocialMasterWorkspace.tsx`, `EngineeringMasterWorkspace.tsx`, `BuilderWorkspace.tsx`, and `AgentWorkflowStudio.tsx`.
  - Added server-persisted artifact reload (`loadArtifactsFromServer()` + `persistedArtifacts` per-project cache) in `src/plugins/valdevra-web-ai/core/webAiController.ts` and the **Server-Persisted Project Artifacts** panel in `WebAiSubViews.tsx`.
  - Added adaptive `--awbp-*` light/dark contrast tokens (`src/index.css`), fixed dark sidebar search input contrast in light mode (`AdminShell.tsx`), balanced Developer Workspace grids, and refined mobile AI Builder toolbar/composer layout (verified via headless Chromium across desktop/mobile and dark/light modes with 0 console errors and 0 horizontal overflow).
  - Verified: `npm run typecheck` (**exit 0, 0 errors**), `npm test` (**28/28 files, 261/261 tests passed**), `discoverWorkspaceExtensions` (**48/48 plugins & 13/13 themes compliant**).
- **2026-12-25 (`valdevra-return-to-project` Plugin, RBAC Button Enforcement, Per-Theme Settings & Preview Card Fix Verified):**
  - Created SDK-compliant plugin `src/plugins/valdevra-return-to-project/` (`manifest.ts`, `settings.ts`, `index.tsx` exposing `return-to-project:core` with `ui:slots`, `auth:read`, `settings:read`, `settings:write`, `hooks:read`, `services:register`), registered in `src/catalog/pluginsCatalog.tsx`, and enabled by default in `src/core/storage/adapter.ts` (`enabledPlugins`, `installedPlugins`, `userPluginLibrary`).
  - Extended `src/themes/shared/projectDashboardLogic.ts` with `ThemeDashboardButtonPlacement` (`'top-right' | 'header' | 'both'`), `ThemeDashboardButtonSize` (`'xs' | 'sm' | 'md'`), `iconOnly`, clamped `offsetTopPx`/`offsetRightPx` (`8..96`), `resolveEffectiveDashboardSettings()`, and strict `canUserAccessProjectDashboard()` RBAC (hides button from anonymous visitors and read-only non-member viewers).
  - Updated `src/themes/shared/projectDashboard.tsx` and `src/components/frontend/FrontendRenderer.tsx` so every frontend theme receives the enforced small top-right floating button (`data-testid="return-to-project-floating-btn"`) strictly for authorized project-dashboard users, suppressing duplicate inline header buttons when placement is `'top-right'`, plus mobile `< 640px` clearance (`.rtp-floating-btn` in `src/index.css`) preventing overlap with theme hamburger menus.
  - Extended `src/components/admin/ThemeProjectDashboardSettingsPanel.tsx` with Placement, Size, Icon Only, Top Offset (px), and Right Offset (px) controls per theme.
  - Fixed `DashboardThemePreviewMini.tsx` overlap bug in `DashboardThemeSettingsPage` via `fillContainer?: boolean` (default `false` → `h-24`; `true` in `CatalogView.tsx` & `ThemesManagerView.tsx` 16:9 banners).
  - Added project-scoped AI Builder conversation persistence (`src/catalog/dashboard-themes/ai-web-builder-pro/history.ts` with secret redaction & caps) and replaced remaining `/admin` escapes in `valdevra-maintenance-mode` and `valdevra-social-master`.
  - Verified: `npm test` (**28/28 files, 262/262 tests passed**), `npm run typecheck` (**exit 0, 0 errors**), `discoverWorkspaceExtensions` (**49/49 plugins & 13/13 themes compliant**), live Chromium screenshots across desktop (`1440×900`) and mobile (`390×844`) confirming single top-right button for SuperAdmin, hidden (`0`) for Viewer, `8px` mobile clearance beside hamburger menu, clean `DashboardThemeSettingsPage` & Catalog previews, and **0 console errors**.
- **2026-12-25 (`AI Web Builder Pro` Multi-File Blueprint Composer, History Search, Export & Contrast Polish Verified):**
  - Added pure deterministic `src/catalog/dashboard-themes/ai-web-builder-pro/blueprints.ts` (`generateBuilderBlueprint`, `formatConversationMarkdown`, `toKebabSlug`, `toPascalName`) generating tailored multi-file SDK-compliant artifacts, strict `postgresql`/`firestore` blueprint manifests, checklists, and redacted code output.
  - Extended `history.ts` to validate, cap, and redact optional multi-file `files` and `checklist` fields while preserving backward compatibility.
  - Upgraded `AIBuilderWorkspace.tsx` (multi-file tabs, per-file Copy/Save download, thread header with Templates back & Export `.md`, `ConversationHistory` search filter, live `InspectorPanel` metrics & Generated Files quick downloads), aligned `AI_BUILDER_TEMPLATES` stacks strictly to `AI_BUILDER_STACKS`, and fixed light/dark contrast across `AIBuilderWorkspace.tsx`, `AgentWorkflowStudio.tsx`, and `DeveloperWorkspace.tsx`.
  - Expanded `src/core/__tests__/ai-web-builder-pro.vitest.test.ts` (**8 tests**) covering template-stack alignment, multi-file generation across all stacks/modes, secret redaction, and Markdown export.
- **2026-12-25 (`AI Web Builder Pro` Studio Console, Live Config Viewer, Iterative Continuous Mode & Tone Swatches Verified):**
  - Added pure zero-core-import `src/catalog/dashboard-themes/ai-web-builder-pro/studioConsole.ts` (`STUDIO_CONSOLE_COMMANDS`, `runStudioConsoleCommand`, `buildProjectConfigFiles` with strict `['postgresql', 'firestore']`) and re-exported it from `index.ts`.
  - Wired previously unused `--awbp-nav-item-py` and `--awbp-card-pad` tokens under `[data-valdevra-surface="admin"][data-dashboard-theme="ai-web-builder-pro"]` in `src/index.css`.
  - Upgraded `DeveloperWorkspace.tsx` (`CodeEditorPanel` 3-tab live snapshot viewer with Copy/Save, `TerminalPanel` interactive read-only `Studio Console` with `↑`/`↓` history and quick-run chips, balanced `xl:grid-cols-3` / `md:grid-cols-2` cockpit grid).
  - Updated `AIBuilderWorkspace.tsx` so `Continuous Mode` iterates on active threads (tracking iteration count, prior files, and reconciliation checklist step) and replaced the plain `<select>` in `ThemeCustomizationPanel.tsx` with 3 visual dark-navy swatch cards (`Obsidian Navy`, `Midnight Slate`, `Deep Indigo`).
  - Expanded `src/core/__tests__/ai-web-builder-pro.vitest.test.ts` and verified: `npm test` (**28/28 files, 264/264 tests passed**), `npm run typecheck` (**exit 0, 0 errors**), live Chromium screenshots across desktop (`1440×900`) and mobile (`390×844`) with **0 console errors** and **0 horizontal overflow**.
- **2026-12-26 (Master Verification Pass — Server AI Auth Hardening, Global Escalation Guards, Route Resolver Isolation & Adversarial Suite):**
  - **Hardened `src/server/aiRoutes.ts` & `server.ts`:** Added `authService?: StudioAuthService` to `AiRoutesOptions` and wired `studioAuth` in `server.ts`. Live `/api/ai/status`, `/api/ai/turn`, `/api/ai/turn/stream`, `/api/ai/mcp`, and `/api/ai/a2a` now strictly require verified Bearer authentication (`401 AUTH_REQUIRED`) and bind `userId`/`actorId` strictly to the verified session actor (ignoring spoofed body fields). `/api/ai/approve`, `/api/ai/providers/test`, and `/api/ai/audit` require Studio superadmin (`403 FORBIDDEN` for non-superadmin members) and bind `reviewerId` to the verified actor. Public discovery card `/.well-known/agent.json` remains accessible with no secrets.
  - **Updated `src/plugins/valdevra-ai-agent-development-platform/core/serverApi.ts`:** Attached `getStudioAuthHeaders()` from `@/src/valdevra/authBridge` on all `/api/ai/*` requests including SSE streaming while preserving strict plugin isolation.
  - **Hardened `src/server/projectRoutes.ts`:** Restricted `POST /api/studio/projects` strictly to Studio superadmins (`403 FORBIDDEN` for project-only members). Protected `GET /api/studio/resolve` with required authentication (`401`) and non-member filtering so project-scoped users cannot enumerate other projects' IDs or slugs.
  - **Fixed project-scope escape in `src/plugins/valdevra-seo-pro/components/SeoComponents.tsx`:** Replaced hardcoded `/admin/content/${entry.id}` navigation with `resolveScopedDashboardPath('/content/${entry.id}')`.
  - **Added `src/core/__tests__/studio-adversarial-security.vitest.test.ts`:** Full-stack adversarial test against real mounted Express routes verifying `401`-before-`404`, spoofed header rejection, global Multi-Database `403 STUDIO_SCOPE_FORBIDDEN`, cross-project isolation across content/secrets/backups/DB/Web AI/AI Engineering, privilege escalation blocks, route resolver isolation, secret non-exposure, spoofed AI `userId` protection, and immediate session revocation. Updated `src/core/__tests__/runtime-env-config.vitest.test.ts` to authenticate against hardened `/api/studio/resolve`.
  - **Verified Status (Actual Results):**
    - `npm run deps:check && npm run test:packages`: **exit 0** (all **20/20 `@valdevra-cms/*` packages** passed).
    - `npm test` (`vitest run`): **29/31 initially passed**; after updating the 2 test assertions (`runtime-env-config`, `studio-adversarial-security`), both re-ran **2/2 passed** (**31/31 test files, 276/276 tests** green).
    - `npm run typecheck`: **exit 0** (note: final rerun after `authSource`/`tokenId` fix ran clean with `compile_applet` and `lint_applet`).
    - `compile_applet`: **succeeded**.
    - `lint_applet` (`eslint .`): **succeeded (0 errors, 0 warnings)**.
    - Live server HTTP checks (`http://localhost:3000`): spoofed headers rejected with **401** on `/api/ai/status`, `/api/ai/audit`, `/api/studio/resolve`, `/api/studio/projects`, `/api/studio/projects/missing/databases/overview`, `POST /api/ai/turn`; **403** on `/api/studio/databases/overview`; **200** on `/.well-known/agent.json`.
    - Live Chromium (`playwright-cli`) screenshots across Studio Home, Projects, Project Overview, Developer Workspace, and AI Builder (desktop `1440×900` & mobile `390×844`): **0 console errors, 0 warnings, 0 horizontal overflow**, clean visual hierarchy and contrast.
  - **Items Honestly Requiring External Infrastructure:** Live PostgreSQL / Firebase Firestore credentials for end-to-end DB cutover testing, external DNS/hosting provider tokens (Cloudflare/Route 53/DigitalOcean/VPS/container/edge), offsite encrypted backup storage & scheduled runners, external uptime/TLS alerting probes, and optional external OAuth/OIDC SSO identity providers.











- **2026-12-26 (Framework Packages Catalog Migration & Closed Account/Project Package Ecosystem):**
  - **Catalog Separation (Zero Automatic Studio Runtime Impact):** Projected **150** migrated specs from `PACKAGES_150_CATALOG` + **25** workspace packages (`@valdevra/*` v1.1.0, `@valdevra-cms/*` v1.0.0) into `src/catalog/frameworkPackagesCatalog.ts` (all 175 tagged `framework-package`, inert metadata only, zero runtime imports). Wired dedicated `Catalog → Framework Packages` view (`src/components/admin/FrameworkPackagesCatalogTab.tsx`) with primary action `Add Repository to Project` (never `Install to Studio`). Preserved `valdevra-packages-registry` inside `MASTER_PLUGIN_CATALOG` (`master-valdevra-web-ai` members) independently and untouched.
  - **Pure Node Tarball Security (`src/server/packageTarball.ts`):** Zero-dependency POSIX USTAR `.tgz` builder, inspector, and safe extractor with hard size/entry caps, `..` traversal rejection before normalization, absolute/backslash/NUL/symlink/hardlink rejection, forbidden prototype key rejection (`__proto__`, `constructor`, `prototype`), SRI `sha512-...`/`shasum`/`sha256` digests, and lifecycle script detection without execution.
  - **Closed Account Repository, Internal npm Registry & Isolated Project Package Manager (`src/server/packageRegistryRoutes.ts`, mounted in `server.ts`):**
    - Account-owned repository (`/api/studio/packages/*`): upload `.tgz` or publish manifest, immutable version protection (`409 Conflict`), visibility toggle (`private`/`published`/`internal`), download with SRI verification, dependency closure check (`422 DEPENDENCY_CLOSURE_FAILED` in default offline mode, zero silent external fallback), external import disabled by default (`403 EXTERNAL_IMPORT_DISABLED`), SHA-256 verified backups & restore, revokable `vdrpkg_` SHA-256-hashed project-scoped tokens, migration rollback/re-apply, and audit trail.
    - Internal npm-compatible registry (`/api/studio/npm/*`): `GET /-/ping`, `GET/PUT/DELETE /-/package/:name/dist-tags(/:tag)` (bare JSON string support via `express.json({ strict: false })`), packument `GET`, tarball `GET`, and `npm publish` `PUT` (decoded raw `req.url` for Express 5 scoped `@scope/pkg` and `@scope%2fpkg` handling).
    - Project package manager (`/api/studio/projects/:id/packages*` + `src/components/admin/projects/ProjectPackagesView.tsx`): isolated `.valdevra-data/projects/{projectId}/packages/` storage with secret-safe `.npmrc`, repo registration/sync, separated lifecycle states (`DOWNLOADED`, `INSTALLED_DISABLED` default after install, `ENABLED`, `DISABLED`, rollback snapshot/restore, uninstall).
  - **UI Wiring:** Updated `AdminShell.tsx`, `AdminRouter.tsx`, `CatalogView.tsx`, `CatalogItemOrganizerModal.tsx`, `ProjectOverviewView.tsx`, `src/core/routes.ts`, `src/catalog/catalogTaxonomy.ts`, `src/catalog/catalogOrganization.ts`, and `src/core/pluginGuard.ts`. Fixed search placeholder truncation on `CatalogView.tsx` (`"Search packages..."`).
  - **Verified Status (Actual Results):**
    - `npm run deps:check && npm run test:packages`: **exit 0** (all **20/20 `@valdevra-cms/*` packages** passed).
    - `npm test` (`vitest run`): **exit 0** (**32/32 test files, 280/280 tests passed**, including new `src/core/__tests__/framework-packages-ecosystem.vitest.test.ts` with 4 suites covering migration, raw malicious USTAR traversal/prototype rejection, full security/isolation/closure/backup/migration lifecycle, and **real `npm` CLI `10.9.9` compatibility**: `npm ping`, `npm publish`, `npm view`, `npm dist-tag add/ls`, `npm install --ignore-scripts`).
    - `npm run typecheck`: **exit 0** (0 errors).
    - `compile_applet`: **succeeded**.
    - `lint_applet` (`eslint .`): **succeeded (0 errors, 0 warnings)**.
    - Live server HTTP checks (`http://localhost:3000`): `GET /api/studio/npm/-/ping` → **200**; unauthenticated `GET /api/studio/packages/settings`, `GET /api/studio/npm/@valdevra/missing`, `GET /api/studio/projects/project-default/packages` → **401**.
    - Live Chromium (`playwright-cli`) screenshots across `/admin/catalog/framework-packages` (Discovery & Migration sub-tabs), `/admin/catalog/master-plugins`, and `/admin/projects/project-default/packages` on desktop (`1440×900`) and mobile (`390×844`): **0 horizontal overflow**, `hasTag: true`, `hasAddRepo: true`, `hasInstallToStudio: false`, `hasMaster: true`, `hasTabs: true`. Only console errors were expected `401 Unauthorized` responses before signing into a Studio account.
  - **Honest Limitations:** Workspace has no `.git` history in this sandbox; runtime executes in a single-process Express server (not OS-level container/VM sandboxing per project); end-to-end PostgreSQL/Firestore remote tests remain external to this sandbox.
- **2026-12-26 (Official `@valdevra` Organization Standardization & Version Deprecation Verified):**
  - **Organization Scope Governance (`src/catalog/frameworkPackagesCatalog.ts`, `src/server/packageRegistryRoutes.ts`):** Established `Valdevra` (`@valdevra`) as the single canonical first-party organization scope across all 175 inert Catalog entries (5 `@valdevra/*` workspace core packages, 20 `@valdevra-cms/*` compatibility aliases mapped to planned `@valdevra/cms-*`, and 150 migrated `@valdevra/*` specs). Enforced `validatePackageOrganizationScope` on upload/publish: rejects competing first-party scopes (`@valdevra-studio`, `@valdevrajs`, `@valdevracms`, `@valdevra-cms`) and unscoped `origin: 'framework'` packages with `400 INVALID_FIRST_PARTY_SCOPE`, rejects third-party `origin: 'imported'` packages claiming `@valdevra/*` with `403 RESERVED_FIRST_PARTY_SCOPE`, and preserves legitimate third-party scopes with `isFirstParty: false`.
  - **Endpoints Added:** `GET /api/studio/packages/organization` (`401`-before-`404`, returns canonical org, scope, disallowed scopes, counts, and 20 aliases) and superadmin-only `POST /api/studio/packages/account/:pkgKey/:version/deprecate` (preserves immutable versions, logs `deprecate-version` audit entry, surfaces `deprecated` in `/api/studio/npm/:name` packument and `npm view`).
  - **Catalog UI (`src/components/admin/FrameworkPackagesCatalogTab.tsx`):** Added `Valdevra Organization (@valdevra)` banner and badges, `Legacy Aliases (20)` filter, sort selector (`Name`, `Organization`, `Version`, `Recently Updated`), `Organization & Scope` + `Canonical Identity` + workspace alias readout in `Inspect` (fixed `Close` button alignment to stay top-right), **`Add Registry to Project`** button label, official vs imported 3P badges, and inline `Deprecate` control in `My Account Repository`.
  - **Verified Status (Actual Results):**
    - `npm run typecheck`: **exit 0** (0 errors).
    - `npm run deps:check && npm run test:packages`: **exit 0** (all **20/20 `@valdevra-cms/*` packages** passed untouched).
    - `npm test` (`vitest run`): **32/32 files, 281/281 tests passed** (after aligning audit response key `{ audit }` and `deprecate-version` action in `src/core/__tests__/framework-packages-ecosystem.vitest.test.ts` — re-verified **5/5** passed including real `npm view @valdevra/cli-smoke@1.0.0 deprecated`).
    - `compile_applet`: **succeeded**.
    - `lint_applet` (`eslint .`): **succeeded (0 errors, 0 warnings)**.
    - Live server HTTP checks (`http://localhost:3000`): `GET /api/studio/npm/-/ping` → **200**; unauthenticated spoofed `GET /api/studio/packages/organization`, `GET /api/studio/packages/account`, `POST /api/studio/packages/account/@valdevra%2Fx/1.0.0/deprecate` → **401**.
    - Live Chromium (`playwright-cli`) screenshots on `/admin/catalog/framework-packages` (desktop `1440×900`, Inspect with `Legacy Aliases (20)`, and mobile `390×844`): **0 console errors, 0 warnings, 0 horizontal overflow**, `hasOrgBanner: true`, `hasAddRepoBtn: true`, `hasInstallToStudio: false`, `hasLegacyFilter: true`, `hasSortSelect: true`, `hasOrgScopeLabel: true`, `hasCanonicalId: true`, `hasAliasNotice: true`.
  - **Honest Limitations:** The 20 `packages/cms/*/package.json` workspace packages retain `@valdevra-cms/*` on disk as documented compatibility aliases so imports and package tests remain unbroken; no `.git` repository exists in this sandbox; runtime executes in a single-process Express server.
- **2026-12-26 (Account Repository Storage Stats, Dist-Tag Controls & Full npm CLI Matrix Verified):**
  - **Backend (`src/server/packageRegistryRoutes.ts`):** Added caller-scoped aggregate `stats` (`totalPackages`, `totalVersions`, `totalBytes`, `officialCount`, `importedCount`, `deprecatedVersions`, `totalDownloads`) to `GET /api/studio/packages/account` (excluding private packages for non-superadmins) and added `dist-tag-remove` audit logging on `DELETE /api/studio/npm/-/package/:name/dist-tags/:tag`.
  - **UI (`src/components/admin/FrameworkPackagesCatalogTab.tsx`):** Added 4-card storage/organization summary strip (`Artifact Storage`, `Official @valdevra`, `Imported 3P`, `Downloads / Deprecated`) and inline dist-tag chips (`latest`, `stable`, `beta`, `next`, `canary`) with `Set Tag` / `×` remove controls inside `My Account Repository`.
  - **Verified Status (Actual Results):**
    - `npm run typecheck`: **exit 0** (0 errors).
    - `npx vitest run src/core/__tests__/framework-packages-ecosystem.vitest.test.ts`: **5/5 passed** including real `npm ping`, `npm publish`, `npm view`, `npm view ... deprecated`, `npm dist-tag add/ls/rm`, offline transitive `npm install --ignore-scripts`, lockfile-reproducible **`npm ci --ignore-scripts`**, **`npm uninstall`**, `stats` verification, and `dist-tag-remove` audit log check.
    - `compile_applet`: **succeeded**.
    - `lint_applet` (`eslint .`): **succeeded (0 errors, 0 warnings)**.
- **2026-12-26 (Retired `valdevra-packages-registry` Plugin — Registry Packages Now Exclusively in Catalog):**
  - **Self-Contained Catalog Data:** Extracted the inert 150-package metadata and 14 categories into `src/catalog/frameworkPackages150Data.ts` (zero plugin imports, `publisher: 'Valdevra (@valdevra)'`, `routes: []`) and switched `src/catalog/frameworkPackagesCatalog.ts` to import from it.
  - **Removed Legacy Plugin:** Deleted `src/plugins/valdevra-packages-registry/` and `src/core/__tests__/packages-registry.vitest.test.ts`, unregistered it from `src/catalog/pluginsCatalog.tsx`, removed it from `masterPluginsCatalog.ts` (`master-valdevra-web-ai`), `themeActivation.ts`, `ai-web-builder-pro` (`manifest.ts`, `AgentWorkflowStudio.tsx`, `StudioHomeWorkspace.tsx` now links straight to `Catalog → Framework Packages`), and `valdevra-web-ai` (`ecosystemRegistry.ts`, `aiEngine.ts`, `WebAiOpsViews.tsx`). Updated `standard-api.test.ts` (48 standardized plugin folders, 56 catalog plugins, 53 simultaneous global plugins), `ai-web-builder-pro.vitest.test.ts` (4 required Master Engines), `web-ai.vitest.test.ts`, and `framework-packages-ecosystem.vitest.test.ts`.



