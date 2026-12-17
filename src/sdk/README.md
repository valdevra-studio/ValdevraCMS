# `@cmsvaldevra/sdk` — ValdevraCMS Pro Official Extension SDK (`v1.0.0`)

> **IMPORTANT — MANDATORY ACCEPTANCE NOTICE**
>
> Every plugin and theme built for **ValdevraCMS Pro** must keep the **exact same folder structure** documented below, use **only the official `@cmsvaldevra/sdk` API**, and include **zero external backend API calls**. Any package that breaks structure rules, bypasses the SDK, calls raw `fetch()`/`XMLHttpRequest`/`WebSocket`/`axios`, contains unsafe scripts, or throws errors during the isolated dry-run is **automatically blocked before installation**. Optional public `https://` APIs may only be added visually by an administrator in **Admin → Settings & Backup → External API Connections**.

`@cmsvaldevra/sdk` is the **single, official bridge** between the ValdevraCMS Pro microkernel and all themes and plugins. Every extension — internal or third-party — must import exclusively from `@cmsvaldevra/sdk` so extensions remain strictly isolated from core internals and compatible across future CMS updates.

---

## 1. Golden Architectural Rules

1. **Zero Core Imports**: Never import from `src/core/*`, `src/modules/*`, or `src/server/*`. Use `@cmsvaldevra/sdk` exclusively.
2. **Zero Sibling Extension Imports**: Never import directly from another plugin (`src/plugins/<other>`) or theme (`src/themes/<other>`). Share capabilities exclusively through `api.services.register/get` and `api.hooks`.
3. **Strict Naming & Matching IDs**: Folder names under `src/plugins/<id>/` and `src/themes/<id>/` must be lowercase `kebab-case` and match `manifest.id` verbatim.
4. **Default Entry Export**: Every extension's `index.tsx` must include `export default` built with `defineValdevraPlugin()` or `defineValdevraTheme()` for zero-edit auto-discovery.
5. **Least-Privilege Permissions**: Declare only the permissions your plugin needs inside `manifest.permissions`. Missing declarations throw `ValdevraPermissionError` (`VALDEVRA_PERMISSION_DENIED`).
6. **SemVer & API Versioning**: Pin `version` (`X.Y.Z`) and `apiVersion` (`1.0.0`). The host accepts extensions whose `apiVersion` matches the host major version and whose minor version is `<=` the host minor version.
7. **Self-Contained Assets & Locales**: Store extension icons, stylesheets, SVGs, and translations inside each extension's own `assets/` and `locales/` subdirectories.
8. **Frontend CSS Isolation**: Themes must reference scoped `--valdevra-*` custom properties under `[data-valdevra-surface="frontend"]` so admin dashboard styling is never affected.

---

## 2. Standard Folder Structures

### Plugin (`src/plugins/<plugin-id>/`)

| Path | Required | Purpose |
| --- | --- | --- |
| `manifest.ts` | **Yes** | `definePluginManifest({ id, name, version, author, description, permissions })` |
| `index.tsx` | **Yes** | Entry point with `export default defineValdevraPlugin({ ... })` |
| `types.ts` | Optional | Shared domain types & service key constants |
| `settings.ts` | Optional | `definePluginSettings({ id, title, schema, defaults })` (Zod auto-generates admin UI) |
| `services.ts` | Optional | Business logic exposed via `api.services.register()` |
| `hooks.ts` | Optional | Action & filter lifecycle hook bindings |
| `components/` | Optional | React components for UI slots, editor blocks, and admin/public routes |
| `assets/` | Optional | Self-contained static assets, SVGs, and scoped styles |
| `locales/` | Optional | i18n JSON/TS translation dictionaries (`en.json`, `fr.json`, `es.json`, `de.json`) |
| `package.valdevra.json` | Optional | Portable external installer package for instant JSON upload |
| `README.md` | Optional | Extension usage, permissions, hooks, and changelog |

### Theme (`src/themes/<theme-id>/`)

| Path | Required | Purpose |
| --- | --- | --- |
| `manifest.ts` | **Yes** | `defineThemeManifest({ id, name, version, supports })` |
| `tokens.ts` | **Yes** | Complete `ValdevraThemeTokens` object mapped to 15 `--valdevra-*` CSS variables |
| `customizer.ts` | **Yes** | `defineThemeCustomizer({ schema, defaults })` (Zod live Theme Settings UI) |
| `templates/index.tsx` | **Yes** | Exports `Shell`, `Home`, `Single`, `Page`, `Archive`, `Search`, and `NotFound` |
| `index.tsx` | **Yes** | Entry point with `export default defineValdevraTheme({ ... })` |
| `components/` | Optional | Modular header, footer, navigation, and entry card partials |
| `assets/` | Optional | Theme logos, thumbnails, fonts, and scoped assets |
| `locales/` | Optional | Theme translation dictionaries |
| `package.valdevra.json` | Optional | Portable external theme package |
| `README.md` | Optional | Design tokens, slots, and customizer documentation |

