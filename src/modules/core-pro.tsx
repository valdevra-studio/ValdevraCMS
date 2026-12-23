import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  SiteSettingsSchemaZod,
  type ValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { coreContentPlugin } from './core-content';
import { coreAdminPlugin } from './core-admin';

export const CORE_PRO_PLUGIN_ID = 'valdevra-core-pro';
export const CORE_PRO_VERSION = '2.0.0';
export const LEGACY_CORE_PLUGIN_IDS = [
  'valdevra-core-content',
  'valdevra-core-admin',
] as const;

export const RESERVED_CORE_PLUGIN_IDS = [
  CORE_PRO_PLUGIN_ID,
  ...LEGACY_CORE_PLUGIN_IDS,
] as const;

/**
 * Section 1 — Content & Block Engine (formerly valdevra-core-content)
 * Preserves core SDK content & block defaults cleanly; advanced sanitization,
 * reading time, and slug architecture live in dedicated Core Catalog modules.
 */
export const coreContentProSchema = z.object({
  autoTrimSlugs: z.boolean(),
  defaultExcerptLength: z.number().int().min(60).max(320),
  enableCodeLineNumbers: z.boolean(),
  defaultBlockType: z.enum(['paragraph', 'heading', 'image']),
  autoGenerateExcerpt: z.boolean(),
});

export type CoreContentProSettings = z.infer<typeof coreContentProSchema>;

export const CORE_CONTENT_PRO_DEFAULTS: CoreContentProSettings = {
  autoTrimSlugs: true,
  defaultExcerptLength: 160,
  enableCodeLineNumbers: true,
  defaultBlockType: 'paragraph',
  autoGenerateExcerpt: false,
};

/**
 * Section 2 — Admin & Governance (formerly valdevra-core-admin)
 * Strict SDK Core revision bounds and default workflow status; extended diffs,
 * audit retention, and staging gates live in dedicated Core Catalog modules.
 */
export const coreAdminProSchema = z.object({
  enforceRevisionNotes: z.boolean(),
  maxRevisionsPerEntry: z.number().int().min(5).max(50),
  defaultContentStatus: z.enum(['draft', 'published']),
});

export type CoreAdminProSettings = z.infer<typeof coreAdminProSchema>;

export const CORE_ADMIN_PRO_DEFAULTS: CoreAdminProSettings = {
  enforceRevisionNotes: false,
  maxRevisionsPerEntry: 25,
  defaultContentStatus: 'draft',
};

/**
 * Section 3 — Security & Local Isolation (Core Pro)
 * Pre-install guard, transactional rollback, and sandbox quotas. Content HTML
 * shielding and rate throttling live in dedicated Core Catalog modules.
 */
export const coreSecurityProSchema = z.object({
  strictPreInstallVerification: z.boolean(),
  autoRollbackOnActivationError: z.boolean(),
  maxPluginStorageQuotaKb: z.number().int().min(256).max(8192),
  maxExternalPackageSizeMb: z.number().int().min(1).max(20),
});

export type CoreSecurityProSettings = z.infer<typeof coreSecurityProSchema>;

export const CORE_SECURITY_PRO_DEFAULTS: CoreSecurityProSettings = {
  strictPreInstallVerification: true,
  autoRollbackOnActivationError: true,
  maxPluginStorageQuotaKb: 2048,
  maxExternalPackageSizeMb: 5,
};

/**
 * Section 5 — Multi-Plugin Mesh & Theme Harmony (Core Pro)
 * Orchestrates dozens to 100+ small user-made plugins collaborating safely together.
 */
export const coreMeshProSchema = z.object({
  conflictResolutionMode: z.enum(['smart', 'strict-block', 'coexist-all']),
  detectSimilarFunctionality: z.boolean(),
  showConflictModalOnBlock: z.boolean(),
  autoNamespaceCollisions: z.boolean(),
  autoNamespaceCollidingRoutes: z.boolean(),
  autoActivateDependencies: z.boolean(),
  batchEmitDuringBoot: z.boolean(),
  autoQuarantineFaultyPlugins: z.boolean(),
  faultQuarantineThreshold: z.number().int().min(2).max(25),
  enforceThemeSlotIsolation: z.boolean(),
  maxConcurrentActivePlugins: z.number().int().min(10).max(250),
  hookRecursionMaxDepth: z.number().int().min(4).max(32),
});

