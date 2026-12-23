import {
  API_VERSION,
  MANDATORY_EXTENSION_NOTICE,
  MANDATORY_THEME_SLOTS,
  STANDARD_CMS_HOOKS,
  STANDARD_CSS_TOKENS,
  STANDARD_PLUGIN_API_DOCS,
  STANDARD_PLUGIN_SLOTS,
  STANDARD_PLUGIN_STRUCTURE,
  STANDARD_THEME_STRUCTURE,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  type ValdevraPermission,
} from '@cmsvaldevra/sdk';

export interface TutorialStep {
  id: string;
  step: string;
  title: string;
  filePath: string;
  summary: string;
  whyItMatters: string;
  tips: readonly string[];
  code?: string;
  language?: string;
}

export interface PermissionDocItem {
  permission: ValdevraPermission;
  category:
    | 'Content & Schema'
    | 'UI & Navigation'
    | 'Block Editor'
    | 'Settings & Storage'
    | 'Hooks & Services'
    | 'Auth, Media & Menus';
  risk: 'Low' | 'Medium' | 'High';
  purpose: string;
  methods: string;
}

export interface SlotDocItem {
  name: string;
  surface: 'Frontend (Mandatory)' | 'Block Editor' | 'Admin Console';
  location: string;
  bestUsedFor: string;
}

export interface HookDocItem {
  name: string;
  kind: 'Action' | 'Filter';
  whenFired: string;
  payload: string;
  exampleUse: string;
}

