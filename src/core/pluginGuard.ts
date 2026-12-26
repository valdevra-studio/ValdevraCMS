import {
  MANDATORY_THEME_SLOTS,
  type ValdevraPlugin,
  type ValdevraSlotName,
} from '@cmsvaldevra/sdk';

export type ConflictResolutionMode = 'smart' | 'strict-block' | 'coexist-all';

export type ActivationResolutionChoice =
  | 'default'
  | 'smart-coexist'
  | 'replace-conflicts'
  | 'restore-quarantine';

export interface ActivatePluginOptions {
  /** How Core Pro should handle soft overlaps or quarantined state. */
  resolution?: ActivationResolutionChoice;
  /** Suppress setting the global in-app conflict pop-up notice (used internally by batch flows). */
  suppressModal?: boolean;
}

export type PluginActivationIssueKind =
  | 'runtime-error'
  | 'permission-error'
  | 'timeout-error'
  | 'dependency-missing'
  | 'dependency-cycle'
  | 'dependency-quarantined'
  | 'version-mismatch'
  | 'quarantined'
  | 'capacity-limit'
  | 'similar-functionality'
  | 'route-conflict'
  | 'core-route-protected'
  | 'registry-collision'
  | 'shortcut-collision'
  | 'theme-slot-missing'
  | 'npm-library-blocked'
  | 'npm-library-missing'
  | 'npm-library-version-mismatch'
  | 'core-sdk-conflict'
  | 'core-module-conflict';

export interface PluginActivationIssue {
  id: string;
  severity: 'block' | 'auto-managed' | 'warning';
  kind: PluginActivationIssueKind;
  title: string;
  reason: string;
  recommendation: string;
  detail?: string;
  conflictingPluginId?: string;
  conflictingPluginName?: string;
  capabilityLabel?: string;
  requestedKey?: string;
  resolvedKey?: string;
  canSmartCoexist: boolean;
  canReplaceConflict: boolean;
}

export interface ProbedPluginFingerprint {
  slots: { slotName: ValdevraSlotName; priority: number }[];
  adminRoutes: { id: string; path: string; priority: number }[];
  publicRoutes: { id: string; path: string; priority: number }[];
  adminMenus: { id: string; path: string; label: string }[];
  commands: { id: string; label: string; shortcut?: string }[];
  blocks: string[];
  fieldTypes: string[];
  contentTypes: string[];
  settingsSchemas: string[];
  services: string[];
  permissions: string[];
  actionHooks: string[];
  filterHooks: string[];
}

export interface PluginCapabilityMatch {
  id: string;
  label: string;
  confidence: 'high' | 'medium';
  exclusiveByDefault: boolean;
}

export interface PluginActivationAnalysis {
  pluginId: string;
  pluginName: string;
  pluginVersion: string;
  isCoreModuleTarget?: boolean;
  linkToCoreProOnResolve?: boolean;
  allowed: boolean;
  mode: ConflictResolutionMode;
  summary: string;
  detectedCapabilities: { id: string; label: string }[];
  autoDependencies: string[];
  probed: ProbedPluginFingerprint | null;
  issues: PluginActivationIssue[];
  blockingIssues: PluginActivationIssue[];
  autoManagedIssues: PluginActivationIssue[];
  warnings: PluginActivationIssue[];
  conflictingPluginIds: string[];
  canSmartCoexist: boolean;
  canReplaceConflicts: boolean;
  isQuarantinedOnly: boolean;
  checkedAt: string;
}

export interface PluginActivationNotice {
  id: string;
  kind: 'single' | 'batch' | 'preflight';
  title: string;
  subtitle: string;
  primary?: PluginActivationAnalysis;
  batchActivated?: string[];
  batchAutoDeps?: string[];
  batchBlocked?: PluginActivationAnalysis[];
  batchDurationMs?: number;
  createdAt: string;
}

/**
 * Core Pro admin routes that user plugins may never hijack or shadow.
 */
export const CORE_PROTECTED_ADMIN_PATHS: ReadonlySet<string> = new Set([
  '/admin',
  '/admin/',
  '/admin/content',
  '/admin/content/new-type',
  '/admin/media',
  '/admin/menus',
  '/admin/themes',
  '/admin/themes/settings',
  '/admin/themes/catalog',
  '/admin/themes/install',
  '/admin/plugins',
  '/admin/plugins/settings',
  '/admin/plugins/catalog',
  '/admin/plugins/install',
  '/admin/catalog',
  '/admin/catalog/plugins',
  '/admin/catalog/master-plugins',
  '/admin/catalog/framework-packages',
  '/admin/catalog/themes',
  '/admin/catalog/dashboard-themes',
  '/admin/catalog/dashboard-plugins',
  '/admin/catalog/core',
  '/admin/dashboard-theme',
  '/admin/themes/dashboard',
  '/admin/api',
  '/admin/docs',
  '/admin/compliance',
  '/admin/health',
  '/admin/extensions',
  '/admin/users',
  '/admin/core',
  '/admin/settings',
  '/admin/projects',
  '/admin/projects/new',
  '/admin/domains',
]);