export type CoreMeshProSettings = z.infer<typeof coreMeshProSchema>;

export const CORE_MESH_PRO_DEFAULTS: CoreMeshProSettings = {
  conflictResolutionMode: 'smart',
  detectSimilarFunctionality: true,
  showConflictModalOnBlock: true,
  autoNamespaceCollisions: true,
  autoNamespaceCollidingRoutes: false,
  autoActivateDependencies: true,
  batchEmitDuringBoot: true,
  autoQuarantineFaultyPlugins: true,
  faultQuarantineThreshold: 5,
  enforceThemeSlotIsolation: true,
  maxConcurrentActivePlugins: 100,
  hookRecursionMaxDepth: 12,
};

/**
 * Section 6 — Verified NPM Library Bridge (Core Pro)
 * Exposes curated local npm packages (and host-registered packages) safely to plugins.
 */
export const coreNpmProSchema = z.object({
  enableNpmLibraryBridge: z.boolean(),
  requireDeclaredNpmDependencies: z.boolean(),
  strictNpmSemverMatching: z.boolean(),
  allowDynamicHostNpmRegistration: z.boolean(),
});

export type CoreNpmProSettings = z.infer<typeof coreNpmProSchema>;

export const CORE_NPM_PRO_DEFAULTS: CoreNpmProSettings = {
  enableNpmLibraryBridge: true,
  requireDeclaredNpmDependencies: false,
  strictNpmSemverMatching: true,
  allowDynamicHostNpmRegistration: true,
};

/**
 * Unified All-in-One Core Pro Zod Schema
 */
export const coreProUnifiedSchema = coreContentProSchema
  .merge(coreAdminProSchema)
  .merge(coreSecurityProSchema)
  .merge(coreMeshProSchema)
  .merge(coreNpmProSchema)
  .extend({
    disabledNpmLibraries: z.array(z.string()).default([]),
  });

export type CoreProUnifiedSettings = z.infer<typeof coreProUnifiedSchema>;

export const CORE_PRO_DEFAULTS: CoreProUnifiedSettings = {
  ...CORE_CONTENT_PRO_DEFAULTS,
  ...CORE_ADMIN_PRO_DEFAULTS,
  ...CORE_SECURITY_PRO_DEFAULTS,
  ...CORE_MESH_PRO_DEFAULTS,
  ...CORE_NPM_PRO_DEFAULTS,
  disabledNpmLibraries: [],
};

export const CORE_PRO_LEGACY_CONTENT_KEYS = [
  'autoTrimSlugs',
  'defaultExcerptLength',
  'enableCodeLineNumbers',
  'defaultBlockType',
] as const;

export const CORE_PRO_LEGACY_ADMIN_KEYS = [
  'enforceRevisionNotes',
  'maxRevisionsPerEntry',
  'defaultContentStatus',
] as const;

/**
 * Resolves effective Core Pro settings by merging defaults, any legacy
 * valdevra-core-content / valdevra-core-admin records, and unified valdevra-core-pro.
 */
export function resolveCoreProSettings(
  pluginSettings: Record<string, Record<string, unknown>> | undefined
): CoreProUnifiedSettings {
  const legacyContent = pluginSettings?.['valdevra-core-content'] ?? {};
  const legacyAdmin = pluginSettings?.['valdevra-core-admin'] ?? {};
  const unified = pluginSettings?.[CORE_PRO_PLUGIN_ID] ?? {};
  const merged = {
    ...CORE_PRO_DEFAULTS,
    ...legacyContent,
    ...legacyAdmin,
    ...unified,
  };
  const parsed = coreProUnifiedSchema.safeParse(merged);
  return parsed.success ? parsed.data : { ...CORE_PRO_DEFAULTS };
}

/**
 * Extracts clean legacy sub-records so older plugins or scripts reading
 * valdevra-core-content / valdevra-core-admin always receive live synced values.
 */