---

## 3. Core SDK Capabilities

- **Lifecycle Hooks**: `onInstall(api)`, `onActivate(api)`, `onUpdate(api, previousVersion)`, `onDeactivate(api)`, `onUninstall(api)`.
- **Content API (`api.content`)**: `registerContentType`, `listContentTypes`, `query`, `count`, `getById`, `getBySlug`, `save`, `delete`.
- **Settings API (`api.settings`)**: `registerSettingsSchema`, `get`, `update`, `getSiteSettings`, `getThemeConfig`.
- **RBAC & Auth (`api.auth`)**: `registerPermission`, `can`, `requirePermission`, `getCurrentUser`, `getCurrentRole`, `getRoles`, `listUsers`.
- **Routing (`api.routes`)**: `registerAdminRoute`, `registerPublicRoute`, `navigate`.
- **UI Injection (`api.ui`)**: `registerSlot` (11 slot zones), `registerAdminMenuItem`, `notify`.
- **Editor (`api.editor`)**: `registerBlock`, `registerFieldType`.
- **Commands (`api.commands`)**: `registerCommand` (global `Ctrl+K` palette).
- **Hooks (`api.hooks`)**: `addAction`, `doAction`, `addFilter`, `applyFilters`, `applyFiltersAsync` (isolated engine with recursion guard).
- **Scoped Versioned Storage (`api.storage`)**: `getSchemaVersion`, `get`, `set`, `remove`, `keys`, `clear`, `migrate` (2 MB isolated quota per plugin).
- **i18n (`api.i18n`)**: `getDefaultLocale`, `getSupportedLocales`, `getLocalizedContent`.
- **Runtime Introspection (`api.runtime`)**: `getActiveThemeId`, `isPluginActive`, `listActivePluginIds`, `isApiCompatible`.
- **Media & Menus (`api.media`, `api.menus`)**: Full read/write access gated by permissions.
- **Security & Diagnostics (`api.security`, `api.logger`)**: Always-available XSS sanitizers (`sanitizeHtml`, `sanitizeUrl`) and structured kernel logging.

---

## 4. Three Zero-Friction Ways to Install an External Extension

1. **Workspace Drop-In Auto-Discovery**: Place a compliant folder in `src/plugins/<id>/` or `src/themes/<id>/` exporting `default` from `index.tsx`. ValdevraCMS Pro discovers, validates, and loads it automatically without editing core files.
2. **Portable Package (`.valdevra.json`)**: Import directly inside **Admin → Plugins → Developer API → Validator & Importer**. Validated via Zod and persisted in IndexedDB across reloads.
3. **Runtime JavaScript Bridge (`window.ValdevraCMS`)**: Call `window.ValdevraCMS.registerExternalPlugin(plugin, options)` or `window.ValdevraCMS.registerExternalTheme(theme, options)` from any external script.

---

## 5. Local-Only SDK Exports, Interactive Docs & Pre-Install Verification

ValdevraCMS Pro runs strictly locally with **zero external backend HTTP API routes**:

- Open **Admin → Docs** (`/admin/docs`) for the complete beginner-to-Pro guide: step-by-step plugin and theme tutorials, visual architecture and slot wireframes, searchable SDK API explorer (all 27 namespaces), 25-permission glossary, interactive pre-install readiness checklist, standardized error codes, FAQ, and one-click offline Markdown downloads.
- Read `docs/VALDEVRA_SDK_GUIDE.md` inside this repository for the full copy-ready Markdown walkthrough.
- Export the JSON spec, `CMSVALDEVRA-SDK-HANDBOOK.md`, `valdevra-sdk.d.ts`, Draft 2020-12 JSON Schemas, and `llms.txt` directly from **Admin → Plugins → Developer API → SDK Types & Runtime**.
- Optional external HTTPS endpoints are blocked by default and may **only** be added visually by an administrator in **Admin → Settings & Backup → External API Connections**.
- Every user-built plugin and theme automatically passes the 6-gate local `verifyExtensionBeforeInstall()` security and runtime error dry-run before installation (with automatic rollback on activation error).

