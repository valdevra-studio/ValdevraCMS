# ValdevraCMS Pro — Complete Theme & Plugin Developer Guide (`@cmsvaldevra/sdk` v1.0.0)

> **IMPORTANT — MANDATORY ACCEPTANCE NOTICE FOR ALL THEME & PLUGIN BUILDERS**
>
> To be accepted and installed by **ValdevraCMS Pro**, every user-built theme and plugin **must** follow these four non-negotiable rules:
>
> 1. **Keep the Exact Folder & File Structure**: Match the lowercase `kebab-case` folder name to `manifest.id` verbatim, keep all required files (`manifest.ts` + `index.tsx` for plugins; `manifest.ts` + `tokens.ts` + `customizer.ts` + `templates/index.tsx` + `index.tsx` for themes), include `export default`, and use `.valdevra.json` for browser-uploaded packages.
> 2. **Use Only the Official `@cmsvaldevra/sdk` v1.0.0 API**: Never import from `@valdevra/core`, `@valdevra/types`, `src/core/*`, `src/modules/*`, `src/server/*`, or sibling extensions. Declare every required permission inside `manifest.permissions`.
> 3. **Zero External Backend APIs**: ValdevraCMS Pro has **no** built-in external backend HTTP API routes. Raw `fetch()`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon()`, and `axios` calls are blocked as security errors. Optional public `https://` endpoints may **only** be added visually by an administrator in **Admin → Settings & Backup → External API Connections** (never store API keys or secrets inside extensions).
> 4. **Mandatory 6-Gate Security & Error Verification**: Every uploaded plugin or theme is checked automatically for manifest validity, XSS/payload safety, static source rules, dependencies or theme tokens/slots, an isolated sandbox runtime dry-run, and SHA-256 integrity before installation. Live activation failures roll back automatically when Core Pro auto-rollback is enabled.

---

## Table of Contents