export function extractLegacyCoreSlices(unified: CoreProUnifiedSettings): {
  contentSlice: Record<string, unknown>;
  adminSlice: Record<string, unknown>;
} {
  return {
    contentSlice: {
      autoTrimSlugs: unified.autoTrimSlugs,
      defaultExcerptLength: unified.defaultExcerptLength,
      enableCodeLineNumbers: unified.enableCodeLineNumbers,
      defaultBlockType: unified.defaultBlockType,
    },
    adminSlice: {
      enforceRevisionNotes: unified.enforceRevisionNotes,
      maxRevisionsPerEntry: unified.maxRevisionsPerEntry,
      defaultContentStatus: unified.defaultContentStatus,
    },
  };
}

export type CoreProSectionId =
  | 'overview'
  | 'core-catalog'
  | 'content-engine'
  | 'admin-governance'
  | 'plugin-mesh'
  | 'npm-libraries'
  | 'observability'
  | 'security-policy'
  | 'compatibility';

export type CoreProIconName =
  | 'LayoutGrid'
  | 'Cpu'
  | 'FileText'
  | 'ShieldCheck'
  | 'Network'
  | 'Package'
  | 'Activity'
  | 'Lock'
  | 'Puzzle';

export interface CoreProSectionSpec {
  readonly id: CoreProSectionId;
  readonly label: string;
  readonly shortLabel: string;
  readonly group: 'Core Pro' | 'Subsystems' | 'Platform';
  readonly icon: CoreProIconName;
  readonly origin: string;
  readonly description: string;
  readonly status: 'active' | 'extensible';
}

/**
 * Extensible registry of vertical menu sections inside ValdevraCMS Core Pro.
 * Future core compatibility modules simply append a new entry here.
 */
export const CORE_PRO_SECTIONS: readonly CoreProSectionSpec[] = Object.freeze([
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    group: 'Core Pro',
    icon: 'LayoutGrid',
    origin: 'Unified Core v2.0.0',
    description: 'Unified status, subsystem map, and quick Core Pro controls.',
    status: 'active',
  },
  {
    id: 'core-catalog',
    label: 'Core SDK Catalog',
    shortLabel: 'Core Catalog',
    group: 'Core Pro',
    icon: 'Cpu',
    origin: 'Core Pro · Core Catalog Extension Store',
    description: 'Search, activate, and configure Core SDK Pro plugins inside ValdevraCMS Core Pro.',
    status: 'active',
  },
  {
    id: 'content-engine',
    label: 'Content & Blocks',
    shortLabel: 'Content',
    group: 'Subsystems',
    icon: 'FileText',
    origin: 'Core Module 01 · valdevra-core-content',
    description: 'Schemas, 8 core blocks, slugs, auto-excerpts, and editor defaults.',
    status: 'active',
  },
  {
    id: 'admin-governance',
    label: 'Admin & Governance',
    shortLabel: 'Admin',
    group: 'Subsystems',
    icon: 'ShieldCheck',
    origin: 'Core Module 02 · valdevra-core-admin',
    description: 'Revisions, editorial workflow, publish rules, and audit retention.',
    status: 'active',
  },
  {
    id: 'plugin-mesh',
    label: 'Plugin Mesh',
    shortLabel: 'Mesh',
    group: 'Subsystems',
    icon: 'Network',
    origin: 'Core Pro · Multi-Plugin Orchestrator',
    description: 'Run 100+ small plugins together with collision isolation, fault quarantine, and theme harmony.',
    status: 'active',
  },
  {
    id: 'npm-libraries',
    label: 'NPM Libraries',
    shortLabel: 'NPM Libs',
    group: 'Subsystems',
    icon: 'Package',
    origin: 'Core Pro · Verified Local Package Bridge',
    description: 'Expose bundled and host-installed npm libraries safely to plugins via api.libs.',
    status: 'active',
  },
  {
    id: 'observability',
    label: 'Core Observability',
    shortLabel: 'Telemetry',
    group: 'Platform',
    icon: 'Activity',
    origin: 'Valdevra.js Core · DI Graph, Signals & Traces',
    description: 'Inspect live DI container bindings, reactive signals, distributed traces, and query cache.',
    status: 'active',
  },
  {
    id: 'security-policy',
    label: 'Security & Isolation',
    shortLabel: 'Security',
    group: 'Platform',
    icon: 'Lock',
    origin: 'Core Pro · Local Verification',
    description: '6-gate install guard, rollback, storage quota, and zero external APIs.',
    status: 'active',
  },
  {
    id: 'compatibility',
    label: 'Compatibility & Modules',
    shortLabel: 'Compat',
    group: 'Platform',
    icon: 'Puzzle',
    origin: 'Core Pro · Conflict & Legacy Bridge',
    description: 'Legacy core bridge, Core Conflict Verifier, config backup, and Core Catalog modules.',
    status: 'extensible',
  },
]);

