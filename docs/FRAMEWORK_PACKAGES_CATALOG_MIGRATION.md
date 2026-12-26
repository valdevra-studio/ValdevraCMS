# Framework Package Registry Migration & Closed Package Ecosystem Audit

**Date:** 2026-12-26  
**Scope:** Valdevra Studio (`valdevracms` workspace + `packages/*` `valdevra.js` workspace)  
**Priority:** Zero automatic Studio runtime impact · Independent Master Plugin Registry · Account-owned npm-compatible distribution · Strict project and Studio isolation.

---

## 1. Repository Verification & Honest Limitations

- **Git Metadata (`BLOCKED` / unavailable in sandbox):** This workspace has no `.git` directory (`git status` exits with code 128). Exact branch names and commit hashes cannot be verified from this environment and are **not** fabricated.
- **External Network / Registry Access (`PARTIALLY VERIFIED`):** Node.js `v22.24.0` and npm CLI `10.9.9` are installed locally. External `npmjs.org` access is treated as strictly **optional** and **never** required for internal package distribution, installation, or tests.
- **Execution Boundary Honesty (`VERIFIED` architectural limit):** Valdevra Studio runs as a single Node.js Express process in this dev environment (`server.ts`). Project-scoped package operations enforce strict filesystem path isolation (`.valdevra-data/projects/{projectId}/packages/`), server-side RBAC, SHA-512 integrity checks, disabled lifecycle scripts by default, and transactional rollback. True OS-level container/cgroup CPU and memory sandboxing for arbitrary untrusted user code execution is **PROPOSED** for dedicated production container deployments and is **not** claimed to be active inside this single-process sandbox.
- **Supported Database Providers (`VERIFIED`):** Strictly **PostgreSQL** and **Firebase (Firestore)** only. Package registry metadata and immutable `.tgz` artifacts use atomic local filesystem storage (`.valdevra-data/package-registry/`) with SHA-256/SHA-512 integrity verification and backup/restore archives, avoiding unrequested schema migrations or new external database dependencies.

---

## 2. Capability Audit Inventory

| Capability | Status | Actual Source Location | Notes |
| --- | --- | --- | --- |
| Existing 150-package registry specs | **VERIFIED** | `src/plugins/valdevra-packages-registry/catalog/packages150.ts` | 150 specs across 14 categories, 11 executable reference runtimes, 34 internal modules. |
| Master Plugin Registry | **VERIFIED** | `src/catalog/masterPluginsCatalog.ts`, `src/components/admin/MasterPluginsCatalogTab.tsx` | Remains independent and untouched. `valdevra-packages-registry` plugin stays registered for backward compatibility. |
| Local `valdevra.js` & CMS workspace packages | **VERIFIED** | `packages/{types,core,server,react,cli}`, `packages/cms/*` (20 packages) | Real workspace packages (`@valdevra/*` v1.1.0, `@valdevra-cms/*` v1.0.0). |
| Dedicated Catalog area (`Catalog → Framework Packages`, tag `framework-package`) | **MISSING → IMPLEMENTED** | `src/catalog/frameworkPackagesCatalog.ts`, `src/components/admin/FrameworkPackagesCatalogTab.tsx`, `src/components/admin/CatalogView.tsx` | Inert metadata discovery only. Never executes or imports package code during browsing. |
| Account-owned package repository (upload, publish, download, private/published, backup/restore) | **MISSING → IMPLEMENTED** | `src/server/packageRegistryRoutes.ts`, `src/server/packageTarball.ts` | Uses Node built-ins (`zlib`, `crypto`, `fs`) — zero new external npm dependencies. |
| Internal npm-compatible registry (packument, tarball, publish, dist-tag, ping, Bearer auth) | **MISSING → IMPLEMENTED** | `src/server/packageRegistryRoutes.ts` (`/api/studio/npm/*`) | Verified directly against HTTP & local `npm` CLI commands in automated tests. |
| Project-scoped package repositories & isolated package storage | **MISSING → IMPLEMENTED** | `src/server/packageRegistryRoutes.ts`, `src/components/admin/projects/ProjectPackagesView.tsx` | Independent `.valdevra-data/projects/{projectId}/packages/` (`package.json`, `package-lock.json`, `.npmrc`, `downloads/`, `installed/`). |
| Dependency closure & strict offline/internal resolution | **MISSING → IMPLEMENTED** | `src/server/packageRegistryRoutes.ts` | Checks direct, transitive, peer, and optional dependencies with exact versions and `sha512` integrity; fails loudly on missing deps in internal-only mode with zero silent external fallback. |
| Project-scoped tokens & credential encryption | **VERIFIED / EXTENDED** | `src/server/studioAuth.ts`, `src/server/configVaultCrypto.ts`, `src/server/packageRegistryRoutes.ts` | Tokens stored solely as SHA-256 hashes; repo credentials encrypted with AES-256-GCM when `VALDEVRA_CONFIG_MASTER_KEY` is configured and never returned to frontend. |
| Untrusted lifecycle script execution in OS containers | **PROPOSED** | Deployment infrastructure boundary | Lifecycle scripts are detected, flagged, and **disabled by default** during upload/install. Isolated container execution requires external deployment orchestration. |