const CORE_PROTECTED_ADMIN_PREFIXES: readonly string[] = [
  '/admin/editor/',
  '/admin/content/',
  '/admin/dashboard-theme/',
  '/admin/themes/',
  '/admin/plugins/',
  '/admin/catalog/',
  '/admin/core/',
  '/admin/api/',
  '/admin/docs/',
  '/admin/settings/',
  '/admin/extensions/',
  '/admin/projects/',
];

export function normalizeRoutePath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withSlash.length > 1 && withSlash.endsWith('/')) {
    return withSlash.slice(0, -1).toLowerCase();
  }
  return withSlash.toLowerCase();
}

export function isProtectedCoreAdminRoute(rawPath: string): boolean {
  const norm = normalizeRoutePath(rawPath);
  if (CORE_PROTECTED_ADMIN_PATHS.has(norm)) return true;
  if (CORE_PROTECTED_ADMIN_PREFIXES.some((prefix) => norm.startsWith(prefix))) return true;
  return false;
}

export function normalizeShortcut(shortcut: string | undefined): string | null {
  if (!shortcut) return null;
  const cleaned = shortcut
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned : null;
}

export function createEmptyFingerprint(): ProbedPluginFingerprint {
  return {
    slots: [],
    adminRoutes: [],
    publicRoutes: [],
    adminMenus: [],
    commands: [],
    blocks: [],
    fieldTypes: [],
    contentTypes: [],
    settingsSchemas: [],
    services: [],
    permissions: [],
    actionHooks: [],
    filterHooks: [],
  };
}

interface CapabilityDomainRule {
  readonly id: string;
  readonly label: string;
  readonly exclusiveByDefault: boolean;
  /** High-precision phrases checked against manifest id/name/description */
  readonly patterns: readonly RegExp[];
  /** Exclusions to avoid cross-matching adjacent domains (e.g. JSON-LD vs SEO meta) */
  readonly exclude?: readonly RegExp[];
  /** Structural slot/hook/service signals that corroborate intent */
  readonly structuralSignals?: readonly RegExp[];
}