export const CORE_PRO_REGISTERED_BLOCKS = Object.freeze([
  { type: 'heading', label: 'Heading', category: 'text', description: 'Section heading (H1–H4)' },
  { type: 'paragraph', label: 'Paragraph', category: 'text', description: 'Sanitized editorial prose block' },
  { type: 'image', label: 'Image', category: 'media', description: 'Media Library image figure with caption' },
  { type: 'list', label: 'List', category: 'text', description: 'Bulleted or numbered list' },
  { type: 'code', label: 'Code Snippet', category: 'code', description: 'Monospace syntax-labeled block' },
  { type: 'quote', label: 'Quote', category: 'text', description: 'Editorial pull quote with attribution' },
  { type: 'divider', label: 'Divider', category: 'layout', description: 'Hairline horizontal separator' },
  {
    type: 'video',
    label: 'Social Video',
    category: 'media',
    description: 'Official YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or MP4 clip embed',
  },
]);

/**
 * Registers all capabilities from the unified ValdevraCMS Core Pro module
 * (combining Core Content & Block Engine + Core Admin & Governance + Core Pro Hub).
 */
async function activateCorePro(api: ValdevraPluginAPI): Promise<void> {
  // 1. Load original Core Content & Block Engine (schemas, 7 blocks, content menus & commands)
  await coreContentPlugin.onActivate(api);

  // 2. Load original Core Admin & Governance (admin menus, governance commands & schema)
  await coreAdminPlugin.onActivate(api);

  // 3. Register the unified Core Pro workspace menu item & shortcut
  api.ui.registerAdminMenuItem({
    id: 'core-pro',
    label: 'Core Pro',
    path: '/admin/core',
    group: 'System',
    icon: 'Cpu',
    order: 19,
  });

  api.commands.registerCommand({
    id: 'nav-core-pro',
    label: 'Open ValdevraCMS Core Pro Studio',
    group: 'System',
    shortcut: 'G O',
    action: () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/core' }));
      }
    },
  });

  // 4. Register unified all-in-one Core Pro settings schema
  api.settings.registerSettingsSchema({
    id: CORE_PRO_PLUGIN_ID,
    title: 'ValdevraCMS Core Pro Settings',
    description:
      'All-in-one configuration for Content & Block Engine, Admin Governance, Security Isolation, and Runtime Performance.',
    schema: coreProUnifiedSchema,
    defaults: CORE_PRO_DEFAULTS,
  });

  void SiteSettingsSchemaZod;
}

export const coreProPlugin: ValdevraPlugin = {
  manifest: {
    id: CORE_PRO_PLUGIN_ID,
    name: 'ValdevraCMS Core Pro',
    version: CORE_PRO_VERSION,
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Pro Core',
    description:
      'Unified all-in-one Core Pro engine built on Valdevra.js Core (@valdevra/core) combining Content & Block Engine, Admin Governance, Multi-Plugin Mesh Orchestrator, Local Security Isolation, and Core Catalog integration.',
    isCoreModule: true,
    permissions: [
      'content:schema',
      'content:read',
      'content:write',
      'editor:blocks',
      'media:read',
      'ui:menus',
      'commands:register',
      'auth:manage',
      'settings:read',
      'settings:write',
    ],
  },
  onActivate: activateCorePro,
};