---

## 3. Target Architecture & Responsibility Separation

| Component | Responsibility |
| --- | --- |
| **Valdevra Studio** (`server.ts`) | Control plane: auth, accounts, global catalog, project provisioning, and policy enforcement. Never executes project packages. |
| **Studio Catalog** (`/admin/catalog/framework-packages`) | Inert discovery center tagged `framework-package`. Displays metadata, versions, compatibility, dependencies, provenance, and `Add Repository to Project`. |
| **Account Package Repository** (`/api/studio/packages/*`) | Account-owned publishing, `.tgz` uploads, downloads, visibility (`private`/`published`/`framework`/`imported`), dist-tags, backups/restore, migration rollback, and scoped tokens. |
| **Internal npm Registry** (`/api/studio/npm/*`) | Standard npm packument metadata, tarball streaming, `npm publish`, `npm dist-tag`, `npm ping`, and token auth. |
| **Artifact Storage** (`.valdevra-data/package-registry/artifacts/`) | Immutable `.tgz` archives indexed by safe package key and version (`409` on overwrite) with `sha512`, `sha1`, and `sha256` checksums. |
| **Project Package Manager** (`/api/studio/projects/:id/packages/*`) | Independent per-project repository registrations, sync, download, install (`INSTALLED_DISABLED` default), explicit enable/disable, update, rollback, uninstall, and project-local lockfiles. |
| **Master Plugin Registry** (`valdevra-packages-registry`, `MASTER_PLUGIN_CATALOG`) | Completely preserved and independent extension ecosystem. |
| **Projects** (`/admin/projects/:id/packages`) | Isolated environments with independent repositories, credentials, storage, versions, and audit history. |

---

## 4. Controlled Migration Plan & Rollback

1. **Source preservation:** `src/plugins/valdevra-packages-registry/catalog/packages150.ts` and all Master Plugin Registry APIs/records remain intact and unmodified.
2. **Inert projection:** `src/catalog/frameworkPackagesCatalog.ts` copies inert package metadata only (no controller, runtime, or side-effect execution) into the dedicated Catalog section with `category: 'framework-packages'`, `tag: 'framework-package'`, and `migratedFrom: 'valdevra-packages-registry'`.
3. **Zero side effects on existing projects:** Migration registers catalog metadata in `.valdevra-data/package-registry/state.json` ONLY. No repository is added to any existing project, no package is installed or activated anywhere, and root `package.json` / `node_modules` are untouched.
4. **Reversibility:** `GET /api/studio/packages/migration/status`, `POST /api/studio/packages/migration/rollback`, and `POST /api/studio/packages/migration/apply` track migrated package counts/IDs and permit reverting the migration metadata log cleanly without affecting Master Plugins or any project.

---

## 5. Risks & Mitigations