const CAPABILITY_RULES: readonly CapabilityDomainRule[] = [
  {
    id: 'structured-data',
    label: 'JSON-LD Structured Data',
    exclusiveByDefault: true,
    patterns: [/\bjson[- ]?ld\b/i, /\bschema\.org\b/i, /\bstructured[- ]data\b/i, /\brich[- ]snippets?\b/i],
  },
  {
    id: 'seo-meta',
    label: 'SEO & Meta Tags',
    exclusiveByDefault: true,
    patterns: [
      /\bseo\b/i,
      /\bmeta[- ]tags?\b/i,
      /\bopen[- ]?graph\b/i,
      /\bcanonical[- ]url/i,
      /\bsitemap[- ]?(generator|xml)\b/i,
    ],
    exclude: [/\bjson[- ]?ld\b/i, /\bschema\.org\b/i, /\bstructured[- ]data\b/i],
  },
  {
    id: 'announcement-banner',
    label: 'Header Announcement Banner',
    exclusiveByDefault: true,
    patterns: [
      /\bannouncement[- ]?(bar|banner|strip)\b/i,
      /\bpromo[- ]?(bar|banner|strip)\b/i,
      /\btop[- ]?notice[- ]?bar\b/i,
      /\bnotification[- ]?bar\b/i,
    ],
  },
  {
    id: 'cookie-consent',
    label: 'Cookie & Privacy Consent',
    exclusiveByDefault: true,
    patterns: [
      /\bcookie[- ]?(consent|banner|notice|bar|policy)\b/i,
      /\bgdpr[- ]?(consent|banner)\b/i,
      /\bprivacy[- ]?consent\b/i,
    ],
  },
  {
    id: 'newsletter-capture',
    label: 'Newsletter Signup & Capture',
    exclusiveByDefault: true,
    patterns: [
      /\bnewsletter\b/i,
      /\bemail[- ]?(signup|subscribe|capture|opt[- ]?in)\b/i,
      /\bmailing[- ]?list\b/i,
    ],
  },
  {
    id: 'social-share',
    label: 'Social Sharing Buttons',
    exclusiveByDefault: true,
    patterns: [
      /\bsocial[- ]?shar(e|ing)\b/i,
      /\bshare[- ]?(buttons?|toolbar|links?|bar)\b/i,
    ],
  },
  {
    id: 'reading-time',
    label: 'Reading Time Indicator',
    exclusiveByDefault: true,
    patterns: [
      /\bread(ing)?[- ]?time\b/i,
      /\bminutes?[- ]?to[- ]?read\b/i,
      /\bword[- ]?count[- ]?(badge|bar|estimate)\b/i,
    ],
  },
  {
    id: 'table-of-contents',
    label: 'Table of Contents Outline',
    exclusiveByDefault: true,
    patterns: [
      /\btable[- ]?of[- ]?contents\b/i,
      /\barticle[- ]?outline\b/i,
      /\bheading[- ]?toc\b/i,
      /\btoc[- ]?(sidebar|widget|nav)\b/i,
    ],
  },
  {
    id: 'author-bio',
    label: 'Author Bio Card',
    exclusiveByDefault: true,
    patterns: [
      /\bauthor[- ]?(bio|box|card|profile|spotlight|attribution)\b/i,
      /\bwriter[- ]?(bio|card|profile)\b/i,
    ],
  },
  {
    id: 'analytics-tracking',
    label: 'Analytics & Traffic Widget',
    exclusiveByDefault: true,
    patterns: [
      /\banalytics\b/i,
      /\bpage[- ]?view[- ]?(tracker|counter|stats)\b/i,
      /\bvisitor[- ]?(stats|tracker|telemetry)\b/i,
    ],
  },
  {
    id: 'content-guard',
    label: 'Editorial Content Guardrails',
    exclusiveByDefault: true,
    patterns: [
      /\bcontent[- ]?guard(rails?)?\b/i,
      /\bpublish[- ]?(guard|linter|checklist|gate)\b/i,
      /\beditorial[- ]?(linter|guardrails?)\b/i,
    ],
  },
  {
    id: 'comments-discussion',
    label: 'Comments & Discussion Thread',
    exclusiveByDefault: true,
    patterns: [
      /\bcomment(s|ing)?[- ]?(system|widget|thread|box|section)\b/i,
      /\bdiscussion[- ]?(thread|forum|widget)\b/i,
    ],
  },
  {
    id: 'contact-form',
    label: 'Contact & Lead Form',
    exclusiveByDefault: true,
    patterns: [
      /\bcontact[- ]?form\b/i,
      /\binquiry[- ]?form\b/i,
      /\blead[- ]?form\b/i,
    ],
  },
  {
    id: 'url-redirects',
    label: 'URL Redirect Manager',
    exclusiveByDefault: true,
    patterns: [
      /\bredirect[- ]?(manager|rules?|engine)\b/i,
      /\b301[- ]?redirect/i,
      /\burl[- ]?rewrite\b/i,
    ],
  },
  {
    id: 'live-chat',
    label: 'Live Chat & Support Widget',
    exclusiveByDefault: true,
    patterns: [
      /\blive[- ]?chat\b/i,
      /\bsupport[- ]?chat\b/i,
      /\bchat[- ]?(bubble|launcher|widget)\b/i,
    ],
  },
  {
    id: 'popup-modal',
    label: 'Promotional Popup Modal',
    exclusiveByDefault: true,
    patterns: [
      /\bexit[- ]?intent[- ]?popup\b/i,
      /\bpromo[- ]?(popup|modal)\b/i,
      /\bpopup[- ]?(builder|modal|banner)\b/i,
    ],
  },
  {
    id: 'maintenance-mode',
    label: 'Maintenance & Coming Soon Mode',
    exclusiveByDefault: true,
    patterns: [
      /\bmaintenance[- ]?mode\b/i,
      /\bcoming[- ]?soon[- ]?(page|mode|screen)\b/i,
      /\bunder[- ]?construction\b/i,
    ],
  },
  {
    id: 'dark-mode-toggle',
    label: 'Dark Mode Switcher',
    exclusiveByDefault: true,
    patterns: [
      /\bdark[- ]?mode[- ]?(toggle|switch(er)?|button)\b/i,
      /\btheme[- ]?color[- ]?switcher\b/i,
    ],
  },
  {
    id: 'search-engine',
    label: 'Full-Text Search Engine',
    exclusiveByDefault: true,
    patterns: [
      /\bfull[- ]?text[- ]?search\b/i,
      /\binstant[- ]?search\b/i,
      /\bsearch[- ]?(index(er)?|engine|autocomplete)\b/i,
    ],
  },
  {
    id: 'backup-utility',
    label: 'Automated Backup Utility',
    exclusiveByDefault: true,
    patterns: [
      /\bauto[- ]?backup\b/i,
      /\bscheduled[- ]?backup\b/i,
      /\bsite[- ]?snapshot[- ]?exporter\b/i,
    ],
  },
  {
    id: 'accessibility-toolbar',
    label: 'Accessibility Overlay Toolbar',
    exclusiveByDefault: true,
    patterns: [
      /\baccessibility[- ]?(toolbar|overlay|widget|menu)\b/i,
      /\ba11y[- ]?(toolbar|overlay|widget)\b/i,
    ],
  },
];