export interface LifecycleStageDoc {
  step: string;
  method: string;
  signature: string;
  whenCalled: string;
  bestPractice: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface ChecklistItem {
  id: string;
  target: 'both' | 'plugin' | 'theme';
  label: string;
  detail: string;
}

export const ARCHITECTURE_OVERVIEW_ASCII = `┌──────────────────────────────────────────────────────────────────────┐
│              ValdevraCMS Pro Core (@valdevra/core + VWF)             │
│   DI · Signals · Content Engine · Media · Menus · RBAC · Storage     │
│   (Locked — extensions NEVER import @valdevra/core or src/core/*)    │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                        Frozen Single Boundary
                     ┌─────────────▼─────────────┐
                     │   @cmsvaldevra/sdk v${API_VERSION} │
                     │  (or window.ValdevraCMS)  │
                     └──────┬─────────────┬──────┘
                            │             │
        ┌───────────────────▼───┐     ┌───▼───────────────────┐
        │   Your Plugin         │     │   Your Theme          │
        │   src/plugins/<id>/   │     │   src/themes/<id>/    │
        │   · manifest.ts       │     │   · manifest.ts       │
        │   · settings.ts       │     │   · tokens.ts (15)    │
        │   · components/       │     │   · customizer.ts     │
        │   · index.tsx         │     │   · templates/ (7)    │
        │   · package.valdevra  │     │   · index.tsx         │
        │     .json (optional)  │     │   · package.valdevra  │
        └───────────────────────┘     └───────────────────────┘
                  │                               │
                  └───────────────┬───────────────┘
                                  ▼
                6-Gate Local Pre-Install Verifier
         (Schema · Security · Source · Tokens · Dry-Run · SHA-256)
         Zero external backend HTTP APIs · Auto-rollback on error`;

export const PLUGIN_FOLDER_ASCII = `src/plugins/acme-reading-guide/        <- Must match manifest.id (kebab-case)
├── manifest.ts                        <- REQUIRED: id, name, version, apiVersion, permissions
├── index.tsx                          <- REQUIRED: export default defineValdevraPlugin({ ... })
├── settings.ts                        <- Optional: Zod schema (auto-builds Admin settings UI)
├── services.ts                        <- Optional: Reusable logic exposed via api.services
├── hooks.ts                           <- Optional: Action & filter handlers
├── types.ts                           <- Optional: Shared TypeScript interfaces
├── components/                        <- Optional: Slot widgets, editor blocks, admin pages
│   └── GuideBannerSlot.tsx
├── assets/                            <- Optional: Self-contained SVG icons, images, CSS
├── locales/                           <- Optional: Translation JSON dictionaries (en, fr, es, de)
├── package.valdevra.json              <- Optional: Portable bundle for instant browser upload
└── README.md                          <- Optional: Installation notes, permissions, changelog`;

export const THEME_FOLDER_ASCII = `src/themes/acme-journal/               <- Must match manifest.id (kebab-case)
├── manifest.ts                        <- REQUIRED: id, name, version, apiVersion, supports (6 slots)
├── tokens.ts                          <- REQUIRED: All 15 scoped --valdevra-* design tokens
├── customizer.ts                      <- REQUIRED: Zod schema + defaults for live Theme Settings
├── templates/                         <- REQUIRED: All 7 page templates
│   └── index.tsx                      <- Exports Shell, Home, Single, Page, Archive, Search, NotFound
├── index.tsx                          <- REQUIRED: export default defineValdevraTheme({ ... })
├── components/                        <- Optional: Header, footer, navigation, article card partials
├── assets/                            <- Optional: Self-contained fonts, thumbnails, logos
├── locales/                           <- Optional: Theme UI translation dictionaries
├── package.valdevra.json              <- Optional: Portable bundle for instant browser upload
└── README.md                          <- Optional: Design system & customizer notes`;

export const FRONTEND_SLOTS_WIREFRAME = `┌─────────────────────────────────────────────────────────────────────┐
│ [frontend.head]  (Invisible slot: JSON-LD structured data, meta)    │
├─────────────────────────────────────────────────────────────────────┤
│ HEADER · Site Title · Primary Menu · [frontend.header]              │
├─────────────────────────────────────────────────────────────────────┤
│ [frontend.beforeContent]  (Announcement bar, reading time, alerts)  │
├─────────────────────────────────────────────┬───────────────────────┤
│ MAIN CONTENT AREA                           │ SIDEBAR               │
│ · Home / Single / Page / Archive / Search   │ [frontend.sidebar]    │
│ · Blocks rendered by <ThemeBlockRenderer /> │ (TOC, newsletter CTA, │
│                                             │  related links)       │
├─────────────────────────────────────────────┴───────────────────────┤
│ [frontend.afterContent]  (Author bio, social share, related posts)  │
├─────────────────────────────────────────────────────────────────────┤
│ FOOTER · Footer Menu · Copyright · [frontend.footer]                │
└─────────────────────────────────────────────────────────────────────┘`;

export const DECISION_COMPARISON = [
  {
    aspect: 'Best used for',
    plugin: 'Adding features: SEO tools, forms, custom blocks, admin pages, widgets, hooks, and content guardrails.',
    theme: 'Controlling appearance: typography, color palette, spacing, page layouts, headers, footers, and dark mode.',
    portable: 'Sharing or uploading a plugin/theme straight inside the browser without rebuilding the app.',
  },
  {
    aspect: 'Location or format',
    plugin: 'Folder at src/plugins/<plugin-id>/',
    theme: 'Folder at src/themes/<theme-id>/',
    portable: 'Single file ending in .valdevra.json or a .zip archive containing package.valdevra.json.',
  },
  {
    aspect: 'Required files',
    plugin: 'manifest.ts + index.tsx (with export default)',
    theme: 'manifest.ts + tokens.ts + customizer.ts + templates/index.tsx + index.tsx',
    portable: 'Valid JSON with packageFormat: "valdevra-external-plugin" or "valdevra-external-theme".',
  },
  {
    aspect: 'Can touch site content?',
    plugin: 'Yes, via api.content / api.media / api.menus when permissions are declared.',
    theme: 'Read-only rendering of entries, menus, media, and customizer values passed via props.',
    portable: 'Plugins support slots, blocks, settings, and hooks; themes support tokens, layout, and customizer.',
  },
  {
    aspect: 'How switching/removal works',
    plugin: 'Deactivating automatically removes every registered hook, slot, route, block, command, and timer.',
    theme: 'Swapping themes changes design immediately without altering a single article or plugin.',
    portable: 'Stored locally in browser IndexedDB, upgradable in-place by bumping SemVer version.',
  },
] as const;

export const INSTALL_METHODS = [
  {
    step: '01',
    title: 'Browser Upload (.valdevra.json or .zip)',
    audience: 'Fastest for non-technical admins & external builders',
    steps: [
      'Open Admin → Plugins → My Plugins (or Themes → My Themes) and click Upload Plugin / Upload Theme.',
      'Drop your .valdevra.json file, select a .zip bundle, pick an extension folder, or paste raw JSON.',
      'Wait for all 6 local verification gates to report PASS (errors are explained line-by-line if blocked).',
      'Click Verify & Install. Your extension saves inside local browser storage and persists across reloads.',
    ],
  },
  {
    step: '02',
    title: 'Workspace Drop-In Auto-Discovery',
    audience: 'Best for full custom React & TypeScript components',
    steps: [
      'Place your folder inside src/plugins/<id>/ or src/themes/<id>/ matching manifest.id verbatim.',
      'Export your extension as export default from index.tsx using defineValdevraPlugin or defineValdevraTheme.',
      'Keep every import pointing strictly to @cmsvaldevra/sdk (never @valdevra/core, src/core/*, or sibling folders).',
      'Open Admin → Plugins → Developer API → Folders & Auto-Discovery to verify zero-error compliance.',
    ],
  },
  {
    step: '03',
    title: 'Runtime JavaScript Bridge (window.ValdevraCMS)',
    audience: 'Useful for dynamic runtime scripts & testing',
    steps: [
      'Once ValdevraCMS Pro finishes booting, read const sdk = window.ValdevraCMS.',
      'Build your extension with sdk.defineValdevraPlugin(...) or sdk.defineValdevraTheme(...).',
      'Call sdk.registerExternalPlugin(plugin, { activate: true }) or sdk.registerExternalTheme(theme).',
      'The kernel runs full contract validation before registering or activating the extension.',
    ],
  },
] as const;

export const PLUGIN_STEP_BY_STEP: readonly TutorialStep[] = [
  {
    id: 'plugin-step-1',
    step: 'Step 1',
    title: 'Create a self-contained folder with a kebab-case ID',
    filePath: 'src/plugins/acme-reading-guide/',
    summary:
      'Pick a unique lowercase identifier using only letters, numbers, and single hyphens (for example, acme-reading-guide). Prefix with your studio or project name to avoid collisions with built-in valdevra-* plugins.',
    whyItMatters:
      'ValdevraCMS Pro rejects folders whose name does not match manifest.id verbatim, and blocks any external plugin attempting to reuse a reserved core ID or set isCoreModule: true.',
    tips: [
      'Use lowercase letters, digits, and hyphens only (example: northwind-faq-blocks).',
      'Keep all helper files, icons, styles, and translations inside this single folder.',
      'Never create files inside src/core/ or edit core CMS files to make a plugin work.',
    ],
  },
  {
    id: 'plugin-step-2',
    step: 'Step 2',
    title: 'Create the plugin manifest & declare permissions',
    filePath: 'src/plugins/acme-reading-guide/manifest.ts',
    summary:
      'Every plugin starts with manifest.ts using definePluginManifest(). It tells ValdevraCMS Pro who built the plugin, which SemVer version it is, which SDK version it targets, and the exact list of capabilities it is allowed to use.',
    whyItMatters:
      'The frozen API proxy checks manifest.permissions before executing every protected call. Calling an undeclared method throws ValdevraPermissionError (VALDEVRA_PERMISSION_DENIED). Request only what you genuinely need.',
    tips: [
      'Always use API_VERSION imported from @cmsvaldevra/sdk (currently 1.0.0).',
      'Bump version using SemVer (1.0.0 -> 1.1.0 for new features, 1.0.1 for bug fixes) so upgrades trigger onUpdate().',
      'Optional dependencies map lets you require another plugin version range (circular dependencies are blocked).',
    ],
    language: 'ts',
    code: `import { API_VERSION, definePluginManifest } from '@cmsvaldevra/sdk';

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
});`,
  },
  {
    id: 'plugin-step-3',
    step: 'Step 3',
    title: 'Add an auto-generated Admin settings form (optional)',
    filePath: 'src/plugins/acme-reading-guide/settings.ts',
    summary:
      'Define a Zod object schema and default values with definePluginSettings(). ValdevraCMS Pro automatically turns your schema into a clean, validated form inside Admin → Plugins → My Plugins → Settings — no custom form boilerplate needed.',
    whyItMatters:
      'Type-safe defaults ensure your plugin always runs smoothly on first activation even before the administrator configures any options.',
    tips: [
      'Supported Zod types include z.string(), z.number(), z.boolean(), and z.enum([...]).',
      'Set sensible min/max bounds so administrators get helpful inline validation.',
      'Your settings ID must match your manifest.id.',
    ],
    language: 'ts',
    code: `import { z } from '@/src/valdevra/zodCompat';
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
});`,
  },
  {
    id: 'plugin-step-4',
    step: 'Step 4',
    title: 'Build your UI slot widget using scoped theme tokens',
    filePath: 'src/plugins/acme-reading-guide/components/GuideBannerSlot.tsx',
    summary:
      'Write standard React components for any of the 11 UI slots. Style frontend widgets using --valdevra-* CSS variables so your plugin automatically matches whichever theme the site owner activates — light or dark.',
    whyItMatters:
      'Every slot is wrapped inside a ValdevraErrorBoundary. Even if a widget throws, the rest of the website stays online and administrators get a clear recovery button.',
    tips: [
      'Use var(--valdevra-surface), var(--valdevra-border), var(--valdevra-text), and var(--valdevra-radius-card).',
      'Use computeReadingTime() from @cmsvaldevra/sdk instead of writing fragile word-count regexes.',
      'Sanitize any untrusted HTML or links with api.security.sanitizeHtml() / sanitizeUrl().',
    ],
    language: 'tsx',
    code: `import React from 'react';
import {
  computeReadingTime,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { ReadingGuideSettings } from '../settings';

export function createGuideBannerSlot(getSettings: () => ReadingGuideSettings) {
  return function GuideBannerSlot({ context }: ValdevraSlotComponentProps) {
    if (!context.entry || context.entry.typeId !== 'post') {
      return null;
    }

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
          {settings.showWordCount ? \` · \${reading.words} words\` : ''}
        </p>
      </aside>
    );
  };
}`,
  },
  {
    id: 'plugin-step-5',
    step: 'Step 5',
    title: 'Connect slots, hooks, and lifecycle inside index.tsx',
    filePath: 'src/plugins/acme-reading-guide/index.tsx',
    summary:
      'Use defineValdevraPlugin() inside index.tsx and export it as export default. Register settings, slots, hooks, blocks, routes, services, or commands cleanly — the kernel tracks and disposes every single one automatically when deactivated.',
    whyItMatters:
      'ValdevraCMS Pro auto-discovery requires export default in index.tsx. You never need to manually track unsubscribe functions when using api.* inside onActivate or defineValdevraPlugin.',
    tips: [
      'Use ctx.getSettings() to always read the freshest validated settings values.',
      'Use api.storage.migrate(targetVersion, fn) inside onUpdate() to safely upgrade saved plugin data.',
      'Never call raw fetch(), XMLHttpRequest, WebSocket, or axios anywhere in your plugin.',
    ],
    language: 'tsx',
    code: `import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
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
    api.logger.info(\`Upgraded from v\${previousVersion}\`);
  },
});

export default acmeReadingGuidePlugin;`,
  },
  {
    id: 'plugin-step-6',
    step: 'Step 6',
    title: 'Test, validate, and upload safely',
    filePath: 'package.valdevra.json / .zip',
    summary:
      'Before shipping your plugin, run an isolated test using testValdevraPlugin() from @cmsvaldevra/sdk, export a portable .valdevra.json or .zip kit from Developer API, and verify it passes all 6 local security and error checks inside Admin → Plugins → Upload Plugin.',
    whyItMatters:
      'Catching missing permissions, unsafe HTML, or throwing hooks during local verification guarantees instant zero-error installation for every user.',
    tips: [
      'Use Admin → Plugins → Developer API → Scaffold & Copy Builder to generate a working starter kit in one click.',
      'Check the Validator & Importer tab to inspect your exact folder layout before zipping.',
      'When releasing an update, keep the exact same manifest.id and increment manifest.version.',
    ],
    language: 'ts',
    code: `import { testValdevraPlugin } from '@cmsvaldevra/sdk';
import acmeReadingGuidePlugin from './index';

async function runQuickTest() {
  const session = await testValdevraPlugin(acmeReadingGuidePlugin);

  // Confirm slot was registered properly
  if (session.state.slots.length !== 1) {
    throw new Error('Expected 1 frontend.beforeContent slot');
  }

  // Trigger clean deactivation and verify zero leaked resources
  await session.deactivate();
  console.log('Plugin passed dry-run test cleanly.');
}`,
  },
];

export const THEME_STEP_BY_STEP: readonly TutorialStep[] = [
  {
    id: 'theme-step-1',
    step: 'Step 1',
    title: 'Create a dedicated theme folder matching manifest.id',
    filePath: 'src/themes/acme-journal/',
    summary:
      'Create a folder under src/themes/<theme-id>/ using lowercase kebab-case. Keep all fonts, thumbnails, tokens, templates, and sub-components inside this folder so the theme is 100% portable and hot-swappable.',
    whyItMatters:
      'ValdevraCMS Pro swaps themes live without modifying database content or reloading plugins. Strict folder isolation prevents styles from leaking into the Admin dashboard.',
    tips: [
      'Choose a clear name like acme-journal or studio-mono (never reuse valdevra-core-theme).',
      'Always keep tokens.ts, customizer.ts, and templates/index.tsx as separate canonical files.',
      'Store theme images or local SVG marks inside assets/.',
    ],
  },
  {
    id: 'theme-step-2',
    step: 'Step 2',
    title: 'Define the theme manifest & declare all 6 slot zones',
    filePath: 'src/themes/acme-journal/manifest.ts',
    summary:
      'Use defineThemeManifest() to declare theme metadata, dark-mode posture, supported menu slots (primary and footer), and all 6 mandatory frontend widgetAreas so every active plugin knows where it can render.',
    whyItMatters:
      'If a theme omits any of the 6 MANDATORY_THEME_SLOTS, SEO metadata, announcement bars, reading time, author bios, or newsletter widgets break when the user switches themes.',
    tips: [
      'Spread [...MANDATORY_THEME_SLOTS] directly into supports.widgetAreas so you can never miss one.',
      'Pin apiVersion: API_VERSION and valid SemVer version (e.g. 1.0.0).',
      'Declare both primary and footer menus so existing site navigation transfers seamlessly.',
    ],
    language: 'ts',
    code: `import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  defineThemeManifest,
} from '@cmsvaldevra/sdk';

export const acmeJournalManifest = defineThemeManifest({
  id: 'acme-journal',
  name: 'Acme Journal',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Acme Design',
  description: 'Clean editorial theme with high-contrast serif headings and 6 plugin slots.',
  supports: {
    darkMode: false,
    menus: ['primary', 'footer'],
    widgetAreas: [...MANDATORY_THEME_SLOTS],
  },
});`,
  },
  {
    id: 'theme-step-3',
    step: 'Step 3',
    title: 'Supply all 15 scoped --valdevra-* design tokens',
    filePath: 'src/themes/acme-journal/tokens.ts',
    summary:
      'Export a complete ValdevraThemeTokens object defining 8 colors, 3 font stacks, 2 spacing values, and 2 border radii. ValdevraCMS Pro mounts these automatically onto [data-valdevra-surface="frontend"] as --valdevra-* CSS variables.',
    whyItMatters:
      'Plugins read these exact variables to blend into your theme automatically. Gate 4 blocks unsafe CSS values like url(...), expression(), or @import to protect site security.',
    tips: [
      'Keep body text contrast >= 4.5:1 against background and surface colors (check with Theme Token Auditor).',
      'Keep accentText clearly readable on top of accent (white on dark accents, dark ink on bright accents).',
      'Never style [data-valdevra-surface="admin"] from inside a theme.',
    ],
    language: 'ts',
    code: `import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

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
  spacing: {
    containerMax: '1160px',
    sectionGap: '3rem',
  },
  radii: {
    card: '0.5rem',
    button: '0.375rem',
  },
};`,
  },
  {
    id: 'theme-step-4',
    step: 'Step 4',
    title: 'Define live Theme Customizer options',
    filePath: 'src/themes/acme-journal/customizer.ts',
    summary:
      'Use defineThemeCustomizer() with a Zod schema and defaults. Site owners can tweak these options in real time inside Admin → Themes → Customize without editing source files.',
    whyItMatters:
      'Changes to accentColor and containerWidth sync live with --valdevra-accent and --valdevra-container-max across the storefront and plugin widgets.',
    tips: [
      'Include accentColor, containerWidth, and showSidebar for a familiar admin experience.',
      'Provide clean defaults matching your tokens.ts values.',
    ],
    language: 'ts',
    code: `import { z } from '@/src/valdevra/zodCompat';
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
});`,
  },
  {
    id: 'theme-step-5',
    step: 'Step 5',
    title: 'Implement all 7 templates & render all 6 <ValdevraSlot /> zones',
    filePath: 'src/themes/acme-journal/templates/index.tsx',
    summary:
      'Export Shell, Home, Single, Page, Archive, Search, and NotFound. Render blocks using <ThemeBlockRenderer />, resolve multi-language entries with getLocalizedContent(), and build slot context with buildThemeSlotContext().',
    whyItMatters:
      'Rendering all 6 <ValdevraSlot /> elements inside Shell guarantees every compliant plugin works on your theme immediately. Using <ThemeBlockRenderer /> ensures custom plugin blocks render automatically too.',
    tips: [
      'Always pass buildThemeSlotContext(props) to <ValdevraSlot /> so plugins see the active entry and pathname.',
      'Use navigateValdevra(href) or standard links for smooth client-side navigation.',
      'Include a clean empty state on Archive and Search when zero entries match.',
    ],
    language: 'tsx',
    code: `import React from 'react';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  getLocalizedContent,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
  type ValdevraThemeTemplates,
} from '@cmsvaldevra/sdk';

function Shell(props: ValdevraThemeShellProps) {
  const slotCtx = buildThemeSlotContext(props);
  const showSidebar = Boolean(props.customizer.showSidebar ?? true);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
        fontFamily: 'var(--valdevra-font-body)',
      }}
    >
      <ValdevraSlot name="frontend.head" context={slotCtx} />

      <header className="border-b px-6 py-4" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="mx-auto flex items-center justify-between gap-6" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
          <a href="/" className="text-lg font-bold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
            {props.siteSettings.siteTitle}
          </a>
          <ValdevraSlot name="frontend.header" context={slotCtx} />
        </div>
      </header>

      <div className="mx-auto w-full flex-1 px-6 py-10" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
        <ValdevraSlot name="frontend.beforeContent" context={slotCtx} />
        <div className={showSidebar ? 'grid grid-cols-1 lg:grid-cols-12 gap-10' : ''}>
          <main className={showSidebar ? 'lg:col-span-8 min-w-0' : 'min-w-0'}>
            {props.children}
          </main>
          {showSidebar ? (
            <aside className="lg:col-span-4 space-y-6">
              <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
            </aside>
          ) : null}
        </div>
        <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
      </div>

      <footer className="border-t px-6 py-8 text-xs" style={{ borderColor: 'var(--valdevra-border)', color: 'var(--valdevra-text-muted)' }}>
        <div className="mx-auto flex flex-col gap-4" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
          <ValdevraSlot name="frontend.footer" context={slotCtx} />
          <p>{props.siteSettings.siteTitle} · Built on ValdevraCMS Pro</p>
        </div>
      </footer>
    </div>
  );
}

function Single({ entry, locale, blocks, sanitizeHtml, sanitizeUrl }: ValdevraThemeTemplateProps) {
  if (!entry) return <p>Entry not found.</p>;
  const localized = getLocalizedContent(entry, locale);
  return (
    <article className="space-y-6">
      <h1 className="text-3xl font-bold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        {localized.title}
      </h1>
      <ThemeBlockRenderer
        blocks={localized.blocks}
        definitions={blocks}
        sanitizeHtml={sanitizeHtml}
        sanitizeUrl={sanitizeUrl}
      />
    </article>
  );
}

export const acmeJournalTemplates: ValdevraThemeTemplates = {
  Shell,
  Home: ({ entries }) => (
    <section className="space-y-4">
      {entries.map((item) => (
        <article key={item.id} className="border-b pb-4" style={{ borderColor: 'var(--valdevra-border)' }}>
          <a href={item.slug} className="text-xl font-semibold hover:underline">{item.title}</a>
        </article>
      ))}
    </section>
  ),
  Single,
  Page: Single,
  Archive: ({ entries }) => (
    <section className="space-y-3">
      {entries.length === 0 ? <p>No published entries yet.</p> : entries.map((e) => (
        <div key={e.id}><a href={e.slug} className="font-semibold hover:underline">{e.title}</a></div>
      ))}
    </section>
  ),
  Search: ({ entries, searchQuery }) => (
    <section className="space-y-3">
      <h1 className="text-2xl font-bold">Results for &ldquo;{searchQuery ?? ''}&rdquo;</h1>
      <p className="text-sm">{entries.length} matching entries.</p>
    </section>
  ),
  NotFound: () => (
    <section className="py-12 space-y-2">
      <h1 className="text-2xl font-bold">Page Not Found</h1>
      <a href="/" className="text-sm underline">Return home</a>
    </section>
  ),
};`,
  },
  {
    id: 'theme-step-6',
    step: 'Step 6',
    title: 'Export default from index.tsx & certify tokens',
    filePath: 'src/themes/acme-journal/index.tsx',
    summary:
      'Combine manifest, tokens, customizer, and templates with defineValdevraTheme() and export as default. Run the Theme Token Auditor inside Developer API to verify WCAG contrast ratios, then export a .valdevra.json or .zip kit to share.',
    whyItMatters:
      'A single default export keeps auto-discovery predictable and zero-config across future ValdevraCMS Pro releases.',
    tips: [
      'Always test switching between your theme and another theme in Admin → Themes → My Themes.',
      'Check your storefront at both desktop (1440px) and mobile (390px) widths.',
    ],
    language: 'tsx',
    code: `import { defineValdevraTheme } from '@cmsvaldevra/sdk';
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

export default acmeJournalTheme;`,
  },
];

export const PERMISSIONS_GLOSSARY: readonly PermissionDocItem[] = [
  { permission: 'content:read', category: 'Content & Schema', risk: 'Low', purpose: 'Query, count, and read posts, pages, and revisions.', methods: 'api.content.query, count, getById, getBySlug, listRevisions' },
  { permission: 'content:write', category: 'Content & Schema', risk: 'High', purpose: 'Create, update, publish, duplicate, restore, or delete content entries.', methods: 'api.content.save, publish, batchSave, duplicate, delete' },
  { permission: 'content:schema', category: 'Content & Schema', risk: 'High', purpose: 'Register new custom content types (e.g., Docs, Products, Events).', methods: 'api.content.registerContentType' },
  { permission: 'ui:slots', category: 'UI & Navigation', risk: 'Low', purpose: 'Inject React widgets into any of the 11 frontend, editor, or admin slots.', methods: 'api.ui.registerSlot' },
  { permission: 'ui:menus', category: 'UI & Navigation', risk: 'Low', purpose: 'Add sidebar navigation links inside the Admin dashboard.', methods: 'api.ui.registerAdminMenuItem' },
  { permission: 'ui:notify', category: 'UI & Navigation', risk: 'Low', purpose: 'Show clean toast notifications to the active admin user.', methods: 'api.ui.notify' },
  { permission: 'commands:register', category: 'UI & Navigation', risk: 'Low', purpose: 'Add quick actions to the global Ctrl+K Command Palette.', methods: 'api.commands.registerCommand' },
  { permission: 'routes:admin', category: 'UI & Navigation', risk: 'Medium', purpose: 'Register dedicated full-page admin views (supports :param and *).', methods: 'api.routes.registerAdminRoute' },
  { permission: 'routes:public', category: 'UI & Navigation', risk: 'Medium', purpose: 'Register custom public storefront URL routes.', methods: 'api.routes.registerPublicRoute' },
  { permission: 'editor:blocks', category: 'Block Editor', risk: 'Low', purpose: 'Register custom drag-and-drop content blocks with editor & renderer.', methods: 'api.editor.registerBlock' },
  { permission: 'editor:fields', category: 'Block Editor', risk: 'Low', purpose: 'Register custom metadata field inputs for content schemas.', methods: 'api.editor.registerFieldType' },
  { permission: 'settings:read', category: 'Settings & Storage', risk: 'Low', purpose: 'Read plugin settings, site settings, theme config, and visual external API allowlist.', methods: 'api.settings.get, getSiteSettings, getThemeConfig, getAllowedExternalApis' },
  { permission: 'settings:write', category: 'Settings & Storage', risk: 'Medium', purpose: 'Register a Zod settings schema and persist plugin configuration changes.', methods: 'api.settings.registerSettingsSchema, update' },
  { permission: 'storage:read', category: 'Settings & Storage', risk: 'Low', purpose: 'Read key-value records from your plugin’s isolated storage bucket.', methods: 'api.storage.get, keys, getSchemaVersion, getUsage' },
  { permission: 'storage:write', category: 'Settings & Storage', risk: 'Medium', purpose: 'Write, atomically update, migrate, or clear isolated storage (2 MB quota).', methods: 'api.storage.set, update, remove, clear, migrate' },
  { permission: 'hooks:read', category: 'Hooks & Services', risk: 'Low', purpose: 'Subscribe to lifecycle actions and filters safely.', methods: 'api.hooks.addAction, addFilter' },
  { permission: 'hooks:write', category: 'Hooks & Services', risk: 'Medium', purpose: 'Emit custom action events or run filter pipelines across plugins.', methods: 'api.hooks.doAction, applyFilters, applyFiltersAsync' },
  { permission: 'services:register', category: 'Hooks & Services', risk: 'Medium', purpose: 'Expose a typed helper API for other plugins to consume safely.', methods: 'api.services.register' },
  { permission: 'services:consume', category: 'Hooks & Services', risk: 'Low', purpose: 'Consume a service registered by another active plugin.', methods: 'api.services.get, list' },
  { permission: 'auth:read', category: 'Auth, Media & Menus', risk: 'Low', purpose: 'Inspect the signed-in user, active role, and role/user directory.', methods: 'api.auth.getCurrentUser, getCurrentRole, can, getRoles, listUsers' },
  { permission: 'auth:manage', category: 'Auth, Media & Menus', risk: 'High', purpose: 'Register custom RBAC permissions for admin route & action gating.', methods: 'api.auth.registerPermission' },
  { permission: 'media:read', category: 'Auth, Media & Menus', risk: 'Low', purpose: 'List uploaded images and media assets inside plugins and block editors.', methods: 'api.media.list' },
  { permission: 'media:write', category: 'Auth, Media & Menus', risk: 'Medium', purpose: 'Add new media items or delete assets from the Media Library.', methods: 'api.media.add, remove' },
  { permission: 'menus:read', category: 'Auth, Media & Menus', risk: 'Low', purpose: 'Read configured site navigation menus.', methods: 'api.menus.list' },
  { permission: 'menus:write', category: 'Auth, Media & Menus', risk: 'Medium', purpose: 'Create or update primary and footer navigation menus.', methods: 'api.menus.save' },
];

export const SLOTS_DOC_LIST: readonly SlotDocItem[] = [
  { name: 'frontend.head', surface: 'Frontend (Mandatory)', location: 'Top of Shell wrapper (non-visual)', bestUsedFor: 'JSON-LD structured data, canonical metadata, analytics markers' },
  { name: 'frontend.header', surface: 'Frontend (Mandatory)', location: 'Inside site header bar', bestUsedFor: 'Language switcher, compact search triggers, header buttons' },
  { name: 'frontend.beforeContent', surface: 'Frontend (Mandatory)', location: 'Above main page/article column', bestUsedFor: 'Announcement banners, breadcrumbs, reading time bars' },
  { name: 'frontend.sidebar', surface: 'Frontend (Mandatory)', location: 'Adjacent sidebar rail', bestUsedFor: 'Table of contents, newsletter signup cards, author spotlights' },
  { name: 'frontend.afterContent', surface: 'Frontend (Mandatory)', location: 'Directly below article body', bestUsedFor: 'Author bio card, social share buttons, related reading CTA' },
  { name: 'frontend.footer', surface: 'Frontend (Mandatory)', location: 'Inside site footer', bestUsedFor: 'Legal notices, newsletter strips, attribution badges' },
  { name: 'editor.toolbar', surface: 'Block Editor', location: 'Top toolbar of the entry editor', bestUsedFor: 'Live word count, reading duration, quick validation triggers' },
  { name: 'editor.sidebar', surface: 'Block Editor', location: 'Inspector panel beside editor', bestUsedFor: 'SEO score analyzer, schema preview, content checklists' },
  { name: 'admin.dashboard.widgets', surface: 'Admin Console', location: 'Dashboard overview grid', bestUsedFor: 'Traffic summary, editorial queue widgets, quick KPIs' },
  { name: 'admin.topbar.actions', surface: 'Admin Console', location: 'Sticky admin header (right side)', bestUsedFor: 'Compact single-line utility actions' },
  { name: 'admin.sidebar.footer', surface: 'Admin Console', location: 'Bottom of admin navigation rail', bestUsedFor: 'Small workspace notices or shortcut widgets' },
];

export const HOOKS_DOC_LIST: readonly HookDocItem[] = [
  { name: 'kernel:booted', kind: 'Action', whenFired: 'Right after the microkernel finishes loading state, theme, and active plugins.', payload: '{ safeMode, activeThemeId }', exampleUse: 'Initialize cached summaries or log startup diagnostics.' },
  { name: 'plugin:activated', kind: 'Action', whenFired: 'Immediately after any plugin completes onActivate().', payload: '{ pluginId, version }', exampleUse: 'Detect when a companion plugin becomes available.' },
  { name: 'plugin:updated', kind: 'Action', whenFired: 'After an existing plugin is upgraded to a higher SemVer version.', payload: '{ pluginId, previousVersion, version }', exampleUse: 'Refresh derived indexes after an extension upgrade.' },
  { name: 'plugin:deactivated', kind: 'Action', whenFired: 'After a plugin is deactivated and its resources are purged.', payload: '{ pluginId }', exampleUse: 'Clear soft UI references to an optional service.' },
  { name: 'theme:switched', kind: 'Action', whenFired: 'When an administrator activates a different storefront theme.', payload: '{ previousThemeId, activeThemeId }', exampleUse: 'Show a confirmation toast or refresh theme preview cache.' },
  { name: 'settings:updated', kind: 'Action', whenFired: 'When site settings or a plugin’s Zod settings are saved.', payload: '{ settingsId, values }', exampleUse: 'Invalidate scoped cache entries when options change.' },
  { name: 'content:afterSave', kind: 'Action', whenFired: 'After a post or page is created or updated in storage.', payload: '{ entry }', exampleUse: 'Update local search index or recalculate word-count stats.' },
  { name: 'content:afterDelete', kind: 'Action', whenFired: 'After a content entry is permanently removed.', payload: '{ entryId }', exampleUse: 'Clean up plugin storage metadata referencing that entry.' },
  { name: 'frontend:routeChanged', kind: 'Action', whenFired: 'When a visitor navigates to a different public route.', payload: '{ pathname }', exampleUse: 'Increment local page-view analytics counter.' },
  { name: 'content:beforeSave', kind: 'Filter', whenFired: 'Right before saving a content entry (must return entry or throw to block).', payload: 'entry: ValdevraContentEntry', exampleUse: 'Auto-generate slugs, require excerpts on publish, enforce title rules.' },
  { name: 'frontend:renderMeta', kind: 'Filter', whenFired: 'Before storefront meta tags are assembled for the active route.', payload: 'meta: Record<string, string>', exampleUse: 'Inject SEO title suffix, canonical URL, or description tags.' },
  { name: 'editor:toolbarActions', kind: 'Filter', whenFired: 'When constructing the Block Editor toolbar action list.', payload: 'actions: unknown[]', exampleUse: 'Append a custom editorial formatting or check button.' },
];

export const LIFECYCLE_STAGES: readonly LifecycleStageDoc[] = [
  {
    step: '01',
    method: 'onInstall',
    signature: 'onInstall?(api: ValdevraPluginAPI): void | Promise<void>',
    whenCalled: 'Runs once the very first time a plugin is installed on a site.',
    bestPractice: 'Seed default records inside api.storage or record the initial install timestamp.',
  },
  {
    step: '02',
    method: 'onActivate',
    signature: 'onActivate(api: ValdevraPluginAPI): void | Promise<void>',
    whenCalled: 'Runs every time the CMS boots with this plugin enabled, or when enabled manually.',
    bestPractice: 'Register settings schemas, UI slots, hooks, routes, blocks, services, and commands here. Every registration is auto-tracked by DisposalRegistry.',
  },
  {
    step: '03',
    method: 'onUpdate',
    signature: 'onUpdate?(api: ValdevraPluginAPI, previousVersion: string): void | Promise<void>',
    whenCalled: 'Runs automatically when an upgraded package has a newer SemVer version than the stored one.',
    bestPractice: 'Run idempotent data migrations using api.storage.migrate(targetVersion, transformer).',
  },
  {
    step: '04',
    method: 'onDeactivate',
    signature: 'onDeactivate?(api: ValdevraPluginAPI): void | Promise<void>',
    whenCalled: 'Runs right before DisposalRegistry removes all hooks, slots, routes, jobs, and timers.',
    bestPractice: 'Keep user data intact so re-enabling restores configuration seamlessly.',
  },
  {
    step: '05',
    method: 'onUninstall',
    signature: 'onUninstall?(api: ValdevraPluginAPI): void | Promise<void>',
    whenCalled: 'Runs when an administrator permanently removes an external plugin package.',
    bestPractice: 'Clear temporary caches or call api.storage.clear() if no residual data should remain.',
  },
];

export const DEVELOPER_FAQ: readonly FaqItem[] = [
  {
    id: 'faq-external-api',
    question: 'Can my plugin or theme call an external backend API?',
    answer:
      'Not directly. ValdevraCMS Pro has zero external backend HTTP API routes, and raw fetch(), XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon(), and axios calls are flagged as blocking security errors. If a site administrator explicitly wants to authorize a public HTTPS API, they add it visually in Admin → Settings & Backup → External API Connections. Your plugin can inspect approved endpoints via api.settings.getAllowedExternalApis() and api.security.isExternalApiAllowed(url). Never store API keys, tokens, or passwords inside an extension.',
  },
  {
    id: 'faq-plugin-talk',
    question: 'How do two plugins communicate without importing each other?',
    answer:
      'Direct sibling imports (such as importing from ../other-plugin) are strictly forbidden so plugins never break when another extension is disabled. Instead, Plugin A declares services:register and calls api.services.register("seo:analyzer", helper), and Plugin B declares services:consume and calls api.services.get("seo:analyzer") (checking for undefined in case Plugin A is off). You can also communicate loosely via api.hooks actions and filters.',
  },
  {
    id: 'faq-crash',
    question: 'What happens if my plugin or theme throws an error at runtime?',
    answer:
      'First, Gate 5 executes an isolated sandbox dry-run before installation even completes, blocking extensions that throw on activation. Second, if a live activation fails during upload, ValdevraCMS Pro automatically rolls back every registration and restores the previous state. Third, every rendered UI slot and plugin route is wrapped inside a ValdevraErrorBoundary so a single broken widget never blanks out the page.',
  },
  {
    id: 'faq-assets',
    question: 'Where should I store images, SVG icons, stylesheets, and translations?',
    answer:
      'Place static files inside your extension’s own assets/ directory and translations inside locales/ (for example, en.json, fr.json, es.json, de.json). Use createTranslator() from @cmsvaldevra/sdk or getLocalizedContent(entry, locale) to resolve multi-language strings cleanly.',
  },
  {
    id: 'faq-upgrade',
    question: 'How do I release version 1.1.0 of an already installed plugin or theme?',
    answer:
      'Keep the exact same manifest.id, increment manifest.version (for example, 1.0.0 → 1.1.0), and upload the new .valdevra.json or .zip bundle. The installer detects the existing ID, runs all 6 verification gates on the new version, performs an in-place upgrade, and calls onUpdate(api, "1.0.0"). If the upgrade fails activation, the prior version is automatically restored.',
  },
  {
    id: 'faq-storage-limit',
    question: 'How much data can a plugin save in api.storage?',
    answer:
      'Each plugin receives its own isolated key-value storage bucket capped at 2 MB by default (configurable from 256 KB to 8192 KB inside Core Pro settings; read dynamically via api.storage.maxBytes) so no single extension can exhaust browser storage or read another plugin’s data. Use api.storage.getUsage() to monitor byte usage and api.cache for short-lived in-memory TTL caching.',
  },
  {
    id: 'faq-safemode',
    question: 'How do administrators recover if they ever need to pause all plugins?',
    answer:
      'ValdevraCMS Pro includes Safe Mode (available from the Dashboard). Booting in Safe Mode temporarily pauses all non-core plugins and loads the clean valdevra-core-theme fallback without deleting any content, themes, or plugin settings.',
  },
  {
    id: 'faq-ai-builder',
    question: 'Can I share one file with an external developer or team so they follow every rule?',
    answer:
      'Yes! Use the Offline Documentation Downloads section at the bottom of Docs Hub to download CMSVALDEVRA-COMPLETE-BUILDER-GUIDE.md or copy the Mandatory Compliance Notice with one click. It includes the exact folder tree, SDK boundary, permission list, token table, and 6 verification gates in a single file.',
  },
];

export const PRE_SUBMIT_CHECKLIST: readonly ChecklistItem[] = [
  { id: 'chk-id', target: 'both', label: 'Folder name matches manifest.id in lowercase kebab-case', detail: 'Example: src/plugins/acme-banner/ has id: "acme-banner".' },
  { id: 'chk-semver', target: 'both', label: 'Valid SemVer version & apiVersion: "1.0.0"', detail: 'Use X.Y.Z formatting (e.g. 1.0.0) and API_VERSION from @cmsvaldevra/sdk.' },
  { id: 'chk-default', target: 'both', label: 'index.tsx includes export default', detail: 'Required for zero-edit auto-discovery and folder verification.' },
  { id: 'chk-sdk-only', target: 'both', label: 'All imports come exclusively from @cmsvaldevra/sdk (plus React/Zod)', detail: 'Zero imports from @valdevra/core, @valdevra/types, src/core/*, src/modules/*, src/server/*, or sibling extensions.' },
  { id: 'chk-no-net', target: 'both', label: 'Zero raw fetch(), XMLHttpRequest, WebSocket, EventSource, sendBeacon, or axios', detail: 'No hidden external backend calls or hardcoded API keys/secrets.' },
  { id: 'chk-xss', target: 'both', label: 'Zero inline <script> tags, eval(), new Function(), or unsanitized HTML', detail: 'Sanitize dynamic HTML/URLs with api.security.sanitizeHtml & sanitizeUrl.' },
  { id: 'chk-perms', target: 'plugin', label: 'Every api.* call is declared inside manifest.permissions', detail: 'Least privilege — remove unused permissions flagged by the auditor.' },
  { id: 'chk-tokens-plugin', target: 'plugin', label: 'Frontend plugin widgets use --valdevra-* CSS variables', detail: 'Adapts cleanly when site owners switch between light and dark themes.' },
  { id: 'chk-dryrun', target: 'plugin', label: 'Dry-run tested with testValdevraPlugin() and zero leaked disposables', detail: 'Confirms onActivate() and onDeactivate() finish cleanly without errors.' },
  { id: 'chk-slots', target: 'theme', label: 'All 6 mandatory frontend.* <ValdevraSlot /> zones rendered in Shell', detail: 'head, header, beforeContent, sidebar, afterContent, and footer.' },
  { id: 'chk-15tokens', target: 'theme', label: 'All 15 --valdevra-* tokens supplied with safe CSS & WCAG >= 4.5:1 contrast', detail: 'No url(), expression(), or @import values inside tokens.ts.' },
  { id: 'chk-7templates', target: 'theme', label: 'All 7 templates exported (Shell, Home, Single, Page, Archive, Search, NotFound)', detail: 'Uses <ThemeBlockRenderer /> for blocks and getLocalizedContent() for i18n.' },
];

export function getSamplePluginPackageJson(): string {
  const pkg = createStarterExternalPluginPackage({
    id: 'acme-reading-guide',
    name: 'Acme Reading Guide',
    author: 'Acme Studio',
    description: 'Displays a helpful reading summary above articles using @cmsvaldevra/sdk.',
    rich: false,
  });
  return JSON.stringify(pkg, null, 2);
}

export function getSampleThemePackageJson(): string {
  const pkg = createStarterExternalThemePackage({
    id: 'acme-journal',
    name: 'Acme Journal',
    author: 'Acme Design',
    description: 'Clean high-contrast editorial theme with scoped --valdevra-* tokens.',
    variant: 'editorial',
  });
  return JSON.stringify(pkg, null, 2);
}

export function buildCompleteBeginnerToProGuideMarkdown(): string {
  const pluginSteps = PLUGIN_STEP_BY_STEP.map((s) => {
    const codeBlock = s.code ? `\n\n\`\`\`${s.language ?? 'ts'}\n${s.code}\n\`\`\`` : '';
    return `### ${s.step}: ${s.title} (\`${s.filePath}\`)\n${s.summary}\n\n**Why it matters:** ${s.whyItMatters}\n\n${s.tips.map((t) => `- ${t}`).join('\n')}${codeBlock}`;
  }).join('\n\n---\n\n');

  const themeSteps = THEME_STEP_BY_STEP.map((s) => {
    const codeBlock = s.code ? `\n\n\`\`\`${s.language ?? 'ts'}\n${s.code}\n\`\`\`` : '';
    return `### ${s.step}: ${s.title} (\`${s.filePath}\`)\n${s.summary}\n\n**Why it matters:** ${s.whyItMatters}\n\n${s.tips.map((t) => `- ${t}`).join('\n')}${codeBlock}`;
  }).join('\n\n---\n\n');

  const permTable = PERMISSIONS_GLOSSARY.map(
    (p) => `| \`${p.permission}\` | ${p.category} | ${p.risk} | ${p.purpose} |`
  ).join('\n');

  const slotTable = SLOTS_DOC_LIST.map(
    (s) => `| \`${s.name}\` | ${s.surface} | ${s.location} | ${s.bestUsedFor} |`
  ).join('\n');

  const hookTable = HOOKS_DOC_LIST.map(
    (h) => `| \`${h.name}\` | ${h.kind} | ${h.whenFired} | ${h.exampleUse} |`
  ).join('\n');

  const tokenTable = STANDARD_CSS_TOKENS.map(
    (t) => `| \`${t.variable}\` | \`${t.tokenPath}\` | ${t.purpose} |`
  ).join('\n');

  const gateTable = MANDATORY_EXTENSION_NOTICE.gates.map(
    (g) => `| ${g.step} | ${g.title} | ${g.description} | ${g.blocksOn} |`
  ).join('\n');

  const faqText = DEVELOPER_FAQ.map((f) => `### ${f.question}\n${f.answer}`).join('\n\n');

  return `# ValdevraCMS Pro — Complete Theme & Plugin Developer Guide (\`@cmsvaldevra/sdk\` v${API_VERSION})

> **IMPORTANT — MANDATORY ACCEPTANCE NOTICE**
> ${MANDATORY_EXTENSION_NOTICE.subheadline}

---

## 1. How ValdevraCMS Pro Works

\`\`\`text
${ARCHITECTURE_OVERVIEW_ASCII}
\`\`\`

- **Total SDK Namespaces**: ${STANDARD_PLUGIN_API_DOCS.length}
- **Mandatory Theme Slots**: ${MANDATORY_THEME_SLOTS.length} (${STANDARD_PLUGIN_SLOTS.frontend.join(', ')})
- **Total UI Injection Slots**: ${SLOTS_DOC_LIST.length}
- **Core Actions / Filters**: ${STANDARD_CMS_HOOKS.actions.length} actions · ${STANDARD_CMS_HOOKS.filters.length} filters
- **Scoped Theme CSS Variables**: ${STANDARD_CSS_TOKENS.length} (\`--valdevra-*\`)
- **Required Plugin Files**: ${STANDARD_PLUGIN_STRUCTURE.filter((f) => f.required).map((f) => `\`${f.path}\``).join(', ')}
- **Required Theme Files**: ${STANDARD_THEME_STRUCTURE.filter((f) => f.required).map((f) => `\`${f.path}\``).join(', ')}