- **Migration Risk (duplicate or lost package IDs):** Stable original IDs are preserved; catalog projection verifies `150` unique migrated specs and `25` workspace packages with explicit provenance.
- **Studio Isolation Risk (project operation mutating Studio):** Project endpoints resolve storage strictly inside `.valdevra-data/projects/{safeProjectId}/packages/` using `path.resolve` containment checks, reject `..`/absolute paths, never call `npm install` in Studio root, and disable lifecycle scripts by default.
- **Cross-Project Isolation Risk:** Every project route requires authenticated Bearer token (`401`-before-`404`) and `authorizeProjectPermission` for the exact `:projectId`. Project-scoped package tokens are bound to a single `projectId`, scopes, and revocation state.
- **Supply-Chain Risk:** Every uploaded/published `.tgz` is validated for entry count, compressed/uncompressed size, traversal paths, symlinks/hardlinks, prototype pollution keys, valid package names, semver, and SRI `sha512` integrity. Published versions are strictly immutable (`409 Conflict`).
- **Backward Compatibility:** Existing `/admin/packages-registry` plugin route, `valdevra-packages-registry` plugin tests (`src/core/__tests__/packages-registry.vitest.test.ts`), Master Plugin Registry, 13 frontend themes, and `@cmsvaldevra/sdk` APIs remain completely untouched.

---

## 6. Files Affected

**New Files**
- `docs/FRAMEWORK_PACKAGES_CATALOG_MIGRATION.md`
- `src/catalog/frameworkPackagesCatalog.ts`
- `src/server/packageTarball.ts`
- `src/server/packageRegistryRoutes.ts`
- `src/components/admin/FrameworkPackagesCatalogTab.tsx`
- `src/components/admin/projects/ProjectPackagesView.tsx`
- `src/core/__tests__/framework-packages-ecosystem.vitest.test.ts`

**Modified Files (minimal, targeted edits)**
- `server.ts` (mount `mountPackageRegistryRoutes`)
- `src/core/routes.ts` (add `framework-packages` catalog tab & `project-packages` route)
- `src/catalog/catalogTaxonomy.ts` (add `framework-packages` primary section & overview filter)
- `src/catalog/catalogOrganization.ts` (add `framework-package` item kind)
- `src/core/pluginGuard.ts` (protect `/admin/catalog/framework-packages`)
- `src/components/admin/AdminShell.tsx` (Catalog submenu + Project Packages link)
- `src/components/admin/AdminRouter.tsx` (route breadcrumb & `ProjectPackagesView` lazy mount)
- `src/components/admin/CatalogView.tsx` (dedicated `Framework Packages` tab & overview tile)
- `src/components/admin/projects/ProjectOverviewView.tsx` (quick link card to `Packages`)
- `docs/VALDEVRA_STUDIO_AUDIT.md` (verification entry)

---

## 7. Official `@valdevra` Organization Standardization (2026-12-26)