/**
 * Identifies high-precision functional capability domains for a plugin
 * using its manifest metadata and optional probed registration keys.
 */
export function detectPluginCapabilities(
  plugin: ValdevraPlugin,
  fingerprint?: ProbedPluginFingerprint | null
): PluginCapabilityMatch[] {
  if (plugin.manifest.isCoreModule) return [];

  const textParts = [
    plugin.manifest.id.replace(/[-_]+/g, ' '),
    plugin.manifest.name,
    plugin.manifest.description,
  ];
  if (fingerprint) {
    textParts.push(
      ...fingerprint.adminMenus.map((m) => m.label),
      ...fingerprint.blocks,
      ...fingerprint.contentTypes,
      ...fingerprint.services,
      ...fingerprint.adminRoutes.map((r) => r.path),
      ...fingerprint.publicRoutes.map((r) => r.path)
    );
  }
  const haystack = textParts.join(' ');

  const matches: PluginCapabilityMatch[] = [];
  for (const rule of CAPABILITY_RULES) {
    if (rule.exclude?.some((re) => re.test(haystack))) {
      continue;
    }
    const manifestHaystack = `${plugin.manifest.id.replace(/[-_]+/g, ' ')} ${plugin.manifest.name} ${plugin.manifest.description}`;
    const inManifest = rule.patterns.some((re) => re.test(manifestHaystack));
    const inFull = inManifest || rule.patterns.some((re) => re.test(haystack));
    if (inFull) {
      matches.push({
        id: rule.id,
        label: rule.label,
        confidence: inManifest ? 'high' : 'medium',
        exclusiveByDefault: rule.exclusiveByDefault,
      });
    }
  }
  return matches;
}

export interface LiveRegistryOverlapSnapshot {
  activePlugins: {
    plugin: ValdevraPlugin;
    fingerprint: ProbedPluginFingerprint;
  }[];
  activeThemeId: string;
  activeThemeName: string;
  declaredThemeSlots: ReadonlySet<string>;
  blocks: ReadonlyMap<string, string | undefined>;
  fieldTypes: ReadonlyMap<string, string | undefined>;
  contentTypes: ReadonlyMap<string, string | undefined>;
  settingsSchemas: ReadonlyMap<string, string | undefined>;
  services: ReadonlyMap<string, string>;
  permissions: ReadonlyMap<string, string | undefined>;
  adminRoutes: readonly { id: string; path: string; priority: number; registeredBy: string }[];
  publicRoutes: readonly { id: string; path: string; priority: number; registeredBy: string }[];
  commandShortcuts: ReadonlyMap<string, { pluginId: string; label: string }>;
  protectedBlocks: ReadonlySet<string>;
  protectedContentTypes: ReadonlySet<string>;
  protectedSettingsIds: ReadonlySet<string>;
  isCorePlugin: (pluginId: string) => boolean;
}

function arePluginsCooperative(a: ValdevraPlugin, b: ValdevraPlugin): boolean {
  const aDeps = a.manifest.dependencies ?? {};
  const bDeps = b.manifest.dependencies ?? {};
  return Boolean(aDeps[b.manifest.id] || bDeps[a.manifest.id]);
}

export interface EvaluateConflictParams {
  plugin: ValdevraPlugin;
  fingerprint: ProbedPluginFingerprint | null;
  live: LiveRegistryOverlapSnapshot;
  mode: ConflictResolutionMode;
  detectSimilarFunctionality: boolean;
  autoNamespaceCollisions: boolean;
  autoNamespaceCollidingRoutes: boolean;
  resolution: ActivationResolutionChoice;
  autoDependencies: string[];
  preExistingIssues?: PluginActivationIssue[];
}

/**
 * Evaluates a candidate plugin against all currently active plugins, Core Pro
 * protected surfaces, and the active theme, classifying every finding into
 * 'block', 'auto-managed', or 'warning'.
 */
