# Dashboard Themes, Widget Catalog & RBAC Enforcement

This document describes the live administration architecture implemented inside `ValdevraCMS`.

## Catalog Widget Tabs

The admin Catalog exposes two dedicated widget tabs using the existing route system (`src/core/routes.ts`):

- **Website Widgets** (`/admin/catalog/website-widgets`): 12 theme-adaptive frontend widgets (`src/catalog/widgetsCatalog.ts`) covering hero, content, conversion, media, review/commerce, navigation, and editorial slots. Selecting a website theme restyles every live preview using that theme's real `tokens.colors`, `tokens.radii.card`, and `tokens.typography.displayFont`.
- **Dashboard Widgets** (`/admin/catalog/dashboard-widgets`): 14 administration widgets combining the 7 core widgets (`CORE_DASHBOARD_WIDGET_REGISTRY`) with 7 live-data adaptive widgets (`AdaptiveDashboardWidgets.tsx`):
  - `dash-publishing-pulse` — Publishing Velocity Pulse
  - `dash-editorial-queue` — Editorial Review Queue
  - `dash-media-spotlight` — Media Asset Spotlight
  - `dash-seo-readiness` — SEO & Slug Readiness
  - `dash-plugin-matrix` — Extension & Theme Matrix
  - `dash-activity-timeline` — Live Activity & Audit Feed
  - `dash-content-calendar` — Upcoming Schedule Strip

All dashboard widget metrics read strictly from `KernelSnapshot` (no fabricated counters).

## Dashboard Layout Customization

Users with `settings:write` permission can click **Edit Layout** on `/admin` to:

- Reorder visible widgets (`ArrowUp` / `ArrowDown`)
- Toggle width (`Half` / `Full`)
- Hide or restore widgets
- Add compatible widgets from `DASHBOARD_WIDGET_CATALOG`
- Switch visual style preset (**Theme Default**, **Minimal Hairline**, **Elevated Card**, **Accent Top Rail**), persisted per dashboard theme ID in `localStorage` (`valdevra:dashboard-widget-style:<themeId>`)
- Restore defaults via `kernel.resetDashboardPreferences(themeId)`

Layout order and visibility persist via `kernel.updateDashboardPreferences(themeId, prefs)` validated against `DashboardPreferencesSchema`.

## Themes Navigation

The **Themes** sidebar section consolidates dashboard theme management under a single **Dashboard Themes** link (`/admin/themes/dashboard`), which stays active on `/admin/dashboard-theme` as well. Configurator shortcuts in the top navigation bar, compact icon rail, and dashboard quick actions are labeled **Configure** / **Configure Dashboard**.

## Kernel-Level RBAC Enforcement

Mutating methods on `ValdevraKernel` enforce permissions directly (in addition to UI gating):

| Permission | Guarded Methods |
|---|---|
| `content:write` | `saveEntry`, `rollbackEntryRevision`, `deleteEntry`, `bulkUpdateEntriesStatus`, `bulkDeleteEntries` |
| `content:schema` | `saveCustomContentType`, `deleteCustomContentType` |
| `media:write` | `addMediaItem`, `updateMediaItem`, `deleteMediaItem` |
| `menus:write` | `saveMenu`, `deleteMenu` |
| `auth:manage` | `saveRole`, `deleteRole`, `saveUser`, `deleteUser` |
| `settings:write` | `importBackup`, `updateDashboardPreferences`, `resetDashboardPreferences`, theme/plugin activation methods |

> **Architecture note**: The browser admin workspace currently persists to `IndexedDBAdapter` (with cross-tab sync), while the Express server exposes runtime/content/manifest/SSR endpoints via `createCmsValdevraRuntime`.