---

## 2. Standard Folder Layouts

### Plugin Folder Tree
\`\`\`text
${PLUGIN_FOLDER_ASCII}
\`\`\`

### Theme Folder Tree
\`\`\`text
${THEME_FOLDER_ASCII}
\`\`\`

---

## 3. Step-by-Step: Build a Plugin

${pluginSteps}

---

## 4. Step-by-Step: Build a Theme

${themeSteps}

---

## 5. Portable \`.valdevra.json\` Examples

### Starter Plugin Package (\`acme-reading-guide.valdevra.json\`)
\`\`\`json
${getSamplePluginPackageJson()}
\`\`\`

### Starter Theme Package (\`acme-journal.valdevra.json\`)
\`\`\`json
${getSampleThemePackageJson()}
\`\`\`

---

## 6. Permissions Reference (${PERMISSIONS_GLOSSARY.length} Capabilities)

| Permission | Category | Risk | What It Unlocks |
| --- | --- | --- | --- |
${permTable}

---

## 7. UI Injection Slots (${SLOTS_DOC_LIST.length} Zones)

\`\`\`text
${FRONTEND_SLOTS_WIREFRAME}
\`\`\`

| Slot Name | Surface | Location | Best Used For |
| --- | --- | --- | --- |
${slotTable}

---

## 8. Lifecycle Hooks (${HOOKS_DOC_LIST.length} Core Events)

| Hook Name | Type | When Fired | Typical Use |
| --- | --- | --- | --- |
${hookTable}

---

## 9. Scoped Theme CSS Tokens (${STANDARD_CSS_TOKENS.length} Variables)

| CSS Variable | Token Path | Purpose |
| --- | --- | --- |
${tokenTable}

---

## 10. Six-Gate Local Pre-Install Verification

| Step | Gate | What Is Checked | Blocked When |
| --- | --- | --- | --- |
${gateTable}

---

## 11. Frequently Asked Questions

${faqText}
`;
}