export function evaluatePluginConflicts(
  params: EvaluateConflictParams
): PluginActivationAnalysis {
  const {
    plugin,
    fingerprint,
    live,
    mode,
    detectSimilarFunctionality,
    autoNamespaceCollisions,
    autoNamespaceCollidingRoutes,
    resolution,
    autoDependencies,
    preExistingIssues = [],
  } = params;

  const pluginId = plugin.manifest.id;
  const pluginName = plugin.manifest.name;
  const isCore = live.isCorePlugin(pluginId);
  const issues: PluginActivationIssue[] = [...preExistingIssues];
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}:${pluginId}:${++seq}`;

  const forceCoexist = resolution === 'smart-coexist' || mode === 'coexist-all';
  const strictMode = mode === 'strict-block' && resolution === 'default';

  const detectedCaps = detectPluginCapabilities(plugin, fingerprint);
  const pluginNameLookup = new Map<string, string>();
  for (const active of live.activePlugins) {
    pluginNameLookup.set(active.plugin.manifest.id, active.plugin.manifest.name);
  }
  const labelOf = (id: string) => pluginNameLookup.get(id) ?? id;

  // 1. Similar / Competing Functionality Check
  if (!isCore && detectSimilarFunctionality && detectedCaps.length > 0) {
    const reportedPairs = new Set<string>();
    for (const active of live.activePlugins) {
      const otherId = active.plugin.manifest.id;
      if (otherId === pluginId || live.isCorePlugin(otherId)) continue;
      if (arePluginsCooperative(plugin, active.plugin)) continue;

      const otherCaps = detectPluginCapabilities(active.plugin, active.fingerprint);
      for (const cap of detectedCaps) {
        if (!cap.exclusiveByDefault) continue;
        const match = otherCaps.find((c) => c.id === cap.id);
        if (!match) continue;
        const pairKey = `${otherId}:${cap.id}`;
        if (reportedPairs.has(pairKey)) continue;
        reportedPairs.add(pairKey);

        const shouldBlock = !forceCoexist;
        issues.push({
          id: nextId('similar'),
          severity: shouldBlock ? 'block' : 'auto-managed',
          kind: 'similar-functionality',
          title: `Similar functionality: ${cap.label}`,
          reason: `"${pluginName}" provides ${cap.label}, which is already handled by active plugin "${active.plugin.manifest.name}" (${otherId}). Running two competing plugins for the same feature can duplicate UI elements or override output.`,
          recommendation: shouldBlock
            ? `Keep "${pluginName}" inactive, replace "${active.plugin.manifest.name}", or choose Smart Coexist if you intentionally want both active together.`
            : `Smart Coexist enabled — both "${active.plugin.manifest.name}" and "${pluginName}" are isolated cleanly in deterministic priority order.`,
          conflictingPluginId: otherId,
          conflictingPluginName: active.plugin.manifest.name,
          capabilityLabel: cap.label,
          canSmartCoexist: true,
          canReplaceConflict: !live.isCorePlugin(otherId),
        });
      }
    }
  }

  if (!isCore && fingerprint) {
    // 2. Protected Core Admin Routes & Duplicate Plugin Routes
    const checkRoutes = (
      routes: { id: string; path: string; priority: number }[],
      surface: 'admin' | 'public',
      existingRoutes: readonly { id: string; path: string; priority: number; registeredBy: string }[]
    ) => {
      for (const route of routes) {
        const normPath = normalizeRoutePath(route.path);
        const safeFallback =
          surface === 'admin'
            ? `/admin/ext/${pluginId}/${route.id}`
            : `/ext/${pluginId}${normPath === '/' ? '' : normPath}`;

        if (surface === 'admin' && isProtectedCoreAdminRoute(normPath)) {
          const canAutoMove = forceCoexist || autoNamespaceCollidingRoutes;
          issues.push({
            id: nextId('core-route'),
            severity: canAutoMove && !strictMode ? 'auto-managed' : 'block',
            kind: 'core-route-protected',
            title: `Protected Core Admin URL: ${route.path}`,
            reason: `"${pluginName}" tried to register admin route "${route.path}", which is reserved by ValdevraCMS Core Pro.`,
            recommendation:
              canAutoMove && !strictMode
                ? `Core Pro automatically remapped this plugin route to "${safeFallback}" so the built-in admin screen stays safe.`
                : `Activate with Smart Coexist to remap "${route.path}" to "${safeFallback}", or update the route path inside the plugin package.`,
            requestedKey: route.path,
            resolvedKey: safeFallback,
            conflictingPluginId: 'valdevra-core-pro',
            conflictingPluginName: 'ValdevraCMS Core Pro',
            canSmartCoexist: true,
            canReplaceConflict: false,
          });
          continue;
        }

        const conflicts = existingRoutes.filter(
          (r) => r.registeredBy !== pluginId && normalizeRoutePath(r.path) === normPath
        );
        for (const existing of conflicts) {
          const samePriority = (existing.priority ?? 10) === (route.priority ?? 10);
          const ownerIsCore = live.isCorePlugin(existing.registeredBy);

          if (strictMode || (samePriority && !forceCoexist && !autoNamespaceCollidingRoutes)) {
            issues.push({
              id: nextId('route'),
              severity: 'block',
              kind: 'route-conflict',
              title: `Duplicate ${surface} route: ${route.path}`,
              reason: `"${pluginName}" and active plugin "${labelOf(existing.registeredBy)}" both claim "${route.path}" at priority ${route.priority}. Only one page can respond on the exact same URL.`,
              recommendation: `Replace "${labelOf(existing.registeredBy)}", or choose Smart Coexist to mount "${pluginName}" cleanly at "${safeFallback}".`,
              requestedKey: route.path,
              resolvedKey: safeFallback,
              conflictingPluginId: existing.registeredBy,
              conflictingPluginName: labelOf(existing.registeredBy),
              canSmartCoexist: true,
              canReplaceConflict: !ownerIsCore,
            });
          } else {
            issues.push({
              id: nextId('route-auto'),
              severity: 'auto-managed',
              kind: 'route-conflict',
              title: `Shared ${surface} route managed: ${route.path}`,
              reason:
                forceCoexist || autoNamespaceCollidingRoutes
                  ? `"${pluginName}" route "${route.path}" was safely remapped to "${safeFallback}" to preserve "${labelOf(existing.registeredBy)}".`
                  : `"${pluginName}" (priority ${route.priority}) and "${labelOf(existing.registeredBy)}" (priority ${existing.priority}) share "${route.path}"; Core Pro resolves the winner by priority.`,
              recommendation: 'No action needed — Core Pro prevents silent route errors.',
              requestedKey: route.path,
              resolvedKey:
                forceCoexist || autoNamespaceCollidingRoutes ? safeFallback : route.path,
              conflictingPluginId: existing.registeredBy,
              conflictingPluginName: labelOf(existing.registeredBy),
              canSmartCoexist: true,
              canReplaceConflict: !ownerIsCore,
            });
          }
        }
      }
    };

    checkRoutes(fingerprint.adminRoutes, 'admin', live.adminRoutes);
    checkRoutes(fingerprint.publicRoutes, 'public', live.publicRoutes);

    // 3. Registry Key Collisions (blocks, fields, content types, settings, services, permissions)
    const checkKeys = (
      kindLabel: string,
      keys: string[],
      owners: ReadonlyMap<string, string | undefined>,
      protectedSet?: ReadonlySet<string>
    ) => {
      for (const rawKey of keys) {
        const existingOwner = owners.get(rawKey);
        const hitsCore = Boolean(protectedSet?.has(rawKey));
        const hitsOther = existingOwner !== undefined && existingOwner !== pluginId;
        if (!hitsCore && !hitsOther) continue;

        const ownerId = existingOwner ?? 'valdevra-core-pro';
        const ownerIsCore = live.isCorePlugin(ownerId);
        const namespaced = rawKey.startsWith(`${pluginId}:`) ? rawKey : `${pluginId}:${rawKey}`;
        const canAuto = (autoNamespaceCollisions && !strictMode) || forceCoexist;

        issues.push({
          id: nextId(`key-${kindLabel}`),
          severity: canAuto ? 'auto-managed' : 'block',
          kind: 'registry-collision',
          title: `Duplicate ${kindLabel} key: "${rawKey}"`,
          reason: canAuto
            ? `"${rawKey}" is already registered by "${labelOf(ownerId)}". Core Pro auto-namespaced this plugin's copy to "${namespaced}" so both work side-by-side.`
            : `"${pluginName}" tried to register ${kindLabel} "${rawKey}", which is already owned by "${labelOf(ownerId)}".`,
          recommendation: canAuto
            ? 'Managed automatically — deactivating either plugin will never remove the other.'
            : `Choose Smart Coexist to auto-namespace it to "${namespaced}"${ownerIsCore ? '.' : `, or replace "${labelOf(ownerId)}".`}`,
          requestedKey: rawKey,
          resolvedKey: namespaced,
          conflictingPluginId: ownerId,
          conflictingPluginName: labelOf(ownerId),
          canSmartCoexist: true,
          canReplaceConflict: !ownerIsCore,
        });
      }
    };

    checkKeys('block', fingerprint.blocks, live.blocks, live.protectedBlocks);
    checkKeys('field type', fingerprint.fieldTypes, live.fieldTypes);
    checkKeys('content type', fingerprint.contentTypes, live.contentTypes, live.protectedContentTypes);
    checkKeys('settings schema', fingerprint.settingsSchemas, live.settingsSchemas, live.protectedSettingsIds);
    checkKeys('service', fingerprint.services, live.services);
    checkKeys('permission', fingerprint.permissions, live.permissions);

    // 4. Command Palette Keyboard Shortcut Collisions
    for (const cmd of fingerprint.commands) {
      const norm = normalizeShortcut(cmd.shortcut);
      if (!norm) continue;
      const existing = live.commandShortcuts.get(norm);
      if (!existing || existing.pluginId === pluginId) continue;
      issues.push({
        id: nextId('shortcut'),
        severity: 'auto-managed',
        kind: 'shortcut-collision',
        title: `Shared keyboard shortcut "${norm}"`,
        reason: `Command "${cmd.label}" requested shortcut "${norm}", already assigned to "${existing.label}" (${labelOf(existing.pluginId)}). Core Pro kept the command searchable in Ctrl+K without hijacking the shortcut.`,
        recommendation: 'Managed automatically — both commands remain available.',
        requestedKey: norm,
        conflictingPluginId: existing.pluginId,
        conflictingPluginName: labelOf(existing.pluginId),
        canSmartCoexist: true,
        canReplaceConflict: !live.isCorePlugin(existing.pluginId),
      });
    }

    // 5. Active Theme Frontend Slot Compatibility
    const mandatorySet = new Set<string>(MANDATORY_THEME_SLOTS);
    for (const slot of fingerprint.slots) {
      if (!slot.slotName.startsWith('frontend.')) continue;
      if (live.declaredThemeSlots.has(slot.slotName)) continue;
      issues.push({
        id: nextId('theme-slot'),
        severity: 'warning',
        kind: 'theme-slot-missing',
        title: `Theme slot unavailable: ${slot.slotName}`,
        reason: `Active theme "${live.activeThemeName}" (${live.activeThemeId}) does not declare "${slot.slotName}"${mandatorySet.has(slot.slotName) ? ' (a mandatory SDK slot)' : ''}. Widgets targeting this slot stay hidden until you switch to a compliant theme.`,
        recommendation: 'Switch to a fully SDK-compliant theme in Appearance → Themes, or continue with non-visual plugin features active.',
        requestedKey: slot.slotName,
        canSmartCoexist: true,
        canReplaceConflict: false,
      });
    }
  }

  const blockingIssues = issues.filter((i) => i.severity === 'block');
  const autoManagedIssues = issues.filter((i) => i.severity === 'auto-managed');
  const warnings = issues.filter((i) => i.severity === 'warning');

  const conflictingPluginIds = Array.from(
    new Set(
      blockingIssues
        .map((i) => i.conflictingPluginId)
        .filter((id): id is string => Boolean(id && !live.isCorePlugin(id)))
    )
  );

  const isQuarantinedOnly =
    blockingIssues.length > 0 && blockingIssues.every((i) => i.kind === 'quarantined');

  const canSmartCoexist =
    blockingIssues.length > 0 && blockingIssues.every((i) => i.canSmartCoexist);

  const canReplaceConflicts =
    blockingIssues.length > 0 &&
    conflictingPluginIds.length > 0 &&
    blockingIssues.every(
      (i) => i.canReplaceConflict && Boolean(i.conflictingPluginId && !live.isCorePlugin(i.conflictingPluginId))
    );

  const allowed = blockingIssues.length === 0;
  const summary = allowed
    ? autoManagedIssues.length > 0
      ? `Safe to activate — Core Pro automatically managed ${autoManagedIssues.length} overlap${autoManagedIssues.length === 1 ? '' : 's'} so all plugins coexist cleanly.`
      : warnings.length > 0
        ? `Ready to activate with ${warnings.length} theme compatibility note${warnings.length === 1 ? '' : 's'}.`
        : 'Ready to activate — zero errors, zero conflicts, full theme harmony.'
    : `Activation paused to protect CMS stability (${blockingIssues.length} issue${blockingIssues.length === 1 ? '' : 's'} detected). No changes were made.`;

  return {
    pluginId,
    pluginName,
    pluginVersion: plugin.manifest.version,
    allowed,
    mode,
    summary,
    detectedCapabilities: detectedCaps.map((c) => ({ id: c.id, label: c.label })),
    autoDependencies,
    probed: fingerprint,
    issues,
    blockingIssues,
    autoManagedIssues,
    warnings,
    conflictingPluginIds,
    canSmartCoexist,
    canReplaceConflicts,
    isQuarantinedOnly,
    checkedAt: new Date().toISOString(),
  };
}