1. [How ValdevraCMS Pro Works](#1-how-valdevracms-works)
2. [Plugin vs. Theme vs. Portable `.valdevra.json`](#2-plugin-vs-theme-vs-portable-valdevrajson)
3. [Three Ways to Install Your Extension](#3-three-ways-to-install-your-extension)
4. [Standard Folder Structures](#4-standard-folder-structures)
5. [Step-by-Step: Build a Plugin from Scratch](#5-step-by-step-build-a-plugin-from-scratch)
6. [Step-by-Step: Build a Theme from Scratch](#6-step-by-step-build-a-theme-from-scratch)
7. [UI Injection Slots (11 Zones + Wireframe)](#7-ui-injection-slots-11-zones--wireframe)
8. [Actions, Filters & Lifecycle Hooks](#8-actions-filters--lifecycle-hooks)
9. [All 25 Plugin Permissions (RBAC)](#9-all-25-plugin-permissions-rbac)
10. [All 15 Scoped Theme CSS Variables](#10-all-15-scoped-theme-css-variables)
11. [Strict Local-Only External API Policy](#11-strict-local-only-external-api-policy)
12. [Six-Gate Pre-Install Verification & Testing](#12-six-gate-pre-install-verification--testing)
13. [Common Rejections & Frequently Asked Questions](#13-common-rejections--frequently-asked-questions)

---

## 1. How ValdevraCMS Pro Works

ValdevraCMS Pro uses a **microkernel architecture powered by Valdevra.js Core (`@valdevra/core`)**. The core manages DI, VWF lifecycle modules, signals, telemetry, storage, users, roles, routing, hooks, and safety boundaries. Every theme and plugin lives outside the core and talks to it strictly through the single frozen `@cmsvaldevra/sdk` boundary (`src/sdk/index.ts`), so you never need to edit core files or import `@valdevra/core` directly, keeping extensions compatible across future CMS updates.

```text
┌──────────────────────────────────────────────────────────────────────┐
│              ValdevraCMS Pro Core (@valdevra/core + VWF)             │
│   DI · Signals · Content Engine · Media · Menus · RBAC · Storage     │
│   (Locked — extensions NEVER import @valdevra/core or src/core/*)    │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                        Frozen Single Boundary
                     ┌─────────────▼─────────────┐
                     │   @cmsvaldevra/sdk v1.0.0 │
                     │  (or window.ValdevraCMS)  │
                     └──────┬─────────────┬──────┘
                            │             │
        ┌───────────────────▼───┐     ┌───▼───────────────────┐
        │   Your Plugin         │     │   Your Theme          │
        │   src/plugins/<id>/   │     │   src/themes/<id>/    │
        └───────────────────────┘     └───────────────────────┘
                  │                               │
                  └───────────────┬───────────────┘
                                  ▼
                6-Gate Local Pre-Install Verifier
         (Schema · Security · Source · Tokens · Dry-Run · SHA-256)
```

---

## 2. Plugin vs. Theme vs. Portable `.valdevra.json`

| Comparison | Plugin (Features) | Theme (Design) | Portable `.valdevra.json` |
| --- | --- | --- | --- |
| **Best used for** | SEO tools, custom blocks, admin views, widgets, hooks, and content guardrails | Typography, colors, spacing, page layouts, headers, footers, dark mode | Sharing or uploading straight in the browser with zero rebuild |
| **Location / format** | `src/plugins/<plugin-id>/` | `src/themes/<theme-id>/` | `.valdevra.json` file or `.zip` containing `package.valdevra.json` |
| **Required files** | `manifest.ts` + `index.tsx` | `manifest.ts` + `tokens.ts` + `customizer.ts` + `templates/index.tsx` + `index.tsx` | Valid JSON with `packageFormat` set to `valdevra-external-plugin` or `valdevra-external-theme` |
| **Content access** | Read/write via `api.content` (permission-gated) | Read-only props passed into templates | Declarative slots, blocks, settings, tokens, layout & customizer |
| **Cleanup / swapping** | Deactivation automatically disposes every registration | Hot-swappable without altering any article or plugin | Stored in browser IndexedDB; upgrade in-place via SemVer bump |

---

## 3. Three Ways to Install Your Extension

1. **Browser Upload (`.valdevra.json`, folder, or `.zip`)**: Open **Admin → Plugins → My Plugins** (or **Themes → My Themes**), click **Upload Plugin / Upload Theme**, wait for all 6 local verification gates to pass, and click **Verify & Install**.
2. **Workspace Drop-In Auto-Discovery**: Drop your compliant folder into `src/plugins/<id>/` or `src/themes/<id>/` with `export default` in `index.tsx`. Inspect discovery status in **Admin → Plugins → Developer API → Folders & Auto-Discovery**.
3. **Runtime Browser Bridge (`window.ValdevraCMS`)**: After CMS boot, call `window.ValdevraCMS.registerExternalPlugin(plugin, { activate: true })` or `window.ValdevraCMS.registerExternalTheme(theme)`. Full contract validation runs automatically.

---

## 4. Standard Folder Structures

### Plugin (`src/plugins/<plugin-id>/`)

```text
src/plugins/acme-reading-guide/        <- Must match manifest.id (kebab-case)
├── manifest.ts                        <- REQUIRED: definePluginManifest(...)
├── index.tsx                          <- REQUIRED: export default defineValdevraPlugin(...)
├── settings.ts                        <- Optional: definePluginSettings(...) (auto Admin UI)
├── services.ts                        <- Optional: inter-plugin logic via api.services
├── hooks.ts                           <- Optional: action & filter handlers
├── types.ts                           <- Optional: shared TypeScript types
├── components/                        <- Optional: UI slot widgets, blocks, admin views
├── assets/                            <- Optional: self-contained SVG icons, images, CSS
├── locales/                           <- Optional: i18n JSON dictionaries (en, fr, es, de)
├── package.valdevra.json              <- Optional: portable browser installer package
└── README.md                          <- Optional: usage, permissions & changelog
```

### Theme (`src/themes/<theme-id>/`)

```text
src/themes/acme-journal/               <- Must match manifest.id (kebab-case)
├── manifest.ts                        <- REQUIRED: defineThemeManifest(...) with 6 slots
├── tokens.ts                          <- REQUIRED: all 15 scoped --valdevra-* tokens
├── customizer.ts                      <- REQUIRED: defineThemeCustomizer(...)
├── templates/
│   └── index.tsx                      <- REQUIRED: Shell, Home, Single, Page, Archive, Search, NotFound
├── index.tsx                          <- REQUIRED: export default defineValdevraTheme(...)
├── components/                        <- Optional: header, footer, navigation, card partials
├── assets/                            <- Optional: theme fonts, logos, thumbnails
├── locales/                           <- Optional: translation dictionaries
├── package.valdevra.json              <- Optional: portable browser installer package
└── README.md                          <- Optional: design tokens & customizer notes
```

---

## 5. Step-by-Step: Build a Plugin from Scratch

### Step 1: Create `src/plugins/acme-reading-guide/manifest.ts`

```ts
import { API_VERSION, definePluginManifest } from '@cmsvaldevra/sdk';

export const acmeReadingGuideManifest = definePluginManifest({
  id: 'acme-reading-guide',
  name: 'Acme Reading Guide',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Acme Studio',
  description: 'Displays a summary callout and tracks article reading highlights.',
  permissions: [
    'ui:slots',
    'ui:notify',
    'settings:read',
    'settings:write',
    'hooks:read',
    'storage:read',
    'storage:write',
  ],
});
```

### Step 2: Create `src/plugins/acme-reading-guide/settings.ts` (Optional Auto-Generated UI)

```ts
import { z } from 'zod';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { acmeReadingGuideManifest } from './manifest';

export const readingGuideSchema = z.object({
  headline: z.string().min(2).max(80),
  showWordCount: z.boolean(),
  wordsPerMinute: z.number().int().min(120).max(400),
});

export type ReadingGuideSettings = z.infer<typeof readingGuideSchema>;

export const readingGuideSettings = definePluginSettings({
  id: acmeReadingGuideManifest.id,
  title: 'Reading Guide Settings',
  description: 'Control the summary banner shown above published articles.',
  schema: readingGuideSchema,
  defaults: {
    headline: 'Quick Reading Summary',
    showWordCount: true,
    wordsPerMinute: 220,
  },
});
```

### Step 3: Create `src/plugins/acme-reading-guide/components/GuideBannerSlot.tsx`

Use scoped `--valdevra-*` variables so your widget adapts automatically to both light and dark themes.

```tsx
import React from 'react';
import { computeReadingTime, type ValdevraSlotComponentProps } from '@cmsvaldevra/sdk';
import type { ReadingGuideSettings } from '../settings';

export function createGuideBannerSlot(getSettings: () => ReadingGuideSettings) {
  return function GuideBannerSlot({ context }: ValdevraSlotComponentProps) {
    if (!context.entry || context.entry.typeId !== 'post') return null;

    const settings = getSettings();
    const reading = computeReadingTime(context.entry.blocks, {
      wordsPerMinute: settings.wordsPerMinute,
    });

    return (
      <aside
        aria-label={settings.headline}
        className="mb-6 border px-4 py-3 text-sm"
        style={{
          backgroundColor: 'var(--valdevra-surface)',
          borderColor: 'var(--valdevra-border)',
          borderRadius: 'var(--valdevra-radius-card)',
          color: 'var(--valdevra-text)',
        }}
      >
        <p className="font-semibold">{settings.headline}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          Estimated read: {reading.label}
          {settings.showWordCount ? ` · ${reading.words} words` : ''}
        </p>
      </aside>
    );
  };
}
```

### Step 4: Wire Everything in `src/plugins/acme-reading-guide/index.tsx`

```tsx
import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { acmeReadingGuideManifest } from './manifest';
import { readingGuideSettings, type ReadingGuideSettings } from './settings';
import { createGuideBannerSlot } from './components/GuideBannerSlot';

export const acmeReadingGuidePlugin = defineValdevraPlugin<ReadingGuideSettings>({
  manifest: acmeReadingGuideManifest,
  settings: readingGuideSettings,
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.beforeContent',
      priority: 15,
      Component: createGuideBannerSlot(ctx.getSettings),
    },
  ],
  hooks: {
    actions: [
      {
        hook: 'content:afterSave',
        handler: (api) => async (payload) => {
          api.logger.info('Article updated for reading guide', payload);
        },
      },
    ],
  },
  onInstall: async (api) => {
    await api.storage.set('installedAt', new Date().toISOString());
  },
  onUpdate: async (api, previousVersion) => {
    api.logger.info(`Upgraded from v${previousVersion}`);
  },
});

export default acmeReadingGuidePlugin;
```

### Step 5: Test Locally with `testValdevraPlugin()`

```ts
import { testValdevraPlugin } from '@cmsvaldevra/sdk';
import acmeReadingGuidePlugin from './index';

const session = await testValdevraPlugin(acmeReadingGuidePlugin);
console.log('Registered slots:', session.state.slots.length);
await session.deactivate(); // Verifies clean deactivation with zero leaks
```

---

## 6. Step-by-Step: Build a Theme from Scratch

### Step 1: `src/themes/acme-journal/manifest.ts`

```ts
import { API_VERSION, MANDATORY_THEME_SLOTS, defineThemeManifest } from '@cmsvaldevra/sdk';

export const acmeJournalManifest = defineThemeManifest({
  id: 'acme-journal',
  name: 'Acme Journal',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Acme Design',
  description: 'Clean editorial theme implementing all 6 mandatory slot zones.',
  supports: {
    darkMode: false,
    menus: ['primary', 'footer'],
    widgetAreas: [...MANDATORY_THEME_SLOTS],
  },
});
```

### Step 2: `src/themes/acme-journal/tokens.ts`

```ts
import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const acmeJournalTokens: ValdevraThemeTokens = {
  colors: {
    background: '#ffffff',
    surface: '#f8fafc',
    surfaceMuted: '#f1f5f9',
    text: '#0f172a',
    textMuted: '#475569',
    border: '#e2e8f0',
    accent: '#0f172a',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-playfair), Georgia, serif',
    bodyFont: 'var(--font-plus-jakarta), system-ui, sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: { containerMax: '1160px', sectionGap: '3rem' },
  radii: { card: '0.5rem', button: '0.375rem' },
};
```

### Step 3: `src/themes/acme-journal/customizer.ts`

```ts
import { z } from 'zod';
import { defineThemeCustomizer } from '@cmsvaldevra/sdk';

export const acmeJournalCustomizer = defineThemeCustomizer({
  schema: z.object({
    accentColor: z.string().min(4).max(32),
    containerWidth: z.enum(['1040px', '1200px', '1280px']),
    showSidebar: z.boolean(),
    heroEyebrow: z.string().max(80),
  }),
  defaults: {
    accentColor: '#0f172a',
    containerWidth: '1200px',
    showSidebar: true,
    heroEyebrow: 'Independent Editorial Dispatch',
  },
});
```

### Step 4: `src/themes/acme-journal/templates/index.tsx`

Export all 7 templates (`Shell`, `Home`, `Single`, `Page`, `Archive`, `Search`, `NotFound`), render all 6 `<ValdevraSlot />` zones inside `Shell`, render blocks via `<ThemeBlockRenderer />`, and resolve translations with `getLocalizedContent(entry, locale)`.

### Step 5: `src/themes/acme-journal/index.tsx`

```tsx
import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { acmeJournalManifest } from './manifest';
import { acmeJournalTokens } from './tokens';
import { acmeJournalCustomizer } from './customizer';
import { acmeJournalTemplates } from './templates';

export const acmeJournalTheme = defineValdevraTheme({
  manifest: acmeJournalManifest,
  tokens: acmeJournalTokens,
  customizerSchema: acmeJournalCustomizer.schema,
  customizerDefaults: acmeJournalCustomizer.defaults,
  templates: acmeJournalTemplates,
});

export default acmeJournalTheme;
```

---

## 7. UI Injection Slots (11 Zones + Wireframe)

```text
┌─────────────────────────────────────────────────────────────────────┐
│ [frontend.head]  (Invisible slot: JSON-LD structured data, meta)    │
├─────────────────────────────────────────────────────────────────────┤
│ HEADER · Site Title · Primary Menu · [frontend.header]              │
├─────────────────────────────────────────────────────────────────────┤
│ [frontend.beforeContent]  (Announcement bar, reading time, alerts)  │
├─────────────────────────────────────────────┬───────────────────────┤
│ MAIN CONTENT AREA                           │ SIDEBAR               │
│ · Home / Single / Page / Archive / Search   │ [frontend.sidebar]    │
│ · Blocks rendered by <ThemeBlockRenderer /> │ (TOC, newsletter CTA) │
├─────────────────────────────────────────────┴───────────────────────┤
│ [frontend.afterContent]  (Author bio, social share, related posts)  │
├─────────────────────────────────────────────┴───────────────────────┤
│ FOOTER · Footer Menu · Copyright · [frontend.footer]                │
└─────────────────────────────────────────────────────────────────────┘
```

- **Frontend (6 Mandatory)**: `frontend.head`, `frontend.header`, `frontend.beforeContent`, `frontend.sidebar`, `frontend.afterContent`, `frontend.footer`
- **Block Editor (2)**: `editor.toolbar`, `editor.sidebar`
- **Admin Console (3)**: `admin.dashboard.widgets`, `admin.topbar.actions`, `admin.sidebar.footer`

---

## 8. Actions, Filters & Lifecycle Hooks

- **Actions** (`api.hooks.addAction`, no return value): `kernel:booted`, `plugin:activated`, `plugin:updated`, `plugin:deactivated`, `theme:switched`, `settings:updated`, `content:afterSave`, `content:afterDelete`, `frontend:routeChanged`
- **Filters** (`api.hooks.addFilter`, must return transformed value or throw to reject): `content:beforeSave`, `frontend:renderMeta`, `editor:toolbarActions`
- **Plugin Lifecycle Methods**:
  1. `onInstall(api)` — First-time installation setup.
  2. `onActivate(api)` — Register slots, hooks, routes, blocks, settings, services, and commands. Auto-tracked by `DisposalRegistry`.
  3. `onUpdate(api, previousVersion)` — Triggered on SemVer upgrade; use `api.storage.migrate(version, fn)`.
  4. `onDeactivate(api)` — Runs right before automatic resource disposal.
  5. `onUninstall(api)` — Permanent removal cleanup.

---

## 9. All 25 Plugin Permissions (RBAC)

- **Content & Schema**: `content:read`, `content:write`, `content:schema`
- **UI & Navigation**: `ui:slots`, `ui:menus`, `ui:notify`, `commands:register`, `routes:admin`, `routes:public`
- **Block Editor**: `editor:blocks`, `editor:fields`
- **Settings & Storage**: `settings:read`, `settings:write`, `storage:read`, `storage:write` (2 MB default isolated quota per plugin; configurable `256 KB – 8192 KB` in Core Pro)
- **Hooks & Services**: `hooks:read`, `hooks:write`, `services:register`, `services:consume`
- **Auth, Media & Menus**: `auth:read`, `auth:manage`, `media:read`, `media:write`, `menus:read`, `menus:write`

---

## 10. All 15 Scoped Theme CSS Variables

Scoped automatically under `[data-valdevra-surface="frontend"]`:

- **Colors**: `--valdevra-bg`, `--valdevra-surface`, `--valdevra-surface-muted`, `--valdevra-text`, `--valdevra-text-muted`, `--valdevra-border`, `--valdevra-accent`, `--valdevra-accent-text`
- **Typography**: `--valdevra-font-display`, `--valdevra-font-body`, `--valdevra-font-mono`
- **Spacing**: `--valdevra-container-max`, `--valdevra-section-gap`
- **Radii**: `--valdevra-radius-card`, `--valdevra-radius-button`

---

## 11. Strict Local-Only External API Policy

- ValdevraCMS Pro has **zero** built-in external backend HTTP API routes.
- Direct `fetch()`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon()`, and `axios` calls inside themes or plugins are flagged as blocking security errors.
- Only an administrator (`settings:write`) may visually add public `https://` API base URLs inside **Admin → Settings & Backup → External API Connections** (no secrets or API keys stored; `http://`, `localhost`, private IP ranges, `*.local`, and `*.internal` are rejected).
- Plugins may read the enabled list via `api.settings.getAllowedExternalApis()` and check any URL with `api.security.isExternalApiAllowed(url)`.

---

## 12. Six-Gate Pre-Install Verification & Testing

Every uploaded plugin or theme runs locally through `verifyExtensionBeforeInstall()`:

1. **Manifest & Package Schema** — Valid `packageFormat`, kebab-case ID, SemVer `version`, compatible `apiVersion`, and expected kind.
2. **Payload Security & External API Scan** — Recursive XSS/script, unsafe URL, prototype key, and external URL allowlist check.
3. **Static Source Code Audit** — Blocks core/sibling imports, `eval()`, `new Function()`, `innerHTML`, and raw network clients.
4. **Dependencies or Theme Token Audit** — Checks circular plugin DAGs or all 15 safe `--valdevra-*` tokens & 6 mandatory slots.
5. **Isolated Sandbox Dry-Run** — Activates inside a disposable in-memory kernel to catch runtime exceptions before install.
6. **Integrity & Checksum Verification** — Verifies deterministic SHA-256 checksum & optional publisher signature.

If live activation throws after passing pre-install checks, the kernel automatically rolls back every registration and restores the previous state (configurable via **Core Pro → Auto-Rollback**, along with max upload size cap `1–20 MB` and strict pre-install verification).

---

## 13. Common Rejections & Frequently Asked Questions

- **Folder name doesn't match `manifest.id`**: Rename one so both match verbatim in lowercase `kebab-case`.
- **Importing from `@valdevra/core`, `src/core/*`, or another plugin**: Import only from `@cmsvaldevra/sdk`. Share logic across plugins via `api.services.register/get` and `api.hooks`.
- **Missing permission (`VALDEVRA_PERMISSION_DENIED`)**: Add the exact permission to `manifest.permissions`.
- **Upgrading a plugin/theme**: Keep the same `manifest.id`, bump `manifest.version` (e.g., `1.0.0` → `1.1.0`), and upload — `onUpdate(api, previousVersion)` runs automatically.
- **Interactive Docs Inside Admin**: Open **Admin → Docs** (`/admin/docs`) to read these tutorials interactively, search all 27 SDK namespaces, use the pre-install readiness checklist, and download offline Markdown guides with one click.