- **Canonical Organization & Scope:** `Valdevra` (`@valdevra`). Exported via `VALDEVRA_ORGANIZATION_NAME` and `VALDEVRA_ORGANIZATION_SCOPE` in `src/catalog/frameworkPackagesCatalog.ts` and surfaced via `GET /api/studio/packages/organization` (`401`-before-`404`).
- **Disallowed Competing First-Party Scopes:** `@valdevra-studio`, `@valdevrajs`, `@valdevracms`, and `@valdevra-cms` are blocked for new uploads/publishes (`400 INVALID_FIRST_PARTY_SCOPE`).
- **Reserved Scope Protection:** First-party packages (`origin === 'framework'`) must use `@valdevra/*` (`400 INVALID_FIRST_PARTY_SCOPE`). Third-party imports (`origin === 'imported'`) attempting to claim `@valdevra/*` are rejected (`403 RESERVED_FIRST_PARTY_SCOPE`), while legitimate third-party scopes (e.g., `@vendor/helper`) keep their original scope with `isFirstParty: false`.
- **20 Preserved `@valdevra-cms/*` Compatibility Aliases:** Existing `packages/cms/*/package.json` files on disk are intentionally **not** renamed so workspace imports and all 20 independent package test suites remain intact. In the Catalog they carry `aliasStatus: 'compatibility-alias'`, `legacyWorkspaceName`, and planned `canonicalNpmName`:
  - `@valdevra-cms/shared` → `@valdevra/cms-shared`
  - `@valdevra-cms/validation` → `@valdevra/cms-validation`
  - `@valdevra-cms/logger` → `@valdevra/cms-logger`
  - `@valdevra-cms/cache` → `@valdevra/cms-cache`
  - `@valdevra-cms/config` → `@valdevra/cms-config`
  - `@valdevra-cms/storage` → `@valdevra/cms-storage`
  - `@valdevra-cms/permissions` → `@valdevra/cms-permissions`
  - `@valdevra-cms/users` → `@valdevra/cms-users`
  - `@valdevra-cms/content-types` → `@valdevra/cms-content-types`
  - `@valdevra-cms/content` → `@valdevra/cms-content`
  - `@valdevra-cms/media` → `@valdevra/cms-media`
  - `@valdevra-cms/navigation` → `@valdevra/cms-navigation`
  - `@valdevra-cms/seo` → `@valdevra/cms-seo`
  - `@valdevra-cms/scheduler` → `@valdevra/cms-scheduler`
  - `@valdevra-cms/themes` → `@valdevra/cms-themes`
  - `@valdevra-cms/extensions` → `@valdevra/cms-extensions`
  - `@valdevra-cms/api` → `@valdevra/cms-api`
  - `@valdevra-cms/projects` → `@valdevra/cms-projects`
  - `@valdevra-cms/valdevra` → `@valdevra/cms-valdevra`
  - `@valdevra-cms/core` → `@valdevra/cms-core`
- **Version Deprecation:** Added superadmin-only `POST /api/studio/packages/account/:pkgKey/:version/deprecate`, preserving immutable version history, recording `deprecate-version` in audit logs, and exposing `deprecated` in `GET /api/studio/npm/:name` packuments and real `npm view <pkg>@<ver> deprecated` CLI output.
- **Catalog UI:** Added `@valdevra` organization banner and badges, `Legacy Aliases (20)` filter, sort selector (`Name`, `Organization`, `Version`, `Recently Updated`), canonical identity and alias details in `Inspect`, **`Add Registry to Project`** button wording, official vs imported 3P badges, and inline `Deprecate` control in `My Account Repository`.

---

## 8. Verified npm CLI Compatibility Matrix & Account Repository Controls (2026-12-26)

| Operation | Status | Evidence |
| --- | --- | --- |
| `npm ping` | **VERIFIED** | HTTP `200` (`curl` & `npm ping` CLI test) |
| `npm publish` | **VERIFIED** | Real `npm publish` for `@valdevra/cli-smoke@1.0.0` & `@valdevra/cli-parent@1.0.0` |
| `npm view` / `npm view ... deprecated` | **VERIFIED** | Version & deprecation message read back via real `npm view` CLI |
| `npm dist-tag add / ls / rm` | **VERIFIED** | Add, list, and remove (`dist-tag-set` & `dist-tag-remove` audited) + inline UI controls |
| `npm install --ignore-scripts` (transitive) | **VERIFIED** | `@valdevra/cli-parent@1.0.0` pulls `@valdevra/cli-smoke@1.0.0` offline from internal registry |
| `npm ci --ignore-scripts` | **VERIFIED** | Deleted `node_modules` and reproduced both parent & transitive dependency from `package-lock.json` |
| `npm uninstall` | **VERIFIED** | Clean removal of `@valdevra/cli-parent` verified on disk |
| Aggregate Storage & Org Stats | **VERIFIED** | `GET /api/studio/packages/account` returns caller-scoped `stats` (`totalPackages`, `totalVersions`, `totalBytes`, `officialCount`, `importedCount`, `deprecatedVersions`, `totalDownloads`) |
| Arbitrary lifecycle script execution in OS containers | **UNSUPPORTED / PROPOSED** | Lifecycle scripts detected and disabled by default (`--ignore-scripts`) inside single-process sandbox |