export function classifyActivationError(
  pluginId: string,
  pluginName: string,
  err: unknown
): PluginActivationIssue {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const errName = err instanceof Error ? err.name : '';
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';

  if (
    errName === 'ValdevraPermissionError' ||
    code === 'VALDEVRA_PERMISSION_DENIED' ||
    /permission/i.test(rawMessage) && /missing|denied|required|undeclared/i.test(rawMessage)
  ) {
    return {
      id: `perm:${pluginId}`,
      severity: 'block',
      kind: 'permission-error',
      title: 'Missing SDK Permission',
      reason: `"${pluginName}" tried to call a protected CMS SDK capability that is not declared in its manifest permissions. Activation was aborted and rolled back cleanly.`,
      recommendation:
        'Add the required permission string to manifest.permissions in the plugin package, re-verify in Developer API, and try again.',
      detail: rawMessage,
      canSmartCoexist: false,
      canReplaceConflict: false,
    };
  }

  if (code === 'VALDEVRA_NPM_LIBRARY_BLOCKED') {
    return {
      id: `npm-blocked:${pluginId}`,
      severity: 'block',
      kind: 'npm-library-blocked',
      title: 'Blocked NPM Library Requested',
      reason: `"${pluginName}" tried to load an npm package restricted by Core Pro's local-only security policy (such as a raw HTTP client, Node runtime module, or server internal). Activation was aborted cleanly.`,
      recommendation:
        'Remove the blocked package from the plugin. For approved external HTTPS endpoints, register them visually in Admin → Settings → External APIs instead.',
      detail: rawMessage,
      canSmartCoexist: false,
      canReplaceConflict: false,
    };
  }

  if (code === 'VALDEVRA_NPM_LIBRARY_VERSION_MISMATCH') {
    return {
      id: `npm-ver:${pluginId}`,
      severity: 'block',
      kind: 'npm-library-version-mismatch',
      title: 'Incompatible NPM Library Version',
      reason: `"${pluginName}" requires a different version range of an installed npm package than the version bundled inside Core Pro.`,
      recommendation:
        'Update manifest.npmDependencies to a compatible SemVer range (check installed versions in Core Pro → NPM Libraries).',
      detail: rawMessage,
      canSmartCoexist: false,
      canReplaceConflict: false,
    };
  }

  if (code === 'VALDEVRA_NPM_LIBRARY_UNAVAILABLE' || code === 'VALDEVRA_NPM_LIBRARY_UNDECLARED') {
    return {
      id: `npm-missing:${pluginId}`,
      severity: 'block',
      kind: 'npm-library-missing',
      title:
        code === 'VALDEVRA_NPM_LIBRARY_UNDECLARED'
          ? 'Undeclared NPM Library Usage'
          : 'Missing or Disabled NPM Library',
      reason:
        code === 'VALDEVRA_NPM_LIBRARY_UNDECLARED'
          ? `"${pluginName}" accessed an npm library via api.libs without declaring it in manifest.npmDependencies while strict declaration mode is enabled.`
          : `"${pluginName}" requested an npm package that is either disabled in Core Pro or not registered in this host build.`,
      recommendation:
        code === 'VALDEVRA_NPM_LIBRARY_UNDECLARED'
          ? 'Declare the library in manifest.npmDependencies or disable "Require Declared Npm Dependencies" in Core Pro → NPM Libraries.'
          : 'Enable the package in Core Pro → NPM Libraries, or install and register it with kernel.registerNpmLibrary().',
      detail: rawMessage,
      canSmartCoexist: false,
      canReplaceConflict: false,
    };
  }

  if (/timed out/i.test(rawMessage)) {
    return {
      id: `timeout:${pluginId}`,
      severity: 'block',
      kind: 'timeout-error',
      title: 'Activation Timeout',
      reason: `"${pluginName}" did not finish activating within the safety timeout window. Core Pro aborted and cleaned up partial registrations so your CMS never freezes.`,
      recommendation:
        'Check for unresolved Promises or heavy synchronous loops inside onActivate(), then re-import the plugin.',
      detail: rawMessage,
      canSmartCoexist: false,
      canReplaceConflict: false,
    };
  }

  return {
    id: `runtime:${pluginId}`,
    severity: 'block',
    kind: 'runtime-error',
    title: 'Runtime Error During Activation',
    reason: `"${pluginName}" threw an unexpected error while starting up. Core Pro automatically rolled back all partial registrations — your CMS, active plugins, and theme are completely safe.`,
    recommendation:
      'Review the error detail below and test the plugin inside Admin → Developer API → Validator before activating.',
    detail: rawMessage,
    canSmartCoexist: false,
    canReplaceConflict: false,
  };
}
