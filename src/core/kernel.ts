import { getStudioAuthHeaders } from './studioAuthClient';
import { purgeProjectBrowserScope } from '@/src/valdevra/navigationScope';
import { evictComponentSnapshotsScope } from './componentSnapshots';
import {
  VALDEVRA_SDK_VERSION,
  createMemoryCacheAdapter,
  createMetricsRegistry,
  createQueryClient,
  createTracer,
  getSignalSnapshots,
  type CacheAdapter,
  type InjectionToken,
  type QueryStats,
  type ValdevraLoggerAdapter,
  type VwfApplication,
  type VwfDiagnosticsReport,
  type VwfHealthReport,
  type VwfLifecyclePhase,
} from '@valdevra/core';
import {
  CMS_CORE_MODULE_EXTENSION_POINT,
  CMS_KERNEL_TOKEN,
  CMS_PLUGIN_EXTENSION_POINT,
  CMS_THEME_EXTENSION_POINT,
  createCmsCoreLogger,
  createCmsValdevraApp,
  createCmsValdevraSignals,
  type CmsValdevraSignals,
  type ValdevraCoreRuntimeSummary,
} from './valdevraRuntime';
import { isProjectOnlyDatabasePluginId } from '@/src/plugins/valdevra-multi-database/manifest';
import { buildScopedCachePrefix, createScopedCacheAdapter } from './scopedCache';
import {
  API_VERSION,
  DashboardPreferencesSchema,
  DashboardThemeConfigSchema,
  DashboardThemeManifestSchema,
  ExternalApiConfigSchemaZod,
  MANDATORY_THEME_SLOTS,
  PluginManifestSchema,
  SiteBackupSchemaZod,
  ThemeManifestSchema,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraValidationError,
  buildValdevraPluginFromPackage,
  buildValdevraThemeFromPackage,
  createIsolatedEventBus,
  isSafeExternalApiUrl,
  isUrlAllowedByExternalApis,
  normalizeExternalApiBaseUrl,
  parseExternalExtensionPackage,
  safeParseSettingsSchema,
  validateExternalPlugin,
  validateExternalTheme,
  verifyExtensionBeforeInstall,
} from '@cmsvaldevra/sdk';
import { checkPluginCompliance, checkThemeCompliance } from './compliance';
import type {
  ExtensionInstallVerificationReport,
  IValdevraDataAdapter,
  PluginAuditSourceFile,
  ValdevraAdminMenuItem,
  ValdevraBlockDefinition,
  ValdevraCatalogDashboardThemeEntry,
  ValdevraCatalogPluginEntry,
  ValdevraCatalogThemeEntry,
  ValdevraCommandConfig,
  ValdevraContentEntry,
  ValdevraContentQueryFilter,
  ValdevraContentRevision,
  ValdevraContentTypeSchema,
  ValdevraDashboardPreferences,
  ValdevraDashboardTheme,
  ValdevraDashboardThemeConfig,
  ValdevraDiagnosticLog,
  ValdevraExternalApiConfig,
  ValdevraExternalApiMethod,
  ValdevraExternalPluginPackage,
  ValdevraExternalThemePackage,
  ValdevraFieldTypeDefinition,
  ValdevraLazyPluginLoader,
  ValdevraLazyThemeLoader,
  ValdevraMediaItem,
  ValdevraMenu,
  ValdevraNpmCompatibilityReport,
  ValdevraNpmLibraryDescriptor,
  ValdevraNpmLibraryMeta,
  ValdevraNpmRegistryReport,
  ValdevraNpmSelfTestResult,
  ValdevraPersistedState,
  ValdevraPlugin,
  ValdevraPublisherSignatureEnvelope,
  ValdevraRole,
  ValdevraRouteCollision,
  ValdevraRouteConfig,
  ValdevraSettingsConfig,
  ValdevraSiteBackup,
  ValdevraSiteSettings,
  ValdevraSlotComponentProps,
  ValdevraSlotName,
  ValdevraSlotRegistration,
  ValdevraTheme,
  ValdevraToast,
  ValdevraUser,
} from '@cmsvaldevra/sdk';
import type { ComponentType, CSSProperties } from 'react';
import { DisposalRegistry } from './disposal';
import { IsolatedHookEngine, type HookChannelDetail } from './hooks';
import { createFrozenPluginAPI, deepFreeze } from './proxy';
import { isApiVersionCompatible, resolvePluginOrder } from './semver';
import {
  createSeedState,
  IndexedDBAdapter,
  migrateLegacyBackupPayload,
  seedInitialData,
} from './storage/adapter';
import { CrossTabSync } from './sync/broadcast';
import { ValdevraNpmLibraryRegistry, type NpmBridgePolicy } from './npmRegistry';
import {
  classifyActivationError,
  createEmptyFingerprint,
  detectPluginCapabilities,
  evaluatePluginConflicts,
  isProtectedCoreAdminRoute,
  normalizeRoutePath,
  normalizeShortcut,
  type ActivatePluginOptions,
  type ActivationResolutionChoice,
  type ConflictResolutionMode,
  type LiveRegistryOverlapSnapshot,
  type PluginActivationAnalysis,
  type PluginActivationIssue,
  type PluginActivationNotice,
  type ProbedPluginFingerprint,
} from './pluginGuard';
import {
  auditCoreStackConflicts,
  evaluateCoreModuleConflicts,
  type CoreConflictAuditReport,
} from './coreConflictGuard';
import {
  BUILTIN_DASHBOARD_THEMES,
  DEFAULT_DASHBOARD_THEME_ID,
} from '@/src/catalog/dashboardThemesCatalog';
import {
  DEFAULT_PRIMARY_DOMAIN,
  DEFAULT_ROOT_PROJECT_ID,
  canArchiveProject,
  canDeleteProject,
  createProjectAuditEvent,
  createProjectRecord,
  defaultBlueprintRegistry,
  ensureDefaultRootProject,
  normalizeHostname,
  reassignRootProject,
  resolveProjectRequest,
  type CreateProjectInput,
  type DnsProviderId,
  type DnsRecordType,
  type HostingProviderId,
  type ProjectEnvironmentName,
  type ProjectLifecycleResult,
  type ProjectRetentionPolicy,
  type ValdevraApplicationBlueprint,
  type ProjectRoleId,
  type ProjectRouteResolution,
  type RootReassignmentResult,
  type ValdevraProject,
  type ValdevraProjectApiKey,
  type ValdevraProjectAuditEvent,
  type ValdevraProjectBackup,
  type ValdevraProjectContentState,
  type ValdevraProjectDeployment,
  type ValdevraProjectDnsRecord,
  type ValdevraProjectDomain,
  type ValdevraProjectMember,
  type ValdevraProjectPluginStorageBucket,
} from '@valdevra-cms/projects';

export type {
  ActivatePluginOptions,
  ActivationResolutionChoice,
  ConflictResolutionMode,
  PluginActivationAnalysis,
  PluginActivationIssue,
  PluginActivationNotice,
  ProbedPluginFingerprint,
} from './pluginGuard';
export type { CoreConflictAuditReport, CoreStackConflictEntry } from './coreConflictGuard';

export type PluginRegistryCollisionKind =
  | 'block'
  | 'field'
  | 'contentType'
  | 'settings'
  | 'service'
  | 'permission'
  | 'route'
  | 'shortcut';

export interface PluginRegistryCollision {
  id: string;
  kind: PluginRegistryCollisionKind;
  requestedKey: string;
  resolvedKey: string;
  resolution: 'namespaced' | 'blocked-core';
  existingOwner: string;
  incomingPluginId: string;
  timestamp: string;
}

export interface PluginRuntimeTelemetry {
  pluginId: string;
  activationMs: number;
  lastActivatedAt: string | null;
  errorCount: number;
  lastError: string | null;
  quarantined: boolean;
  quarantinedAt: string | null;
  quarantineReason: string | null;
}

export interface PluginMeshSettingsSnapshot {
  conflictResolutionMode: ConflictResolutionMode;
  detectSimilarFunctionality: boolean;
  showConflictModalOnBlock: boolean;
  maxConcurrentActivePlugins: number;
  autoNamespaceCollisions: boolean;
  autoNamespaceCollidingRoutes: boolean;
  autoActivateDependencies: boolean;
  batchEmitDuringBoot: boolean;
  autoQuarantineFaultyPlugins: boolean;
  faultQuarantineThreshold: number;
  enforceThemeSlotIsolation: boolean;
  hookRecursionMaxDepth: number;
}

export interface PluginMeshBatchResult {
  requested: string[];
  activated: string[];
  autoActivatedDependencies: string[];
  failed: { pluginId: string; reason: string }[];
  blocked: PluginActivationAnalysis[];
  skipped: string[];
  durationMs: number;
}

export interface PluginMeshDeactivateBatchResult {
  requested: string[];
  deactivated: string[];
  skippedProtected: string[];
  durationMs: number;
}

export interface PluginMeshNode {
  pluginId: string;
  name: string;
  version: string;
  isCore: boolean;
  active: boolean;
  quarantined: boolean;
  activationMs: number;
  errorCount: number;
  lastError: string | null;
  health: 'healthy' | 'warning' | 'quarantined' | 'inactive';
  dependencies: string[];
  capabilities: { id: string; label: string }[];
  slotCount: number;
  blockCount: number;
  fieldCount: number;
  contentTypeCount: number;
  serviceCount: number;
  hookCount: number;
  routeCount: number;
  commandCount: number;
  disposalCount: number;
}

export interface PluginMeshSlotEntry {
  slotName: ValdevraSlotName;
  surface: 'frontend' | 'admin' | 'editor';
  mandatory: boolean;
  supportedByTheme: boolean;
  mounted: { id: string; pluginId: string; priority: number; permission?: string }[];
}

export interface PluginMeshReport {
  generatedAt: string;
  activePluginCount: number;
  registeredPluginCount: number;
  catalogPluginCount: number;
  maxConcurrentActivePlugins: number;
  capacityPercent: number;
  quarantinedPlugins: {
    pluginId: string;
    reason: string;
    errorCount: number;
    quarantinedAt: string;
  }[];
  totalCollisions: number;
  routeCollisionCount: number;
  registryCollisions: PluginRegistryCollision[];
  routeCollisions: ValdevraRouteCollision[];
  services: { key: string; pluginId: string }[];
  hookChains: {
    actions: HookChannelDetail[];
    filters: HookChannelDetail[];
  };
  slotMatrix: PluginMeshSlotEntry[];
  themeCompatibility: {
    themeId: string;
    themeName: string;
    mandatorySupported: number;
    mandatoryTotal: number;
    missingMandatorySlots: ValdevraSlotName[];
    tokenCount: number;
    expectedTokenCount: number;
    activeFrontendWidgets: number;
    orphanFrontendSlots: ValdevraSlotName[];
    score: number;
    status: 'optimal' | 'warning' | 'degraded';
  };
  nodes: PluginMeshNode[];
  settings: PluginMeshSettingsSnapshot;
}

export interface KernelSnapshot {
  booted: boolean;
  safeMode: boolean;
  activeThemeId: string;
  activeDashboardThemeId: string;
  previousDashboardThemeId: string;
  activeUserId: string;
  enabledPlugins: string[];
  enabledCorePlugins: string[];
  coreLinkedModules: string[];
  installedPlugins: string[];
  userPluginLibrary: Record<string, string[]>;
  userHiddenPlugins: Record<string, string[]>;
  userThemeLibrary: Record<string, string[]>;
  userDashboardThemeLibrary: Record<string, string[]>;
  registeredPluginIds: string[];
  registeredThemeIds: string[];
  pluginCatalogIds: string[];
  corePluginCatalogIds: string[];
  themeCatalogIds: string[];
  dashboardThemeCatalogIds: string[];
  externalPluginPackageIds: string[];
  externalThemePackageIds: string[];
  externalApis: ValdevraExternalApiConfig[];
  siteSettings: ValdevraSiteSettings;
  contentTypes: ValdevraContentTypeSchema[];
  entries: ValdevraContentEntry[];
  media: ValdevraMediaItem[];
  menus: ValdevraMenu[];
  roles: ValdevraRole[];
  users: ValdevraUser[];
  pluginSettings: Record<string, Record<string, unknown>>;
  themeCustomizers: Record<string, Record<string, unknown>>;
  themeLinkedPlugins: Record<string, string[]>;
  dashboardThemeConfigs: Record<string, Record<string, unknown>>;
  dashboardThemeLinkedPlugins: Record<string, string[]>;
  dashboardPreferences: Record<string, ValdevraDashboardPreferences>;
  slots: ValdevraSlotRegistration[];
  adminMenuItems: ValdevraAdminMenuItem[];
  adminRoutes: ValdevraRouteConfig[];
  publicRoutes: ValdevraRouteConfig[];
  routeCollisions: ValdevraRouteCollision[];
  registryCollisions: PluginRegistryCollision[];
  quarantinedPluginIds: string[];
  commands: ValdevraCommandConfig[];
  blocks: ValdevraBlockDefinition[];
  fieldTypes: ValdevraFieldTypeDefinition[];
  settingsSchemas: ValdevraSettingsConfig[];
  customPermissions: { key: string; description: string; registeredBy: string }[];
  diagnostics: ValdevraDiagnosticLog[];
  toasts: (ValdevraToast & { id: string })[];
  pendingActivationNotice: PluginActivationNotice | null;
  valdevraCore: {
    framework: string;
    sdkVersion: string;
    phase: VwfLifecyclePhase;
    modulesCount: number;
    servicesCount: number;
    capabilitiesCount: number;
    extensionPointsCount: number;
    queryStats: QueryStats;
  };
  primaryRootDomain: string;
  rootProjectId: string;
  activeProjectContextId: string | null;
  studioRootContentMigrated: boolean;
  projects: ValdevraProject[];
  projectData: Record<
    string,
    ValdevraProjectContentState<
      ValdevraSiteSettings,
      ValdevraContentTypeSchema,
      ValdevraContentEntry,
      ValdevraMediaItem,
      ValdevraMenu
    >
  >;
  projectMembers: ValdevraProjectMember[];
  projectAuditLog: ValdevraProjectAuditEvent[];
  projectDeployments: Record<string, ValdevraProjectDeployment[]>;
  projectBackups: Record<string, ValdevraProjectBackup[]>;
  projectApiKeys: Record<string, ValdevraProjectApiKey[]>;
  projectDnsRecords: Record<string, ValdevraProjectDnsRecord[]>;
  customBlueprints: ValdevraApplicationBlueprint[];
  revision: number;
}

const ACTIVATION_TIMEOUT_MS = 5000;

const ALL_SLOT_NAMES: readonly ValdevraSlotName[] = [
  'frontend.head',
  'frontend.header',
  'frontend.beforeContent',
  'frontend.afterContent',
  'frontend.sidebar',
  'frontend.footer',
  'admin.sidebar.footer',
  'admin.topbar.actions',
  'admin.dashboard.widgets',
  'editor.sidebar',
  'editor.toolbar',
] as const;

const PROTECTED_CORE_PLUGIN_IDS = new Set([
  'valdevra-core-pro',
  'valdevra-core-content',
  'valdevra-core-admin',
]);

const PROTECTED_CORE_CONTENT_TYPES = new Set(['page', 'post']);

const PROTECTED_CORE_BLOCKS = new Set([
  'heading',
  'paragraph',
  'image',
  'list',
  'code',
  'quote',
  'divider',
]);

const PROTECTED_CORE_SETTINGS_IDS = new Set([
  'valdevra-core-pro',
  'valdevra-core-content',
  'valdevra-core-admin',
]);

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function compareSlotRegistrations(
  a: ValdevraSlotRegistration,
  b: ValdevraSlotRegistration
): number {
  return (
    a.priority - b.priority ||
    a.pluginId.localeCompare(b.pluginId) ||
    a.id.localeCompare(b.id)
  );
}

export class ValdevraKernel {
  private adapter: IValdevraDataAdapter;
  private sync: CrossTabSync;
  readonly disposal = new DisposalRegistry();
  readonly npmRegistry = new ValdevraNpmLibraryRegistry();
  readonly hooks: IsolatedHookEngine;
  private _valdevraSignals: CmsValdevraSignals = createCmsValdevraSignals();
  private signalsDisposed = false;
  readonly tracer = createTracer({ service: 'valdevracms', maxTraces: 50 });
  readonly metrics = createMetricsRegistry();
  readonly cache: CacheAdapter = createMemoryCacheAdapter();
  readonly queryClient = createQueryClient();
  readonly coreLogger: ValdevraLoggerAdapter;
  private vwfApp: VwfApplication;
  private latestVwfHealth: VwfHealthReport | null = null;
  readonly eventBus: ReturnType<typeof createIsolatedEventBus>;

  get valdevraSignals(): CmsValdevraSignals {
    return this._valdevraSignals;
  }

  private plugins = new Map<string, ValdevraPlugin>();
  private lazyPluginLoaders = new Map<string, ValdevraLazyPluginLoader>();
  private pluginCatalog = new Map<string, ValdevraCatalogPluginEntry>();
  private corePlugins = new Map<string, ValdevraPlugin>();
  private corePluginCatalog = new Map<string, ValdevraCatalogPluginEntry>();
  private themes = new Map<string, ValdevraTheme>();
  private lazyThemeLoaders = new Map<string, ValdevraLazyThemeLoader>();
  private themeCatalog = new Map<string, ValdevraCatalogThemeEntry>();
  private dashboardThemes = new Map<string, ValdevraDashboardTheme>();
  private dashboardThemeCatalog = new Map<string, ValdevraCatalogDashboardThemeEntry>();
  private services = new Map<string, { pluginId: string; impl: unknown }>();

  private slots = new Map<string, ValdevraSlotRegistration>();
  private adminMenus = new Map<string, ValdevraAdminMenuItem>();
  private adminRoutes = new Map<string, ValdevraRouteConfig>();
  private adminRouteRemaps = new Map<string, { pluginId: string; rawNorm: string; resolvedPath: string }>();
  private publicRoutes = new Map<string, ValdevraRouteConfig>();
  private commands = new Map<string, ValdevraCommandConfig>();
  private contentTypes = new Map<string, ValdevraContentTypeSchema>();
  private blocks = new Map<string, ValdevraBlockDefinition>();
  private fieldTypes = new Map<string, ValdevraFieldTypeDefinition>();
  private settingsSchemas = new Map<string, ValdevraSettingsConfig>();
  private customPermissions = new Map<string, { key: string; description: string; registeredBy: string }>();

  private registryCollisions: PluginRegistryCollision[] = [];
  private pluginTelemetry = new Map<string, PluginRuntimeTelemetry>();
  private pluginFingerprints = new Map<string, ProbedPluginFingerprint>();
  private coreModuleFingerprints = new Map<string, ProbedPluginFingerprint>();
  private pendingActivationNotice: PluginActivationNotice | null = null;
  private lastActivationAnalysis: PluginActivationAnalysis | null = null;
  private quarantining = new Set<string>();
  private batchDepth = 0;
  private dirtyEmit = false;

  private state: ValdevraPersistedState = createSeedState();
  private diagnostics: ValdevraDiagnosticLog[] = [];
  private toasts: (ValdevraToast & { id: string })[] = [];
  private listeners = new Set<() => void>();
  private booted = false;
  private safeMode = false;
  private activeProjectContextId: string | null = null;
  private projectSwitchQueue: Promise<unknown> = Promise.resolve();
  private seq = 0;
  private revision = 0;

  constructor(options?: { adapter?: IValdevraDataAdapter; disableBroadcast?: boolean }) {
    this.adapter = options?.adapter ?? new IndexedDBAdapter();
    this.sync = options?.disableBroadcast ? ({ publish: () => {}, subscribe: () => () => {}, close: () => {} } as unknown as CrossTabSync) : new CrossTabSync();
    this.hooks = new IsolatedHookEngine({
      maxDepth: 12,
      onDiagnostic: (level, source, message, details) => {
        this.addLog(level, source, message, details);
        if (level === 'error' && this.plugins.has(source)) {
          this.recordPluginRuntimeError(source, message, details);
        }
      },
    });

    const isolatedBus = createIsolatedEventBus({
      onError: (src, ev, err) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.addLog('error', src, `Unhandled error in event listener "${ev}".`, msg);
        if (this.plugins.has(src)) {
          this.recordPluginRuntimeError(src, `Event "${ev}" listener failed`, msg);
        }
      },
    });
    this.eventBus = {
      on: isolatedBus.on,
      once: isolatedBus.once,
      emit: async (event, payload) => {
        this.metrics.increment('cms.events.emitted');
        await isolatedBus.emit(event, payload);
        await this.vwfApp.events.emit(event, { payload });
      },
      listenerCount: isolatedBus.listenerCount,
      clear: isolatedBus.clear,
    };

    this.coreLogger = createCmsCoreLogger((level, source, message, details) => {
      this.pushDiagnosticLog(level, source, message, details);
    });

    for (const dt of BUILTIN_DASHBOARD_THEMES) {
      this.dashboardThemes.set(dt.manifest.id, dt);
    }

    this.vwfApp = this.buildVwfApp();

    this.sync.subscribe(() => {
      void this.reloadFromAdapter();
    });
  }

  private buildVwfApp(): VwfApplication {
    return createCmsValdevraApp({
      kernel: this,
      adapter: this.adapter,
      hooks: this.hooks,
      disposal: this.disposal,
      npmRegistry: this.npmRegistry,
      tracer: this.tracer,
      metrics: this.metrics,
      cache: this.cache,
      queryClient: this.queryClient,
      logger: this.coreLogger,
      signals: this._valdevraSignals,
      onLog: (level, source, message, details) => {
        this.pushDiagnosticLog(level, source, message, details);
      },
      getBootState: () => ({
        booted: this.booted,
        safeMode: this.safeMode,
        activeThemeId: this.state.activeThemeId,
        hasActiveTheme: Boolean(this.themes.get(this.state.activeThemeId)),
        coreProActive: this.hasActiveCoreProEngine(),
        enabledPluginCount: this.state.enabledPlugins.length,
        enabledCoreCount: (this.state.enabledCorePlugins ?? []).length,
      }),
    });
  }

  private syncVwfExtensionContributions(): void {
    const existingThemeIds = new Set(
      this.vwfApp.getExtensions(CMS_THEME_EXTENSION_POINT).map((t) => t.themeId)
    );
    for (const [tid, theme] of this.themes.entries()) {
      if (!existingThemeIds.has(tid)) {
        this.vwfApp.contributeExtension(CMS_THEME_EXTENSION_POINT, {
          themeId: tid,
          name: theme.manifest.name,
          version: theme.manifest.version,
          active: tid === this.state.activeThemeId,
        });
      }
      this.vwfApp.registerCapability(`theme:${tid}`, {
        version: theme.manifest.version,
        provider: tid,
        metadata: {
          active: tid === this.state.activeThemeId,
        },
      });
    }

    const existingPluginIds = new Set(
      this.vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).map((p) => p.pluginId)
    );
    const enabledPluginIds = new Set<string>();
    for (const pid of this.state.enabledPlugins) {
      const plugin = this.plugins.get(pid);
      if (!plugin) continue;
      enabledPluginIds.add(pid);
      if (!existingPluginIds.has(pid)) {
        existingPluginIds.add(pid);
        this.vwfApp.contributeExtension(CMS_PLUGIN_EXTENSION_POINT, {
          pluginId: pid,
          name: plugin.manifest.name,
          version: plugin.manifest.version,
          isCoreModule: Boolean(plugin.manifest.isCoreModule),
        });
      }
    }

    const existingCoreIds = new Set(
      this.vwfApp.getExtensions(CMS_CORE_MODULE_EXTENSION_POINT).map((m) => m.moduleId)
    );
    const linkedSet = new Set(this.state.coreLinkedModules ?? []);
    const enabledCoreIds = new Set<string>();
    for (const cid of this.state.enabledCorePlugins ?? []) {
      const mod = this.getCorePluginById(cid);
      if (!mod) continue;
      enabledCoreIds.add(cid);
      if (!existingCoreIds.has(cid)) {
        existingCoreIds.add(cid);
        this.vwfApp.contributeExtension(CMS_CORE_MODULE_EXTENSION_POINT, {
          moduleId: cid,
          name: mod.manifest.name,
          version: mod.manifest.version,
          exclusiveDomain: mod.manifest.exclusiveDomain,
          docked: linkedSet.has(cid),
        });
      }
    }

    for (const cap of this.vwfApp.getCapabilities()) {
      if (cap.id.startsWith('plugin:')) {
        const pid = cap.id.slice('plugin:'.length);
        if (!enabledPluginIds.has(pid)) {
          this.vwfApp.registerCapability(cap.id, {
            version: cap.version,
            provider: cap.provider,
            metadata: {
              ...(cap.metadata ?? {}),
              status: this.pluginTelemetry.get(pid)?.quarantined ? 'quarantined' : 'inactive',
            },
          });
        }
      } else if (cap.id.startsWith('core-module:')) {
        const cid = cap.id.slice('core-module:'.length);
        if (!enabledCoreIds.has(cid)) {
          this.vwfApp.registerCapability(cap.id, {
            version: cap.version,
            provider: cap.provider,
            metadata: {
              ...(cap.metadata ?? {}),
              docked: false,
              status: 'inactive',
            },
          });
        }
      }
    }

    for (const pid of enabledPluginIds) {
      const plugin = this.plugins.get(pid);
      if (!plugin) continue;
      this.vwfApp.registerCapability(`plugin:${pid}`, {
        version: plugin.manifest.version,
        provider: pid,
        metadata: {
          status: 'active',
        },
      });
    }

    for (const cid of enabledCoreIds) {
      const mod = this.getCorePluginById(cid);
      if (!mod) continue;
      this.vwfApp.registerCapability(`core-module:${cid}`, {
        version: mod.manifest.version,
        provider: cid,
        metadata: {
          exclusiveDomain: mod.manifest.exclusiveDomain,
          docked: linkedSet.has(cid),
          status: 'active',
        },
      });
    }
  }

  syncCoreRuntime(): void {
    this.syncVwfExtensionContributions();
    this.emit();
  }

  getValdevraCoreApp(): VwfApplication {
    return this.vwfApp;
  }

  getValdevraCoreDiagnostics(): VwfDiagnosticsReport {
    return this.vwfApp.diagnose();
  }

  async checkValdevraCoreHealth(): Promise<VwfHealthReport> {
    const report = await this.vwfApp.checkHealth();
    this.latestVwfHealth = report;
    return report;
  }

  resolveCoreService<T>(token: InjectionToken<T>): T {
    return this.vwfApp.resolve(token);
  }

  getQueryStats(): QueryStats {
    return this.queryClient.getStats();
  }

  invalidateQueryCache(prefix?: string): number {
    return this.queryClient.invalidate(prefix);
  }

  getValdevraCoreRuntimeSummary(): ValdevraCoreRuntimeSummary {
    const diag = this.vwfApp.diagnose();
    return {
      framework: diag.framework,
      sdkVersion: diag.sdkVersion || VALDEVRA_SDK_VERSION,
      phase: diag.phase,
      appName: diag.appName,
      uptimeMs: diag.uptimeMs,
      modulesCount: diag.modules.length,
      servicesCount: diag.servicesCount,
      capabilitiesCount: diag.capabilities.length,
      extensionPointsCount: diag.extensionPoints.length,
      tracesCount: this.tracer.getTraces().length,
      diagnostics: diag,
      capabilities: diag.capabilities,
      diGraph: this.vwfApp.container.inspectGraph(),
      extensionPoints: diag.extensionPoints,
      queryStats: this.queryClient.getStats(),
      latestHealth: this.latestVwfHealth,
      telemetry: {
        traces: this.tracer.getTraces(),
        metrics: this.metrics.snapshot(),
        signals: getSignalSnapshots(),
      },
    };
  }

  async destroy(): Promise<void> {
    this.sync.close();
    this.disposal.clear();
    this.hooks.clear();
    this.eventBus.clear();
    this.queryClient.invalidate();
    await this.cache.clear?.();
    if (this.vwfApp.getPhase() !== 'idle' && this.vwfApp.getPhase() !== 'stopped') {
      await this.vwfApp.stop();
    }
    this.booted = false;
    this.emit();
    this._valdevraSignals.dispose();
    this.signalsDisposed = true;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    if (this.batchDepth > 0) {
      this.dirtyEmit = true;
      return;
    }
    this.revision += 1;
    if (!this.signalsDisposed) {
      this._valdevraSignals.snapshot.set(this.getSnapshot());
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  private async runInEmitBatch<T>(fn: () => Promise<T>, forceBatch = false): Promise<T> {
    const shouldBatch = forceBatch || this.getMeshSettings().batchEmitDuringBoot;
    if (!shouldBatch) {
      return fn();
    }
    this.batchDepth += 1;
    try {
      return await fn();
    } finally {
      this.batchDepth = Math.max(0, this.batchDepth - 1);
      if (this.batchDepth === 0 && this.dirtyEmit) {
        this.dirtyEmit = false;
        this.emit();
      }
    }
  }

  private isCorePlugin(pluginId: string): boolean {
    if (PROTECTED_CORE_PLUGIN_IDS.has(pluginId)) return true;
    if (this.corePlugins.has(pluginId)) return true;
    return this.plugins.get(pluginId)?.manifest.isCoreModule === true;
  }

  isCoreSdkPluginId(pluginId: string): boolean {
    if (this.corePluginCatalog.has(pluginId) || this.corePlugins.has(pluginId)) {
      return true;
    }
    const catalog = this.pluginCatalog.get(pluginId);
    if (catalog?.isCoreSdkPlugin || catalog?.plugin.manifest.isCoreSdkPlugin) {
      return true;
    }
    return this.plugins.get(pluginId)?.manifest.isCoreSdkPlugin === true;
  }

  private hasActiveCoreProEngine(): boolean {
    return !this.safeMode && this.state.enabledPlugins.includes('valdevra-core-pro');
  }

  getMeshSettings(): PluginMeshSettingsSnapshot {
    const raw = this.state.pluginSettings?.['valdevra-core-pro'] ?? {};
    const clampInt = (val: unknown, fallback: number, min: number, max: number): number => {
      if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
      return Math.max(min, Math.min(max, Math.trunc(val)));
    };
    const bool = (val: unknown, fallback: boolean): boolean =>
      typeof val === 'boolean' ? val : fallback;
    const rawMode = raw.conflictResolutionMode;
    const conflictResolutionMode: ConflictResolutionMode =
      rawMode === 'strict-block' || rawMode === 'coexist-all' || rawMode === 'smart'
        ? rawMode
        : 'smart';
    return {
      conflictResolutionMode,
      detectSimilarFunctionality: bool(raw.detectSimilarFunctionality, true),
      showConflictModalOnBlock: bool(raw.showConflictModalOnBlock, true),
      maxConcurrentActivePlugins: clampInt(raw.maxConcurrentActivePlugins, 100, 10, 250),
      autoNamespaceCollisions: bool(raw.autoNamespaceCollisions, true),
      autoNamespaceCollidingRoutes: bool(raw.autoNamespaceCollidingRoutes, false),
      autoActivateDependencies: bool(raw.autoActivateDependencies, true),
      batchEmitDuringBoot: bool(raw.batchEmitDuringBoot, true),
      autoQuarantineFaultyPlugins: bool(raw.autoQuarantineFaultyPlugins, true),
      faultQuarantineThreshold: clampInt(raw.faultQuarantineThreshold, 5, 2, 25),
      enforceThemeSlotIsolation: bool(raw.enforceThemeSlotIsolation, true),
      hookRecursionMaxDepth: clampInt(raw.hookRecursionMaxDepth, 12, 4, 32),
    };
  }

  getPendingActivationNotice(): PluginActivationNotice | null {
    return this.pendingActivationNotice;
  }

  getLastActivationAnalysis(): PluginActivationAnalysis | null {
    return this.lastActivationAnalysis;
  }

  setActivationNotice(notice: PluginActivationNotice | null): void {
    this.pendingActivationNotice = notice;
    this.emit();
  }

  dismissActivationNotice(): void {
    if (!this.pendingActivationNotice) return;
    this.pendingActivationNotice = null;
    this.emit();
  }

  getNpmBridgePolicy(): NpmBridgePolicy {
    const raw = this.state.pluginSettings?.['valdevra-core-pro'] ?? {};
    const disabledRaw = raw.disabledNpmLibraries;
    const disabledNpmLibraries = Array.isArray(disabledRaw)
      ? disabledRaw.filter((item): item is string => typeof item === 'string')
      : [];
    return {
      enableNpmLibraryBridge:
        typeof raw.enableNpmLibraryBridge === 'boolean' ? raw.enableNpmLibraryBridge : true,
      requireDeclaredNpmDependencies:
        typeof raw.requireDeclaredNpmDependencies === 'boolean'
          ? raw.requireDeclaredNpmDependencies
          : false,
      strictNpmSemverMatching:
        typeof raw.strictNpmSemverMatching === 'boolean' ? raw.strictNpmSemverMatching : true,
      allowDynamicHostNpmRegistration:
        typeof raw.allowDynamicHostNpmRegistration === 'boolean'
          ? raw.allowDynamicHostNpmRegistration
          : true,
      disabledNpmLibraries,
    };
  }

  registerNpmLibrary<TModule = unknown>(
    descriptor: ValdevraNpmLibraryDescriptor<TModule>
  ): ValdevraNpmLibraryMeta {
    const policy = this.getNpmBridgePolicy();
    const meta = this.npmRegistry.registerLibrary(descriptor, {
      allowHostRegistration: policy.allowDynamicHostNpmRegistration,
    });
    this.addLog(
      'info',
      'npm-registry',
      `Registered host npm library "${meta.name}" v${meta.version} (${meta.category}).`
    );
    this.emit();
    return meta;
  }

  unregisterNpmLibrary(name: string): boolean {
    const removed = this.npmRegistry.unregisterLibrary(name);
    if (removed) {
      this.addLog('info', 'npm-registry', `Unregistered host npm library "${name}".`);
      this.emit();
    }
    return removed;
  }

  listNpmLibraries(): ValdevraNpmLibraryMeta[] {
    return this.npmRegistry.listEnabledMeta(this.getNpmBridgePolicy());
  }

  checkNpmDependencies(requirements: Record<string, string>): ValdevraNpmCompatibilityReport {
    return this.npmRegistry.checkCompatibility(requirements, this.getNpmBridgePolicy());
  }

  async setNpmLibraryEnabled(name: string, enabled: boolean): Promise<boolean> {
    const meta = this.npmRegistry.getMeta(name);
    if (!meta) return false;
    if (meta.locked && !enabled) {
      this.notify({
        title: `${meta.name} is protected`,
        description: 'Core UI runtime libraries cannot be disabled.',
        variant: 'warning',
      });
      return false;
    }
    const current = this.state.pluginSettings?.['valdevra-core-pro'] ?? {};
    const disabledSet = new Set(this.getNpmBridgePolicy().disabledNpmLibraries);
    if (enabled) {
      disabledSet.delete(meta.name);
    } else {
      disabledSet.add(meta.name);
    }
    await this.updatePluginSettings('valdevra-core-pro', {
      ...current,
      disabledNpmLibraries: Array.from(disabledSet).sort(),
    });
    this.addLog(
      'info',
      'npm-registry',
      `${enabled ? 'Enabled' : 'Disabled'} npm library "${meta.name}" v${meta.version} for plugins.`
    );
    return true;
  }

  async testNpmLibrary(name: string): Promise<ValdevraNpmSelfTestResult> {
    return this.npmRegistry.testLibrary(name);
  }

  async testAllEnabledNpmLibraries(): Promise<ValdevraNpmSelfTestResult[]> {
    const enabled = this.npmRegistry.listEnabledMeta(this.getNpmBridgePolicy());
    const results: ValdevraNpmSelfTestResult[] = [];
    for (const lib of enabled) {
      results.push(await this.npmRegistry.testLibrary(lib.name));
    }
    return results;
  }

  getNpmLibrariesReport(): ValdevraNpmRegistryReport {
    const activeDeclared = new Map<string, string[]>();
    for (const pid of this.state.enabledPlugins) {
      const deps = this.plugins.get(pid)?.manifest.npmDependencies;
      if (!deps) continue;
      for (const pkgName of Object.keys(deps)) {
        const list = activeDeclared.get(pkgName) ?? [];
        list.push(pid);
        activeDeclared.set(pkgName, list);
      }
    }
    return this.npmRegistry.getReport(this.getNpmBridgePolicy(), activeDeclared);
  }

  private getOrInitTelemetry(pluginId: string): PluginRuntimeTelemetry {
    let entry = this.pluginTelemetry.get(pluginId);
    if (!entry) {
      entry = {
        pluginId,
        activationMs: 0,
        lastActivatedAt: null,
        errorCount: 0,
        lastError: null,
        quarantined: false,
        quarantinedAt: null,
        quarantineReason: null,
      };
      this.pluginTelemetry.set(pluginId, entry);
    }
    return entry;
  }

  private resolveCollisionSafeKey(
    kind: PluginRegistryCollisionKind,
    pluginId: string,
    rawKey: string,
    existingOwner: string | undefined,
    protectedKeys?: ReadonlySet<string>,
    forceNamespace = false
  ): { resolvedKey: string; allowed: boolean; collided: boolean } {
    const isCore = this.isCorePlugin(pluginId);
    const hitsProtectedCore = Boolean(protectedKeys?.has(rawKey)) && !isCore;
    const hitsOtherOwner =
      existingOwner !== undefined && existingOwner !== pluginId && !isCore;

    if (!hitsProtectedCore && !hitsOtherOwner) {
      return { resolvedKey: rawKey, allowed: true, collided: false };
    }

    const ownerLabel = existingOwner ?? 'valdevra-core-pro';
    const mesh = this.getMeshSettings();
    const timestamp = new Date().toISOString();

    if (forceNamespace || mesh.autoNamespaceCollisions || mesh.conflictResolutionMode === 'coexist-all') {
      const resolvedKey = rawKey.startsWith(`${pluginId}:`) ? rawKey : `${pluginId}:${rawKey}`;
      const record: PluginRegistryCollision = {
        id: `col-${++this.seq}`,
        kind,
        requestedKey: rawKey,
        resolvedKey,
        resolution: 'namespaced',
        existingOwner: ownerLabel,
        incomingPluginId: pluginId,
        timestamp,
      };
      this.registryCollisions = [record, ...this.registryCollisions].slice(0, 200);
      this.addLog(
        'warn',
        'plugin-mesh',
        `Auto-namespaced ${kind} "${rawKey}" from "${pluginId}" → "${resolvedKey}" (preserving "${ownerLabel}").`
      );
      return { resolvedKey, allowed: true, collided: true };
    }

    const record: PluginRegistryCollision = {
      id: `col-${++this.seq}`,
      kind,
      requestedKey: rawKey,
      resolvedKey: rawKey,
      resolution: 'blocked-core',
      existingOwner: ownerLabel,
      incomingPluginId: pluginId,
      timestamp,
    };
    this.registryCollisions = [record, ...this.registryCollisions].slice(0, 200);
    this.addLog(
      'warn',
      'plugin-mesh',
      `Blocked colliding ${kind} "${rawKey}" from "${pluginId}" (owned by "${ownerLabel}").`
    );
    return { resolvedKey: rawKey, allowed: false, collided: true };
  }

  recordPluginRuntimeError(
    sourceOrPluginId: string,
    message: string,
    details?: string
  ): { errorCount: number; quarantined: boolean } {
    let pluginId: string | null = null;
    if (this.plugins.has(sourceOrPluginId)) {
      pluginId = sourceOrPluginId;
    } else if (sourceOrPluginId.includes(':')) {
      const prefix = sourceOrPluginId.split(':')[0] ?? '';
      if (prefix && this.plugins.has(prefix)) {
        pluginId = prefix;
      }
    }
    if (!pluginId) {
      return { errorCount: 0, quarantined: false };
    }

    const telemetry = this.getOrInitTelemetry(pluginId);
    telemetry.errorCount += 1;
    telemetry.lastError = details ? `${message} (${details})` : message;

    const mesh = this.getMeshSettings();
    if (
      !this.isCorePlugin(pluginId) &&
      mesh.autoQuarantineFaultyPlugins &&
      telemetry.errorCount >= mesh.faultQuarantineThreshold &&
      !telemetry.quarantined &&
      !this.quarantining.has(pluginId)
    ) {
      this.quarantining.add(pluginId);
      try {
        telemetry.quarantined = true;
        telemetry.quarantinedAt = new Date().toISOString();
        telemetry.quarantineReason = `Auto-quarantined after ${telemetry.errorCount} runtime errors (last: ${message}).`;
        const disposed = this.disposal.disposeExtension(pluginId);
        this.pluginFingerprints.delete(pluginId);
        this.npmRegistry.clearPluginConsumption(pluginId);
        this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
        this.syncVwfExtensionContributions();
        this.addLog(
          'error',
          'plugin-mesh',
          `Circuit-breaker quarantined "${pluginId}" after ${telemetry.errorCount} faults (${disposed} registrations isolated).`,
          telemetry.lastError
        );
        this.notify({
          title: `Plugin quarantined: ${this.plugins.get(pluginId)?.manifest.name ?? pluginId}`,
          description: `Isolated after ${telemetry.errorCount} runtime errors. Other plugins and theme remain active.`,
          variant: 'warning',
        });
        this.emit();
        void this.persist('PLUGIN_TOGGLED', `quarantine:${pluginId}`);
      } finally {
        this.quarantining.delete(pluginId);
      }
    }

    return { errorCount: telemetry.errorCount, quarantined: telemetry.quarantined };
  }

  async quarantinePlugin(
    pluginId: string,
    reason = 'Manually isolated via Core Pro Plugin Mesh.'
  ): Promise<boolean> {
    if (this.isCorePlugin(pluginId)) {
      this.notify({
        title: 'Core module protected',
        description: 'ValdevraCMS Core Pro cannot be quarantined.',
        variant: 'warning',
      });
      return false;
    }
    const telemetry = this.getOrInitTelemetry(pluginId);
    telemetry.quarantined = true;
    telemetry.quarantinedAt = new Date().toISOString();
    telemetry.quarantineReason = reason;
    const disposed = this.disposal.disposeExtension(pluginId);
    this.pluginFingerprints.delete(pluginId);
    this.npmRegistry.clearPluginConsumption(pluginId);
    this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
    this.syncVwfExtensionContributions();
    await this.persist('PLUGIN_TOGGLED', `quarantine:${pluginId}`);
    this.addLog(
      'warn',
      'plugin-mesh',
      `Quarantined "${pluginId}" (${disposed} registrations disposed).`,
      reason
    );
    this.notify({
      title: `${this.plugins.get(pluginId)?.manifest.name ?? pluginId} quarantined`,
      description: 'Restore anytime from Core Pro → Plugin Mesh.',
      variant: 'warning',
    });
    this.emit();
    return true;
  }

  async restoreQuarantinedPlugin(pluginId: string, autoActivate = true): Promise<boolean> {
    const telemetry = this.getOrInitTelemetry(pluginId);
    telemetry.quarantined = false;
    telemetry.quarantinedAt = null;
    telemetry.quarantineReason = null;
    telemetry.errorCount = 0;
    telemetry.lastError = null;
    this.addLog('info', 'plugin-mesh', `Cleared quarantine state for "${pluginId}".`);
    if (autoActivate) {
      return this.activatePlugin(pluginId);
    }
    this.emit();
    return true;
  }

  resetPluginFaultCounters(pluginId?: string): void {
    if (pluginId) {
      const telemetry = this.pluginTelemetry.get(pluginId);
      if (telemetry) {
        telemetry.errorCount = 0;
        telemetry.lastError = null;
      }
    } else {
      for (const telemetry of this.pluginTelemetry.values()) {
        telemetry.errorCount = 0;
        telemetry.lastError = null;
      }
    }
    this.emit();
  }

  addLog(level: 'info' | 'warn' | 'error', source: string, message: string, details?: string): void {
    this.coreLogger[level](message, {
      source,
      ...(details !== undefined ? { details } : {}),
    });
  }

  private pushDiagnosticLog(
    level: 'info' | 'warn' | 'error',
    source: string,
    message: string,
    details?: string
  ): void {
    const entry: ValdevraDiagnosticLog = {
      id: `log-${++this.seq}`,
      level,
      source,
      message,
      details,
      timestamp: new Date().toISOString(),
    };
    this.diagnostics = [entry, ...this.diagnostics].slice(0, 250);
    this.emit();
  }

  notify(toast: ValdevraToast): void {
    const id = toast.id ?? `toast-${++this.seq}`;
    this.toasts = [...this.toasts, { ...toast, id }].slice(-3);
    this.emit();
    const duration = toast.durationMs ?? 3800;
    if (duration > 0 && typeof setTimeout !== 'undefined') {
      setTimeout(() => {
        this.dismissToast(id);
      }, duration);
    }
  }

  dismissToast(id: string): void {
    if (!this.toasts.some((t) => t.id === id)) return;
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.emit();
  }

  registerPlugin(plugin: ValdevraPlugin): void {
    const parsed = PluginManifestSchema.safeParse(plugin.manifest);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid plugin manifest for "${plugin.manifest?.id ?? 'unknown'}": ${parsed.error.message}`,
        'INVALID_MANIFEST'
      );
    }
    if (!isApiVersionCompatible(plugin.manifest.apiVersion, API_VERSION)) {
      throw new ValdevraError(
        `Plugin "${plugin.manifest.id}" targets API ${plugin.manifest.apiVersion}, incompatible with ${API_VERSION}.`,
        'INCOMPATIBLE_API_VERSION'
      );
    }
    const frozenManifest = deepFreeze({ ...plugin.manifest });
    this.plugins.set(plugin.manifest.id, {
      ...plugin,
      manifest: frozenManifest,
    });
    if (!this.state.installedPlugins.includes(plugin.manifest.id)) {
      this.state.installedPlugins = [...this.state.installedPlugins, plugin.manifest.id];
    }
    if (this.booted) {
      this.syncVwfExtensionContributions();
    }
  }

  registerLazyPlugin(pluginId: string, loader: ValdevraLazyPluginLoader): void {
    this.lazyPluginLoaders.set(pluginId, loader);
  }

  registerTheme(theme: ValdevraTheme): void {
    const parsed = ThemeManifestSchema.safeParse(theme.manifest);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid theme manifest for "${theme.manifest?.id ?? 'unknown'}": ${parsed.error.message}`,
        'INVALID_THEME_MANIFEST'
      );
    }
    this.themes.set(theme.manifest.id, theme);
    if (this.booted) {
      this.syncVwfExtensionContributions();
    }
  }

  registerLazyTheme(themeId: string, loader: ValdevraLazyThemeLoader): void {
    this.lazyThemeLoaders.set(themeId, loader);
  }

  registerCatalogPlugin(entry: ValdevraCatalogPluginEntry): void {
    if (entry.isCoreSdkPlugin || entry.plugin.manifest.isCoreSdkPlugin) {
      throw new ValdevraError(
        `Core SDK Pro module "${entry.id}" belongs exclusively in the Core Catalog and cannot be registered in standard user plugin catalog.`,
        'CORE_SDK_EXCLUSIVE'
      );
    }
    this.pluginCatalog.set(entry.id, entry);
  }

  registerCatalogTheme(entry: ValdevraCatalogThemeEntry): void {
    this.themeCatalog.set(entry.id, entry);
  }

  getPluginCatalog(): ValdevraCatalogPluginEntry[] {
    return Array.from(this.pluginCatalog.values());
  }

  getThemeCatalog(): ValdevraCatalogThemeEntry[] {
    return Array.from(this.themeCatalog.values());
  }

  getCatalogPluginEntry(pluginId: string): ValdevraCatalogPluginEntry | undefined {
    return this.pluginCatalog.get(pluginId);
  }

  getCatalogThemeEntry(themeId: string): ValdevraCatalogThemeEntry | undefined {
    return this.themeCatalog.get(themeId);
  }

  registerCoreCatalogPlugin(entry: ValdevraCatalogPluginEntry): void {
    const parsed = PluginManifestSchema.safeParse(entry.plugin.manifest);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid Core SDK plugin manifest for "${entry.plugin.manifest?.id ?? entry.id}": ${parsed.error.message}`,
        'INVALID_MANIFEST'
      );
    }
    if (!isApiVersionCompatible(entry.plugin.manifest.apiVersion, API_VERSION)) {
      throw new ValdevraError(
        `Core SDK plugin "${entry.id}" targets API ${entry.plugin.manifest.apiVersion}, incompatible with ${API_VERSION}.`,
        'INCOMPATIBLE_API_VERSION'
      );
    }
    const frozenManifest = deepFreeze({
      ...entry.plugin.manifest,
      isCoreSdkPlugin: true,
    });
    const normalizedPlugin: ValdevraPlugin = {
      ...entry.plugin,
      manifest: frozenManifest,
    };
    this.corePluginCatalog.set(entry.id, {
      ...entry,
      isCoreSdkPlugin: true,
      plugin: normalizedPlugin,
    });
    this.corePlugins.set(entry.id, normalizedPlugin);
  }

  getCorePluginCatalog(): ValdevraCatalogPluginEntry[] {
    return Array.from(this.corePluginCatalog.values());
  }

  getCoreCatalogEntry(pluginId: string): ValdevraCatalogPluginEntry | undefined {
    return this.corePluginCatalog.get(pluginId);
  }

  getCorePluginById(pluginId: string): ValdevraPlugin | undefined {
    return this.corePlugins.get(pluginId) ?? this.corePluginCatalog.get(pluginId)?.plugin;
  }

  isCorePluginActive(pluginId: string): boolean {
    return (this.state.enabledCorePlugins ?? []).includes(pluginId);
  }

  getCoreLinkedModules(): string[] {
    const raw = this.state.coreLinkedModules;
    if (!Array.isArray(raw)) return [];
    return [...raw];
  }

  getActiveCoreLinkedModules(): string[] {
    const enabled = new Set(this.state.enabledCorePlugins ?? []);
    return this.getCoreLinkedModules().filter((mid) => enabled.has(mid));
  }

  isModuleLinkedToCorePro(moduleId: string): boolean {
    return this.getCoreLinkedModules().includes(moduleId);
  }

  private getSecurityProPolicy() {
    const raw = this.state.pluginSettings?.['valdevra-core-pro'] ?? {};
    const bool = (val: unknown, fallback: boolean) =>
      typeof val === 'boolean' ? val : fallback;
    const clampInt = (val: unknown, fallback: number, min: number, max: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.max(min, Math.min(max, Math.trunc(val)))
        : fallback;
    return {
      strictPreInstallVerification: bool(raw.strictPreInstallVerification, true),
      autoRollbackOnActivationError: bool(raw.autoRollbackOnActivationError, true),
      maxPluginStorageQuotaKb: clampInt(raw.maxPluginStorageQuotaKb, 2048, 256, 8192),
      maxExternalPackageSizeMb: clampInt(raw.maxExternalPackageSizeMb, 5, 1, 20),
    };
  }

  getPluginStorageMaxBytes(): number {
    return this.getSecurityProPolicy().maxPluginStorageQuotaKb * 1024;
  }

  private getCoreSdkPolicySnapshot() {
    const raw = this.state.pluginSettings?.['valdevra-core-pro'] ?? {};
    const bool = (val: unknown, fallback: boolean) =>
      typeof val === 'boolean' ? val : fallback;
    return {
      autoTrimSlugs: bool(raw.autoTrimSlugs, true),
      enforceRevisionNotes: bool(raw.enforceRevisionNotes, false),
      autoGenerateExcerpt: bool(raw.autoGenerateExcerpt, false),
      strictPreInstallVerification: bool(raw.strictPreInstallVerification, true),
    };
  }

  private async collectActiveCoreModules(): Promise<{
    activeModules: ValdevraPlugin[];
    fingerprints: Map<string, ProbedPluginFingerprint>;
    shadowServices: Map<string, unknown>;
  }> {
    const activeModules: ValdevraPlugin[] = [];
    const fingerprints = new Map<string, ProbedPluginFingerprint>();
    const shadowServices = new Map<string, unknown>();

    for (const [k, v] of this.services.entries()) {
      shadowServices.set(k, v.impl);
    }

    for (const activeId of this.state.enabledCorePlugins ?? []) {
      const activePlugin = this.getCorePluginById(activeId);
      if (!activePlugin) continue;
      activeModules.push(activePlugin);
      const cachedFp = this.coreModuleFingerprints.get(activeId);
      if (cachedFp) {
        fingerprints.set(activeId, cachedFp);
      } else {
        const probe = await this.probePluginInShadowSandbox(activePlugin, shadowServices);
        fingerprints.set(activeId, probe.fingerprint);
      }
    }

    return { activeModules, fingerprints, shadowServices };
  }

  async analyzeCoreModuleActivation(
    moduleId: string,
    options?: {
      resolution?: ActivationResolutionChoice;
      linkToCorePro?: boolean;
    }
  ): Promise<PluginActivationAnalysis> {
    const entry = this.corePluginCatalog.get(moduleId);
    const plugin = this.getCorePluginById(moduleId);
    const mesh = this.getMeshSettings();
    const resolution = options?.resolution ?? 'default';
    const linkToCoreProOnResolve = Boolean(options?.linkToCorePro);

    if (!entry && !plugin) {
      const missingIssue: PluginActivationIssue = {
        id: `core-missing:${moduleId}`,
        severity: 'block',
        kind: 'runtime-error',
        title: 'Core Module Not Found',
        reason: `Core SDK Pro module "${moduleId}" is not registered in the Core Catalog.`,
        recommendation: 'Register or select an available Core Module from Catalog -> Core Module.',
        canSmartCoexist: false,
        canReplaceConflict: false,
      };
      return {
        pluginId: moduleId,
        pluginName: moduleId,
        pluginVersion: '0.0.0',
        isCoreModuleTarget: true,
        linkToCoreProOnResolve,
        allowed: false,
        mode: mesh.conflictResolutionMode,
        summary: `Core Module "${moduleId}" could not be found.`,
        detectedCapabilities: [],
        autoDependencies: [],
        probed: null,
        issues: [missingIssue],
        blockingIssues: [missingIssue],
        autoManagedIssues: [],
        warnings: [],
        conflictingPluginIds: [],
        canSmartCoexist: false,
        canReplaceConflicts: false,
        isQuarantinedOnly: false,
        checkedAt: new Date().toISOString(),
      };
    }

    const targetPlugin = plugin ?? entry!.plugin;
    const { activeModules, fingerprints, shadowServices } = await this.collectActiveCoreModules();

    const preIssues: PluginActivationIssue[] = [];
    let probedFingerprint: ProbedPluginFingerprint | null = null;
    if (this.hasActiveCoreProEngine()) {
      const probe = await this.probePluginInShadowSandbox(targetPlugin, shadowServices);
      probedFingerprint = probe.fingerprint;
      if (probe.errorIssue) {
        preIssues.push(probe.errorIssue);
      }
    }

    const npmCompatibility = targetPlugin.manifest.npmDependencies
      ? this.npmRegistry.checkCompatibility(
          targetPlugin.manifest.npmDependencies,
          this.getNpmBridgePolicy()
        )
      : null;

    const analysis = evaluateCoreModuleConflicts({
      incoming: targetPlugin,
      incomingFingerprint: probedFingerprint,
      activeCoreModules: activeModules,
      activeCoreFingerprints: fingerprints,
      mode: mesh.conflictResolutionMode,
      coreProActive: this.state.enabledPlugins.includes('valdevra-core-pro'),
      safeMode: this.safeMode,
      coreProSettings: this.getCoreSdkPolicySnapshot(),
      npmCompatibility,
      resolution,
      linkToCoreProOnResolve,
      preExistingIssues: preIssues,
    });
    this.lastActivationAnalysis = analysis;
    return analysis;
  }

  /**
   * Runs a zero-side-effect pre-flight Core conflict check on a Core SDK Pro module
   * and opens the Activation Guard dialog with Core SDK Pro & sibling module findings.
   */
  async previewCoreModuleActivation(
    moduleId: string,
    options?: { linkToCorePro?: boolean }
  ): Promise<PluginActivationAnalysis> {
    const analysis = await this.analyzeCoreModuleActivation(moduleId, {
      resolution: 'default',
      linkToCorePro: options?.linkToCorePro ?? true,
    });
    this.setActivationNotice({
      id: `notice-${++this.seq}`,
      kind: 'preflight',
      title: analysis.allowed
        ? `${analysis.pluginName} is ready for Core Pro`
        : `${analysis.pluginName} has Core conflicts`,
      subtitle: analysis.summary,
      primary: analysis,
      createdAt: new Date().toISOString(),
    });
    return analysis;
  }

  verifyCoreStackConflicts(): CoreConflictAuditReport {
    const activeModules: ValdevraPlugin[] = [];
    const fingerprints = new Map<string, ProbedPluginFingerprint>();
    const npmCompatByModule = new Map<string, ValdevraNpmCompatibilityReport>();
    const npmPolicy = this.getNpmBridgePolicy();

    for (const id of this.state.enabledCorePlugins ?? []) {
      const mod = this.getCorePluginById(id);
      if (!mod) continue;
      activeModules.push(mod);
      const fp = this.coreModuleFingerprints.get(id);
      if (fp) fingerprints.set(id, fp);
      if (mod.manifest.npmDependencies) {
        npmCompatByModule.set(
          id,
          this.npmRegistry.checkCompatibility(mod.manifest.npmDependencies, npmPolicy)
        );
      }
    }

    return auditCoreStackConflicts({
      activeCoreModules: activeModules,
      activeCoreFingerprints: fingerprints,
      mode: this.getMeshSettings().conflictResolutionMode,
      coreProActive: this.state.enabledPlugins.includes('valdevra-core-pro'),
      safeMode: this.safeMode,
      coreProSettings: this.getCoreSdkPolicySnapshot(),
      npmCompatByModule,
    });
  }

  async activateModuleFromCorePro(
    moduleId: string,
    options?: ActivatePluginOptions
  ): Promise<boolean> {
    if (!this.can('settings:write')) {
      this.notify({
        title: 'Permission denied',
        description: 'Requires settings:write permission to activate Core Pro modules.',
        variant: 'error',
      });
      return false;
    }
    const entry = this.corePluginCatalog.get(moduleId);
    if (!entry) return false;

    const alreadyActive = this.isCorePluginActive(moduleId);
    const ok = alreadyActive
      ? true
      : await this.activateCorePlugin(moduleId, {
          ...options,
          linkToCorePro: true,
        });
    if (!ok || !this.isCorePluginActive(moduleId)) {
      return false;
    }

    const currentLinked = Array.isArray(this.state.coreLinkedModules)
      ? this.state.coreLinkedModules
      : [];
    if (!currentLinked.includes(moduleId)) {
      this.state.coreLinkedModules = [...currentLinked, moduleId];
      this.syncVwfExtensionContributions();
      await this.persist('PLUGIN_TOGGLED', `core-link:${moduleId}`);
      this.addLog(
        'info',
        'core-catalog',
        `Docked active Core SDK module "${entry.plugin.manifest.name}" into ValdevraCMS Core Pro settings.`
      );
      if (alreadyActive) {
        this.notify({
          title: `${entry.plugin.manifest.name} linked into Core Pro`,
          description: 'Settings tab is now available directly inside ValdevraCMS Core Pro.',
          variant: 'success',
        });
      }
      this.emit();
    }
    return true;
  }

  async unlinkModuleFromCorePro(
    moduleId: string,
    options?: { deactivate?: boolean }
  ): Promise<void> {
    if (!this.can('settings:write')) {
      this.notify({
        title: 'Permission denied',
        description: 'Requires settings:write permission to manage Core Pro modules.',
        variant: 'error',
      });
      return;
    }
    const currentLinked = Array.isArray(this.state.coreLinkedModules)
      ? this.state.coreLinkedModules
      : [];
    const plugin = this.getCorePluginById(moduleId);

    if (currentLinked.includes(moduleId)) {
      this.state.coreLinkedModules = currentLinked.filter((id) => id !== moduleId);
      this.syncVwfExtensionContributions();
      await this.persist('PLUGIN_TOGGLED', `core-unlink:${moduleId}`);
      this.addLog(
        'info',
        'core-catalog',
        `Unlinked "${plugin?.manifest.name ?? moduleId}" from ValdevraCMS Core Pro settings menu.`
      );
      if (!options?.deactivate) {
        this.notify({
          title: `${plugin?.manifest.name ?? moduleId} unlinked from Core Pro`,
          description: 'Module remains active in Core SDK via Catalog -> Core Module.',
        });
      }
      this.emit();
    }

    if (options?.deactivate && this.isCorePluginActive(moduleId)) {
      await this.deactivateCorePlugin(moduleId);
    }
  }

  async activateCoreModulesBatchFromCorePro(
    moduleIds: readonly string[],
    options?: ActivatePluginOptions
  ): Promise<{
    activated: string[];
    linkedExisting: string[];
    blocked: PluginActivationAnalysis[];
    failed: { pluginId: string; reason: string }[];
  }> {
    if (!this.can('settings:write')) {
      return {
        activated: [],
        linkedExisting: [],
        blocked: [],
        failed: moduleIds.map((pid) => ({ pluginId: pid, reason: 'Permission denied' })),
      };
    }

    const batch = await this.activateCorePluginsBatch(moduleIds, {
      ...options,
      linkToCorePro: true,
    });
    const linkedExisting: string[] = [];
    const currentLinked = new Set(this.state.coreLinkedModules ?? []);
    let linkChanged = false;

    for (const id of batch.activated) {
      if (!currentLinked.has(id)) {
        currentLinked.add(id);
        linkChanged = true;
      }
    }
    for (const id of batch.alreadyActive) {
      if (!currentLinked.has(id)) {
        currentLinked.add(id);
        linkedExisting.push(id);
        linkChanged = true;
      }
    }

    if (linkChanged) {
      this.state.coreLinkedModules = Array.from(currentLinked);
      await this.persist('PLUGIN_TOGGLED', `core-link-batch:${currentLinked.size}`);
      this.emit();
    }

    return {
      activated: batch.activated,
      linkedExisting,
      blocked: batch.blocked,
      failed: batch.failed,
    };
  }

  private async runActivateCorePluginInternal(
    pluginId: string,
    persistChange = true
  ): Promise<boolean> {
    const entry = this.corePluginCatalog.get(pluginId);
    const plugin = this.corePlugins.get(pluginId) ?? entry?.plugin;
    if (!plugin) {
      this.addLog('error', 'core-catalog', `Core SDK plugin "${pluginId}" not found in Core Catalog.`);
      return false;
    }

    this.disposal.disposeExtension(pluginId);
    this.coreModuleFingerprints.delete(pluginId);
    const fingerprint = createEmptyFingerprint();
    const api = this.createApiFor(plugin, { recorder: fingerprint });
    const previousVersion = this.state.pluginVersions?.[pluginId];
    const startTime = nowMs();
    const telemetry = this.getOrInitTelemetry(pluginId);

    try {
      if (previousVersion === undefined && plugin.onInstall) {
        await Promise.resolve(plugin.onInstall(api));
      } else if (
        previousVersion !== undefined &&
        previousVersion !== plugin.manifest.version &&
        plugin.onUpdate
      ) {
        await Promise.resolve(plugin.onUpdate(api, previousVersion));
      }

      await Promise.resolve(plugin.onActivate(api));
      this.capturePluginHooks(pluginId, fingerprint);
      this.coreModuleFingerprints.set(pluginId, fingerprint);

      telemetry.activationMs = Math.round((nowMs() - startTime) * 100) / 100;
      telemetry.lastActivatedAt = new Date().toISOString();

      this.state.pluginVersions = {
        ...(this.state.pluginVersions ?? {}),
        [pluginId]: plugin.manifest.version,
      };
      if (entry?.settingsConfig) {
        const sid = entry.settingsConfig.id;
        if (!this.state.pluginSettings[sid]) {
          this.state.pluginSettings = {
            ...this.state.pluginSettings,
            [sid]: { ...(entry.settingsConfig.defaults as Record<string, unknown>) },
          };
        }
      }
      const currentEnabled = this.state.enabledCorePlugins ?? [];
      if (!currentEnabled.includes(pluginId)) {
        this.state.enabledCorePlugins = [...currentEnabled, pluginId];
      }
      this.syncVwfExtensionContributions();
      if (persistChange) {
        await this.persist('PLUGIN_TOGGLED', `core-plugin:${pluginId}`);
      }
      return true;
    } catch (err) {
      this.disposal.disposeExtension(pluginId);
      this.coreModuleFingerprints.delete(pluginId);
      this.npmRegistry.clearPluginConsumption(pluginId);
      this.state.enabledCorePlugins = (this.state.enabledCorePlugins ?? []).filter(
        (id) => id !== pluginId
      );
      this.syncVwfExtensionContributions();
      const msg = err instanceof Error ? err.message : String(err);
      telemetry.errorCount += 1;
      telemetry.lastError = msg;
      this.addLog(
        'error',
        'core-catalog',
        `Core SDK plugin "${pluginId}" failed to activate; rolled back cleanly.`,
        msg
      );
      if (persistChange) {
        await this.persist('PLUGIN_TOGGLED', `core-plugin-err:${pluginId}`);
      }
      return false;
    }
  }

  async activateCorePlugin(
    pluginId: string,
    options?: ActivatePluginOptions & { linkToCorePro?: boolean }
  ): Promise<boolean> {
    if (!this.can('settings:write')) {
      this.notify({
        title: 'Permission denied',
        description: 'Requires settings:write permission to activate Core SDK plugins.',
        variant: 'error',
      });
      return false;
    }
    if (!this.hasActiveCoreProEngine()) {
      const analysis = await this.analyzeCoreModuleActivation(pluginId, {
        resolution: options?.resolution ?? 'default',
        linkToCorePro: options?.linkToCorePro,
      });
      this.publishSingleBlockNotice(analysis, options?.suppressModal);
      this.notify({
        title: 'ValdevraCMS Core Pro required',
        description: 'Core SDK Pro modules exclusively extend ValdevraCMS Core Pro.',
        variant: 'warning',
      });
      this.emit();
      return false;
    }
    const entry = this.corePluginCatalog.get(pluginId);
    if (!entry) return false;
    if (this.isCorePluginActive(pluginId)) return true;

    const resolutionChoice: ActivationResolutionChoice = options?.resolution ?? 'default';
    let analysis = await this.analyzeCoreModuleActivation(pluginId, {
      resolution: 'default',
      linkToCorePro: options?.linkToCorePro,
    });

    let ok = false;
    await this.runInEmitBatch(async () => {
      if (!analysis.allowed && resolutionChoice === 'replace-conflicts' && analysis.canReplaceConflicts) {
        for (const conflictId of analysis.conflictingPluginIds) {
          if (this.isCorePluginActive(conflictId)) {
            await this.deactivateCorePlugin(conflictId);
          }
        }
        analysis = await this.analyzeCoreModuleActivation(pluginId, {
          resolution: 'replace-conflicts',
          linkToCorePro: options?.linkToCorePro,
        });
      }

      if (!analysis.allowed) {
        this.publishSingleBlockNotice(analysis, options?.suppressModal);
        this.addLog(
          'warn',
          'core-conflict-guard',
          `Blocked Core Module "${entry.plugin.manifest.name}" (${pluginId}): ${analysis.summary}`,
          analysis.blockingIssues.map((i) => `${i.title}: ${i.reason}`).join(' | ')
        );
        this.notify({
          title: `Core conflict paused ${entry.plugin.manifest.name}`,
          description: analysis.blockingIssues[0]?.title ?? analysis.summary,
          variant: 'warning',
        });
        this.emit();
        ok = false;
        return;
      }

      ok = await this.runActivateCorePluginInternal(pluginId, true);
      if (ok) {
        if (!options?.suppressModal && this.pendingActivationNotice?.primary?.pluginId === pluginId) {
          this.pendingActivationNotice = null;
        }
        await this.hooks.doAction('plugin:activated', {
          pluginId,
          version: entry.plugin.manifest.version,
          coreSdkPlugin: true,
        });
        this.addLog(
          'info',
          'core-catalog',
          `Activated Core SDK Pro plugin "${entry.plugin.manifest.name}" v${entry.plugin.manifest.version}.`
        );
        this.notify({
          title: `${entry.plugin.manifest.name} active in Core SDK`,
          description: 'Settings and controls are now docked in Core Pro.',
          variant: 'success',
        });
      } else {
        this.notify({
          title: `Failed to activate ${entry.plugin.manifest.name}`,
          variant: 'error',
        });
      }
      this.emit();
    });
    return ok;
  }

  async deactivateCorePlugin(pluginId: string): Promise<boolean> {
    if (!this.can('settings:write')) {
      this.notify({
        title: 'Permission denied',
        description: 'Requires settings:write permission to deactivate Core SDK plugins.',
        variant: 'error',
      });
      return false;
    }
    const plugin = this.getCorePluginById(pluginId);
    if (!this.isCorePluginActive(pluginId)) return true;

    await this.runInEmitBatch(async () => {
      if (plugin?.onDeactivate) {
        try {
          await plugin.onDeactivate(this.createApiFor(plugin));
        } catch (err) {
          this.addLog(
            'warn',
            pluginId,
            'Error during Core SDK plugin.onDeactivate(); continuing disposal.',
            err instanceof Error ? err.message : String(err)
          );
        }
      }
      const disposedCount = this.disposal.disposeExtension(pluginId);
      this.coreModuleFingerprints.delete(pluginId);
      this.npmRegistry.clearPluginConsumption(pluginId);
      this.state.enabledCorePlugins = (this.state.enabledCorePlugins ?? []).filter(
        (id) => id !== pluginId
      );
      this.state.coreLinkedModules = (this.state.coreLinkedModules ?? []).filter(
        (id) => id !== pluginId
      );
      this.syncVwfExtensionContributions();
      this.queryClient.invalidate();
      await this.hooks.doAction('plugin:deactivated', {
        pluginId,
        disposedCount,
        coreSdkPlugin: true,
      });
      await this.persist('PLUGIN_TOGGLED', `core-plugin-off:${pluginId}`);
      this.addLog(
        'info',
        'core-catalog',
        `Deactivated Core SDK Pro plugin "${plugin?.manifest.name ?? pluginId}" (${disposedCount} registrations disposed).`
      );
      this.notify({
        title: `${plugin?.manifest.name ?? pluginId} deactivated from Core SDK`,
        description: `Disposed ${disposedCount} Core SDK registrations.`,
      });
      this.emit();
    });
    return true;
  }

  async activateCorePluginsBatch(
    pluginIds: readonly string[],
    options?: ActivatePluginOptions & { linkToCorePro?: boolean }
  ): Promise<{
    activated: string[];
    alreadyActive: string[];
    blocked: PluginActivationAnalysis[];
    failed: { pluginId: string; reason: string }[];
  }> {
    const startMs = nowMs();
    const activated: string[] = [];
    const alreadyActive: string[] = [];
    const blocked: PluginActivationAnalysis[] = [];
    const failed: { pluginId: string; reason: string }[] = [];

    if (!this.can('settings:write')) {
      for (const pid of pluginIds) {
        failed.push({ pluginId: pid, reason: 'Permission denied' });
      }
      return { activated, alreadyActive, blocked, failed };
    }

    await this.runInEmitBatch(async () => {
      for (const id of Array.from(new Set(pluginIds))) {
        if (this.isCorePluginActive(id)) {
          alreadyActive.push(id);
          continue;
        }
        const entry = this.corePluginCatalog.get(id);
        if (!entry) {
          failed.push({ pluginId: id, reason: 'Not found in Core Catalog' });
          continue;
        }

        const analysis = await this.analyzeCoreModuleActivation(id, {
          resolution: 'default',
          linkToCorePro: options?.linkToCorePro,
        });
        if (!analysis.allowed) {
          blocked.push(analysis);
          failed.push({ pluginId: id, reason: analysis.summary });
          continue;
        }

        const ok = await this.runActivateCorePluginInternal(id, false);
        if (ok) {
          activated.push(id);
          await this.hooks.doAction('plugin:activated', {
            pluginId: id,
            version: entry.plugin.manifest.version,
            coreSdkPlugin: true,
          });
        } else {
          failed.push({
            pluginId: id,
            reason: this.pluginTelemetry.get(id)?.lastError ?? 'Activation error',
          });
        }
      }
      if (activated.length > 0) {
        await this.persist('PLUGIN_TOGGLED', `core-batch:${activated.length}`);
        this.addLog(
          'info',
          'core-catalog',
          `Batch activated ${activated.length} Core SDK Pro plugin(s).`
        );
        this.notify({
          title: `${activated.length} Core SDK Pro plugin${activated.length === 1 ? '' : 's'} activated`,
          description:
            blocked.length > 0
              ? `${blocked.length} conflicting Core Module(s) paused for review.`
              : 'Modules are now live inside ValdevraCMS Core Pro.',
          variant: blocked.length > 0 ? 'warning' : 'success',
        });
      } else if (blocked.length > 0) {
        const mesh = this.getMeshSettings();
        if (!options?.suppressModal && mesh.showConflictModalOnBlock) {
          this.pendingActivationNotice = {
            id: `notice-${++this.seq}`,
            kind: 'batch',
            title: `${blocked.length} Core Module${blocked.length === 1 ? '' : 's'} paused due to Core conflicts`,
            subtitle: `${activated.length} activated · ${blocked.length} paused for review`,
            batchActivated: [...activated],
            batchAutoDeps: [],
            batchBlocked: blocked,
            batchDurationMs: Math.max(0.1, Number((nowMs() - startMs).toFixed(2))),
            createdAt: new Date().toISOString(),
          };
        }
      }
      this.emit();
    }, true);

    return { activated, alreadyActive, blocked, failed };
  }

  async registerExternalPlugin(
    plugin: ValdevraPlugin & { settingsConfig?: ValdevraCatalogPluginEntry['settingsConfig'] },
    options?: {
      category?: string;
      tags?: string[];
      autoAddToAccount?: boolean;
      autoActivate?: boolean;
    }
  ): Promise<boolean> {
    const contract = validateExternalPlugin(plugin);
    if (!contract.valid) {
      throw new ValdevraValidationError(
        `External plugin "${plugin?.manifest?.id ?? 'unknown'}" failed SDK verification.`,
        contract.errors,
        plugin?.manifest?.id
      );
    }
    if (plugin.manifest.isCoreModule) {
      throw new ValdevraValidationError(
        `External plugin "${plugin.manifest.id}" cannot declare isCoreModule = true.`,
        ['External plugins must run in user-space without core privileges.'],
        plugin.manifest.id
      );
    }
    if (plugin.manifest.isCoreSdkPlugin || this.isCoreSdkPluginId(plugin.manifest.id)) {
      throw new ValdevraValidationError(
        `Core SDK Pro module "${plugin.manifest.id}" is exclusive to ValdevraCMS Core Pro.`,
        ['Core Modules extend ValdevraCMS Core Pro only and cannot be installed as standard user plugins.'],
        plugin.manifest.id
      );
    }
    const existingPlugin = this.plugins.get(plugin.manifest.id);
    const existingCatalog = this.pluginCatalog.get(plugin.manifest.id);
    const isReservedCoreId =
      plugin.manifest.id === 'valdevra-core-pro' ||
      plugin.manifest.id === 'valdevra-core-content' ||
      plugin.manifest.id === 'valdevra-core-admin';
    if (isReservedCoreId || existingPlugin?.manifest.isCoreModule || existingCatalog?.isCore) {
      throw new ValdevraValidationError(
        `Cannot overwrite protected core module "${plugin.manifest.id}".`,
        ['Choose a unique external plugin ID.'],
        plugin.manifest.id
      );
    }

    this.registerPlugin(plugin);
    this.registerCatalogPlugin({
      id: plugin.manifest.id,
      category: options?.category ?? 'External',
      tags: options?.tags ?? ['external', 'sdk'],
      ...(plugin.settingsConfig ? { settingsConfig: plugin.settingsConfig } : {}),
      plugin,
    });

    if (options?.autoAddToAccount !== false) {
      await this.addPluginToAccount(plugin.manifest.id);
    }

    if (options?.autoActivate) {
      return this.activatePlugin(plugin.manifest.id);
    }

    this.emit();
    return true;
  }

  async registerExternalTheme(
    theme: ValdevraTheme,
    options?: {
      category?: string;
      tags?: string[];
      autoAddToAccount?: boolean;
      autoActivate?: boolean;
    }
  ): Promise<boolean> {
    const contract = validateExternalTheme(theme);
    if (!contract.valid) {
      throw new ValdevraValidationError(
        `External theme "${theme?.manifest?.id ?? 'unknown'}" failed SDK verification.`,
        contract.errors,
        theme?.manifest?.id
      );
    }
    if (theme.manifest.id === 'valdevra-core-theme') {
      throw new ValdevraValidationError(
        'Cannot overwrite protected core fallback theme "valdevra-core-theme".',
        ['Choose a unique external theme ID.'],
        theme.manifest.id
      );
    }

    this.registerTheme(theme);
    this.registerCatalogTheme({
      id: theme.manifest.id,
      category: options?.category ?? 'Custom',
      tags: options?.tags ?? ['external', 'sdk'],
      theme,
    });

    if (options?.autoAddToAccount !== false) {
      await this.addThemeToAccount(theme.manifest.id);
    }

    if (options?.autoActivate) {
      return this.switchTheme(theme.manifest.id);
    }

    this.emit();
    return true;
  }

  private async hydratePersistedExternalPackages(): Promise<void> {
    const pluginPkgs = this.state.externalPluginPackages ?? [];
    for (const rawPkg of pluginPkgs) {
      const parsed = parseExternalExtensionPackage(rawPkg);
      if (!parsed.valid || parsed.kind !== 'plugin') {
        this.addLog(
          'warn',
          'external-loader',
          `Skipped invalid persisted external plugin "${rawPkg?.manifest?.id ?? 'unknown'}".`,
          !parsed.valid ? parsed.errors.join('; ') : undefined
        );
        continue;
      }
      try {
        const plugin = buildValdevraPluginFromPackage(parsed.packageData);
        this.registerPlugin(plugin);
        this.registerCatalogPlugin({
          id: plugin.manifest.id,
          category: parsed.packageData.category ?? 'External',
          tags: parsed.packageData.tags ?? ['external', 'package'],
          ...(plugin.settingsConfig ? { settingsConfig: plugin.settingsConfig } : {}),
          plugin,
        });
      } catch (err) {
        this.addLog(
          'warn',
          'external-loader',
          `Failed to hydrate persisted external plugin "${parsed.packageData.manifest.id}".`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    const themePkgs = this.state.externalThemePackages ?? [];
    for (const rawPkg of themePkgs) {
      const parsed = parseExternalExtensionPackage(rawPkg);
      if (!parsed.valid || parsed.kind !== 'theme') {
        this.addLog(
          'warn',
          'external-loader',
          `Skipped invalid persisted external theme "${rawPkg?.manifest?.id ?? 'unknown'}".`,
          !parsed.valid ? parsed.errors.join('; ') : undefined
        );
        continue;
      }
      try {
        const theme = buildValdevraThemeFromPackage(parsed.packageData);
        this.registerTheme(theme);
        this.registerCatalogTheme({
          id: theme.manifest.id,
          category: parsed.packageData.category ?? 'Custom',
          tags: parsed.packageData.tags ?? ['external', 'package'],
          theme,
        });
      } catch (err) {
        this.addLog(
          'warn',
          'external-loader',
          `Failed to hydrate persisted external theme "${parsed.packageData.manifest.id}".`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  exportExternalPackage(
    kind: 'plugin' | 'theme',
    id: string
  ): ValdevraExternalPluginPackage | ValdevraExternalThemePackage | null {
    if (kind === 'plugin') {
      return (this.state.externalPluginPackages ?? []).find((p) => p.manifest.id === id) ?? null;
    }
    return (this.state.externalThemePackages ?? []).find((t) => t.manifest.id === id) ?? null;
  }

  private getProtectedCoreExtensionIds(): string[] {
    const coreIds = new Set<string>([
      'valdevra-core-theme',
      'valdevra-core-pro',
      'valdevra-core-content',
      'valdevra-core-admin',
    ]);
    for (const [id, plugin] of this.plugins.entries()) {
      if (plugin.manifest.isCoreModule) coreIds.add(id);
    }
    for (const [id, entry] of this.pluginCatalog.entries()) {
      if (entry.isCore) coreIds.add(id);
    }
    return Array.from(coreIds);
  }

  /**
   * Runs the mandatory 6-gate local pre-install security and error verification
   * against any user-built plugin or theme package (zero backend HTTP calls).
   */
  async verifyExternalPackage(
    input: unknown,
    options?: {
      expectedKind?: 'plugin' | 'theme';
      sourceFiles?: readonly PluginAuditSourceFile[];
      expectedDigest?: string;
      signatureEnvelope?: ValdevraPublisherSignatureEnvelope;
      verificationSecret?: string;
    }
  ): Promise<ExtensionInstallVerificationReport> {
    const installedPluginManifests = Array.from(this.plugins.values()).map((p) => p.manifest);
    const securityPolicy = this.getSecurityProPolicy();
    return verifyExtensionBeforeInstall({
      packageInput: input,
      expectedKind: options?.expectedKind,
      sourceFiles: options?.sourceFiles,
      installedPluginManifests,
      coreExtensionIds: this.getProtectedCoreExtensionIds(),
      allowedExternalApis: this.state.externalApis ?? [],
      expectedDigest: options?.expectedDigest,
      signatureEnvelope: options?.signatureEnvelope,
      verificationSecret: options?.verificationSecret,
      maxPackageBytes: securityPolicy.maxExternalPackageSizeMb * 1024 * 1024,
      strict: securityPolicy.strictPreInstallVerification,
    });
  }

  async importExternalPackage(
    input: unknown,
    options?: {
      expectedKind?: 'plugin' | 'theme';
      autoAddToAccount?: boolean;
      autoActivate?: boolean;
      sourceFiles?: readonly PluginAuditSourceFile[];
      expectedDigest?: string;
      signatureEnvelope?: ValdevraPublisherSignatureEnvelope;
      verificationSecret?: string;
    }
  ): Promise<
    | {
        ok: true;
        kind: 'plugin' | 'theme';
        id: string;
        version: string;
        upgradedFrom?: string;
        warnings: string[];
        verification: ExtensionInstallVerificationReport;
      }
    | { ok: false; errors: string[]; verification: ExtensionInstallVerificationReport }
  > {
    const verification = await this.verifyExternalPackage(input, {
      expectedKind: options?.expectedKind,
      sourceFiles: options?.sourceFiles,
      expectedDigest: options?.expectedDigest,
      signatureEnvelope: options?.signatureEnvelope,
      verificationSecret: options?.verificationSecret,
    });

    if (!verification.valid || !verification.packageData) {
      const errs = [...verification.errors];
      this.addLog(
        'error',
        'external-importer',
        `Blocked extension install (${verification.id ?? 'unknown'}): failed security/error verification.`,
        errs.join('; ')
      );
      return { ok: false, errors: errs, verification };
    }

    if (verification.kind === 'plugin') {
      const pkg = verification.packageData as ValdevraExternalPluginPackage;
      const securityPolicy = this.getSecurityProPolicy();
      const existing = [...(this.state.externalPluginPackages ?? [])];
      const previousPkg = existing.find((item) => item.manifest.id === pkg.manifest.id);
      const previousPluginInstance = this.plugins.get(pkg.manifest.id);
      const previousCatalogEntry = this.pluginCatalog.get(pkg.manifest.id);
      const upgradedFrom =
        previousPkg && previousPkg.manifest.version !== pkg.manifest.version
          ? previousPkg.manifest.version
          : undefined;
      const wasActive = this.state.enabledPlugins.includes(pkg.manifest.id);
      const shouldActivate = Boolean(options?.autoActivate || wasActive);
      let activationSkippedWarning: string | null = null;

      const rollbackPlugin = async (reason: string) => {
        this.disposal.disposeExtension(pkg.manifest.id);
        this.state.externalPluginPackages = existing;
        this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pkg.manifest.id);
        if (previousPluginInstance && previousCatalogEntry) {
          this.plugins.set(pkg.manifest.id, previousPluginInstance);
          this.pluginCatalog.set(pkg.manifest.id, previousCatalogEntry);
          if (wasActive) {
            await this.activatePlugin(pkg.manifest.id);
          }
        } else {
          this.plugins.delete(pkg.manifest.id);
          this.pluginCatalog.delete(pkg.manifest.id);
          const userId = this.state.activeUserId;
          if (this.state.userPluginLibrary?.[userId]) {
            this.state.userPluginLibrary = {
              ...this.state.userPluginLibrary,
              [userId]: this.state.userPluginLibrary[userId].filter((id) => id !== pkg.manifest.id),
            };
          }
        }
        await this.persist('STATE_UPDATED', `external-plugin:rollback:${pkg.manifest.id}`);
        this.addLog(
          'error',
          'external-importer',
          `Rolled back external plugin "${pkg.manifest.id}" after install/activation error.`,
          reason
        );
        this.notify({
          title: `Install rolled back for "${pkg.manifest.name}"`,
          description: reason,
          variant: 'error',
        });
        this.emit();
      };

      try {
        if (wasActive) {
          await this.deactivatePlugin(pkg.manifest.id);
        }

        this.state.externalPluginPackages = [
          ...existing.filter((item) => item.manifest.id !== pkg.manifest.id),
          pkg,
        ];
        const plugin = buildValdevraPluginFromPackage(pkg);
        const ok = await this.registerExternalPlugin(plugin, {
          category: pkg.category ?? 'External',
          tags: pkg.tags ?? ['external', 'package'],
          autoAddToAccount: options?.autoAddToAccount ?? true,
          autoActivate: shouldActivate,
        });

        if (shouldActivate && !ok) {
          if (securityPolicy.autoRollbackOnActivationError) {
            const reason = `Plugin "${pkg.manifest.id}" failed live activation and was automatically rolled back.`;
            await rollbackPlugin(reason);
            return { ok: false, errors: [reason], verification };
          }
          activationSkippedWarning = `Plugin "${pkg.manifest.id}" was installed in an inactive state because live activation failed (auto-rollback is disabled).`;
          this.addLog('warn', 'external-importer', activationSkippedWarning);
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        await rollbackPlugin(reason);
        return {
          ok: false,
          errors: [`Plugin installation failed and was rolled back: ${reason}`],
          verification,
        };
      }

      await this.persist('STATE_UPDATED', `external-plugin:import:${pkg.manifest.id}`);
      this.notify({
        title: activationSkippedWarning
          ? `Installed "${pkg.manifest.name}" (inactive)`
          : upgradedFrom
            ? `Upgraded plugin "${pkg.manifest.name}" (v${upgradedFrom} → v${pkg.manifest.version})`
            : `Verified & installed plugin "${pkg.manifest.name}"`,
        description: activationSkippedWarning
          ? activationSkippedWarning
          : shouldActivate
            ? 'Passed all security and error checks, persisted, and activated via @cmsvaldevra/sdk.'
            : 'Passed all security and error checks and added to your library.',
        variant: activationSkippedWarning ? 'warning' : 'success',
      });
      return {
        ok: true,
        kind: 'plugin',
        id: pkg.manifest.id,
        version: pkg.manifest.version,
        ...(upgradedFrom ? { upgradedFrom } : {}),
        warnings: activationSkippedWarning
          ? [...verification.warnings, activationSkippedWarning]
          : [...verification.warnings],
        verification,
      };
    }

    const pkg = verification.packageData as ValdevraExternalThemePackage;
    const securityPolicy = this.getSecurityProPolicy();
    const existing = [...(this.state.externalThemePackages ?? [])];
    const previousPkg = existing.find((item) => item.manifest.id === pkg.manifest.id);
    const previousThemeInstance = this.themes.get(pkg.manifest.id);
    const previousCatalogEntry = this.themeCatalog.get(pkg.manifest.id);
    const previousActiveThemeId = this.state.activeThemeId;
    const upgradedFrom =
      previousPkg && previousPkg.manifest.version !== pkg.manifest.version
        ? previousPkg.manifest.version
        : undefined;
    const wasActiveTheme = this.state.activeThemeId === pkg.manifest.id;
    const shouldActivate = Boolean(options?.autoActivate || wasActiveTheme);
    let themeActivationSkippedWarning: string | null = null;

    const rollbackTheme = async (reason: string) => {
      this.state.externalThemePackages = existing;
      if (previousThemeInstance && previousCatalogEntry) {
        this.themes.set(pkg.manifest.id, previousThemeInstance);
        this.themeCatalog.set(pkg.manifest.id, previousCatalogEntry);
      } else {
        this.themes.delete(pkg.manifest.id);
        this.themeCatalog.delete(pkg.manifest.id);
        const userId = this.state.activeUserId;
        if (this.state.userThemeLibrary?.[userId]) {
          this.state.userThemeLibrary = {
            ...this.state.userThemeLibrary,
            [userId]: this.state.userThemeLibrary[userId].filter((id) => id !== pkg.manifest.id),
          };
        }
      }
      this.state.activeThemeId = previousActiveThemeId;
      await this.persist('STATE_UPDATED', `external-theme:rollback:${pkg.manifest.id}`);
      this.addLog(
        'error',
        'external-importer',
        `Rolled back external theme "${pkg.manifest.id}" after install/activation error.`,
        reason
      );
      this.notify({
        title: `Theme install rolled back for "${pkg.manifest.name}"`,
        description: reason,
        variant: 'error',
      });
      this.emit();
    };

    try {
      this.state.externalThemePackages = [
        ...existing.filter((item) => item.manifest.id !== pkg.manifest.id),
        pkg,
      ];
      const theme = buildValdevraThemeFromPackage(pkg);
      const ok = await this.registerExternalTheme(theme, {
        category: pkg.category ?? 'Custom',
        tags: pkg.tags ?? ['external', 'package'],
        autoAddToAccount: options?.autoAddToAccount ?? true,
        autoActivate: shouldActivate,
      });
      if (shouldActivate && !ok) {
        if (securityPolicy.autoRollbackOnActivationError) {
          const reason = `Theme "${pkg.manifest.id}" failed live activation and was automatically rolled back.`;
          await rollbackTheme(reason);
          return { ok: false, errors: [reason], verification };
        }
        themeActivationSkippedWarning = `Theme "${pkg.manifest.id}" was installed without activating because live switch failed (auto-rollback is disabled).`;
        this.addLog('warn', 'external-importer', themeActivationSkippedWarning);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      await rollbackTheme(reason);
      return {
        ok: false,
        errors: [`Theme installation failed and was rolled back: ${reason}`],
        verification,
      };
    }

    await this.persist('STATE_UPDATED', `external-theme:import:${pkg.manifest.id}`);
    this.notify({
      title: themeActivationSkippedWarning
        ? `Installed theme "${pkg.manifest.name}" (inactive)`
        : upgradedFrom
          ? `Upgraded theme "${pkg.manifest.name}" (v${upgradedFrom} → v${pkg.manifest.version})`
          : `Verified & installed theme "${pkg.manifest.name}"`,
      description: themeActivationSkippedWarning
        ? themeActivationSkippedWarning
        : shouldActivate
          ? 'Passed all security and error checks, persisted, and activated on frontend.'
          : 'Passed all security and error checks and added to your theme library.',
      variant: themeActivationSkippedWarning ? 'warning' : 'success',
    });
    return {
      ok: true,
      kind: 'theme',
      id: pkg.manifest.id,
      version: pkg.manifest.version,
      ...(upgradedFrom ? { upgradedFrom } : {}),
      warnings: themeActivationSkippedWarning
        ? [...verification.warnings, themeActivationSkippedWarning]
        : [...verification.warnings],
      verification,
    };
  }

  async removeExternalPackage(kind: 'plugin' | 'theme', id: string): Promise<boolean> {
    if (kind === 'plugin') {
      const current = this.state.externalPluginPackages ?? [];
      if (!current.some((p) => p.manifest.id === id)) return false;
      if (this.state.enabledPlugins.includes(id)) {
        await this.deactivatePlugin(id);
      }
      const plugin = this.plugins.get(id) ?? this.pluginCatalog.get(id)?.plugin;
      if (plugin?.onUninstall) {
        try {
          await plugin.onUninstall(this.createApiFor(plugin));
        } catch (err) {
          this.addLog(
            'warn',
            id,
            'Error during plugin.onUninstall(); continuing external package removal.',
            err instanceof Error ? err.message : String(err)
          );
        }
      }
      if (this.state.pluginVersions && id in this.state.pluginVersions) {
        const nextVersions = { ...this.state.pluginVersions };
        delete nextVersions[id];
        this.state.pluginVersions = nextVersions;
      }
      this.state.externalPluginPackages = current.filter((p) => p.manifest.id !== id);
      this.plugins.delete(id);
      this.pluginCatalog.delete(id);
      this.state.installedPlugins = this.state.installedPlugins.filter((pid) => pid !== id);
      for (const uid of Object.keys(this.state.userPluginLibrary ?? {})) {
        if (this.state.userPluginLibrary?.[uid]) {
          this.state.userPluginLibrary[uid] = this.state.userPluginLibrary[uid].filter((pid) => pid !== id);
        }
      }
      if (this.booted) {
        this.syncVwfExtensionContributions();
      }
      await this.persist('STATE_UPDATED', `external-plugin:remove:${id}`);
      this.emit();
      return true;
    }

    const current = this.state.externalThemePackages ?? [];
    if (!current.some((t) => t.manifest.id === id)) return false;
    if (this.state.activeThemeId === id) {
      await this.switchTheme('valdevra-editorial-pro');
    }
    this.state.externalThemePackages = current.filter((t) => t.manifest.id !== id);
    this.themes.delete(id);
    this.themeCatalog.delete(id);
    for (const uid of Object.keys(this.state.userThemeLibrary ?? {})) {
      if (this.state.userThemeLibrary?.[uid]) {
        this.state.userThemeLibrary[uid] = this.state.userThemeLibrary[uid].filter((tid) => tid !== id);
      }
    }
    if (this.booted) {
      this.syncVwfExtensionContributions();
    }
    await this.persist('STATE_UPDATED', `external-theme:remove:${id}`);
    this.emit();
    return true;
  }

  private async ensurePluginLoaded(pluginId: string): Promise<ValdevraPlugin | null> {
    const loaded = this.plugins.get(pluginId);
    if (loaded) return loaded;

    const catalogEntry = this.pluginCatalog.get(pluginId);
    if (catalogEntry) {
      this.registerPlugin(catalogEntry.plugin);
      return this.plugins.get(pluginId) ?? catalogEntry.plugin;
    }

    const loader = this.lazyPluginLoaders.get(pluginId);
    if (!loader) return null;
    try {
      const mod = await loader();
      const plugin = 'default' in mod ? mod.default : mod;
      this.registerPlugin(plugin);
      return plugin;
    } catch (err) {
      this.addLog(
        'error',
        'kernel',
        `Failed to lazy-load plugin "${pluginId}".`,
        err instanceof Error ? err.message : String(err)
      );
      return null;
    }
  }

  private async ensureThemeLoaded(themeId: string): Promise<ValdevraTheme | null> {
    const loaded = this.themes.get(themeId);
    if (loaded) return loaded;

    const catalogEntry = this.themeCatalog.get(themeId);
    if (catalogEntry) {
      this.registerTheme(catalogEntry.theme);
      return this.themes.get(themeId) ?? catalogEntry.theme;
    }

    const loader = this.lazyThemeLoaders.get(themeId);
    if (!loader) return null;
    try {
      const mod = await loader();
      const theme = 'default' in mod ? mod.default : mod;
      this.registerTheme(theme);
      return theme;
    } catch (err) {
      this.addLog(
        'error',
        'kernel',
        `Failed to lazy-load theme "${themeId}".`,
        err instanceof Error ? err.message : String(err)
      );
      return null;
    }
  }

  private createApiFor(
    plugin: ValdevraPlugin,
    opts?: {
      recorder?: ProbedPluginFingerprint;
      forceNamespaceCollisions?: boolean;
      forceNamespaceRoutes?: boolean;
    }
  ) {
    const recorder = opts?.recorder;
    const forceNs = Boolean(opts?.forceNamespaceCollisions);
    const forceRouteNs = Boolean(opts?.forceNamespaceRoutes);

    return createFrozenPluginAPI(plugin.manifest.id, plugin.manifest.permissions, {
      disposal: this.disposal,
      hooks: this.hooks,
      eventBus: this.eventBus,
      cache: createScopedCacheAdapter(
        this.cache,
        buildScopedCachePrefix(this.getEffectiveExtensionScope(), plugin.manifest.id)
      ),
      registerSlot: (pluginId, slotName, Component, options) => {
        const priority = options?.priority ?? 10;
        recorder?.slots.push({ slotName, priority });
        const id = `slot:${pluginId}:${slotName}:${++this.seq}`;
        this.slots.set(id, {
          id,
          slotName,
          pluginId,
          Component: Component as ComponentType<ValdevraSlotComponentProps>,
          priority,
          permission: options?.permission,
        });
        this.emit();
        return () => {
          this.slots.delete(id);
          this.emit();
        };
      },
      registerAdminMenuItem: (pluginId, item) => {
        recorder?.adminMenus.push({ id: item.id, path: item.path, label: item.label });
        const key = `${pluginId}:${item.id}`;
        this.adminMenus.set(key, { ...item, registeredBy: pluginId });
        this.emit();
        return () => {
          this.adminMenus.delete(key);
          this.emit();
        };
      },
      notify: (toast) => this.notify(toast),
      registerCommand: (pluginId, config) => {
        recorder?.commands.push({
          id: config.id,
          label: config.label,
          shortcut: config.shortcut,
        });
        let resolvedShortcut = config.shortcut;
        const normShortcut = normalizeShortcut(config.shortcut);
        if (normShortcut && !this.isCorePlugin(pluginId)) {
          for (const existing of this.commands.values()) {
            if (
              existing.registeredBy !== pluginId &&
              normalizeShortcut(existing.shortcut) === normShortcut
            ) {
              resolvedShortcut = undefined;
              const record: PluginRegistryCollision = {
                id: `col-${++this.seq}`,
                kind: 'shortcut',
                requestedKey: normShortcut,
                resolvedKey: `${config.id} (palette only)`,
                resolution: 'namespaced',
                existingOwner: existing.registeredBy ?? 'valdevra-core-pro',
                incomingPluginId: pluginId,
                timestamp: new Date().toISOString(),
              };
              this.registryCollisions = [record, ...this.registryCollisions].slice(0, 200);
              this.addLog(
                'warn',
                'plugin-mesh',
                `Kept command "${config.label}" from "${pluginId}" in Command Palette without duplicating shortcut "${normShortcut}" (owned by "${existing.registeredBy ?? 'core'}").`
              );
              break;
            }
          }
        }
        const key = `${pluginId}:${config.id}`;
        this.commands.set(key, {
          ...config,
          shortcut: resolvedShortcut,
          registeredBy: pluginId,
        });
        this.emit();
        return () => {
          this.commands.delete(key);
          this.emit();
        };
      },
      registerAdminRoute: (pluginId, config) => {
        const priority = config.priority ?? 10;
        recorder?.adminRoutes.push({ id: config.id, path: config.path, priority });
        let resolvedPath = config.path;
        const norm = normalizeRoutePath(config.path);
        const mesh = this.getMeshSettings();
        const shouldRemap =
          forceRouteNs ||
          mesh.autoNamespaceCollidingRoutes ||
          mesh.conflictResolutionMode === 'coexist-all';

        if (!this.isCorePlugin(pluginId) && this.activeProjectContextId) {
          const projectRoutePrefix = `/admin/projects/${this.activeProjectContextId}/`;
          if (!norm.startsWith(projectRoutePrefix)) {
            resolvedPath = `/admin/projects/${this.activeProjectContextId}/ext/${pluginId}/${config.id}`;
            this.addLog(
              'info',
              'project-isolation',
              `Scoped project plugin route "${config.path}" from "${pluginId}" → "${resolvedPath}".`
            );
          }
        } else if (!this.isCorePlugin(pluginId) && shouldRemap) {
          const hitsCore = isProtectedCoreAdminRoute(norm);
          const conflict = Array.from(this.adminRoutes.values()).find(
            (r) => r.registeredBy !== pluginId && normalizeRoutePath(r.path) === norm
          );
          if (hitsCore || conflict) {
            resolvedPath = `/admin/ext/${pluginId}/${config.id}`;
            const record: PluginRegistryCollision = {
              id: `col-${++this.seq}`,
              kind: 'route',
              requestedKey: config.path,
              resolvedKey: resolvedPath,
              resolution: 'namespaced',
              existingOwner: hitsCore
                ? 'valdevra-core-pro'
                : (conflict?.registeredBy ?? 'valdevra-core-pro'),
              incomingPluginId: pluginId,
              timestamp: new Date().toISOString(),
            };
            this.registryCollisions = [record, ...this.registryCollisions].slice(0, 200);
            this.addLog(
              'warn',
              'plugin-mesh',
              `Auto-namespaced admin route "${config.path}" from "${pluginId}" → "${resolvedPath}".`
            );
          }
        }
        const key = `${pluginId}:${config.id}`;
        this.adminRoutes.set(key, {
          ...config,
          path: resolvedPath,
          priority,
          registeredBy: pluginId,
        });
        if (resolvedPath !== config.path) {
          this.adminRouteRemaps.set(key, { pluginId, rawNorm: norm, resolvedPath });
        } else {
          this.adminRouteRemaps.delete(key);
        }
        this.emit();
        return () => {
          this.adminRoutes.delete(key);
          this.adminRouteRemaps.delete(key);
          this.emit();
        };
      },
      registerPublicRoute: (pluginId, config) => {
        const priority = config.priority ?? 10;
        recorder?.publicRoutes.push({ id: config.id, path: config.path, priority });
        let resolvedPath = config.path;
        const norm = normalizeRoutePath(config.path);
        const mesh = this.getMeshSettings();
        const shouldRemap =
          forceRouteNs ||
          mesh.autoNamespaceCollidingRoutes ||
          mesh.conflictResolutionMode === 'coexist-all';

        if (!this.isCorePlugin(pluginId) && shouldRemap) {
          const conflict = Array.from(this.publicRoutes.values()).find(
            (r) => r.registeredBy !== pluginId && normalizeRoutePath(r.path) === norm
          );
          if (conflict) {
            resolvedPath = `/ext/${pluginId}${norm === '/' ? '' : norm}`;
            const record: PluginRegistryCollision = {
              id: `col-${++this.seq}`,
              kind: 'route',
              requestedKey: config.path,
              resolvedKey: resolvedPath,
              resolution: 'namespaced',
              existingOwner: conflict.registeredBy ?? 'valdevra-core-pro',
              incomingPluginId: pluginId,
              timestamp: new Date().toISOString(),
            };
            this.registryCollisions = [record, ...this.registryCollisions].slice(0, 200);
            this.addLog(
              'warn',
              'plugin-mesh',
              `Auto-namespaced public route "${config.path}" from "${pluginId}" → "${resolvedPath}".`
            );
          }
        }
        const key = `${pluginId}:${config.id}`;
        this.publicRoutes.set(key, {
          ...config,
          path: resolvedPath,
          priority,
          registeredBy: pluginId,
        });
        this.emit();
        return () => {
          this.publicRoutes.delete(key);
          this.emit();
        };
      },
      registerContentType: (pluginId, schema) => {
        recorder?.contentTypes.push(schema.id);
        const existing = this.contentTypes.get(schema.id);
        const res = this.resolveCollisionSafeKey(
          'contentType',
          pluginId,
          schema.id,
          existing?.registeredBy,
          PROTECTED_CORE_CONTENT_TYPES,
          forceNs
        );
        if (!res.allowed) return () => {};
        const full: ValdevraContentTypeSchema = {
          ...schema,
          id: res.resolvedKey,
          registeredBy: pluginId,
        };
        this.contentTypes.set(res.resolvedKey, full);
        this.emit();
        return () => {
          const cur = this.contentTypes.get(res.resolvedKey);
          if (cur?.registeredBy === pluginId) {
            this.contentTypes.delete(res.resolvedKey);
            this.emit();
          }
        };
      },
      listContentTypes: () => Array.from(this.contentTypes.values()),
      queryContent: async (typeId, filter) => this.queryEntries(typeId, filter),
      getContentById: async (entryId) => this.getEntryById(entryId),
      getContentBySlug: async (typeId, slug) => {
        const normalized = slug.trim().toLowerCase();
        return (
          this.state.entries.find(
            (e) => e.typeId === typeId && e.slug.trim().toLowerCase() === normalized
          ) ?? null
        );
      },
      saveContent: async (entry) => this.saveEntry(entry),
      listContentRevisions: async (entryId) => {
        const entry = await this.getEntryById(entryId);
        return structuredClone(entry?.revisions ?? []);
      },
      restoreContentRevision: async (entryId, revisionId) =>
        this.rollbackEntryRevision(entryId, revisionId),
      deleteContent: async (entryId) => this.deleteEntry(entryId),
      registerBlock: (pluginId, blockDef) => {
        recorder?.blocks.push(blockDef.type);
        const existing = this.blocks.get(blockDef.type);
        const res = this.resolveCollisionSafeKey(
          'block',
          pluginId,
          blockDef.type,
          existing?.registeredBy,
          PROTECTED_CORE_BLOCKS,
          forceNs
        );
        if (!res.allowed) return () => {};
        this.blocks.set(res.resolvedKey, {
          ...blockDef,
          type: res.resolvedKey,
          registeredBy: pluginId,
        });
        this.emit();
        return () => {
          const cur = this.blocks.get(res.resolvedKey);
          if (cur?.registeredBy === pluginId) {
            this.blocks.delete(res.resolvedKey);
            this.emit();
          }
        };
      },
      registerFieldType: (pluginId, fieldDef) => {
        recorder?.fieldTypes.push(fieldDef.type);
        const existing = this.fieldTypes.get(fieldDef.type);
        const res = this.resolveCollisionSafeKey(
          'field',
          pluginId,
          fieldDef.type,
          existing?.registeredBy,
          undefined,
          forceNs
        );
        if (!res.allowed) return () => {};
        this.fieldTypes.set(res.resolvedKey, {
          ...fieldDef,
          type: res.resolvedKey,
          registeredBy: pluginId,
        });
        this.emit();
        return () => {
          const cur = this.fieldTypes.get(res.resolvedKey);
          if (cur?.registeredBy === pluginId) {
            this.fieldTypes.delete(res.resolvedKey);
            this.emit();
          }
        };
      },
      registerSettingsSchema: (pluginId, config) => {
        recorder?.settingsSchemas.push(config.id);
        const existing = this.settingsSchemas.get(config.id);
        const res = this.resolveCollisionSafeKey(
          'settings',
          pluginId,
          config.id,
          existing?.registeredBy,
          PROTECTED_CORE_SETTINGS_IDS,
          forceNs
        );
        if (!res.allowed) return () => {};
        const full: ValdevraSettingsConfig = {
          ...(config as ValdevraSettingsConfig),
          id: res.resolvedKey,
          registeredBy: pluginId,
        };
        this.settingsSchemas.set(res.resolvedKey, full);
        this.state.pluginSettings[res.resolvedKey] = {
          ...(config.defaults as Record<string, unknown>),
          ...(this.state.pluginSettings[res.resolvedKey] ?? {}),
        };
        this.emit();
        return () => {
          const cur = this.settingsSchemas.get(res.resolvedKey);
          if (cur?.registeredBy === pluginId) {
            this.settingsSchemas.delete(res.resolvedKey);
            this.emit();
          }
        };
      },
      getSettings: async <T = Record<string, unknown>>(schemaId: string) => {
        return (this.state.pluginSettings[schemaId] ?? {}) as T;
      },
      updateSettings: async (schemaId, patch) => {
        await this.updatePluginSettings(schemaId, patch);
      },
      getSiteSettings: () => structuredClone(this.state.siteSettings),
      getThemeConfig: () => {
        const activeTheme = this.getActiveTheme();
        const themeId = activeTheme?.manifest.id ?? this.state.activeThemeId;
        return {
          themeId,
          name: activeTheme?.manifest.name ?? themeId,
          values: structuredClone(
            this.state.themeCustomizers[themeId] ??
              ((activeTheme?.customizerDefaults as Record<string, unknown> | undefined) ?? {})
          ),
        };
      },
      getAllowedExternalApis: () => this.getAllowedExternalApis(),
      getActiveThemeId: () => this.state.activeThemeId,
      isPluginActive: (targetId) => this.state.enabledPlugins.includes(targetId),
      listActivePluginIds: () => [...this.state.enabledPlugins],
      getDefaultLocale: () => this.state.siteSettings.defaultLocale,
      registerService: (pluginId, key, impl) => {
        recorder?.services.push(key);
        const existing = this.services.get(key);
        const res = this.resolveCollisionSafeKey(
          'service',
          pluginId,
          key,
          existing?.pluginId,
          undefined,
          forceNs
        );
        if (!res.allowed) return () => {};
        this.services.set(res.resolvedKey, { pluginId, impl });
        return () => {
          const current = this.services.get(res.resolvedKey);
          if (current?.pluginId === pluginId) {
            this.services.delete(res.resolvedKey);
          }
        };
      },
      getService: <T = unknown>(key: string) => this.services.get(key)?.impl as T | undefined,
      hasService: (key: string) => this.services.has(key),
      listServiceKeys: () => Array.from(this.services.keys()),
      getPluginStorageSchemaVersion: (pluginId) => {
        return this.state.pluginStorage[pluginId]?.schemaVersion ?? 1;
      },
      getPluginStorageUsageBytes: (pluginId) => {
        const bucket = this.state.pluginStorage[pluginId];
        if (!bucket) return 0;
        return new TextEncoder().encode(JSON.stringify(bucket)).length;
      },
      getPluginStorageMaxBytes: () => this.getPluginStorageMaxBytes(),
      readPluginStorage: async <T = unknown>(pluginId: string, key: string) => {
        const bucket = this.state.pluginStorage[pluginId];
        if (!bucket || !(key in bucket.data)) return null;
        return bucket.data[key] as T;
      },
      readAllPluginStorage: async (pluginId: string) => {
        const bucket = this.state.pluginStorage[pluginId];
        return structuredClone(bucket?.data ?? {});
      },
      writePluginStorage: async <T = unknown>(
        pluginId: string,
        key: string,
        value: T,
        schemaVersion = 1
      ) => {
        const existing = this.state.pluginStorage[pluginId] ?? { schemaVersion, data: {} };
        const nextBucket = {
          schemaVersion,
          data: { ...existing.data, [key]: value },
        };
        const byteSize = new TextEncoder().encode(JSON.stringify(nextBucket)).length;
        const maxBytes = this.getPluginStorageMaxBytes();
        if (byteSize > maxBytes) {
          throw new ValdevraError(
            `Plugin "${pluginId}" storage bucket (${byteSize} bytes) exceeded the ${maxBytes} byte isolated quota.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pluginId
          );
        }
        this.state.pluginStorage = {
          ...this.state.pluginStorage,
          [pluginId]: nextBucket,
        };
        await this.persist('STATE_UPDATED', `storage:${pluginId}`);
      },
      removePluginStorage: async (pluginId, key) => {
        const existing = this.state.pluginStorage[pluginId];
        if (!existing) return;
        const nextData = { ...existing.data };
        delete nextData[key];
        this.state.pluginStorage = {
          ...this.state.pluginStorage,
          [pluginId]: { ...existing, data: nextData },
        };
        await this.persist('STATE_UPDATED', `storage:${pluginId}`);
      },
      listPluginStorageKeys: async (pluginId) => {
        return Object.keys(this.state.pluginStorage[pluginId]?.data ?? {});
      },
      clearPluginStorage: async (pluginId) => {
        const nextStorage = { ...this.state.pluginStorage };
        delete nextStorage[pluginId];
        this.state.pluginStorage = nextStorage;
        await this.persist('STATE_UPDATED', `storage:clear:${pluginId}`);
      },
      migratePluginStorage: async <T extends Record<string, unknown> = Record<string, unknown>>(
        pluginId: string,
        targetVersion: number,
        migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
      ) => {
        const existing = this.state.pluginStorage[pluginId] ?? { schemaVersion: 1, data: {} };
        if (existing.schemaVersion >= targetVersion) {
          return structuredClone(existing.data) as T;
        }
        const migrated = await migrator(structuredClone(existing.data), existing.schemaVersion);
        const nextBucket = {
          schemaVersion: targetVersion,
          data: structuredClone(migrated),
        };
        const byteSize = new TextEncoder().encode(JSON.stringify(nextBucket)).length;
        const maxBytes = this.getPluginStorageMaxBytes();
        if (byteSize > maxBytes) {
          throw new ValdevraError(
            `Plugin "${pluginId}" migrated storage bucket exceeded the ${maxBytes} byte quota.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pluginId
          );
        }
        this.state.pluginStorage = {
          ...this.state.pluginStorage,
          [pluginId]: nextBucket,
        };
        await this.persist('STATE_UPDATED', `storage:migrate:${pluginId}:v${targetVersion}`);
        return migrated;
      },
      registerPermission: (pluginId, key, description) => {
        recorder?.permissions.push(key);
        const existing = this.customPermissions.get(key);
        const res = this.resolveCollisionSafeKey(
          'permission',
          pluginId,
          key,
          existing?.registeredBy,
          undefined,
          forceNs
        );
        if (!res.allowed) return () => {};
        this.customPermissions.set(res.resolvedKey, {
          key: res.resolvedKey,
          description,
          registeredBy: pluginId,
        });
        this.emit();
        return () => {
          const cur = this.customPermissions.get(res.resolvedKey);
          if (cur?.registeredBy === pluginId) {
            this.customPermissions.delete(res.resolvedKey);
            this.emit();
          }
        };
      },
      can: (permission) => this.can(permission),
      getCurrentUser: () => this.getCurrentUser(),
      getCurrentRole: () => {
        const user = this.getCurrentUser();
        if (!user) return null;
        return this.state.roles.find((r) => r.id === user.roleId) ?? null;
      },
      getRoles: () => structuredClone(this.state.roles),
      listUsers: () => structuredClone(this.state.users),
      listMedia: async () => [...this.state.media],
      addMedia: async (item) => this.addMediaItem(item),
      removeMedia: async (mediaId) => this.deleteMediaItem(mediaId),
      listMenus: async () => [...this.state.menus],
      saveMenu: async (menu) => this.saveMenu(menu),
      libs: this.npmRegistry.createPluginApi({
        pluginId: plugin.manifest.id,
        declaredNpmDependencies: plugin.manifest.npmDependencies,
        getPolicy: () => this.getNpmBridgePolicy(),
        dryRun: false,
      }),
      log: (level, source, message, details) => this.addLog(level, source, message, details),
    });
  }

  async boot(options?: { safeMode?: boolean }): Promise<void> {
    this.safeMode = Boolean(options?.safeMode);
    const bootTrace = this.tracer.startTrace('kernel.boot');

    await this.runInEmitBatch(async () => {
      if (this.signalsDisposed) {
        this._valdevraSignals = createCmsValdevraSignals();
        this.signalsDisposed = false;
      }
      const priorPhase = this.vwfApp.getPhase();
      if (priorPhase !== 'idle' && priorPhase !== 'stopped') {
        await this.vwfApp.stop();
      }
      this.vwfApp = this.buildVwfApp();

      // Clear active runtime registrations before boot
      this.disposal.clear();
      this.hooks.clear();
      this.queryClient.invalidate();
      await this.cache.clear?.();
      this.registryCollisions = [];
      this.pluginFingerprints.clear();
      this.coreModuleFingerprints.clear();
      this.npmRegistry.clearAllConsumption();
      this.pendingActivationNotice = null;

      const vwfSpan = bootTrace.startSpan('vwf.start');
      try {
        await this.vwfApp.start();
        vwfSpan.end('ok');
      } catch (err) {
        vwfSpan.end('error', err instanceof Error ? err.message : String(err));
        bootTrace.end('error', err instanceof Error ? err.message : String(err));
        throw err;
      }

      const storageSpan = bootTrace.startSpan('cms.storage.seed');
      let loaded: ValdevraPersistedState;
      try {
        loaded = await seedInitialData(this.adapter);
        storageSpan.end('ok');
      } catch (err) {
        storageSpan.end('error', err instanceof Error ? err.message : String(err));
        this.addLog(
          'warn',
          'self-heal',
          'Storage adapter failed during boot; recovered cleanly with fresh seed state.',
          err instanceof Error ? err.message : String(err)
        );
        loaded = createSeedState();
      }
      this.state = loaded;

      // Apply persisted Core Pro hook recursion depth cap
      this.hooks.setMaxDepth(this.getMeshSettings().hookRecursionMaxDepth);

      // Re-hydrate persisted external .valdevra.json extension packages before theme/plugin boot
      await this.hydratePersistedExternalPackages();

      // Self-Healing Theme Check
      if (this.safeMode) {
        this.state.activeThemeId = 'valdevra-core-theme';
        this.addLog(
          'warn',
          'kernel',
          'Safe Mode active (?safeMode=true). Non-core plugins paused; using valdevra-core-theme.'
        );
      } else {
        const theme = await this.ensureThemeLoaded(this.state.activeThemeId);
        if (!theme) {
          this.addLog(
            'warn',
            'self-heal',
            `Corrupted or missing theme "${this.state.activeThemeId}". Automatically fell back to "valdevra-core-theme".`
          );
          this.state.activeThemeId = 'valdevra-core-theme';
        }
      }

      // Self-Healing Plugin Check & Lazy Preload
      const candidatePlugins = [...this.state.enabledPlugins];
      const validEnabled: string[] = [];
      for (const id of candidatePlugins) {
        const plugin = await this.ensurePluginLoaded(id);
        if (!plugin) {
          this.addLog(
            'warn',
            'self-heal',
            `Pruned missing or corrupted plugin reference "${id}" from enabledPlugins during boot.`
          );
          continue;
        }
        if (this.safeMode && !plugin.manifest.isCoreModule) {
          continue;
        }
        if (this.pluginTelemetry.get(id)?.quarantined && !plugin.manifest.isCoreModule) {
          continue;
        }
        if (!validEnabled.includes(id)) {
          validEnabled.push(id);
        }
      }

      // Ensure all core modules are always enabled
      for (const [id, plugin] of this.plugins.entries()) {
        if (plugin.manifest.isCoreModule && !validEnabled.includes(id)) {
          validEnabled.unshift(id);
        }
      }

      if (!this.safeMode) {
        this.state.enabledPlugins = validEnabled;
      }

      // Topological Dependency Resolution
      const resolution = resolvePluginOrder(this.plugins, validEnabled);
      for (const errMsg of resolution.errors) {
        this.addLog('error', 'dependency-resolver', errMsg);
      }

      const pluginsSpan = bootTrace.startSpan('cms.plugins.activate', {
        count: resolution.orderedIds.length,
      });
      for (const pluginId of resolution.orderedIds) {
        await this.runActivateTransactional(pluginId, false);
      }
      pluginsSpan.end('ok');

      // Hydrate active Core SDK Pro plugins from Core Catalog
      const candidateCorePlugins = Array.isArray(this.state.enabledCorePlugins)
        ? [...this.state.enabledCorePlugins]
        : [];
      const validCoreEnabled: string[] = [];
      for (const cid of candidateCorePlugins) {
        const entry = this.corePluginCatalog.get(cid);
        if (!entry) {
          this.addLog(
            'warn',
            'self-heal',
            `Pruned missing Core SDK plugin "${cid}" from enabledCorePlugins during boot.`
          );
          continue;
        }
        if (this.safeMode) continue;
        validCoreEnabled.push(cid);
      }
      if (!this.safeMode) {
        this.state.enabledCorePlugins = [];
        for (const cid of validCoreEnabled) {
          const check = await this.analyzeCoreModuleActivation(cid, { resolution: 'default' });
          if (!check.allowed) {
            this.addLog(
              'warn',
              'self-heal',
              `Pruned conflicting Core SDK module "${cid}" during boot (${check.blockingIssues[0]?.title ?? check.summary}).`
            );
            continue;
          }
          await this.runActivateCorePluginInternal(cid, false);
        }
        const activeCoreSet = new Set(this.state.enabledCorePlugins ?? []);
        this.state.coreLinkedModules = Array.from(
          new Set((this.state.coreLinkedModules ?? []).filter((cid) => activeCoreSet.has(cid)))
        );
      }

      // Merge persisted custom content types if any
      for (const ct of this.state.contentTypes) {
        if (!this.contentTypes.has(ct.id)) {
          this.contentTypes.set(ct.id, ct);
        }
      }

      // Validate active user exists
      if (!this.state.users.some((u) => u.id === this.state.activeUserId)) {
        const fallbackUser = this.state.users[0];
        if (fallbackUser) {
          this.state.activeUserId = fallbackUser.id;
        }
      }

      // Auto-publish any scheduled entries whose scheduledAt has arrived
      await this.promoteDueScheduledEntries(new Date(), false);

      // Idempotent Studio Multi-Project & Protected Default Root Project initialization
      this.ensureProjectsInitialized();

      // When booting without an explicit project context (e.g., Studio or hard reload),
      // restore working state from the Root Project bucket only when the persisted top-level
      // working state belonged to a non-root project (or legacy state matching one).
      // Studio-level mutations (where workingContextProjectId is null/undefined and doesn't
      // match a non-root project) are preserved cleanly.
      if (!this.safeMode && !this.activeProjectContextId) {
        const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
        const rootBucket = this.state.projectData?.[rootId];
        if (rootBucket) {
          const savedWorkingCtx = this.state.workingContextProjectId;
          const legacyNonRootMatch =
            savedWorkingCtx === undefined &&
            rootBucket.activeThemeId !== this.state.activeThemeId &&
            (this.state.projects ?? []).some(
              (p) =>
                p.id !== rootId &&
                this.state.projectData?.[p.id]?.activeThemeId === this.state.activeThemeId
            );
          if ((savedWorkingCtx && savedWorkingCtx !== rootId) || legacyNonRootMatch) {
            this.applyWorkingProjectState(rootBucket);
            await this.ensureThemeLoaded(rootBucket.activeThemeId);
          }
          this.state.workingContextProjectId = null;
        }
      }

      await this.adapter.saveState(this.state);
      this.booted = true;
      this.syncVwfExtensionContributions();
      this.latestVwfHealth = await this.vwfApp.checkHealth();
      // Confirm DI resolution of root kernel token
      void this.vwfApp.resolve(CMS_KERNEL_TOKEN);

      const traceRecord = bootTrace.end('ok');
      this.metrics.observeLatency('kernel.boot', traceRecord.totalDurationMs);
      this.metrics.increment('kernel.boots');

      await this.hooks.doAction('kernel:booted', {
        apiVersion: API_VERSION,
        activeThemeId: this.state.activeThemeId,
        enabledPlugins: resolution.orderedIds,
        safeMode: this.safeMode,
        valdevraFrameworkPhase: this.vwfApp.getPhase(),
      });
      this.addLog(
        'info',
        'kernel',
        `ValdevraCMS Pro booted on Valdevra.js Core (${resolution.orderedIds.length} active plugins, theme "${this.state.activeThemeId}").`
      );
      this.emit();
    });
  }

  async promoteDueScheduledEntries(now = new Date(), persistChange = true): Promise<number> {
    const nowMs = now.getTime();
    const dueEntries = this.state.entries.filter(
      (e) =>
        e.status === 'scheduled' &&
        typeof e.scheduledAt === 'string' &&
        !Number.isNaN(new Date(e.scheduledAt).getTime()) &&
        new Date(e.scheduledAt).getTime() <= nowMs
    );

    if (dueEntries.length === 0) return 0;

    for (const entry of dueEntries) {
      await this.saveEntry(
        {
          ...entry,
          status: 'published',
          publishedAt: entry.scheduledAt ?? now.toISOString(),
        },
        'Auto-published on scheduled timestamp'
      );
      this.addLog(
        'info',
        'scheduler',
        `Scheduled entry "${entry.title}" (${entry.slug}) automatically published.`
      );
    }

    await this.hooks.doAction('scheduler:sweepCompleted', {
      promotedCount: dueEntries.length,
      checkedAt: now.toISOString(),
    });

    if (persistChange) {
      await this.persist('CONTENT_SAVED', 'scheduled-promotion');
    }
    return dueEntries.length;
  }

  private buildLiveOverlapSnapshot(excludePluginId?: string): LiveRegistryOverlapSnapshot {
    const activeTheme = this.getActiveTheme();
    const declaredThemeSlots = new Set<string>(
      activeTheme?.manifest.supports?.widgetAreas ?? []
    );
    const activePlugins: { plugin: ValdevraPlugin; fingerprint: ProbedPluginFingerprint }[] = [];
    for (const id of this.state.enabledPlugins) {
      if (id === excludePluginId) continue;
      const p = this.plugins.get(id);
      if (!p) continue;
      activePlugins.push({
        plugin: p,
        fingerprint: this.pluginFingerprints.get(id) ?? createEmptyFingerprint(),
      });
    }

    const blocks = new Map<string, string | undefined>();
    for (const [k, v] of this.blocks.entries()) {
      if (v.registeredBy !== excludePluginId) blocks.set(k, v.registeredBy);
    }
    const fieldTypes = new Map<string, string | undefined>();
    for (const [k, v] of this.fieldTypes.entries()) {
      if (v.registeredBy !== excludePluginId) fieldTypes.set(k, v.registeredBy);
    }
    const contentTypes = new Map<string, string | undefined>();
    for (const [k, v] of this.contentTypes.entries()) {
      if (v.registeredBy !== excludePluginId) contentTypes.set(k, v.registeredBy);
    }
    const settingsSchemas = new Map<string, string | undefined>();
    for (const [k, v] of this.settingsSchemas.entries()) {
      if (v.registeredBy !== excludePluginId) settingsSchemas.set(k, v.registeredBy);
    }
    const services = new Map<string, string>();
    for (const [k, v] of this.services.entries()) {
      if (v.pluginId !== excludePluginId) services.set(k, v.pluginId);
    }
    const permissions = new Map<string, string | undefined>();
    for (const [k, v] of this.customPermissions.entries()) {
      if (v.registeredBy !== excludePluginId) permissions.set(k, v.registeredBy);
    }
    const commandShortcuts = new Map<string, { pluginId: string; label: string }>();
    for (const cmd of this.commands.values()) {
      if (cmd.registeredBy === excludePluginId) continue;
      const norm = normalizeShortcut(cmd.shortcut);
      if (norm && !commandShortcuts.has(norm)) {
        commandShortcuts.set(norm, {
          pluginId: cmd.registeredBy ?? 'valdevra-core-pro',
          label: cmd.label,
        });
      }
    }

    return {
      activePlugins,
      activeThemeId: activeTheme?.manifest.id ?? this.state.activeThemeId,
      activeThemeName: activeTheme?.manifest.name ?? this.state.activeThemeId,
      declaredThemeSlots,
      blocks,
      fieldTypes,
      contentTypes,
      settingsSchemas,
      services,
      permissions,
      adminRoutes: Array.from(this.adminRoutes.values())
        .filter((r) => r.registeredBy !== excludePluginId)
        .map((r) => ({
          id: r.id,
          path: r.path,
          priority: r.priority ?? 10,
          registeredBy: r.registeredBy ?? 'valdevra-core-pro',
        })),
      publicRoutes: Array.from(this.publicRoutes.values())
        .filter((r) => r.registeredBy !== excludePluginId)
        .map((r) => ({
          id: r.id,
          path: r.path,
          priority: r.priority ?? 10,
          registeredBy: r.registeredBy ?? 'valdevra-core-pro',
        })),
      commandShortcuts,
      protectedBlocks: PROTECTED_CORE_BLOCKS,
      protectedContentTypes: PROTECTED_CORE_CONTENT_TYPES,
      protectedSettingsIds: PROTECTED_CORE_SETTINGS_IDS,
      isCorePlugin: (id) => this.isCorePlugin(id),
    };
  }

  private capturePluginHooks(pluginId: string, target: ProbedPluginFingerprint): void {
    const detailed = this.hooks.getDetailedChannelSummary();
    target.actionHooks = detailed.actions
      .filter((ch) => ch.handlers.some((h) => h.pluginId === pluginId))
      .map((ch) => ch.name);
    target.filterHooks = detailed.filters
      .filter((ch) => ch.handlers.some((h) => h.pluginId === pluginId))
      .map((ch) => ch.name);
  }

  private async probePluginInShadowSandbox(
    plugin: ValdevraPlugin,
    shadowServices: Map<string, unknown>
  ): Promise<{ fingerprint: ProbedPluginFingerprint; errorIssue: PluginActivationIssue | null }> {
    const fingerprint = createEmptyFingerprint();
    const shadowDisposal = new DisposalRegistry();
    const shadowHooks = new IsolatedHookEngine({ maxDepth: 8 });
    const shadowEventBus = createIsolatedEventBus({
      onError: () => {},
    });
    const noopDispose = () => {};

    const probeApi = createFrozenPluginAPI(plugin.manifest.id, plugin.manifest.permissions, {
      disposal: shadowDisposal,
      hooks: shadowHooks,
      eventBus: {
        ...shadowEventBus,
        emit: async () => {},
      },
      registerSlot: (_pid, slotName, _comp, options) => {
        fingerprint.slots.push({ slotName, priority: options?.priority ?? 10 });
        return noopDispose;
      },
      registerAdminMenuItem: (_pid, item) => {
        fingerprint.adminMenus.push({ id: item.id, path: item.path, label: item.label });
        return noopDispose;
      },
      notify: () => {},
      registerCommand: (_pid, cfg) => {
        fingerprint.commands.push({ id: cfg.id, label: cfg.label, shortcut: cfg.shortcut });
        return noopDispose;
      },
      registerAdminRoute: (_pid, cfg) => {
        fingerprint.adminRoutes.push({ id: cfg.id, path: cfg.path, priority: cfg.priority ?? 10 });
        return noopDispose;
      },
      registerPublicRoute: (_pid, cfg) => {
        fingerprint.publicRoutes.push({ id: cfg.id, path: cfg.path, priority: cfg.priority ?? 10 });
        return noopDispose;
      },
      registerContentType: (_pid, schema) => {
        fingerprint.contentTypes.push(schema.id);
        return noopDispose;
      },
      listContentTypes: () => Array.from(this.contentTypes.values()),
      queryContent: async (typeId, filter) => this.queryEntries(typeId, filter),
      getContentById: async (entryId) => this.getEntryById(entryId),
      getContentBySlug: async (typeId, slug) => {
        const normalized = slug.trim().toLowerCase();
        return (
          this.state.entries.find(
            (e) => e.typeId === typeId && e.slug.trim().toLowerCase() === normalized
          ) ?? null
        );
      },
      saveContent: async (entry) => ({
        id: entry.id ?? 'dry-run-entry',
        typeId: entry.typeId,
        title: entry.title,
        slug: entry.slug,
        status: entry.status ?? 'draft',
        blocks: entry.blocks ?? [],
        fields: entry.fields ?? {},
        i18n: entry.i18n ?? {},
        authorId: this.state.activeUserId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        revisions: [],
      }),
      listContentRevisions: async () => [],
      restoreContentRevision: async () => null,
      deleteContent: async () => {},
      registerBlock: (_pid, blockDef) => {
        fingerprint.blocks.push(blockDef.type);
        return noopDispose;
      },
      registerFieldType: (_pid, fieldDef) => {
        fingerprint.fieldTypes.push(fieldDef.type);
        return noopDispose;
      },
      registerSettingsSchema: (_pid, cfg) => {
        fingerprint.settingsSchemas.push(cfg.id);
        return noopDispose;
      },
      getSettings: async <T = Record<string, unknown>>(schemaId: string) =>
        structuredClone(this.state.pluginSettings[schemaId] ?? {}) as T,
      updateSettings: async () => {},
      getSiteSettings: () => structuredClone(this.state.siteSettings),
      getThemeConfig: () => {
        const activeTheme = this.getActiveTheme();
        const themeId = activeTheme?.manifest.id ?? this.state.activeThemeId;
        return {
          themeId,
          name: activeTheme?.manifest.name ?? themeId,
          values: structuredClone(
            this.state.themeCustomizers[themeId] ??
              ((activeTheme?.customizerDefaults as Record<string, unknown> | undefined) ?? {})
          ),
        };
      },
      getAllowedExternalApis: () => this.getAllowedExternalApis(),
      getActiveThemeId: () => this.state.activeThemeId,
      isPluginActive: (targetId) => this.state.enabledPlugins.includes(targetId),
      listActivePluginIds: () => [...this.state.enabledPlugins],
      getDefaultLocale: () => this.state.siteSettings.defaultLocale,
      registerService: (_pid, key, impl) => {
        fingerprint.services.push(key);
        shadowServices.set(key, impl);
        return noopDispose;
      },
      getService: <T = unknown>(key: string) =>
        (shadowServices.has(key) ? shadowServices.get(key) : this.services.get(key)?.impl) as
          | T
          | undefined,
      hasService: (key: string) => shadowServices.has(key) || this.services.has(key),
      listServiceKeys: () =>
        Array.from(new Set([...this.services.keys(), ...shadowServices.keys()])),
      getPluginStorageSchemaVersion: (pid) =>
        this.state.pluginStorage[pid]?.schemaVersion ?? 1,
      getPluginStorageUsageBytes: (pid) => {
        const bucket = this.state.pluginStorage[pid];
        if (!bucket) return 0;
        return new TextEncoder().encode(JSON.stringify(bucket)).length;
      },
      readPluginStorage: async <T = unknown>(pid: string, key: string) => {
        const bucket = this.state.pluginStorage[pid];
        if (!bucket || !(key in bucket.data)) return null;
        return structuredClone(bucket.data[key]) as T;
      },
      readAllPluginStorage: async (pid: string) =>
        structuredClone(this.state.pluginStorage[pid]?.data ?? {}),
      writePluginStorage: async () => {},
      removePluginStorage: async () => {},
      listPluginStorageKeys: async (pid: string) =>
        Object.keys(this.state.pluginStorage[pid]?.data ?? {}),
      clearPluginStorage: async () => {},
      migratePluginStorage: async <T extends Record<string, unknown>>(pid: string) =>
        structuredClone(this.state.pluginStorage[pid]?.data ?? {}) as T,
      registerPermission: (_pid, key) => {
        fingerprint.permissions.push(key);
        return noopDispose;
      },
      can: (permission) => this.can(permission),
      getCurrentUser: () => this.getCurrentUser(),
      getCurrentRole: () => {
        const user = this.getCurrentUser();
        if (!user) return null;
        return this.state.roles.find((r) => r.id === user.roleId) ?? null;
      },
      getRoles: () => structuredClone(this.state.roles),
      listUsers: () => structuredClone(this.state.users),
      listMedia: async () => [...this.state.media],
      addMedia: async (item) => ({
        ...item,
        id: 'dry-run-media',
        createdAt: new Date().toISOString(),
      }),
      removeMedia: async () => {},
      listMenus: async () => [...this.state.menus],
      saveMenu: async () => {},
      libs: this.npmRegistry.createPluginApi({
        pluginId: plugin.manifest.id,
        declaredNpmDependencies: plugin.manifest.npmDependencies,
        getPolicy: () => this.getNpmBridgePolicy(),
        dryRun: true,
      }),
      log: () => {},
    });

    try {
      const probePromise = Promise.resolve(plugin.onActivate(probeApi));
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        probePromise,
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(
            () =>
              reject(
                new Error(
                  `Plugin "${plugin.manifest.id}" timed out during dry-run verification after ${ACTIVATION_TIMEOUT_MS}ms.`
                )
              ),
            ACTIVATION_TIMEOUT_MS
          );
        }),
      ]);
      if (timeoutHandle) clearTimeout(timeoutHandle);
      const summary = shadowHooks.getDetailedChannelSummary();
      fingerprint.actionHooks = summary.actions.map((a) => a.name);
      fingerprint.filterHooks = summary.filters.map((f) => f.name);
      return { fingerprint, errorIssue: null };
    } catch (err) {
      return {
        fingerprint,
        errorIssue: classifyActivationError(plugin.manifest.id, plugin.manifest.name, err),
      };
    } finally {
      shadowDisposal.clear();
      shadowHooks.clear();
    }
  }

  private buildStaticPreCheckIssues(
    plugin: ValdevraPlugin,
    discoveredIds: string[],
    resolution: ActivationResolutionChoice
  ): { issues: PluginActivationIssue[]; orderedIds: string[]; autoDeps: string[] } {
    const pluginId = plugin.manifest.id;
    const pluginName = plugin.manifest.name;
    const mesh = this.getMeshSettings();
    const issues: PluginActivationIssue[] = [];
    const isCore = this.isCorePlugin(pluginId);

    if (
      !isCore &&
      resolution !== 'restore-quarantine' &&
      this.pluginTelemetry.get(pluginId)?.quarantined
    ) {
      const tel = this.pluginTelemetry.get(pluginId);
      issues.push({
        id: `quarantined:${pluginId}`,
        severity: 'block',
        kind: 'quarantined',
        title: 'Plugin Quarantined by Circuit-Breaker',
        reason: `"${pluginName}" was automatically isolated after ${tel?.errorCount ?? 0} runtime error(s) to protect CMS stability.`,
        recommendation:
          'Click Restore & Activate below to clear its fault counters and try again, or inspect the error detail first.',
        detail: tel?.quarantineReason ?? tel?.lastError ?? undefined,
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }

    const quarantinedDep = discoveredIds.find(
      (id) =>
        id !== pluginId &&
        !this.isCorePlugin(id) &&
        this.pluginTelemetry.get(id)?.quarantined
    );
    if (quarantinedDep) {
      issues.push({
        id: `dep-quar:${pluginId}:${quarantinedDep}`,
        severity: 'block',
        kind: 'dependency-quarantined',
        title: `Required dependency quarantined: ${quarantinedDep}`,
        reason: `"${pluginName}" depends on "${quarantinedDep}", which is currently isolated due to repeated runtime faults.`,
        recommendation: `Restore "${quarantinedDep}" in Core Pro → Plugin Mesh first, then activate "${pluginName}".`,
        conflictingPluginId: quarantinedDep,
        conflictingPluginName: this.plugins.get(quarantinedDep)?.manifest.name ?? quarantinedDep,
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }

    const candidateSet = Array.from(new Set([...this.state.enabledPlugins, ...discoveredIds]));
    if (!isCore && candidateSet.length > mesh.maxConcurrentActivePlugins) {
      issues.push({
        id: `cap:${pluginId}`,
        severity: 'block',
        kind: 'capacity-limit',
        title: `Active plugin limit reached (${mesh.maxConcurrentActivePlugins})`,
        reason: `Activating "${pluginName}" would reach ${candidateSet.length} concurrent plugins, above your configured safety cap of ${mesh.maxConcurrentActivePlugins}.`,
        recommendation:
          'Raise "Max Concurrent Active Plugins" (up to 250) in Core Pro → Plugin Mesh settings, or deactivate an unused plugin.',
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }

    const depRes = resolvePluginOrder(this.plugins, candidateSet);
    for (const [idx, errMsg] of depRes.errors.entries()) {
      const isCycle = /circular|cycle/i.test(errMsg);
      const isVersion = /version|semver|incompatible|requires .*@/i.test(errMsg);
      issues.push({
        id: `dep:${pluginId}:${idx}`,
        severity: 'block',
        kind: isCycle
          ? 'dependency-cycle'
          : isVersion
            ? 'version-mismatch'
            : 'dependency-missing',
        title: isCycle
          ? 'Circular Plugin Dependency'
          : isVersion
            ? 'Incompatible Dependency Version'
            : 'Missing Required Dependency',
        reason: errMsg,
        recommendation: isCycle
          ? 'Remove the mutual dependency between the two plugins before activating.'
          : 'Install the compatible required plugin version in Catalog or Developer API, then retry activation.',
        detail: errMsg,
        canSmartCoexist: false,
        canReplaceConflict: false,
      });
    }

    // Validate declared manifest.npmDependencies against Core Pro verified local npm registry
    if (!isCore && plugin.manifest.npmDependencies) {
      const npmCompat = this.npmRegistry.checkCompatibility(
        plugin.manifest.npmDependencies,
        this.getNpmBridgePolicy()
      );
      for (const b of npmCompat.blocked) {
        issues.push({
          id: `npm-blocked:${pluginId}:${b.name}`,
          severity: 'block',
          kind: 'npm-library-blocked',
          title: `Blocked npm library: ${b.name}`,
          reason: b.reason,
          recommendation:
            'Remove the restricted package from manifest.npmDependencies. Approved external HTTPS APIs must be added visually in Admin → Settings → External APIs.',
          requestedKey: `${b.name}@${b.requiredRange}`,
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
      for (const m of npmCompat.missing) {
        issues.push({
          id: `npm-missing:${pluginId}:${m.name}`,
          severity: 'block',
          kind: 'npm-library-missing',
          title: `Missing npm library: ${m.name}`,
          reason: m.reason,
          recommendation: `Install "${m.name}" locally and expose it via kernel.registerNpmLibrary(), or inspect bundled packages in Core Pro → NPM Libraries.`,
          requestedKey: `${m.name}@${m.requiredRange}`,
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
      for (const d of npmCompat.disabled) {
        issues.push({
          id: `npm-disabled:${pluginId}:${d.name}`,
          severity: 'block',
          kind: 'npm-library-missing',
          title: `Disabled npm library: ${d.name}`,
          reason: d.reason,
          recommendation: `Re-enable "${d.name}" (or enable the NPM Library Bridge) inside Core Pro → NPM Libraries, then activate "${pluginName}".`,
          requestedKey: `${d.name}@${d.requiredRange}`,
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
      for (const v of npmCompat.versionMismatches) {
        issues.push({
          id: `npm-version:${pluginId}:${v.name}`,
          severity: 'block',
          kind: 'npm-library-version-mismatch',
          title: `NPM version mismatch: ${v.name}`,
          reason: v.reason,
          recommendation: `Update "${v.name}" in manifest.npmDependencies to support v${v.installedVersion} (or adjust SemVer strictness in Core Pro → NPM Libraries).`,
          requestedKey: `${v.name}@${v.requiredRange}`,
          resolvedKey: v.installedVersion ? `${v.name}@${v.installedVersion}` : undefined,
          canSmartCoexist: false,
          canReplaceConflict: false,
        });
      }
    }

    const alreadyEnabled = new Set(this.state.enabledPlugins);
    const autoDeps = depRes.orderedIds.filter(
      (id) => id !== pluginId && !alreadyEnabled.has(id)
    );
    return { issues, orderedIds: depRes.orderedIds, autoDeps };
  }

  /**
   * Side-effect-free pre-activation check combining dependency resolution,
   * shadow dry-run sandbox probe, similar-functionality detection, route/key
   * collisions, and active theme slot compatibility.
   */
  async analyzePluginActivation(
    pluginId: string,
    resolution: ActivationResolutionChoice = 'default'
  ): Promise<PluginActivationAnalysis> {
    const plugin = await this.ensurePluginLoaded(pluginId);
    const mesh = this.getMeshSettings();
    if (!plugin) {
      const missingIssue: PluginActivationIssue = {
        id: `missing:${pluginId}`,
        severity: 'block',
        kind: 'runtime-error',
        title: 'Plugin Not Found',
        reason: `Plugin "${pluginId}" is not installed in the workspace or catalog.`,
        recommendation: 'Install the plugin package from Catalog or Developer API first.',
        canSmartCoexist: false,
        canReplaceConflict: false,
      };
      return {
        pluginId,
        pluginName: pluginId,
        pluginVersion: '0.0.0',
        allowed: false,
        mode: mesh.conflictResolutionMode,
        summary: `Plugin "${pluginId}" could not be found.`,
        detectedCapabilities: [],
        autoDependencies: [],
        probed: null,
        issues: [missingIssue],
        blockingIssues: [missingIssue],
        autoManagedIssues: [],
        warnings: [],
        conflictingPluginIds: [],
        canSmartCoexist: false,
        canReplaceConflicts: false,
        isQuarantinedOnly: false,
        checkedAt: new Date().toISOString(),
      };
    }

    const discoveredIds = mesh.autoActivateDependencies
      ? await this.collectTransitiveDependencies([pluginId])
      : [pluginId];
    const staticCheck = this.buildStaticPreCheckIssues(plugin, discoveredIds, resolution);

    let probedFingerprint: ProbedPluginFingerprint | null = null;
    const preIssues = [...staticCheck.issues];
    const hasFatalDepErr = preIssues.some(
      (i) =>
        i.kind === 'dependency-missing' ||
        i.kind === 'dependency-cycle' ||
        i.kind === 'version-mismatch' ||
        i.kind === 'dependency-quarantined'
    );

    if (!hasFatalDepErr && !this.isCorePlugin(pluginId)) {
      const shadowServices = new Map<string, unknown>();
      for (const depId of staticCheck.autoDeps) {
        const depPlugin = this.plugins.get(depId);
        if (depPlugin) {
          await this.probePluginInShadowSandbox(depPlugin, shadowServices);
        }
      }
      const probe = await this.probePluginInShadowSandbox(plugin, shadowServices);
      probedFingerprint = probe.fingerprint;
      if (probe.errorIssue) {
        preIssues.push(probe.errorIssue);
      }
    }

    const live = this.buildLiveOverlapSnapshot(pluginId);
    const analysis = evaluatePluginConflicts({
      plugin,
      fingerprint: probedFingerprint,
      live,
      mode: mesh.conflictResolutionMode,
      detectSimilarFunctionality: mesh.detectSimilarFunctionality,
      autoNamespaceCollisions: mesh.autoNamespaceCollisions,
      autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
      resolution,
      autoDependencies: staticCheck.autoDeps,
      preExistingIssues: preIssues,
    });
    this.lastActivationAnalysis = analysis;
    return analysis;
  }

  /**
   * Runs a zero-side-effect pre-flight check on a plugin and opens the
   * in-app Activation Guard pop-up modal with the full compatibility report.
   */
  async previewPluginActivation(pluginId: string): Promise<PluginActivationAnalysis> {
    const analysis = await this.analyzePluginActivation(pluginId, 'default');
    this.setActivationNotice({
      id: `notice-${++this.seq}`,
      kind: 'preflight',
      title: analysis.allowed
        ? `${analysis.pluginName} is ready to activate`
        : `${analysis.pluginName} has activation conflicts`,
      subtitle: analysis.summary,
      primary: analysis,
      createdAt: new Date().toISOString(),
    });
    return analysis;
  }

  private async runActivateTransactional(
    pluginId: string,
    persistChange = true,
    opts?: {
      forceNamespaceCollisions?: boolean;
      forceNamespaceRoutes?: boolean;
    }
  ): Promise<{
    ok: boolean;
    fingerprint: ProbedPluginFingerprint;
    errorIssue: PluginActivationIssue | null;
    previousVersion: string | undefined;
    collisionSnapshot: PluginRegistryCollision[];
  }> {
    const fingerprint = createEmptyFingerprint();
    const collisionSnapshot = [...this.registryCollisions];
    const previousVersion = this.state.pluginVersions?.[pluginId];

    const plugin = await this.ensurePluginLoaded(pluginId);
    if (!plugin) {
      this.addLog('error', 'kernel', `Cannot activate unknown plugin "${pluginId}".`);
      return {
        ok: false,
        fingerprint,
        errorIssue: {
          id: `missing:${pluginId}`,
          severity: 'block',
          kind: 'runtime-error',
          title: 'Plugin Not Found',
          reason: `Cannot activate unknown plugin "${pluginId}".`,
          recommendation: 'Install the plugin before activating it.',
          canSmartCoexist: false,
          canReplaceConflict: false,
        },
        previousVersion,
        collisionSnapshot,
      };
    }

    // Clean any stale disposals for this plugin first
    this.disposal.disposeExtension(pluginId);
    this.pluginFingerprints.delete(pluginId);

    const api = this.createApiFor(plugin, {
      recorder: fingerprint,
      forceNamespaceCollisions: opts?.forceNamespaceCollisions,
      forceNamespaceRoutes: opts?.forceNamespaceRoutes,
    });

    const isFirstInstall = previousVersion === undefined;
    const isVersionUpdate =
      previousVersion !== undefined && previousVersion !== plugin.manifest.version;

    const startTime = nowMs();
    const telemetry = this.getOrInitTelemetry(pluginId);

    try {
      if (isFirstInstall && plugin.onInstall) {
        await Promise.resolve(plugin.onInstall(api));
      } else if (isVersionUpdate && plugin.onUpdate) {
        await Promise.resolve(plugin.onUpdate(api, previousVersion));
      }

      const activatePromise = Promise.resolve(plugin.onActivate(api));
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        activatePromise,
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(new Error(`Plugin "${pluginId}" activation timed out after ${ACTIVATION_TIMEOUT_MS}ms.`)),
            ACTIVATION_TIMEOUT_MS
          );
        }),
      ]);
      if (timeoutHandle) clearTimeout(timeoutHandle);

      this.capturePluginHooks(pluginId, fingerprint);
      this.pluginFingerprints.set(pluginId, fingerprint);

      telemetry.activationMs = Math.round((nowMs() - startTime) * 100) / 100;
      telemetry.lastActivatedAt = new Date().toISOString();

      this.state.pluginVersions = {
        ...(this.state.pluginVersions ?? {}),
        [pluginId]: plugin.manifest.version,
      };
      if (!this.state.enabledPlugins.includes(pluginId)) {
        this.state.enabledPlugins = [...this.state.enabledPlugins, pluginId];
      }
      this.syncVwfExtensionContributions();
      if (isVersionUpdate) {
        await this.hooks.doAction('plugin:updated', {
          pluginId,
          previousVersion,
          version: plugin.manifest.version,
        });
      }
      if (persistChange) {
        await this.persist('PLUGIN_TOGGLED', pluginId);
      }
      this.emit();
      return {
        ok: true,
        fingerprint,
        errorIssue: null,
        previousVersion,
        collisionSnapshot,
      };
    } catch (err) {
      // Transactional Rollback via DisposalRegistry
      const rolledBackCount = this.disposal.disposeExtension(pluginId);
      this.pluginFingerprints.delete(pluginId);
      this.npmRegistry.clearPluginConsumption(pluginId);
      this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
      this.syncVwfExtensionContributions();
      this.registryCollisions = collisionSnapshot;
      const msg = err instanceof Error ? err.message : String(err);
      telemetry.activationMs = Math.round((nowMs() - startTime) * 100) / 100;
      telemetry.errorCount += 1;
      telemetry.lastError = msg;
      this.addLog(
        'error',
        pluginId,
        `Transactional rollback executed on failed activation (${rolledBackCount} registrations purged).`,
        msg
      );
      if (persistChange) {
        await this.persist('PLUGIN_TOGGLED', pluginId);
      }
      this.emit();
      return {
        ok: false,
        fingerprint,
        errorIssue: classifyActivationError(pluginId, plugin.manifest.name, err),
        previousVersion,
        collisionSnapshot,
      };
    }
  }

  private rollbackStagedPlugin(
    pluginId: string,
    previousVersion: string | undefined,
    collisionSnapshot: PluginRegistryCollision[]
  ): number {
    const disposed = this.disposal.disposeExtension(pluginId);
    this.pluginFingerprints.delete(pluginId);
    this.npmRegistry.clearPluginConsumption(pluginId);
    this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
    this.syncVwfExtensionContributions();
    this.registryCollisions = collisionSnapshot;
    const nextVersions = { ...(this.state.pluginVersions ?? {}) };
    if (previousVersion === undefined) {
      delete nextVersions[pluginId];
    } else {
      nextVersions[pluginId] = previousVersion;
    }
    this.state.pluginVersions = nextVersions;
    return disposed;
  }

  private publishSingleBlockNotice(
    analysis: PluginActivationAnalysis,
    suppressModal?: boolean
  ): void {
    this.lastActivationAnalysis = analysis;
    const mesh = this.getMeshSettings();
    if (!suppressModal && mesh.showConflictModalOnBlock) {
      const primaryIssue = analysis.blockingIssues[0];
      this.pendingActivationNotice = {
        id: `notice-${++this.seq}`,
        kind: 'single',
        title: `Could not activate ${analysis.pluginName}`,
        subtitle:
          primaryIssue?.title ??
          'Activation was paused by Core Pro to keep your CMS error-free.',
        primary: analysis,
        createdAt: new Date().toISOString(),
      };
    }
  }

  private async collectTransitiveDependencies(
    rootIds: string[],
    visited = new Set<string>()
  ): Promise<string[]> {
    const collected: string[] = [];
    for (const id of rootIds) {
      if (visited.has(id)) continue;
      visited.add(id);
      const plugin = await this.ensurePluginLoaded(id);
      if (!plugin) continue;
      collected.push(id);
      const deps = Object.keys(plugin.manifest.dependencies ?? {});
      if (deps.length > 0) {
        const nested = await this.collectTransitiveDependencies(deps, visited);
        for (const depId of nested) {
          if (!collected.includes(depId)) collected.push(depId);
        }
      }
    }
    return collected;
  }

  async activatePlugin(
    pluginId: string,
    options?: ActivatePluginOptions
  ): Promise<boolean> {
    if (this.isCoreSdkPluginId(pluginId)) {
      this.notify({
        title: 'Exclusive Core SDK Pro Module',
        description: `"${pluginId}" extends ValdevraCMS Core Pro only. Manage it inside Core Pro or Catalog -> Core Module.`,
        variant: 'warning',
      });
      return false;
    }
    if (isProjectOnlyDatabasePluginId(pluginId) && !this.activeProjectContextId) {
      this.notify({
        title: 'STUDIO_SCOPE_FORBIDDEN — Project Context Required',
        description: `"${pluginId}" is strictly project-scoped and cannot be activated in the global Studio context. Open a project (including Default Project) to install it.`,
        variant: 'warning',
      });
      this.addLog(
        'warn',
        'plugin-mesh',
        `STUDIO_SCOPE_FORBIDDEN: Blocked global Studio activation of project-only plugin "${pluginId}".`
      );
      return false;
    }
    const plugin = await this.ensurePluginLoaded(pluginId);
    if (!plugin) return false;

    const resolutionChoice: ActivationResolutionChoice = options?.resolution ?? 'default';
    const mesh = this.getMeshSettings();

    // Handle explicit restore from quarantine
    if (resolutionChoice === 'restore-quarantine') {
      const tel = this.getOrInitTelemetry(pluginId);
      tel.quarantined = false;
      tel.quarantinedAt = null;
      tel.quarantineReason = null;
      tel.errorCount = 0;
      tel.lastError = null;
      this.addLog('info', 'plugin-mesh', `Cleared quarantine state for "${pluginId}".`);
    }

    // Handle explicit replace-conflicts choice: cleanly deactivate competing non-core plugins first
    const replacedPlugins: string[] = [];
    if (resolutionChoice === 'replace-conflicts') {
      const preAnalysis = await this.analyzePluginActivation(pluginId, 'default');
      const toReplace = preAnalysis.conflictingPluginIds.filter(
        (id) => !this.isCorePlugin(id) && this.state.enabledPlugins.includes(id)
      );
      if (toReplace.length > 0) {
        const offRes = await this.deactivatePluginsBatch(toReplace);
        replacedPlugins.push(...offRes.deactivated);
      }
    }

    const effectiveResolution: ActivationResolutionChoice =
      resolutionChoice === 'replace-conflicts' || resolutionChoice === 'restore-quarantine'
        ? 'default'
        : resolutionChoice;

    const discoveredIds = mesh.autoActivateDependencies
      ? await this.collectTransitiveDependencies([pluginId])
      : [pluginId];

    const staticCheck = this.buildStaticPreCheckIssues(
      plugin,
      discoveredIds,
      effectiveResolution
    );

    if (staticCheck.issues.length > 0) {
      const live = this.buildLiveOverlapSnapshot(pluginId);
      const analysis = evaluatePluginConflicts({
        plugin,
        fingerprint: null,
        live,
        mode: mesh.conflictResolutionMode,
        detectSimilarFunctionality: mesh.detectSimilarFunctionality,
        autoNamespaceCollisions: mesh.autoNamespaceCollisions,
        autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
        resolution: effectiveResolution,
        autoDependencies: staticCheck.autoDeps,
        preExistingIssues: staticCheck.issues,
      });
      for (const issue of staticCheck.issues) {
        this.addLog('warn', 'plugin-mesh', `${pluginId}: ${issue.title} — ${issue.reason}`);
      }
      this.publishSingleBlockNotice(analysis, options?.suppressModal);
      this.notify({
        title: `Cannot activate ${plugin.manifest.name}`,
        description: staticCheck.issues[0]?.title,
        variant: 'warning',
      });
      this.emit();
      return false;
    }

    // Pre-stage manifest-level similar functionality gate (avoids executing onActivate if clearly competing)
    if (!this.isCorePlugin(pluginId) && effectiveResolution !== 'smart-coexist' && mesh.conflictResolutionMode !== 'coexist-all') {
      const preLive = this.buildLiveOverlapSnapshot(pluginId);
      const manifestCheck = evaluatePluginConflicts({
        plugin,
        fingerprint: null,
        live: preLive,
        mode: mesh.conflictResolutionMode,
        detectSimilarFunctionality: mesh.detectSimilarFunctionality,
        autoNamespaceCollisions: mesh.autoNamespaceCollisions,
        autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
        resolution: effectiveResolution,
        autoDependencies: staticCheck.autoDeps,
      });
      if (!manifestCheck.allowed) {
        this.addLog(
          'warn',
          'plugin-mesh',
          `Paused activation of "${pluginId}": ${manifestCheck.blockingIssues[0]?.title ?? 'similar functionality detected'}.`
        );
        this.publishSingleBlockNotice(manifestCheck, options?.suppressModal);
        this.emit();
        return false;
      }
    }

    const alreadyEnabled = new Set(this.state.enabledPlugins);
    const toActivate = staticCheck.orderedIds.filter(
      (id) => !alreadyEnabled.has(id) || id === pluginId
    );
    const autoDepsActivated: string[] = [];
    let targetOk = false;
    let finalAnalysis: PluginActivationAnalysis | null = null;
    const forceCoexist =
      effectiveResolution === 'smart-coexist' ||
      mesh.conflictResolutionMode === 'coexist-all';

    await this.runInEmitBatch(async () => {
      for (const id of toActivate) {
        const preLive = this.buildLiveOverlapSnapshot(id);
        const stage = await this.runActivateTransactional(id, false, {
          forceNamespaceCollisions: forceCoexist,
          forceNamespaceRoutes: forceCoexist,
        });

        if (!stage.ok) {
          const failedPlugin = this.plugins.get(id) ?? plugin;
          const errorIssues: PluginActivationIssue[] = stage.errorIssue
            ? [
                id === pluginId
                  ? stage.errorIssue
                  : {
                      ...stage.errorIssue,
                      title: `Dependency "${failedPlugin.manifest.name}" failed: ${stage.errorIssue.title}`,
                      reason: `Aborted activation of "${plugin.manifest.name}" because required dependency "${id}" threw an error during startup.`,
                    },
              ]
            : [];
          finalAnalysis = evaluatePluginConflicts({
            plugin,
            fingerprint: stage.fingerprint,
            live: preLive,
            mode: mesh.conflictResolutionMode,
            detectSimilarFunctionality: false,
            autoNamespaceCollisions: mesh.autoNamespaceCollisions,
            autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
            resolution: effectiveResolution,
            autoDependencies: staticCheck.autoDeps,
            preExistingIssues: errorIssues,
          });
          if (id !== pluginId) {
            this.addLog(
              'error',
              pluginId,
              `Aborted activation because required dependency "${id}" failed to activate.`
            );
          }
          targetOk = false;
          break;
        }

        // Single-pass post-stage conflict verification (atomic rollback if blocking overlap found)
        const currentPlugin = this.plugins.get(id);
        if (currentPlugin && !this.isCorePlugin(id)) {
          const analysis = evaluatePluginConflicts({
            plugin: currentPlugin,
            fingerprint: stage.fingerprint,
            live: preLive,
            mode: mesh.conflictResolutionMode,
            detectSimilarFunctionality: mesh.detectSimilarFunctionality,
            autoNamespaceCollisions: mesh.autoNamespaceCollisions,
            autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
            resolution: effectiveResolution,
            autoDependencies: id === pluginId ? staticCheck.autoDeps : [],
          });
          if (!analysis.allowed) {
            const rolled = this.rollbackStagedPlugin(
              id,
              stage.previousVersion,
              stage.collisionSnapshot
            );
            this.addLog(
              'warn',
              'plugin-mesh',
              `Paused activation of "${id}" (${rolled} staged registrations rolled back): ${analysis.blockingIssues[0]?.title ?? 'conflict detected'}.`
            );
            finalAnalysis = analysis;
            targetOk = false;
            break;
          }
          if (id === pluginId) {
            finalAnalysis = analysis;
          }
        }

        if (id === pluginId) {
          targetOk = true;
        } else {
          autoDepsActivated.push(id);
        }
      }

      if (targetOk) {
        if (this.pendingActivationNotice?.primary?.pluginId === pluginId) {
          this.pendingActivationNotice = null;
        }
        if (finalAnalysis) {
          this.lastActivationAnalysis = finalAnalysis;
        }
        const uid = this.state.activeUserId;
        const currentLib = this.getUserPluginIds(uid);
        const missingFromLib = [pluginId, ...autoDepsActivated].filter(
          (id) => !currentLib.includes(id)
        );
        if (missingFromLib.length > 0) {
          this.state.userPluginLibrary = {
            ...(this.state.userPluginLibrary ?? {}),
            [uid]: [...currentLib, ...missingFromLib],
          };
        }
        await this.persist('PLUGIN_TOGGLED', pluginId);
        for (const id of [...autoDepsActivated, pluginId]) {
          const p = this.plugins.get(id);
          await this.hooks.doAction('plugin:activated', {
            pluginId: id,
            version: p?.manifest.version ?? '1.0.0',
          });
        }
        const autoCount = finalAnalysis?.autoManagedIssues.length ?? 0;
        const notes: string[] = [];
        if (replacedPlugins.length > 0) {
          notes.push(`Replaced ${replacedPlugins.length} conflicting plugin${replacedPlugins.length === 1 ? '' : 's'}`);
        }
        if (autoDepsActivated.length > 0) {
          notes.push(`Auto-activated ${autoDepsActivated.length} dependency plugin${autoDepsActivated.length === 1 ? '' : 's'}`);
        }
        if (autoCount > 0) {
          notes.push(`Core Pro smartly resolved ${autoCount} overlap${autoCount === 1 ? '' : 's'}`);
        }
        this.notify({
          title: `${plugin.manifest.name} activated`,
          description: notes.length > 0 ? `${notes.join(' · ')}.` : undefined,
          variant: 'success',
        });
      } else {
        if (finalAnalysis) {
          this.publishSingleBlockNotice(finalAnalysis, options?.suppressModal);
        }
        await this.persist('PLUGIN_TOGGLED', pluginId);
        const isRuntimeFailure = finalAnalysis?.blockingIssues.some(
          (i) =>
            i.kind === 'runtime-error' ||
            i.kind === 'permission-error' ||
            i.kind === 'timeout-error'
        );
        if (isRuntimeFailure || options?.suppressModal || !mesh.showConflictModalOnBlock) {
          this.notify({
            title: isRuntimeFailure
              ? `Activation failed for ${plugin.manifest.name}`
              : `${plugin.manifest.name} kept inactive`,
            description:
              finalAnalysis?.blockingIssues[0]?.title ??
              'Partial registrations rolled back cleanly.',
            variant: isRuntimeFailure ? 'error' : 'warning',
          });
        }
      }
      this.emit();
    });

    return targetOk;
  }

  async activatePluginsBatch(
    pluginIds: string[],
    options?: ActivatePluginOptions
  ): Promise<PluginMeshBatchResult> {
    const startTime = nowMs();
    const requested = Array.from(new Set(pluginIds));
    const activated: string[] = [];
    const autoActivatedDependencies: string[] = [];
    const failed: { pluginId: string; reason: string }[] = [];
    const blocked: PluginActivationAnalysis[] = [];
    const skipped: string[] = [];

    const mesh = this.getMeshSettings();
    const resolutionChoice: ActivationResolutionChoice = options?.resolution ?? 'default';
    const forceCoexist =
      resolutionChoice === 'smart-coexist' ||
      mesh.conflictResolutionMode === 'coexist-all';
    const requestedSet = new Set(requested);
    const eligiblePool = new Set<string>(this.state.enabledPlugins);
    const pendingTargets: string[] = [];

    const pushBlocked = (analysis: PluginActivationAnalysis, fallbackReason: string) => {
      blocked.push(analysis);
      failed.push({
        pluginId: analysis.pluginId,
        reason: analysis.blockingIssues[0]?.title ?? fallbackReason,
      });
    };

    for (const id of requested) {
      if (this.isCoreSdkPluginId(id)) {
        failed.push({
          pluginId: id,
          reason: 'Core SDK Pro modules can only be activated inside Core Pro.',
        });
        continue;
      }
      if (this.state.enabledPlugins.includes(id)) {
        skipped.push(id);
        continue;
      }
      const plugin = await this.ensurePluginLoaded(id);
      if (!plugin) {
        const analysis = await this.analyzePluginActivation(id, resolutionChoice);
        pushBlocked(analysis, 'Plugin not found in registry or catalog.');
        continue;
      }
      const chain = mesh.autoActivateDependencies
        ? await this.collectTransitiveDependencies([id])
        : [id];
      const staticCheck = this.buildStaticPreCheckIssues(plugin, chain, resolutionChoice);
      if (staticCheck.issues.length > 0) {
        const analysis = evaluatePluginConflicts({
          plugin,
          fingerprint: null,
          live: this.buildLiveOverlapSnapshot(id),
          mode: mesh.conflictResolutionMode,
          detectSimilarFunctionality: false,
          autoNamespaceCollisions: mesh.autoNamespaceCollisions,
          autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
          resolution: resolutionChoice,
          autoDependencies: staticCheck.autoDeps,
          preExistingIssues: staticCheck.issues,
        });
        pushBlocked(analysis, staticCheck.issues[0]?.reason ?? 'Pre-check failed.');
        continue;
      }
      for (const item of chain) {
        eligiblePool.add(item);
        if (!this.state.enabledPlugins.includes(item) && !pendingTargets.includes(item)) {
          pendingTargets.push(item);
        }
      }
    }

    const orderedRes = resolvePluginOrder(this.plugins, Array.from(eligiblePool));
    const alreadyEnabled = new Set(this.state.enabledPlugins);
    const activationQueue = orderedRes.orderedIds.filter(
      (id) => !alreadyEnabled.has(id) && pendingTargets.includes(id)
    );

    await this.runInEmitBatch(async () => {
      const uid = this.state.activeUserId;
      const libSet = new Set(this.getUserPluginIds(uid));
      let libDirty = false;

      for (const id of activationQueue) {
        const currentPlugin = this.plugins.get(id);
        if (!currentPlugin) continue;

        if (
          !this.isCorePlugin(id) &&
          this.state.enabledPlugins.length >= mesh.maxConcurrentActivePlugins
        ) {
          const capIssue: PluginActivationIssue = {
            id: `cap:${id}`,
            severity: 'block',
            kind: 'capacity-limit',
            title: `Active plugin limit reached (${mesh.maxConcurrentActivePlugins})`,
            reason: `Skipped "${currentPlugin.manifest.name}" because the active plugin cap (${mesh.maxConcurrentActivePlugins}) was reached.`,
            recommendation:
              'Increase Max Concurrent Active Plugins in Core Pro → Plugin Mesh settings.',
            canSmartCoexist: false,
            canReplaceConflict: false,
          };
          const analysis = evaluatePluginConflicts({
            plugin: currentPlugin,
            fingerprint: null,
            live: this.buildLiveOverlapSnapshot(id),
            mode: mesh.conflictResolutionMode,
            detectSimilarFunctionality: false,
            autoNamespaceCollisions: mesh.autoNamespaceCollisions,
            autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
            resolution: resolutionChoice,
            autoDependencies: [],
            preExistingIssues: [capIssue],
          });
          pushBlocked(analysis, capIssue.reason);
          continue;
        }

        const preLive = this.buildLiveOverlapSnapshot(id);
        if (!this.isCorePlugin(id) && !forceCoexist) {
          const manifestCheck = evaluatePluginConflicts({
            plugin: currentPlugin,
            fingerprint: null,
            live: preLive,
            mode: mesh.conflictResolutionMode,
            detectSimilarFunctionality: mesh.detectSimilarFunctionality,
            autoNamespaceCollisions: mesh.autoNamespaceCollisions,
            autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
            resolution: resolutionChoice,
            autoDependencies: [],
          });
          if (!manifestCheck.allowed) {
            this.addLog(
              'warn',
              'plugin-mesh',
              `Batch skipped "${id}": ${manifestCheck.blockingIssues[0]?.title ?? 'similar functionality'}.`
            );
            pushBlocked(manifestCheck, manifestCheck.summary);
            continue;
          }
        }

        const stage = await this.runActivateTransactional(id, false, {
          forceNamespaceCollisions: forceCoexist,
          forceNamespaceRoutes: forceCoexist,
        });

        if (!stage.ok) {
          const analysis = evaluatePluginConflicts({
            plugin: currentPlugin,
            fingerprint: stage.fingerprint,
            live: preLive,
            mode: mesh.conflictResolutionMode,
            detectSimilarFunctionality: false,
            autoNamespaceCollisions: mesh.autoNamespaceCollisions,
            autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
            resolution: resolutionChoice,
            autoDependencies: [],
            preExistingIssues: stage.errorIssue ? [stage.errorIssue] : [],
          });
          pushBlocked(
            analysis,
            this.pluginTelemetry.get(id)?.lastError ?? 'Activation threw an error.'
          );
          continue;
        }

        if (!this.isCorePlugin(id)) {
          const analysis = evaluatePluginConflicts({
            plugin: currentPlugin,
            fingerprint: stage.fingerprint,
            live: preLive,
            mode: mesh.conflictResolutionMode,
            detectSimilarFunctionality: mesh.detectSimilarFunctionality,
            autoNamespaceCollisions: mesh.autoNamespaceCollisions,
            autoNamespaceCollidingRoutes: mesh.autoNamespaceCollidingRoutes,
            resolution: resolutionChoice,
            autoDependencies: [],
          });
          if (!analysis.allowed) {
            this.rollbackStagedPlugin(id, stage.previousVersion, stage.collisionSnapshot);
            this.addLog(
              'warn',
              'plugin-mesh',
              `Batch rolled back "${id}": ${analysis.blockingIssues[0]?.title ?? 'conflict detected'}.`
            );
            pushBlocked(analysis, analysis.summary);
            continue;
          }
        }

        if (requestedSet.has(id)) {
          activated.push(id);
        } else {
          autoActivatedDependencies.push(id);
        }
        if (!libSet.has(id)) {
          libSet.add(id);
          libDirty = true;
        }
      }

      if (libDirty) {
        this.state.userPluginLibrary = {
          ...(this.state.userPluginLibrary ?? {}),
          [uid]: Array.from(libSet),
        };
      }

      const elapsed = Math.round((nowMs() - startTime) * 100) / 100;
      if (activated.length > 0 || autoActivatedDependencies.length > 0) {
        await this.persist(
          'PLUGIN_TOGGLED',
          `batch:${activated.length + autoActivatedDependencies.length}`
        );
        for (const id of [...autoActivatedDependencies, ...activated]) {
          const p = this.plugins.get(id);
          await this.hooks.doAction('plugin:activated', {
            pluginId: id,
            version: p?.manifest.version ?? '1.0.0',
          });
        }
        this.addLog(
          'info',
          'plugin-mesh',
          `Batch activated ${activated.length} plugin(s) + ${autoActivatedDependencies.length} auto-dependency plugin(s) in ${elapsed}ms${
            blocked.length > 0 ? ` (${blocked.length} safely paused due to conflicts/errors)` : ''
          }.`
        );
      }

      if (blocked.length > 0 && !options?.suppressModal && mesh.showConflictModalOnBlock) {
        this.pendingActivationNotice = {
          id: `notice-${++this.seq}`,
          kind: 'batch',
          title: `${blocked.length} plugin${blocked.length === 1 ? '' : 's'} paused during batch activation`,
          subtitle:
            activated.length > 0
              ? `${activated.length} plugin${activated.length === 1 ? '' : 's'} activated cleanly in ${elapsed}ms. The remaining plugin${blocked.length === 1 ? ' was' : 's were'} kept inactive to avoid conflicts or errors.`
              : 'All paused plugins were kept inactive so your CMS stays stable and error-free.',
          batchActivated: [...activated],
          batchAutoDeps: [...autoActivatedDependencies],
          batchBlocked: [...blocked],
          batchDurationMs: elapsed,
          createdAt: new Date().toISOString(),
        };
      }
      this.emit();
    }, true);

    return {
      requested,
      activated,
      autoActivatedDependencies,
      failed,
      blocked,
      skipped,
      durationMs: Math.round((nowMs() - startTime) * 100) / 100,
    };
  }

  async deactivatePluginsBatch(pluginIds: string[]): Promise<PluginMeshDeactivateBatchResult> {
    const startTime = nowMs();
    const requested = Array.from(new Set(pluginIds));
    const skippedProtected: string[] = [];
    const targets: string[] = [];

    for (const id of requested) {
      if (this.isCorePlugin(id)) {
        skippedProtected.push(id);
      } else if (this.state.enabledPlugins.includes(id)) {
        targets.push(id);
      }
    }

    // Reverse topological order so dependents tear down before dependencies
    const topo = resolvePluginOrder(this.plugins, this.state.enabledPlugins);
    const reverseOrder = [...topo.orderedIds].reverse();
    const targetSet = new Set(targets);
    const orderedTargets = [
      ...reverseOrder.filter((id) => targetSet.has(id)),
      ...targets.filter((id) => !reverseOrder.includes(id)),
    ];

    const deactivated: string[] = [];
    await this.runInEmitBatch(async () => {
      for (const id of orderedTargets) {
        const plugin = this.plugins.get(id);
        if (plugin?.onDeactivate) {
          try {
            await plugin.onDeactivate(this.createApiFor(plugin));
          } catch (err) {
            this.addLog(
              'warn',
              id,
              'Error during batch plugin.onDeactivate(); continuing disposal.',
              err instanceof Error ? err.message : String(err)
            );
          }
        }
        const disposedCount = this.disposal.disposeExtension(id);
        this.pluginFingerprints.delete(id);
        this.npmRegistry.clearPluginConsumption(id);
        this.state.enabledPlugins = this.state.enabledPlugins.filter((e) => e !== id);
        deactivated.push(id);
        await this.hooks.doAction('plugin:deactivated', { pluginId: id, disposedCount });
      }
      if (deactivated.length > 0) {
        this.syncVwfExtensionContributions();
        await this.persist('PLUGIN_TOGGLED', `batch-off:${deactivated.length}`);
        this.addLog(
          'info',
          'plugin-mesh',
          `Batch deactivated ${deactivated.length} plugin(s) cleanly.`
        );
      }
      this.emit();
    }, true);

    return {
      requested,
      deactivated,
      skippedProtected,
      durationMs: Math.round((nowMs() - startTime) * 100) / 100,
    };
  }

  async deactivatePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (plugin?.manifest.isCoreModule || PROTECTED_CORE_PLUGIN_IDS.has(pluginId)) {
      this.notify({
        title: 'Core module protected',
        description: `"${plugin?.manifest.name ?? pluginId}" is a required core module.`,
        variant: 'warning',
      });
      return;
    }

    await this.runInEmitBatch(async () => {
      if (plugin?.onDeactivate) {
        try {
          await plugin.onDeactivate(this.createApiFor(plugin));
        } catch (err) {
          this.addLog(
            'warn',
            pluginId,
            'Error during plugin.onDeactivate(); continuing automatic disposal.',
            err instanceof Error ? err.message : String(err)
          );
        }
      }

      const disposedCount = this.disposal.disposeExtension(pluginId);
      this.pluginFingerprints.delete(pluginId);
      this.npmRegistry.clearPluginConsumption(pluginId);
      this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
      if (this.state.themeLinkedPlugins) {
        const cleanedLinks: Record<string, string[]> = {};
        for (const [tid, list] of Object.entries(this.state.themeLinkedPlugins)) {
          const nextList = list.filter((id) => id !== pluginId);
          if (nextList.length > 0) {
            cleanedLinks[tid] = nextList;
          }
        }
        this.state.themeLinkedPlugins = cleanedLinks;
      }
      this.syncVwfExtensionContributions();
      this.queryClient.invalidate();
      await this.hooks.doAction('plugin:deactivated', {
        pluginId,
        disposedCount,
      });
      await this.persist('PLUGIN_TOGGLED', pluginId);
      this.addLog('info', 'kernel', `Deactivated "${pluginId}" (${disposedCount} registrations disposed).`);
      this.notify({
        title: `${plugin?.manifest.name ?? pluginId} deactivated`,
        description: `Cleaned up ${disposedCount} extension registrations.`,
      });
      this.emit();
    });
  }

  getThemeLinkedPlugins(themeId: string): string[] {
    const raw = this.state.themeLinkedPlugins?.[themeId];
    if (!Array.isArray(raw)) return [];
    return [...raw];
  }

  getActiveThemeLinkedPlugins(themeId: string): string[] {
    const enabled = new Set(this.state.enabledPlugins);
    return this.getThemeLinkedPlugins(themeId).filter((pid) => enabled.has(pid));
  }

  isPluginLinkedToTheme(themeId: string, pluginId: string): boolean {
    return this.getThemeLinkedPlugins(themeId).includes(pluginId);
  }

  async activatePluginFromTheme(
    themeId: string,
    pluginId: string,
    options?: ActivatePluginOptions
  ): Promise<boolean> {
    if (!themeId || !pluginId) return false;
    if (this.isCoreSdkPluginId(pluginId)) {
      this.notify({
        title: 'Core SDK Pro Module Protected',
        description: `"${pluginId}" is exclusively for ValdevraCMS Core Pro and cannot be docked inside a theme.`,
        variant: 'warning',
      });
      return false;
    }
    if (!this.getUserPluginIds().includes(pluginId)) {
      await this.addPluginToAccount(pluginId);
    }
    const alreadyActive = this.state.enabledPlugins.includes(pluginId);
    const ok = alreadyActive ? true : await this.activatePlugin(pluginId, options);
    if (!ok || !this.state.enabledPlugins.includes(pluginId)) {
      return false;
    }
    const currentMap = this.state.themeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    if (!existing.includes(pluginId)) {
      this.state.themeLinkedPlugins = {
        ...currentMap,
        [themeId]: [...existing, pluginId],
      };
      this.syncActiveProjectWorkingBucket();
      await this.persist('PLUGIN_TOGGLED', `theme-link:${themeId}:${pluginId}`);
      this.addLog(
        'info',
        'theme-engine',
        `Linked active plugin "${pluginId}" into settings menu of theme "${themeId}".`
      );
      this.emit();
    }
    return true;
  }

  async unlinkPluginFromTheme(
    themeId: string,
    pluginId: string,
    options?: { deactivate?: boolean }
  ): Promise<void> {
    const currentMap = this.state.themeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    if (existing.includes(pluginId)) {
      const nextList = existing.filter((id) => id !== pluginId);
      const nextMap = { ...currentMap };
      if (nextList.length > 0) {
        nextMap[themeId] = nextList;
      } else {
        delete nextMap[themeId];
      }
      this.state.themeLinkedPlugins = nextMap;
      this.syncActiveProjectWorkingBucket();
      await this.persist('PLUGIN_TOGGLED', `theme-unlink:${themeId}:${pluginId}`);
      this.addLog(
        'info',
        'theme-engine',
        `Unlinked plugin "${pluginId}" from settings menu of theme "${themeId}".`
      );
      this.emit();
    }
    if (options?.deactivate && this.state.enabledPlugins.includes(pluginId)) {
      await this.deactivatePlugin(pluginId);
    }
  }

  async installRecommendedPluginsForTheme(
    themeId: string,
    pluginIds: readonly string[],
    options?: { silent?: boolean }
  ): Promise<{ activated: string[]; alreadyActiveLinked: string[]; failed: string[] }> {
    const activated: string[] = [];
    const alreadyActiveLinked: string[] = [];
    const failed: string[] = [];

    for (const pluginId of pluginIds) {
      const wasActive = this.state.enabledPlugins.includes(pluginId);
      const ok = await this.activatePluginFromTheme(themeId, pluginId);
      if (!ok) {
        failed.push(pluginId);
      } else if (wasActive) {
        alreadyActiveLinked.push(pluginId);
      } else {
        activated.push(pluginId);
      }
    }

    if (activated.length > 0 || alreadyActiveLinked.length > 0) {
      if (!options?.silent) {
        this.notify({
          title: 'Recommended plugins ready',
          description: `${activated.length} activated${alreadyActiveLinked.length > 0 ? `, ${alreadyActiveLinked.length} linked` : ''}${failed.length > 0 ? `, ${failed.length} skipped` : ''} inside theme settings.`,
          variant: failed.length > 0 ? 'warning' : 'success',
        });
      }
      this.emit();
    }

    return { activated, alreadyActiveLinked, failed };
  }

  async applyThemeDemoConfig(
    themeId: string,
    themeValues: Record<string, unknown>,
    pluginSettingsMap: Record<string, Record<string, unknown>>
  ): Promise<{ updatedTheme: boolean; updatedPlugins: string[] }> {
    let updatedTheme = false;
    const updatedPlugins: string[] = [];

    if (themeValues && Object.keys(themeValues).length > 0) {
      const theme = await this.ensureThemeLoaded(themeId);
      const merged = {
        ...((theme?.customizerDefaults as Record<string, unknown> | undefined) ?? {}),
        ...(this.state.themeCustomizers[themeId] ?? {}),
        ...themeValues,
      };
      await this.updateThemeCustomizer(themeId, merged);
      updatedTheme = true;
    }

    for (const [pluginId, patch] of Object.entries(pluginSettingsMap ?? {})) {
      if (!patch || Object.keys(patch).length === 0) continue;
      if (!this.state.enabledPlugins.includes(pluginId) && !this.getPluginSettingsConfig(pluginId)) {
        continue;
      }
      await this.updatePluginSettings(pluginId, patch);
      updatedPlugins.push(pluginId);
    }

    this.notify({
      title: 'Demo configuration applied',
      description: `Configured ${updatedTheme ? 'theme layout' : 'settings'} and ${updatedPlugins.length} companion plugin${updatedPlugins.length === 1 ? '' : 's'}.`,
      variant: 'success',
    });
    this.emit();
    return { updatedTheme, updatedPlugins };
  }

  async switchTheme(themeId: string): Promise<boolean> {
    const theme = await this.ensureThemeLoaded(themeId);
    if (!theme) {
      this.addLog('error', 'theme-engine', `Cannot switch to missing theme "${themeId}".`);
      return false;
    }
    const previousThemeId = this.state.activeThemeId;
    this.state.activeThemeId = themeId;
    if (!this.state.themeCustomizers[themeId]) {
      this.state.themeCustomizers[themeId] = {
        ...(theme.customizerDefaults as Record<string, unknown>),
      };
    }
    const uid = this.state.activeUserId;
    const userThemes = this.getUserThemeIds(uid);
    if (!userThemes.includes(themeId)) {
      this.state.userThemeLibrary = {
        ...(this.state.userThemeLibrary ?? {}),
        [uid]: [...userThemes, themeId],
      };
    }
    this.syncVwfExtensionContributions();
    this.syncActiveProjectWorkingBucket();
    this.queryClient.invalidate();
    await this.hooks.doAction('theme:switched', {
      themeId,
      previousThemeId,
      themeName: theme.manifest.name,
    });
    await this.persist('THEME_CHANGED', themeId);
    this.addLog('info', 'theme-engine', `Switched active theme to "${theme.manifest.name}".`);
    this.notify({
      title: `Theme switched to ${theme.manifest.name}`,
      variant: 'success',
    });
    this.emit();
    return true;
  }

  async updateThemeCustomizer(themeId: string, values: Record<string, unknown>): Promise<void> {
    const theme = await this.ensureThemeLoaded(themeId);
    if (theme) {
      const parsed = safeParseSettingsSchema(theme.customizerSchema, values);
      if (!parsed.success) {
        throw new ValdevraError(`Invalid customizer values: ${parsed.error.message}`, 'INVALID_CUSTOMIZER');
      }
    }
    this.state.themeCustomizers = {
      ...this.state.themeCustomizers,
      [themeId]: values,
    };
    this.syncActiveProjectWorkingBucket();
    await this.persist('THEME_CHANGED', themeId);
    this.emit();
  }

  /* ------------------------------------------------------------------------ */
  /* Dashboard Themes & Preferences (isolated from public website themes)     */
  /* ------------------------------------------------------------------------ */

  private requirePermission(permission: string): boolean {
    if (this.can(permission)) return true;
    this.notify({
      title: 'Permission Denied',
      description: `Requires "${permission}" permission to perform this action.`,
      variant: 'warning',
    });
    return false;
  }

  registerDashboardTheme(theme: ValdevraDashboardTheme): void {
    const parsed = DashboardThemeManifestSchema.safeParse(theme.manifest);
    if (!parsed.success) {
      throw new ValdevraValidationError(
        `Invalid dashboard theme manifest for "${theme.manifest?.id ?? 'unknown'}": ${parsed.error.message}`
      );
    }
    this.dashboardThemes.set(theme.manifest.id, theme);
  }

  registerCatalogDashboardTheme(entry: ValdevraCatalogDashboardThemeEntry): void {
    this.dashboardThemeCatalog.set(entry.id, entry);
    this.registerDashboardTheme(entry.theme);
  }

  getDashboardThemeCatalog(): ValdevraCatalogDashboardThemeEntry[] {
    return Array.from(this.dashboardThemeCatalog.values());
  }

  getCatalogDashboardThemeEntry(themeId: string): ValdevraCatalogDashboardThemeEntry | undefined {
    return this.dashboardThemeCatalog.get(themeId);
  }

  getDashboardThemeById(themeId: string): ValdevraDashboardTheme | undefined {
    return this.dashboardThemes.get(themeId) ?? this.dashboardThemeCatalog.get(themeId)?.theme;
  }

  getAllDashboardThemes(): ValdevraDashboardTheme[] {
    return Array.from(this.dashboardThemes.values());
  }

  getActiveDashboardTheme(): ValdevraDashboardTheme {
    if (this.safeMode) {
      return (
        this.getDashboardThemeById(DEFAULT_DASHBOARD_THEME_ID) ??
        Array.from(this.dashboardThemes.values())[0]!
      );
    }
    const id = this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    return (
      this.getDashboardThemeById(id) ??
      this.getDashboardThemeById(DEFAULT_DASHBOARD_THEME_ID) ??
      Array.from(this.dashboardThemes.values())[0]!
    );
  }

  getUserDashboardThemeIds(userId = this.state.activeUserId): string[] {
    const raw = this.state.userDashboardThemeLibrary?.[userId];
    const base = Array.isArray(raw) && raw.length > 0 ? raw : [DEFAULT_DASHBOARD_THEME_ID];
    const result = new Set<string>(base.filter((id) => Boolean(this.getDashboardThemeById(id))));
    result.add(DEFAULT_DASHBOARD_THEME_ID);
    return Array.from(result);
  }

  async addDashboardThemeToAccount(
    themeId: string,
    userId = this.state.activeUserId
  ): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const theme = this.getDashboardThemeById(themeId);
    if (!theme) {
      this.addLog('warn', 'dashboard-theme', `Cannot install unknown dashboard theme "${themeId}".`);
      return false;
    }
    const existing = this.getUserDashboardThemeIds(userId);
    if (!existing.includes(themeId)) {
      this.state.userDashboardThemeLibrary = {
        ...(this.state.userDashboardThemeLibrary ?? {}),
        [userId]: [...existing, themeId],
      };
      await this.persist('THEME_CHANGED', `dashboard-install:${themeId}`);
      this.addLog('info', 'dashboard-theme', `Installed dashboard theme "${theme.manifest.name}".`);
      this.notify({
        title: `${theme.manifest.name} added to My Dashboard Themes`,
        description: 'Open Dashboard Themes to preview, activate, or configure it.',
        variant: 'success',
      });
      this.emit();
    }
    return true;
  }

  async removeDashboardThemeFromAccount(
    themeId: string,
    userId = this.state.activeUserId
  ): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const theme = this.getDashboardThemeById(themeId);
    if (theme?.manifest.isCoreFallback || themeId === DEFAULT_DASHBOARD_THEME_ID) {
      this.notify({
        title: 'Protected Fallback Theme',
        description: 'Classic CMS is required for Safe Mode recovery and cannot be removed.',
        variant: 'warning',
      });
      return false;
    }
    if ((this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID) === themeId) {
      this.notify({
        title: 'Cannot Remove Active Dashboard Theme',
        description: 'Switch to another dashboard theme before removing this one.',
        variant: 'warning',
      });
      return false;
    }
    const nextList = this.getUserDashboardThemeIds(userId).filter((id) => id !== themeId);
    this.state.userDashboardThemeLibrary = {
      ...(this.state.userDashboardThemeLibrary ?? {}),
      [userId]: nextList,
    };
    await this.persist('THEME_CHANGED', `dashboard-remove:${themeId}`);
    this.addLog('info', 'dashboard-theme', `Removed dashboard theme "${themeId}" from account.`);
    this.emit();
    return true;
  }

  async switchDashboardTheme(themeId: string): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const theme = this.getDashboardThemeById(themeId);
    if (!theme) {
      this.addLog('error', 'dashboard-theme', `Cannot activate missing dashboard theme "${themeId}".`);
      return false;
    }
    const currentId = this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    if (currentId !== themeId) {
      this.state.previousDashboardThemeId = currentId;
    }
    this.state.activeDashboardThemeId = themeId;
    const uid = this.state.activeUserId;
    const installed = this.getUserDashboardThemeIds(uid);
    if (!installed.includes(themeId)) {
      this.state.userDashboardThemeLibrary = {
        ...(this.state.userDashboardThemeLibrary ?? {}),
        [uid]: [...installed, themeId],
      };
    }
    if (!this.state.dashboardThemeConfigs?.[themeId]) {
      this.state.dashboardThemeConfigs = {
        ...(this.state.dashboardThemeConfigs ?? {}),
        [themeId]: { ...theme.configDefaults },
      };
    }
    this.syncActiveProjectWorkingBucket();
    await this.hooks.doAction('dashboardTheme:switched', {
      themeId,
      previousThemeId: currentId,
      themeName: theme.manifest.name,
    });
    await this.persist('THEME_CHANGED', `dashboard-switch:${themeId}`);
    this.addLog(
      'info',
      'dashboard-theme',
      `Switched active dashboard theme to "${theme.manifest.name}" (previous: "${currentId}").`
    );
    this.notify({
      title: `Dashboard switched to ${theme.manifest.name}`,
      description: 'You can roll back to the previous dashboard theme at any time.',
      variant: 'success',
    });
    this.emit();
    return true;
  }

  async rollbackDashboardTheme(): Promise<boolean> {
    const currentId = this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    const prevId = this.state.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    const targetId =
      prevId && prevId !== currentId && this.getDashboardThemeById(prevId)
        ? prevId
        : DEFAULT_DASHBOARD_THEME_ID;
    const ok = await this.switchDashboardTheme(targetId);
    if (ok) {
      const target = this.getDashboardThemeById(targetId);
      this.addLog(
        'info',
        'dashboard-theme',
        `Rolled back dashboard theme from "${currentId}" to "${targetId}".`
      );
      this.notify({
        title: `Rolled back to ${target?.manifest.name ?? targetId}`,
        variant: 'default',
      });
    }
    return ok;
  }

  getDashboardThemeConfig(themeId: string): ValdevraDashboardThemeConfig {
    const theme =
      this.getDashboardThemeById(themeId) ??
      this.getDashboardThemeById(DEFAULT_DASHBOARD_THEME_ID)!;
    const saved = (this.state.dashboardThemeConfigs?.[themeId] ?? {}) as Partial<ValdevraDashboardThemeConfig>;
    return {
      ...theme.configDefaults,
      ...saved,
    };
  }

  async updateDashboardThemeConfig(
    themeId: string,
    patch: Partial<ValdevraDashboardThemeConfig>
  ): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const merged = {
      ...this.getDashboardThemeConfig(themeId),
      ...patch,
    };
    const parsed = DashboardThemeConfigSchema.safeParse(merged);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid dashboard theme configuration: ${parsed.error.message}`,
        'INVALID_CUSTOMIZER'
      );
    }
    this.state.dashboardThemeConfigs = {
      ...(this.state.dashboardThemeConfigs ?? {}),
      [themeId]: parsed.data,
    };
    this.syncActiveProjectWorkingBucket();
    await this.persist('THEME_CHANGED', `dashboard-config:${themeId}`);
    this.addLog('info', 'dashboard-theme', `Updated configuration for dashboard theme "${themeId}".`);
    this.emit();
    return true;
  }

  async resetDashboardThemeConfig(themeId: string): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const theme = this.getDashboardThemeById(themeId);
    if (!theme) return false;
    this.state.dashboardThemeConfigs = {
      ...(this.state.dashboardThemeConfigs ?? {}),
      [themeId]: { ...theme.configDefaults },
    };
    this.syncActiveProjectWorkingBucket();
    await this.persist('THEME_CHANGED', `dashboard-reset:${themeId}`);
    this.emit();
    return true;
  }

  getDashboardPreferences(themeId: string): ValdevraDashboardPreferences {
    const theme =
      this.getDashboardThemeById(themeId) ??
      this.getDashboardThemeById(DEFAULT_DASHBOARD_THEME_ID)!;
    const saved = this.state.dashboardPreferences?.[themeId];
    if (!saved) {
      return {
        activePreset: theme.manifest.homePreset,
        widgetOrder: theme.defaultWidgets.map((w) => ({ ...w })),
      };
    }
    const existingIds = new Set(saved.widgetOrder.map((w) => w.id));
    const missing = theme.defaultWidgets.filter((w) => !existingIds.has(w.id));
    return {
      activePreset: saved.activePreset,
      widgetOrder: [...saved.widgetOrder.map((w) => ({ ...w })), ...missing.map((w) => ({ ...w }))],
    };
  }

  async updateDashboardPreferences(
    themeId: string,
    prefs: ValdevraDashboardPreferences
  ): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const parsed = DashboardPreferencesSchema.safeParse(prefs);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid dashboard widget preferences: ${parsed.error.message}`,
        'INVALID_CUSTOMIZER'
      );
    }
    this.state.dashboardPreferences = {
      ...(this.state.dashboardPreferences ?? {}),
      [themeId]: parsed.data,
    };
    await this.persist('THEME_CHANGED', `dashboard-prefs:${themeId}`);
    this.emit();
    return true;
  }

  async resetDashboardPreferences(themeId: string): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const nextMap = { ...(this.state.dashboardPreferences ?? {}) };
    delete nextMap[themeId];
    this.state.dashboardPreferences = nextMap;
    await this.persist('THEME_CHANGED', `dashboard-prefs-reset:${themeId}`);
    this.emit();
    return true;
  }

  getDashboardThemeLinkedPlugins(themeId: string): string[] {
    const raw = this.state.dashboardThemeLinkedPlugins?.[themeId];
    return Array.isArray(raw) ? [...raw] : [];
  }

  async activatePluginFromDashboardTheme(
    themeId: string,
    pluginId: string,
    options?: ActivatePluginOptions
  ): Promise<boolean> {
    if (!themeId || !pluginId) return false;
    if (!this.requirePermission('settings:write')) return false;
    if (this.isCoreSdkPluginId(pluginId)) {
      this.notify({
        title: 'Core SDK Pro Module Protected',
        description: `"${pluginId}" cannot be linked to a dashboard theme.`,
        variant: 'warning',
      });
      return false;
    }
    if (!this.getUserPluginIds().includes(pluginId)) {
      await this.addPluginToAccount(pluginId);
    }
    const alreadyActive = this.state.enabledPlugins.includes(pluginId);
    const ok = alreadyActive ? true : await this.activatePlugin(pluginId, options);
    if (!ok || !this.state.enabledPlugins.includes(pluginId)) return false;

    const currentMap = this.state.dashboardThemeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    if (!existing.includes(pluginId)) {
      this.state.dashboardThemeLinkedPlugins = {
        ...currentMap,
        [themeId]: [...existing, pluginId],
      };
      this.syncActiveProjectWorkingBucket();
      await this.persist('PLUGIN_TOGGLED', `dash-link:${themeId}:${pluginId}`);
      this.addLog(
        'info',
        'dashboard-theme',
        `Linked plugin "${pluginId}" to dashboard theme "${themeId}".`
      );
      this.emit();
    }
    return true;
  }

  async unlinkPluginFromDashboardTheme(
    themeId: string,
    pluginId: string,
    options?: { deactivate?: boolean }
  ): Promise<void> {
    if (!this.requirePermission('settings:write')) return;
    const currentMap = this.state.dashboardThemeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    if (existing.includes(pluginId)) {
      const nextMap = { ...currentMap };
      const filtered = existing.filter((id) => id !== pluginId);
      if (filtered.length > 0) {
        nextMap[themeId] = filtered;
      } else {
        delete nextMap[themeId];
      }
      this.state.dashboardThemeLinkedPlugins = nextMap;
      this.syncActiveProjectWorkingBucket();
      await this.persist('PLUGIN_TOGGLED', `dash-unlink:${themeId}:${pluginId}`);
      this.emit();
    }
    if (options?.deactivate && this.state.enabledPlugins.includes(pluginId)) {
      await this.deactivatePlugin(pluginId);
    }
  }

  async installRecommendedPluginsForDashboardTheme(
    themeId: string,
    pluginIds: readonly string[],
    options?: { silent?: boolean }
  ): Promise<{ activated: string[]; alreadyActiveLinked: string[]; failed: string[] }> {
    const activated: string[] = [];
    const alreadyActiveLinked: string[] = [];
    const failed: string[] = [];

    if (!this.requirePermission('settings:write')) {
      return { activated, alreadyActiveLinked, failed: [...pluginIds] };
    }

    for (const pluginId of pluginIds) {
      const wasActive = this.state.enabledPlugins.includes(pluginId);
      const ok = await this.activatePluginFromDashboardTheme(themeId, pluginId);
      if (!ok) {
        failed.push(pluginId);
      } else if (wasActive) {
        alreadyActiveLinked.push(pluginId);
      } else {
        activated.push(pluginId);
      }
    }

    if (!options?.silent && (activated.length > 0 || alreadyActiveLinked.length > 0)) {
      this.notify({
        title: 'Dashboard plugins ready',
        description: `${activated.length} activated${alreadyActiveLinked.length > 0 ? `, ${alreadyActiveLinked.length} linked` : ''}${failed.length > 0 ? `, ${failed.length} skipped` : ''} inside dashboard theme settings.`,
        variant: failed.length > 0 ? 'warning' : 'success',
      });
      this.emit();
    }

    return { activated, alreadyActiveLinked, failed };
  }

  getPluginSettingsConfig(pluginId: string): ValdevraSettingsConfig | null {
    for (const cfg of this.settingsSchemas.values()) {
      if (cfg.registeredBy === pluginId || cfg.id === pluginId) {
        return cfg;
      }
    }
    const catalogEntry = this.pluginCatalog.get(pluginId) ?? this.corePluginCatalog.get(pluginId);
    if (catalogEntry?.settingsConfig) {
      return {
        ...(catalogEntry.settingsConfig as ValdevraSettingsConfig),
        registeredBy: pluginId,
      };
    }
    return null;
  }

  getPluginSettingsValues(pluginId: string): Record<string, unknown> {
    const cfg = this.getPluginSettingsConfig(pluginId);
    const key = cfg?.id ?? pluginId;
    return {
      ...((cfg?.defaults as Record<string, unknown> | undefined) ?? {}),
      ...(this.state.pluginSettings[key] ?? {}),
    };
  }

  private findSettingsSchemaById(schemaId: string): ValdevraSettingsConfig | null {
    const live = this.settingsSchemas.get(schemaId);
    if (live) return live;
    for (const entry of [...this.pluginCatalog.values(), ...this.corePluginCatalog.values()]) {
      if (entry.settingsConfig && (entry.settingsConfig.id === schemaId || entry.id === schemaId)) {
        return {
          ...(entry.settingsConfig as ValdevraSettingsConfig),
          registeredBy: entry.id,
        };
      }
    }
    return null;
  }

  async updatePluginSettings(schemaId: string, patch: Record<string, unknown>): Promise<void> {
    const schemaCfg = this.findSettingsSchemaById(schemaId);
    let next: Record<string, unknown> = {
      ...((schemaCfg?.defaults as Record<string, unknown> | undefined) ?? {}),
      ...(this.state.pluginSettings[schemaId] ?? {}),
      ...patch,
    };
    if (schemaCfg) {
      const parsed = safeParseSettingsSchema(schemaCfg.schema, next);
      if (!parsed.success) {
        throw new ValdevraError(`Settings validation failed: ${parsed.error.message}`, 'INVALID_SETTINGS');
      }
      next = parsed.data as Record<string, unknown>;
    }
    const updatedSettingsMap: Record<string, Record<string, unknown>> = {
      ...this.state.pluginSettings,
      [schemaId]: next,
    };

    // Bidirectional compatibility bridge between unified valdevra-core-pro
    // and legacy sub-module keys (valdevra-core-content / valdevra-core-admin)
    if (schemaId === 'valdevra-core-pro') {
      updatedSettingsMap['valdevra-core-content'] = {
        ...(this.state.pluginSettings['valdevra-core-content'] ?? {}),
        ...(next.autoTrimSlugs !== undefined ? { autoTrimSlugs: next.autoTrimSlugs } : {}),
        ...(next.defaultExcerptLength !== undefined ? { defaultExcerptLength: next.defaultExcerptLength } : {}),
        ...(next.enableCodeLineNumbers !== undefined ? { enableCodeLineNumbers: next.enableCodeLineNumbers } : {}),
        ...(next.defaultBlockType !== undefined ? { defaultBlockType: next.defaultBlockType } : {}),
      };
      updatedSettingsMap['valdevra-core-admin'] = {
        ...(this.state.pluginSettings['valdevra-core-admin'] ?? {}),
        ...(next.enforceRevisionNotes !== undefined ? { enforceRevisionNotes: next.enforceRevisionNotes } : {}),
        ...(next.maxRevisionsPerEntry !== undefined ? { maxRevisionsPerEntry: next.maxRevisionsPerEntry } : {}),
        ...(next.defaultContentStatus !== undefined ? { defaultContentStatus: next.defaultContentStatus } : {}),
      };
    } else if (schemaId === 'valdevra-core-content' || schemaId === 'valdevra-core-admin') {
      const coreProSchema = this.findSettingsSchemaById('valdevra-core-pro');
      updatedSettingsMap['valdevra-core-pro'] = {
        ...((coreProSchema?.defaults as Record<string, unknown> | undefined) ?? {}),
        ...(this.state.pluginSettings['valdevra-core-pro'] ?? {}),
        ...next,
      };
    }

    this.state.pluginSettings = updatedSettingsMap;
    if (schemaId === 'valdevra-core-pro' && typeof next.hookRecursionMaxDepth === 'number') {
      this.hooks.setMaxDepth(next.hookRecursionMaxDepth);
    }
    await this.hooks.doAction('settings:updated', { schemaId, settings: next });
    await this.persist('STATE_UPDATED', schemaId);
    this.emit();
  }

  // Personal Account Plugin & Theme Libraries (Catalog items are immutable)
  getUserPluginIds(userId = this.state.activeUserId): string[] {
    const lib = this.state.userPluginLibrary?.[userId];
    if (Array.isArray(lib)) return lib;
    return Array.from(new Set(['valdevra-core-pro', ...this.state.installedPlugins]));
  }

  getUserHiddenPluginIds(userId = this.state.activeUserId): string[] {
    return this.state.userHiddenPlugins?.[userId] ?? [];
  }

  getUserThemeIds(userId = this.state.activeUserId): string[] {
    const lib = this.state.userThemeLibrary?.[userId];
    if (Array.isArray(lib)) return lib;
    return Array.from(new Set(['valdevra-core-theme', this.state.activeThemeId, ...Array.from(this.themes.keys())]));
  }

  private getPluginDisplayName(pluginId: string): string {
    return (
      this.plugins.get(pluginId)?.manifest.name ??
      this.pluginCatalog.get(pluginId)?.plugin.manifest.name ??
      pluginId
    );
  }

  async addPluginToAccount(pluginId: string, userId = this.state.activeUserId): Promise<boolean> {
    if (this.isCoreSdkPluginId(pluginId)) {
      this.notify({
        title: 'Exclusive Core SDK Pro Module',
        description: `"${pluginId}" belongs exclusively to ValdevraCMS Core Pro, not My Plugins.`,
        variant: 'warning',
      });
      return false;
    }
    const plugin = await this.ensurePluginLoaded(pluginId);
    if (!plugin) {
      this.notify({
        title: `Plugin "${pluginId}" unavailable`,
        description: 'Not found in plugin catalog or registry.',
        variant: 'error',
      });
      return false;
    }

    const catalogEntry = this.pluginCatalog.get(pluginId);
    if (catalogEntry?.settingsConfig) {
      const sid = catalogEntry.settingsConfig.id;
      if (!this.state.pluginSettings[sid]) {
        this.state.pluginSettings = {
          ...this.state.pluginSettings,
          [sid]: { ...(catalogEntry.settingsConfig.defaults as Record<string, unknown>) },
        };
      }
    }

    const existing = this.getUserPluginIds(userId);
    if (!existing.includes(pluginId)) {
      this.state.userPluginLibrary = {
        ...(this.state.userPluginLibrary ?? {}),
        [userId]: [...existing, pluginId],
      };
    }

    await this.persist('STATE_UPDATED', `library:add:${pluginId}`);
    this.addLog('info', 'library', `Added plugin "${pluginId}" to account "${userId}" (inactive).`);
    this.notify({
      title: `${plugin.manifest.name} added to your account`,
      description: 'Added as Inactive. Configure settings or activate anytime.',
      variant: 'success',
    });
    this.emit();
    return true;
  }

  async removePluginFromAccount(pluginId: string, userId = this.state.activeUserId): Promise<boolean> {
    const plugin = this.plugins.get(pluginId) ?? this.pluginCatalog.get(pluginId)?.plugin;
    const isCore = Boolean(plugin?.manifest.isCoreModule || this.pluginCatalog.get(pluginId)?.isCore);
    if (isCore) {
      this.notify({
        title: 'Core module protected',
        description: `"${plugin?.manifest.name ?? pluginId}" cannot be removed from your account.`,
        variant: 'warning',
      });
      return false;
    }

    if (this.state.enabledPlugins.includes(pluginId)) {
      await this.deactivatePlugin(pluginId);
    }

    if (plugin?.onUninstall) {
      try {
        await plugin.onUninstall(this.createApiFor(plugin));
      } catch (err) {
        this.addLog(
          'warn',
          pluginId,
          'Error during plugin.onUninstall(); continuing account removal.',
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    const nextLib = this.getUserPluginIds(userId).filter((id) => id !== pluginId);
    const nextHidden = this.getUserHiddenPluginIds(userId).filter((id) => id !== pluginId);
    this.state.userPluginLibrary = {
      ...(this.state.userPluginLibrary ?? {}),
      [userId]: nextLib,
    };
    this.state.userHiddenPlugins = {
      ...(this.state.userHiddenPlugins ?? {}),
      [userId]: nextHidden,
    };
    if (this.state.pluginVersions && pluginId in this.state.pluginVersions) {
      const nextVersions = { ...this.state.pluginVersions };
      delete nextVersions[pluginId];
      this.state.pluginVersions = nextVersions;
    }

    await this.persist('STATE_UPDATED', `library:remove:${pluginId}`);
    this.addLog('info', 'library', `Removed plugin "${pluginId}" from account "${userId}" (catalog preserved).`);
    this.notify({
      title: `${this.getPluginDisplayName(pluginId)} removed from your account`,
      description: 'Remains available in the default Plugin Catalog database.',
    });
    this.emit();
    return true;
  }

  async hidePluginForUser(pluginId: string, userId = this.state.activeUserId): Promise<void> {
    const hidden = this.getUserHiddenPluginIds(userId);
    if (!hidden.includes(pluginId)) {
      this.state.userHiddenPlugins = {
        ...(this.state.userHiddenPlugins ?? {}),
        [userId]: [...hidden, pluginId],
      };
      await this.persist('STATE_UPDATED', `library:hide:${pluginId}`);
      this.notify({
        title: `${this.getPluginDisplayName(pluginId)} hidden`,
        description: 'Use "Hidden" filter in My Plugins to reveal it anytime.',
      });
      this.emit();
    }
  }

  async unhidePluginForUser(pluginId: string, userId = this.state.activeUserId): Promise<void> {
    const hidden = this.getUserHiddenPluginIds(userId);
    if (hidden.includes(pluginId)) {
      this.state.userHiddenPlugins = {
        ...(this.state.userHiddenPlugins ?? {}),
        [userId]: hidden.filter((id) => id !== pluginId),
      };
      await this.persist('STATE_UPDATED', `library:unhide:${pluginId}`);
      this.notify({
        title: `${this.getPluginDisplayName(pluginId)} is visible again`,
        variant: 'success',
      });
      this.emit();
    }
  }

  async addThemeToAccount(themeId: string, userId = this.state.activeUserId): Promise<boolean> {
    const theme = await this.ensureThemeLoaded(themeId);
    if (!theme) {
      this.notify({
        title: `Theme "${themeId}" unavailable`,
        description: 'Not found in theme catalog or registry.',
        variant: 'error',
      });
      return false;
    }

    if (!this.state.themeCustomizers[themeId]) {
      this.state.themeCustomizers = {
        ...this.state.themeCustomizers,
        [themeId]: { ...(theme.customizerDefaults as Record<string, unknown>) },
      };
    }

    const existing = this.getUserThemeIds(userId);
    if (!existing.includes(themeId)) {
      this.state.userThemeLibrary = {
        ...(this.state.userThemeLibrary ?? {}),
        [userId]: [...existing, themeId],
      };
    }

    await this.persist('STATE_UPDATED', `theme-library:add:${themeId}`);
    this.addLog('info', 'theme-library', `Added theme "${themeId}" to account "${userId}".`);
    this.notify({
      title: `${theme.manifest.name} added to your account`,
      description: 'Configure theme settings or activate it from My Themes.',
      variant: 'success',
    });
    this.emit();
    return true;
  }

  async removeThemeFromAccount(themeId: string, userId = this.state.activeUserId): Promise<boolean> {
    const isCore = themeId === 'valdevra-core-theme' || Boolean(this.themeCatalog.get(themeId)?.isCore);
    if (isCore) {
      this.notify({
        title: 'Core theme protected',
        description: 'Valdevra Core Fallback cannot be removed.',
        variant: 'warning',
      });
      return false;
    }
    if (this.state.activeThemeId === themeId) {
      this.notify({
        title: 'Cannot remove active theme',
        description: 'Switch to another theme first.',
        variant: 'warning',
      });
      return false;
    }

    const nextThemes = this.getUserThemeIds(userId).filter((id) => id !== themeId);
    this.state.userThemeLibrary = {
      ...(this.state.userThemeLibrary ?? {}),
      [userId]: nextThemes,
    };

    await this.persist('STATE_UPDATED', `theme-library:remove:${themeId}`);
    this.addLog('info', 'theme-library', `Removed theme "${themeId}" from account "${userId}" (catalog preserved).`);
    this.notify({
      title: `${this.getThemeById(themeId)?.manifest.name ?? themeId} removed from your account`,
      description: 'Remains available in the default Theme Catalog database.',
    });
    this.emit();
    return true;
  }

  async updateSiteSettings(patch: Partial<ValdevraSiteSettings>): Promise<void> {
    this.state.siteSettings = { ...this.state.siteSettings, ...patch };
    await this.persist('STATE_UPDATED', 'site-settings');
    this.emit();
  }

  // Visual External API Allowlist (empty by default — NO hardcoded backend external APIs)
  listExternalApis(): ValdevraExternalApiConfig[] {
    return structuredClone(this.state.externalApis ?? []);
  }

  getAllowedExternalApis(): ValdevraExternalApiConfig[] {
    return structuredClone((this.state.externalApis ?? []).filter((item) => item.enabled));
  }

  isExternalApiAllowed(url: string): boolean {
    return isUrlAllowedByExternalApis(url, this.state.externalApis ?? []);
  }

  async addExternalApi(input: {
    name: string;
    baseUrl: string;
    allowedMethods?: ValdevraExternalApiMethod[];
    description?: string;
    enabled?: boolean;
  }): Promise<
    | { ok: true; entry: ValdevraExternalApiConfig }
    | { ok: false; error: string }
  > {
    if (!this.can('settings:write')) {
      return {
        ok: false,
        error: 'Permission denied: only administrators with "settings:write" can add external APIs.',
      };
    }

    const rawUrl = typeof input.baseUrl === 'string' ? input.baseUrl.trim() : '';
    if (!isSafeExternalApiUrl(rawUrl)) {
      return {
        ok: false,
        error:
          'Only public HTTPS URLs without embedded credentials are allowed (localhost and private networks are blocked).',
      };
    }

    const normalizedUrl = normalizeExternalApiBaseUrl(rawUrl);
    const current = this.state.externalApis ?? [];
    if (current.length >= 50) {
      return {
        ok: false,
        error: 'Maximum of 50 visual external API allowlist entries reached.',
      };
    }
    if (current.some((item) => normalizeExternalApiBaseUrl(item.baseUrl) === normalizedUrl)) {
      return {
        ok: false,
        error: `External API "${normalizedUrl}" is already registered in Settings.`,
      };
    }

    const candidate: ValdevraExternalApiConfig = {
      id: `ext-api-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      baseUrl: normalizedUrl,
      allowedMethods: Array.from(
        new Set(input.allowedMethods && input.allowedMethods.length > 0 ? input.allowedMethods : (['GET'] as ValdevraExternalApiMethod[]))
      ),
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      enabled: input.enabled ?? true,
      createdAt: new Date().toISOString(),
    };

    const parsed = ExternalApiConfigSchemaZod.safeParse(candidate);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid external API configuration.',
      };
    }

    this.state.externalApis = [...current, parsed.data];
    await this.persist('STATE_UPDATED', `external-api:add:${parsed.data.id}`);
    this.addLog(
      'info',
      'external-apis',
      `Added visual external API allowlist entry "${parsed.data.name}" (${parsed.data.baseUrl}).`
    );
    this.notify({
      title: `Added external API "${parsed.data.name}"`,
      description: parsed.data.baseUrl,
      variant: 'success',
    });
    this.emit();
    return { ok: true, entry: structuredClone(parsed.data) };
  }

  async toggleExternalApi(id: string, enabled: boolean): Promise<boolean> {
    if (!this.can('settings:write')) {
      this.notify({
        title: 'Permission denied',
        description: 'Only administrators with settings write access can change external APIs.',
        variant: 'error',
      });
      return false;
    }
    const current = this.state.externalApis ?? [];
    const target = current.find((item) => item.id === id);
    if (!target) return false;
    this.state.externalApis = current.map((item) =>
      item.id === id ? { ...item, enabled } : item
    );
    await this.persist('STATE_UPDATED', `external-api:toggle:${id}`);
    this.addLog(
      'info',
      'external-apis',
      `${enabled ? 'Enabled' : 'Disabled'} external API "${target.name}".`
    );
    this.emit();
    return true;
  }

  async removeExternalApi(id: string): Promise<boolean> {
    if (!this.can('settings:write')) {
      this.notify({
        title: 'Permission denied',
        description: 'Only administrators with settings write access can remove external APIs.',
        variant: 'error',
      });
      return false;
    }
    const current = this.state.externalApis ?? [];
    const target = current.find((item) => item.id === id);
    if (!target) return false;
    this.state.externalApis = current.filter((item) => item.id !== id);
    await this.persist('STATE_UPDATED', `external-api:remove:${id}`);
    this.addLog('info', 'external-apis', `Removed external API "${target.name}".`);
    this.notify({
      title: `Removed external API "${target.name}"`,
      description: target.baseUrl,
    });
    this.emit();
    return true;
  }

  // Content Engine Operations
  async queryEntries(typeId: string, filter?: ValdevraContentQueryFilter): Promise<ValdevraContentEntry[]> {
    const cacheKey = `entries:query:${typeId}:${JSON.stringify(filter ?? {})}`;
    const result = await this.queryClient.fetchQuery(
      cacheKey,
      async () => {
        let list = this.state.entries.filter((e) => (typeId === '*' ? true : e.typeId === typeId));
        if (filter?.status && filter.status !== 'all') {
          list = list.filter((e) => e.status === filter.status);
        }
        if (filter?.slug) {
          list = list.filter((e) => e.slug === filter.slug);
        }
        if (filter?.authorId) {
          list = list.filter((e) => e.authorId === filter.authorId);
        }
        if (filter?.search) {
          const q = filter.search.toLowerCase();
          list = list.filter(
            (e) =>
              e.title.toLowerCase().includes(q) ||
              e.slug.toLowerCase().includes(q) ||
              JSON.stringify(e.fields).toLowerCase().includes(q)
          );
        }
        list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const offset = filter?.offset ?? 0;
        const limit = filter?.limit ?? list.length;
        return list.slice(offset, offset + limit);
      },
      { staleTimeMs: 5_000 }
    );
    return [...result.data];
  }

  async getEntryById(entryId: string): Promise<ValdevraContentEntry | null> {
    return this.state.entries.find((e) => e.id === entryId) ?? null;
  }

  async saveEntry(
    input: Partial<ValdevraContentEntry> & { typeId: string; title: string; slug: string },
    revisionNote?: string
  ): Promise<ValdevraContentEntry> {
    if (!this.can('content:write')) {
      throw new Error('Permission denied: content:write is required to save content entries.');
    }
    const now = new Date().toISOString();
    const coreProCfg = this.state.pluginSettings['valdevra-core-pro'] as
      | {
          autoTrimSlugs?: boolean;
          autoGenerateExcerpt?: boolean;
          defaultExcerptLength?: number;
          maxRevisionsPerEntry?: number;
          defaultContentStatus?: 'draft' | 'published';
          enforceRevisionNotes?: boolean;
        }
      | undefined;
    const contentCfg = this.state.pluginSettings['valdevra-core-content'] as
      | { autoTrimSlugs?: boolean; defaultExcerptLength?: number }
      | undefined;
    const adminCfg = this.state.pluginSettings['valdevra-core-admin'] as
      | { defaultContentStatus?: 'draft' | 'published'; enforceRevisionNotes?: boolean }
      | undefined;
    const enforceNotes = Boolean(
      coreProCfg?.enforceRevisionNotes ?? adminCfg?.enforceRevisionNotes ?? false
    );
    if (enforceNotes && (!revisionNote || !revisionNote.trim())) {
      throw new ValdevraError(
        'Admin Governance requires a non-empty revision note before saving content.',
        VALDEVRA_ERROR_CODES.VALIDATION_ERROR,
        'valdevra-core-pro'
      );
    }
    const defaultStatus =
      coreProCfg?.defaultContentStatus ?? adminCfg?.defaultContentStatus ?? 'draft';
    const autoTrim =
      coreProCfg?.autoTrimSlugs !== undefined
        ? coreProCfg.autoTrimSlugs
        : contentCfg?.autoTrimSlugs !== false;
    const rawSlug = autoTrim ? input.slug.trim() : input.slug;
    const normalizedSlug = rawSlug.startsWith('/') ? rawSlug : `/${rawSlug || 'entry'}`;
    const existing = input.id ? this.state.entries.find((e) => e.id === input.id) : undefined;
    const resolvedNewStatus = input.status ?? defaultStatus;

    let candidate: ValdevraContentEntry = existing
      ? {
          ...existing,
          ...input,
          slug: normalizedSlug,
          fields: input.fields ?? existing.fields,
          blocks: input.blocks ?? existing.blocks,
          i18n: input.i18n ?? existing.i18n,
          updatedAt: now,
        }
      : {
          id: input.id ?? `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          typeId: input.typeId,
          title: input.title,
          slug: normalizedSlug,
          status: resolvedNewStatus,
          scheduledAt: input.scheduledAt,
          publishedAt: resolvedNewStatus === 'published' ? now : undefined,
          authorId: input.authorId ?? this.state.activeUserId,
          fields: input.fields ?? {},
          blocks: input.blocks ?? [],
          i18n: input.i18n ?? {},
          revisions: [],
          createdAt: now,
          updatedAt: now,
        };

    if (candidate.status === 'published' && !candidate.publishedAt) {
      candidate.publishedAt = now;
    }

    // Optional Core Pro auto-excerpt helper when enabled inside Content & Blocks settings
    if (coreProCfg?.autoGenerateExcerpt === true) {
      const currentExcerpt = String(candidate.fields?.excerpt ?? '').trim();
      if (!currentExcerpt && Array.isArray(candidate.blocks) && candidate.blocks.length > 0) {
        const plainText = candidate.blocks
          .filter((b) => b.type === 'paragraph' || b.type === 'quote')
          .map((b) => String(b.data?.text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .join(' ');
        if (plainText) {
          const maxLen =
            typeof coreProCfg.defaultExcerptLength === 'number' && Number.isFinite(coreProCfg.defaultExcerptLength)
              ? Math.min(320, Math.max(60, Math.floor(coreProCfg.defaultExcerptLength)))
              : 160;
          const autoExcerpt =
            plainText.length > maxLen ? `${plainText.slice(0, maxLen - 1).trimEnd()}…` : plainText;
          candidate = {
            ...candidate,
            fields: { ...candidate.fields, excerpt: autoExcerpt },
          };
        }
      }
    }

    candidate = await this.hooks.applyFiltersAsync('content:beforeSave', candidate);

    // Append revision snapshot with monotonically increasing version number
    const latestVersion = existing?.revisions[0]?.version ?? existing?.revisions.length ?? 0;
    const nextVersion = latestVersion + 1;

    const revVaultActive = this.isCorePluginActive('valdevra-core-revisions-pro');
    const revVaultSvc = revVaultActive
      ? (this.services.get('core:revisions-vault')?.impl as
          | {
              diffFields?: (prev: Record<string, unknown>, next: Record<string, unknown>) => string[];
              formatTag?: (version: number) => string;
              getRetentionPolicy?: () => {
                autoPrune: boolean;
                maxRetained: number;
                protectPublished: boolean;
                requirePublishNote: boolean;
                snapshotTagPrefix: string;
              };
            }
          | undefined)
      : undefined;
    const vaultPolicy = revVaultSvc?.getRetentionPolicy?.();
    const diffFieldsList =
      existing && revVaultSvc?.diffFields
        ? revVaultSvc.diffFields(existing.fields ?? {}, candidate.fields ?? {})
        : [];
    const baseNote = revisionNote ?? (existing ? 'Content updated' : 'Created entry');
    const enhancedNote =
      revVaultActive && revVaultSvc?.formatTag
        ? `[${revVaultSvc.formatTag(nextVersion)}] ${baseNote}${
            diffFieldsList.length > 0 ? ` (${diffFieldsList.join(', ')})` : ''
          }`
        : baseNote;

    const rev: ValdevraContentRevision = {
      id: `rev-${Date.now()}-${nextVersion}`,
      entryId: candidate.id,
      version: nextVersion,
      title: candidate.title,
      slug: candidate.slug,
      status: candidate.status,
      fields: structuredClone(candidate.fields),
      blocks: structuredClone(candidate.blocks),
      i18n: structuredClone(candidate.i18n),
      authorId: this.state.activeUserId,
      note: enhancedNote,
      createdAt: now,
    };
    const govCfg = this.state.pluginSettings['valdevra-core-admin'] as
      | { maxRevisionsPerEntry?: number }
      | undefined;
    const rawMaxRevisions =
      vaultPolicy?.maxRetained ?? coreProCfg?.maxRevisionsPerEntry ?? govCfg?.maxRevisionsPerEntry;
    const maxRevisions =
      typeof rawMaxRevisions === 'number' && Number.isFinite(rawMaxRevisions)
        ? Math.min(100, Math.max(5, Math.floor(rawMaxRevisions)))
        : 25;

    const allRevs = [rev, ...(existing?.revisions ?? [])];
    let prunedRevs = allRevs;
    if (!vaultPolicy || vaultPolicy.autoPrune) {
      if (vaultPolicy?.protectPublished && allRevs.length > maxRevisions) {
        const sliced = allRevs.slice(0, maxRevisions);
        const slicedIds = new Set(sliced.map((r) => r.id));
        const protectedPublished = allRevs.filter(
          (r) => !slicedIds.has(r.id) && r.status === 'published'
        );
        prunedRevs = [...sliced, ...protectedPublished];
      } else {
        prunedRevs = allRevs.slice(0, maxRevisions);
      }
    }

    candidate = {
      ...candidate,
      revisions: prunedRevs,
    };

    if (existing) {
      this.state.entries = this.state.entries.map((e) => (e.id === candidate.id ? candidate : e));
    } else {
      this.state.entries = [candidate, ...this.state.entries];
    }

    this.queryClient.invalidate('entries:');
    await this.hooks.doAction('content:afterSave', candidate);
    await this.persist('CONTENT_SAVED', candidate.id);
    this.emit();
    return candidate;
  }

  async rollbackEntryRevision(entryId: string, revisionId: string): Promise<ValdevraContentEntry | null> {
    if (!this.can('content:write')) {
      throw new Error('Permission denied: content:write is required to roll back entry revisions.');
    }
    const entry = this.state.entries.find((e) => e.id === entryId);
    if (!entry) return null;
    const rev = entry.revisions.find((r) => r.id === revisionId);
    if (!rev) return null;

    return this.saveEntry(
      {
        ...entry,
        title: rev.title,
        slug: rev.slug,
        status: rev.status,
        fields: structuredClone(rev.fields),
        blocks: structuredClone(rev.blocks),
        i18n: structuredClone(rev.i18n ?? {}),
      },
      `Rolled back to v${rev.version}`
    );
  }

  async deleteEntry(entryId: string): Promise<void> {
    if (!this.can('content:write')) {
      throw new Error('Permission denied: content:write is required to delete content entries.');
    }
    const existing = this.state.entries.find((e) => e.id === entryId);
    this.state.entries = this.state.entries.filter((e) => e.id !== entryId);
    this.queryClient.invalidate('entries:');
    await this.hooks.doAction('content:afterDelete', {
      entryId,
      entry: existing ?? null,
    });
    await this.persist('CONTENT_SAVED', entryId);
    this.emit();
  }

  async saveCustomContentType(schema: ValdevraContentTypeSchema): Promise<void> {
    if (!this.can('content:schema')) {
      throw new Error('Permission denied: content:schema is required to modify content types.');
    }
    this.contentTypes.set(schema.id, schema);
    const exists = this.state.contentTypes.some((ct) => ct.id === schema.id);
    this.state.contentTypes = exists
      ? this.state.contentTypes.map((ct) => (ct.id === schema.id ? schema : ct))
      : [...this.state.contentTypes, schema];
    await this.persist('STATE_UPDATED', `contentType:${schema.id}`);
    this.emit();
  }

  async deleteCustomContentType(typeId: string): Promise<void> {
    if (!this.can('content:schema')) {
      throw new Error('Permission denied: content:schema is required to delete content types.');
    }
    this.contentTypes.delete(typeId);
    this.state.contentTypes = this.state.contentTypes.filter((ct) => ct.id !== typeId);
    await this.persist('STATE_UPDATED', `contentType:${typeId}`);
    this.emit();
  }

  // Media Library
  async addMediaItem(item: Omit<ValdevraMediaItem, 'id' | 'createdAt'>): Promise<ValdevraMediaItem> {
    if (!this.can('media:write')) {
      throw new Error('Permission denied: media:write is required to upload media items.');
    }
    const filtered = await this.hooks.applyFiltersAsync('media:beforeAdd', item);
    const created: ValdevraMediaItem = {
      ...filtered,
      id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.state.media = [created, ...this.state.media];
    await this.hooks.doAction('media:afterAdd', created);
    await this.persist('STATE_UPDATED', 'media');
    this.emit();
    return created;
  }

  async updateMediaItem(
    mediaId: string,
    patch: Partial<Pick<ValdevraMediaItem, 'filename' | 'alt'>>
  ): Promise<ValdevraMediaItem | null> {
    if (!this.can('media:write')) {
      throw new Error('Permission denied: media:write is required to update media metadata.');
    }
    const existing = this.state.media.find((m) => m.id === mediaId);
    if (!existing) return null;
    const nextFilename =
      typeof patch.filename === 'string' && patch.filename.trim()
        ? patch.filename.trim()
        : existing.filename;
    const nextAlt = typeof patch.alt === 'string' ? patch.alt.trim() : existing.alt;
    const updated: ValdevraMediaItem = {
      ...existing,
      filename: nextFilename,
      alt: nextAlt,
    };
    this.state.media = this.state.media.map((m) => (m.id === mediaId ? updated : m));
    await this.persist('STATE_UPDATED', 'media');
    this.emit();
    return updated;
  }

  async deleteMediaItem(mediaId: string): Promise<void> {
    if (!this.can('media:write')) {
      throw new Error('Permission denied: media:write is required to delete media items.');
    }
    this.state.media = this.state.media.filter((m) => m.id !== mediaId);
    await this.persist('STATE_UPDATED', 'media');
    this.emit();
  }

  async bulkUpdateEntriesStatus(
    entryIds: string[],
    status: ValdevraContentEntry['status']
  ): Promise<{ updatedCount: number }> {
    if (!this.can('content:write')) {
      throw new Error('Permission denied: content:write is required for bulk status updates.');
    }
    const idSet = new Set(entryIds);
    const now = new Date().toISOString();
    let updatedCount = 0;
    this.state.entries = this.state.entries.map((entry) => {
      if (!idSet.has(entry.id) || entry.status === status) return entry;
      updatedCount += 1;
      const nextVersion = (entry.revisions[0]?.version ?? entry.revisions.length) + 1;
      const rev: ValdevraContentRevision = {
        id: `rev-${Date.now()}-${nextVersion}-${Math.random().toString(36).slice(2, 5)}`,
        entryId: entry.id,
        version: nextVersion,
        title: entry.title,
        slug: entry.slug,
        status,
        fields: structuredClone(entry.fields),
        blocks: structuredClone(entry.blocks),
        i18n: structuredClone(entry.i18n),
        authorId: this.state.activeUserId,
        note: `Bulk status changed to ${status}`,
        createdAt: now,
      };
      return {
        ...entry,
        status,
        updatedAt: now,
        publishedAt: status === 'published' ? (entry.publishedAt ?? now) : entry.publishedAt,
        revisions: [rev, ...entry.revisions].slice(0, 20),
      };
    });
    if (updatedCount > 0) {
      await this.hooks.doAction('content:bulkStatusChanged', { entryIds, status, updatedCount });
      await this.persist('STATE_UPDATED', 'entries');
      this.emit();
    }
    return { updatedCount };
  }

  async bulkDeleteEntries(entryIds: string[]): Promise<{ deletedCount: number }> {
    if (!this.can('content:write')) {
      throw new Error('Permission denied: content:write is required for bulk deletion.');
    }
    const idSet = new Set(entryIds);
    const before = this.state.entries.length;
    this.state.entries = this.state.entries.filter((e) => !idSet.has(e.id));
    const deletedCount = before - this.state.entries.length;
    if (deletedCount > 0) {
      await this.persist('STATE_UPDATED', 'entries');
      this.emit();
    }
    return { deletedCount };
  }

  // Menus
  async saveMenu(menu: ValdevraMenu): Promise<void> {
    if (!this.can('menus:write')) {
      throw new Error('Permission denied: menus:write is required to save navigation menus.');
    }
    const exists = this.state.menus.some((m) => m.id === menu.id);
    const updated: ValdevraMenu = { ...menu, updatedAt: new Date().toISOString() };
    this.state.menus = exists
      ? this.state.menus.map((m) => (m.id === menu.id ? updated : m))
      : [...this.state.menus, updated];
    await this.persist('STATE_UPDATED', 'menus');
    this.emit();
  }

  async deleteMenu(menuId: string): Promise<void> {
    if (!this.can('menus:write')) {
      throw new Error('Permission denied: menus:write is required to delete navigation menus.');
    }
    this.state.menus = this.state.menus.filter((m) => m.id !== menuId);
    await this.persist('STATE_UPDATED', 'menus');
    this.emit();
  }

  // RBAC & Users
  getCurrentUser(): ValdevraUser | null {
    return this.state.users.find((u) => u.id === this.state.activeUserId) ?? null;
  }

  can(permission: string): boolean {
    const user = this.getCurrentUser();
    if (!user || user.status !== 'active') return false;
    const role = this.state.roles.find((r) => r.id === user.roleId);
    if (!role) return false;
    return role.permissions.includes('*') || role.permissions.includes(permission);
  }

  async switchActiveUser(userId: string): Promise<void> {
    if (this.state.users.some((u) => u.id === userId)) {
      this.state.activeUserId = userId;
      await this.persist('STATE_UPDATED', 'activeUser');
      this.emit();
    }
  }

  async saveRole(role: ValdevraRole): Promise<void> {
    if (!this.can('auth:manage')) {
      throw new Error('Permission denied: auth:manage is required to manage roles.');
    }
    const exists = this.state.roles.some((r) => r.id === role.id);
    this.state.roles = exists
      ? this.state.roles.map((r) => (r.id === role.id ? role : r))
      : [...this.state.roles, role];
    await this.persist('STATE_UPDATED', 'roles');
    this.emit();
  }

  async saveUser(user: ValdevraUser): Promise<void> {
    if (!this.can('auth:manage')) {
      throw new Error('Permission denied: auth:manage is required to manage users.');
    }
    const exists = this.state.users.some((u) => u.id === user.id);
    this.state.users = exists
      ? this.state.users.map((u) => (u.id === user.id ? user : u))
      : [...this.state.users, user];
    await this.persist('STATE_UPDATED', 'users');
    this.emit();
  }

  async deleteUser(userId: string): Promise<boolean> {
    if (!this.can('auth:manage')) {
      this.notify({
        title: 'Permission denied',
        description: 'Active role lacks auth:manage permission to delete users.',
        variant: 'error',
      });
      return false;
    }
    if (userId === this.state.activeUserId) {
      this.notify({
        title: 'Cannot delete active session user',
        description: 'Switch to another user session first.',
        variant: 'warning',
      });
      return false;
    }
    const target = this.state.users.find((u) => u.id === userId);
    if (!target) return false;
    const activeSuperAdmins = this.state.users.filter(
      (u) => u.roleId === 'role-superadmin' && u.status === 'active'
    );
    if (target.roleId === 'role-superadmin' && activeSuperAdmins.length <= 1) {
      this.notify({
        title: 'Last SuperAdmin protected',
        description: 'At least one active SuperAdmin account must remain.',
        variant: 'warning',
      });
      return false;
    }
    this.state.users = this.state.users.filter((u) => u.id !== userId);
    if (this.state.userPluginLibrary?.[userId]) {
      const nextLib = { ...this.state.userPluginLibrary };
      delete nextLib[userId];
      this.state.userPluginLibrary = nextLib;
    }
    if (this.state.userHiddenPlugins?.[userId]) {
      const nextHidden = { ...this.state.userHiddenPlugins };
      delete nextHidden[userId];
      this.state.userHiddenPlugins = nextHidden;
    }
    if (this.state.userThemeLibrary?.[userId]) {
      const nextThemes = { ...this.state.userThemeLibrary };
      delete nextThemes[userId];
      this.state.userThemeLibrary = nextThemes;
    }
    await this.persist('STATE_UPDATED', `users:delete:${userId}`);
    this.notify({ title: `Removed user ${target.name}` });
    this.emit();
    return true;
  }

  async deleteRole(roleId: string): Promise<boolean> {
    if (!this.can('auth:manage')) {
      this.notify({
        title: 'Permission denied',
        description: 'Active role lacks auth:manage permission to delete roles.',
        variant: 'error',
      });
      return false;
    }
    const role = this.state.roles.find((r) => r.id === roleId);
    if (!role) return false;
    if (role.isSystem) {
      this.notify({
        title: 'System role protected',
        description: `"${role.name}" is a built-in system role and cannot be deleted.`,
        variant: 'warning',
      });
      return false;
    }
    const inUse = this.state.users.some((u) => u.roleId === roleId);
    if (inUse) {
      this.notify({
        title: 'Role currently assigned',
        description: 'Reassign users from this role before deleting it.',
        variant: 'warning',
      });
      return false;
    }
    this.state.roles = this.state.roles.filter((r) => r.id !== roleId);
    await this.persist('STATE_UPDATED', `roles:delete:${roleId}`);
    this.notify({ title: `Deleted role "${role.name}"` });
    this.emit();
    return true;
  }

  // Backup / Restore
  exportBackup(): ValdevraSiteBackup {
    return {
      backupVersion: 1,
      exportedAt: new Date().toISOString(),
      cmsVersion: API_VERSION,
      activeThemeId: this.state.activeThemeId,
      activeDashboardThemeId: this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID,
      previousDashboardThemeId: this.state.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID,
      enabledPlugins: [...this.state.enabledPlugins],
      enabledCorePlugins: [...(this.state.enabledCorePlugins ?? [])],
      coreLinkedModules: [...(this.state.coreLinkedModules ?? [])],
      siteSettings: structuredClone(this.state.siteSettings),
      contentTypes: structuredClone(this.state.contentTypes),
      entries: structuredClone(this.state.entries),
      media: structuredClone(this.state.media),
      menus: structuredClone(this.state.menus),
      roles: structuredClone(this.state.roles),
      users: structuredClone(this.state.users),
      pluginSettings: structuredClone(this.state.pluginSettings),
      themeCustomizers: structuredClone(this.state.themeCustomizers),
      themeLinkedPlugins: structuredClone(this.state.themeLinkedPlugins ?? {}),
      userPluginLibrary: structuredClone(this.state.userPluginLibrary ?? {}),
      userHiddenPlugins: structuredClone(this.state.userHiddenPlugins ?? {}),
      userThemeLibrary: structuredClone(this.state.userThemeLibrary ?? {}),
      userDashboardThemeLibrary: structuredClone(this.state.userDashboardThemeLibrary ?? {}),
      dashboardThemeConfigs: structuredClone(this.state.dashboardThemeConfigs ?? {}),
      dashboardThemeLinkedPlugins: structuredClone(this.state.dashboardThemeLinkedPlugins ?? {}),
      dashboardPreferences: structuredClone(this.state.dashboardPreferences ?? {}),
      externalPluginPackages: structuredClone(this.state.externalPluginPackages ?? []),
      externalThemePackages: structuredClone(this.state.externalThemePackages ?? []),
      externalApis: structuredClone(this.state.externalApis ?? []),
    };
  }

  async importBackup(rawJson: unknown): Promise<void> {
    if (!this.can('settings:write')) {
      throw new Error('Permission denied: settings:write is required to restore site backups.');
    }
    const parsed = SiteBackupSchemaZod.safeParse(rawJson);
    if (!parsed.success) {
      throw new ValdevraError(`Backup validation failed: ${parsed.error.message}`, 'INVALID_BACKUP');
    }
    const b = migrateLegacyBackupPayload(parsed.data);
    this.state = {
      ...this.state,
      activeThemeId: b.activeThemeId,
      activeDashboardThemeId:
        b.activeDashboardThemeId ?? this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID,
      previousDashboardThemeId:
        b.previousDashboardThemeId ??
        this.state.previousDashboardThemeId ??
        DEFAULT_DASHBOARD_THEME_ID,
      enabledPlugins: b.enabledPlugins,
      enabledCorePlugins: b.enabledCorePlugins ?? [],
      coreLinkedModules: b.coreLinkedModules ?? [],
      siteSettings: {
        ...this.state.siteSettings,
        ...b.siteSettings,
        submenuLayout: b.siteSettings.submenuLayout ?? 'accordion',
      },
      contentTypes: b.contentTypes,
      entries: b.entries,
      media: b.media,
      menus: b.menus,
      roles: b.roles,
      users: b.users,
      pluginSettings: b.pluginSettings,
      themeCustomizers: b.themeCustomizers,
      themeLinkedPlugins: b.themeLinkedPlugins ?? {},
      userPluginLibrary: b.userPluginLibrary ?? this.state.userPluginLibrary,
      userHiddenPlugins: b.userHiddenPlugins ?? this.state.userHiddenPlugins,
      userThemeLibrary: b.userThemeLibrary ?? this.state.userThemeLibrary,
      userDashboardThemeLibrary:
        b.userDashboardThemeLibrary ?? this.state.userDashboardThemeLibrary,
      dashboardThemeConfigs: b.dashboardThemeConfigs ?? this.state.dashboardThemeConfigs ?? {},
      dashboardThemeLinkedPlugins:
        b.dashboardThemeLinkedPlugins ?? this.state.dashboardThemeLinkedPlugins ?? {},
      dashboardPreferences: b.dashboardPreferences ?? this.state.dashboardPreferences ?? {},
      externalPluginPackages: b.externalPluginPackages ?? this.state.externalPluginPackages ?? [],
      externalThemePackages: b.externalThemePackages ?? this.state.externalThemePackages ?? [],
      externalApis: b.externalApis ?? [],
    };
    const targetProjectId =
      this.activeProjectContextId ?? (this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID);
    if (this.state.projectData && this.getProjectById(targetProjectId)) {
      this.state.projectData[targetProjectId] = this.captureWorkingProjectState();
    }
    this.state.workingContextProjectId = this.activeProjectContextId ?? null;
    await this.adapter.saveState(this.state);
    await this.boot({ safeMode: this.safeMode });
    this.sync.publish('STATE_UPDATED', 'backup-imported', targetProjectId);
  }

  getActiveTheme(): ValdevraTheme {
    return (
      this.themes.get(this.state.activeThemeId) ??
      this.themes.get('valdevra-core-theme') ??
      Array.from(this.themes.values())[0]!
    );
  }

  getThemeById(themeId: string): ValdevraTheme | undefined {
    return this.themes.get(themeId);
  }

  getPluginById(pluginId: string): ValdevraPlugin | undefined {
    return this.plugins.get(pluginId);
  }

  getAllPlugins(): ValdevraPlugin[] {
    return Array.from(this.plugins.values());
  }

  getAllThemes(): ValdevraTheme[] {
    return Array.from(this.themes.values());
  }

  listRegisteredServices(): { key: string; pluginId: string }[] {
    return Array.from(this.services.entries()).map(([key, val]) => ({
      key,
      pluginId: val.pluginId,
    }));
  }

  getRegisteredService<T = unknown>(key: string): T | undefined {
    return this.services.get(key)?.impl as T | undefined;
  }

  getHookSummary() {
    return this.hooks.getChannelSummary();
  }

  listPluginStorageSummary(): { pluginId: string; schemaVersion: number; keys: string[] }[] {
    return Object.entries(this.state.pluginStorage).map(([pluginId, bucket]) => ({
      pluginId,
      schemaVersion: bucket.schemaVersion,
      keys: Object.keys(bucket.data),
    }));
  }

  runCatalogComplianceAudit() {
    const installedPluginIds = new Set<string>([
      ...this.plugins.keys(),
      ...this.pluginCatalog.keys(),
    ]);
    const pluginReports = Array.from(this.pluginCatalog.values()).map((entry) =>
      checkPluginCompliance(entry.plugin, installedPluginIds)
    );
    const themeReports = Array.from(this.themeCatalog.values()).map((entry) =>
      checkThemeCompliance(entry.theme)
    );
    return {
      auditedAt: new Date().toISOString(),
      apiVersion: API_VERSION,
      plugins: pluginReports,
      themes: themeReports,
      allValid:
        pluginReports.every((r) => r.valid) && themeReports.every((r) => r.valid),
    };
  }

  getFrontendTokenStyles(themeIdOverride?: string): CSSProperties {
    const theme =
      (themeIdOverride
        ? this.getThemeById(themeIdOverride) ?? this.getCatalogThemeEntry(themeIdOverride)?.theme
        : undefined) ?? this.getActiveTheme();
    if (!theme) return {};
    const t = theme.tokens;
    const customizer = this.state.themeCustomizers[theme.manifest.id] ?? {};
    const accentOverride =
      typeof customizer.accentColor === 'string' && customizer.accentColor.trim()
        ? customizer.accentColor.trim()
        : t.colors.accent;
    const accentText =
      accentOverride.toLowerCase() !== t.colors.accent.toLowerCase()
        ? pickContrastingAccentText(accentOverride, t.colors.accentText)
        : t.colors.accentText;
    const containerOverride =
      typeof customizer.containerWidth === 'string' && customizer.containerWidth.trim()
        ? customizer.containerWidth
        : t.spacing.containerMax;

    let bridgeVars: Record<string, string> = {};
    if (this.isCorePluginActive('valdevra-core-theme-token-bridge')) {
      const bridgeSvc = this.services.get('core:theme-token-bridge')?.impl as
        | { getCssVariablesMap?: () => Record<string, string> }
        | undefined;
      if (bridgeSvc?.getCssVariablesMap) {
        bridgeVars = bridgeSvc.getCssVariablesMap();
      }
    }

    return {
      ...bridgeVars,
      '--valdevra-bg': t.colors.background,
      '--valdevra-surface': t.colors.surface,
      '--valdevra-surface-muted': t.colors.surfaceMuted,
      '--valdevra-text': t.colors.text,
      '--valdevra-text-muted': t.colors.textMuted,
      '--valdevra-border': t.colors.border,
      '--valdevra-accent': accentOverride,
      '--valdevra-accent-text': accentText,
      '--valdevra-font-display': t.typography.displayFont,
      '--valdevra-font-body': t.typography.bodyFont,
      '--valdevra-font-mono': t.typography.monoFont,
      '--valdevra-container-max': containerOverride,
      '--valdevra-section-gap': t.spacing.sectionGap,
      '--valdevra-radius-card': t.radii.card,
      '--valdevra-radius-button': t.radii.button,
    } as CSSProperties;
  }

  getSlotsByName(slotName: ValdevraSlotName): ValdevraSlotRegistration[] {
    return Array.from(this.slots.values())
      .filter((s) => s.slotName === slotName)
      .sort(compareSlotRegistrations);
  }

  getPluginMeshReport(): PluginMeshReport {
    const settings = this.getMeshSettings();
    const adminRes = this.resolveRoutesWithCollisions(this.adminRoutes, 'admin');
    const publicRes = this.resolveRoutesWithCollisions(this.publicRoutes, 'public');
    const routeCollisions = [...adminRes.collisions, ...publicRes.collisions];
    const hookChains = this.hooks.getDetailedChannelSummary();

    const activeTheme = this.getActiveTheme();
    const themeId = activeTheme?.manifest.id ?? this.state.activeThemeId;
    const themeName = activeTheme?.manifest.name ?? themeId;
    const declaredThemeSlots = new Set<string>(
      activeTheme?.manifest.supports?.widgetAreas ?? []
    );
    const missingMandatorySlots = MANDATORY_THEME_SLOTS.filter(
      (slot) => !declaredThemeSlots.has(slot)
    );
    const mandatoryTotal = MANDATORY_THEME_SLOTS.length;
    const mandatorySupported = mandatoryTotal - missingMandatorySlots.length;

    const expectedTokenCount = 15;
    let tokenCount = 0;
    if (activeTheme?.tokens) {
      const t = activeTheme.tokens;
      const values = [
        t.colors?.background,
        t.colors?.surface,
        t.colors?.surfaceMuted,
        t.colors?.text,
        t.colors?.textMuted,
        t.colors?.border,
        t.colors?.accent,
        t.colors?.accentText,
        t.typography?.displayFont,
        t.typography?.bodyFont,
        t.typography?.monoFont,
        t.spacing?.containerMax,
        t.spacing?.sectionGap,
        t.radii?.card,
        t.radii?.button,
      ];
      tokenCount = values.filter((v) => typeof v === 'string' && v.trim().length > 0).length;
    }

    const mandatorySet = new Set<string>(MANDATORY_THEME_SLOTS);
    const slotMatrix: PluginMeshSlotEntry[] = ALL_SLOT_NAMES.map((slotName) => {
      const surface: 'frontend' | 'admin' | 'editor' = slotName.startsWith('frontend.')
        ? 'frontend'
        : slotName.startsWith('editor.')
          ? 'editor'
          : 'admin';
      const mounted = this.getSlotsByName(slotName).map((s) => ({
        id: s.id,
        pluginId: s.pluginId,
        priority: s.priority,
        permission: s.permission,
      }));
      const supportedByTheme =
        surface !== 'frontend' ? true : declaredThemeSlots.has(slotName);
      return {
        slotName,
        surface,
        mandatory: mandatorySet.has(slotName),
        supportedByTheme,
        mounted,
      };
    });

    const activeFrontendWidgets = slotMatrix
      .filter((s) => s.surface === 'frontend')
      .reduce((acc, s) => acc + s.mounted.length, 0);
    const orphanFrontendSlots = slotMatrix
      .filter((s) => s.surface === 'frontend' && !s.supportedByTheme && s.mounted.length > 0)
      .map((s) => s.slotName);

    const slotScore = mandatoryTotal > 0 ? (mandatorySupported / mandatoryTotal) * 60 : 60;
    const tokenScore = (tokenCount / expectedTokenCount) * 30;
    const orphanPenalty = orphanFrontendSlots.length * 10;
    const collisionPenalty = Math.min(10, routeCollisions.length * 2);
    const score = Math.max(
      0,
      Math.min(100, Math.round(slotScore + tokenScore + 10 - orphanPenalty - collisionPenalty))
    );
    const status: 'optimal' | 'warning' | 'degraded' =
      score >= 90 && missingMandatorySlots.length === 0 && orphanFrontendSlots.length === 0
        ? 'optimal'
        : score >= 70
          ? 'warning'
          : 'degraded';

    // Count hook handlers per plugin
    const hookCountByPlugin = new Map<string, number>();
    for (const ch of [...hookChains.actions, ...hookChains.filters]) {
      for (const h of ch.handlers) {
        hookCountByPlugin.set(h.pluginId, (hookCountByPlugin.get(h.pluginId) ?? 0) + 1);
      }
    }

    const enabledSet = new Set(this.state.enabledPlugins);
    const nodes: PluginMeshNode[] = Array.from(this.plugins.values())
      .map((plugin) => {
        const id = plugin.manifest.id;
        const isCore = this.isCorePlugin(id);
        const active = enabledSet.has(id);
        const telemetry = this.pluginTelemetry.get(id);
        const quarantined = Boolean(telemetry?.quarantined && !isCore);
        const errorCount = telemetry?.errorCount ?? 0;
        const health: PluginMeshNode['health'] = quarantined
          ? 'quarantined'
          : !active
            ? 'inactive'
            : errorCount > 0
              ? 'warning'
              : 'healthy';

        let slotCount = 0;
        for (const s of this.slots.values()) if (s.pluginId === id) slotCount += 1;
        let blockCount = 0;
        for (const b of this.blocks.values()) if (b.registeredBy === id) blockCount += 1;
        let fieldCount = 0;
        for (const f of this.fieldTypes.values()) if (f.registeredBy === id) fieldCount += 1;
        let contentTypeCount = 0;
        for (const c of this.contentTypes.values()) if (c.registeredBy === id) contentTypeCount += 1;
        let serviceCount = 0;
        for (const sv of this.services.values()) if (sv.pluginId === id) serviceCount += 1;
        let routeCount = 0;
        for (const r of this.adminRoutes.values()) if (r.registeredBy === id) routeCount += 1;
        for (const r of this.publicRoutes.values()) if (r.registeredBy === id) routeCount += 1;
        let commandCount = 0;
        for (const cm of this.commands.values()) if (cm.registeredBy === id) commandCount += 1;

        return {
          pluginId: id,
          name: plugin.manifest.name,
          version: plugin.manifest.version,
          isCore,
          active,
          quarantined,
          activationMs: telemetry?.activationMs ?? 0,
          errorCount,
          lastError: telemetry?.lastError ?? null,
          health,
          dependencies: Object.keys(plugin.manifest.dependencies ?? {}),
          capabilities: detectPluginCapabilities(plugin, this.pluginFingerprints.get(id)).map(
            (c) => ({ id: c.id, label: c.label })
          ),
          slotCount,
          blockCount,
          fieldCount,
          contentTypeCount,
          serviceCount,
          hookCount: hookCountByPlugin.get(id) ?? 0,
          routeCount,
          commandCount,
          disposalCount: this.disposal.getCount(id),
        };
      })
      .sort((a, b) => {
        if (a.isCore !== b.isCore) return a.isCore ? -1 : 1;
        if (a.quarantined !== b.quarantined) return a.quarantined ? -1 : 1;
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.pluginId.localeCompare(b.pluginId);
      });

    const quarantinedPlugins = Array.from(this.pluginTelemetry.values())
      .filter((t) => t.quarantined && !this.isCorePlugin(t.pluginId))
      .map((t) => ({
        pluginId: t.pluginId,
        reason: t.quarantineReason ?? 'Isolated after runtime faults.',
        errorCount: t.errorCount,
        quarantinedAt: t.quarantinedAt ?? new Date().toISOString(),
      }));

    const services = Array.from(this.services.entries())
      .map(([key, val]) => ({ key, pluginId: val.pluginId }))
      .sort((a, b) => a.key.localeCompare(b.key));

    const activePluginCount = this.state.enabledPlugins.length;
    const capacityPercent = Math.min(
      100,
      Math.round((activePluginCount / Math.max(1, settings.maxConcurrentActivePlugins)) * 100)
    );

    return {
      generatedAt: new Date().toISOString(),
      activePluginCount,
      registeredPluginCount: this.plugins.size,
      catalogPluginCount: this.pluginCatalog.size,
      maxConcurrentActivePlugins: settings.maxConcurrentActivePlugins,
      capacityPercent,
      quarantinedPlugins,
      totalCollisions: this.registryCollisions.length + routeCollisions.length,
      routeCollisionCount: routeCollisions.length,
      registryCollisions: [...this.registryCollisions],
      routeCollisions,
      services,
      hookChains,
      slotMatrix,
      themeCompatibility: {
        themeId,
        themeName,
        mandatorySupported,
        mandatoryTotal,
        missingMandatorySlots,
        tokenCount,
        expectedTokenCount,
        activeFrontendWidgets,
        orphanFrontendSlots,
        score,
        status,
      },
      nodes,
      settings,
    };
  }

  private resolveRoutesWithCollisions(
    routeMap: Map<string, ValdevraRouteConfig>,
    surface: 'admin' | 'public'
  ): { winners: ValdevraRouteConfig[]; collisions: ValdevraRouteCollision[] } {
    const byPath = new Map<string, ValdevraRouteConfig[]>();
    for (const route of routeMap.values()) {
      const list = byPath.get(route.path) ?? [];
      list.push(route);
      byPath.set(route.path, list);
    }

    const winners: ValdevraRouteConfig[] = [];
    const collisions: ValdevraRouteCollision[] = [];

    for (const [path, list] of byPath.entries()) {
      const sorted = [...list].sort(
        (a, b) =>
          (a.priority ?? 10) - (b.priority ?? 10) ||
          (a.registeredBy ?? '').localeCompare(b.registeredBy ?? '') ||
          a.id.localeCompare(b.id)
      );
      const winner = sorted[0];
      if (winner) {
        winners.push(winner);
      }
      if (sorted.length > 1 && winner) {
        collisions.push({
          path,
          surface,
          winnerId: winner.id,
          winnerPlugin: winner.registeredBy ?? 'core',
          shadowedIds: sorted.slice(1).map((r) => ({
            routeId: r.id,
            pluginId: r.registeredBy ?? 'core',
            priority: r.priority ?? 10,
          })),
        });
      }
    }
    return { winners, collisions };
  }

  getSnapshot(): KernelSnapshot {
    const adminRes = this.resolveRoutesWithCollisions(this.adminRoutes, 'admin');
    const publicRes = this.resolveRoutesWithCollisions(this.publicRoutes, 'public');

    return {
      booted: this.booted,
      safeMode: this.safeMode,
      activeThemeId: this.state.activeThemeId,
      activeDashboardThemeId: this.safeMode
        ? DEFAULT_DASHBOARD_THEME_ID
        : (this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID),
      previousDashboardThemeId: this.state.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID,
      activeUserId: this.state.activeUserId,
      enabledPlugins: [...this.state.enabledPlugins],
      enabledCorePlugins: [...(this.state.enabledCorePlugins ?? [])],
      coreLinkedModules: [...(this.state.coreLinkedModules ?? [])],
      installedPlugins: [...this.state.installedPlugins],
      userPluginLibrary: this.state.userPluginLibrary ?? {},
      userHiddenPlugins: this.state.userHiddenPlugins ?? {},
      userThemeLibrary: this.state.userThemeLibrary ?? {},
      userDashboardThemeLibrary: this.state.userDashboardThemeLibrary ?? {},
      registeredPluginIds: Array.from(this.plugins.keys()),
      registeredThemeIds: Array.from(this.themes.keys()),
      pluginCatalogIds: Array.from(this.pluginCatalog.keys()),
      corePluginCatalogIds: Array.from(this.corePluginCatalog.keys()),
      themeCatalogIds: Array.from(this.themeCatalog.keys()),
      dashboardThemeCatalogIds: Array.from(this.dashboardThemeCatalog.keys()),
      externalPluginPackageIds: (this.state.externalPluginPackages ?? []).map((p) => p.manifest.id),
      externalThemePackageIds: (this.state.externalThemePackages ?? []).map((t) => t.manifest.id),
      externalApis: structuredClone(this.state.externalApis ?? []),
      siteSettings: this.state.siteSettings,
      contentTypes: Array.from(this.contentTypes.values()),
      entries: this.state.entries,
      media: this.state.media,
      menus: this.state.menus,
      roles: this.state.roles,
      users: this.state.users,
      pluginSettings: this.state.pluginSettings,
      themeCustomizers: this.state.themeCustomizers,
      themeLinkedPlugins: structuredClone(this.state.themeLinkedPlugins ?? {}),
      dashboardThemeConfigs: structuredClone(this.state.dashboardThemeConfigs ?? {}),
      dashboardThemeLinkedPlugins: structuredClone(this.state.dashboardThemeLinkedPlugins ?? {}),
      dashboardPreferences: structuredClone(this.state.dashboardPreferences ?? {}),
      slots: Array.from(this.slots.values()).sort(compareSlotRegistrations),
      adminMenuItems: (() => {
        const remapByPluginAndPath = new Map<string, string>();
        for (const remap of this.adminRouteRemaps.values()) {
          remapByPluginAndPath.set(`${remap.pluginId}:${remap.rawNorm}`, remap.resolvedPath);
        }
        return Array.from(this.adminMenus.values())
          .map((item) => {
            if (!item.registeredBy || this.isCorePlugin(item.registeredBy)) return item;
            const remapped = remapByPluginAndPath.get(
              `${item.registeredBy}:${normalizeRoutePath(item.path)}`
            );
            return remapped ? { ...item, path: remapped } : item;
          })
          .sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
      })(),
      adminRoutes: adminRes.winners,
      publicRoutes: publicRes.winners,
      routeCollisions: [...adminRes.collisions, ...publicRes.collisions],
      registryCollisions: [...this.registryCollisions],
      quarantinedPluginIds: Array.from(this.pluginTelemetry.values())
        .filter((t) => t.quarantined && !this.isCorePlugin(t.pluginId))
        .map((t) => t.pluginId),
      commands: Array.from(this.commands.values()),
      blocks: Array.from(this.blocks.values()),
      fieldTypes: Array.from(this.fieldTypes.values()),
      settingsSchemas: Array.from(this.settingsSchemas.values()),
      customPermissions: Array.from(this.customPermissions.values()),
      diagnostics: this.diagnostics,
      toasts: this.toasts,
      pendingActivationNotice: this.pendingActivationNotice,
      valdevraCore: (() => {
        const diag = this.vwfApp.diagnose();
        return {
          framework: diag.framework,
          sdkVersion: diag.sdkVersion || VALDEVRA_SDK_VERSION,
          phase: diag.phase,
          modulesCount: diag.modules.length,
          servicesCount: diag.servicesCount,
          capabilitiesCount: diag.capabilities.length,
          extensionPointsCount: diag.extensionPoints.length,
          queryStats: this.queryClient.getStats(),
        };
      })(),
      primaryRootDomain: this.state.primaryRootDomain ?? DEFAULT_PRIMARY_DOMAIN,
      rootProjectId: this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID,
      activeProjectContextId: this.activeProjectContextId,
      studioRootContentMigrated: Boolean(this.state.studioRootContentMigrated),
      projects: this.state.projects ?? [],
      projectData: this.state.projectData ?? {},
      projectMembers: this.state.projectMembers ?? [],
      projectAuditLog: this.state.projectAuditLog ?? [],
      projectDeployments: this.state.projectDeployments ?? {},
      projectBackups: this.state.projectBackups ?? {},
      projectApiKeys: this.state.projectApiKeys ?? {},
      projectDnsRecords: this.state.projectDnsRecords ?? {},
      customBlueprints: this.state.customBlueprints ?? [],
      revision: this.revision,
    };
  }

  private getEffectiveExtensionScope(): string {
    return this.activeProjectContextId ? `project:${this.activeProjectContextId}` : 'studio';
  }

  getActiveExtensionScope(): string {
    return this.getEffectiveExtensionScope();
  }

  private syncActiveProjectWorkingBucket(): void {
    const activeCtx = this.activeProjectContextId;
    if (!activeCtx || !this.state.projectData || !this.getProjectById(activeCtx)) return;
    this.state.projectData[activeCtx] = this.captureWorkingProjectState();
  }

  private captureWorkingProjectState(): ValdevraProjectContentState<
    ValdevraSiteSettings,
    ValdevraContentTypeSchema,
    ValdevraContentEntry,
    ValdevraMediaItem,
    ValdevraMenu
  > {
    const existingInstalled =
      this.activeProjectContextId &&
      this.state.projectData?.[this.activeProjectContextId]?.installedThemes
        ? this.state.projectData[this.activeProjectContextId]!.installedThemes!
        : [];
    const installedThemes = Array.from(
      new Set([
        ...existingInstalled,
        ...(this.state.activeThemeId ? [this.state.activeThemeId] : []),
        ...Object.keys(this.state.themeCustomizers ?? {}),
      ])
    );
    return {
      activeThemeId: this.state.activeThemeId,
      installedThemes,
      enabledPlugins: [...this.state.enabledPlugins],
      installedPlugins: [...this.state.installedPlugins],
      siteSettings: structuredClone(this.state.siteSettings),
      contentTypes: structuredClone(this.state.contentTypes),
      entries: structuredClone(this.state.entries),
      media: structuredClone(this.state.media),
      menus: structuredClone(this.state.menus),
      pluginSettings: structuredClone(this.state.pluginSettings),
      pluginStorage: structuredClone(this.state.pluginStorage ?? {}),
      themeCustomizers: structuredClone(this.state.themeCustomizers),
      themeLinkedPlugins: structuredClone(this.state.themeLinkedPlugins ?? {}),
      activeDashboardThemeId: this.state.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID,
      previousDashboardThemeId: this.state.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID,
      dashboardThemeConfigs: structuredClone(this.state.dashboardThemeConfigs ?? {}),
      dashboardThemeLinkedPlugins: structuredClone(this.state.dashboardThemeLinkedPlugins ?? {}),
    };
  }

  private applyWorkingProjectState(
    bucket: ValdevraProjectContentState<
      ValdevraSiteSettings,
      ValdevraContentTypeSchema,
      ValdevraContentEntry,
      ValdevraMediaItem,
      ValdevraMenu
    >
  ): void {
    this.state.activeThemeId = bucket.activeThemeId;
    this.state.enabledPlugins = [...bucket.enabledPlugins];
    this.state.installedPlugins = [...bucket.installedPlugins];
    this.state.siteSettings = structuredClone(bucket.siteSettings);
    this.state.contentTypes = structuredClone(bucket.contentTypes);
    this.state.entries = structuredClone(bucket.entries);
    this.state.media = structuredClone(bucket.media);
    this.state.menus = structuredClone(bucket.menus);
    this.state.pluginSettings = structuredClone(bucket.pluginSettings);
    this.state.pluginStorage = structuredClone(bucket.pluginStorage ?? {});
    this.state.themeCustomizers = structuredClone(bucket.themeCustomizers);
    this.state.themeLinkedPlugins = structuredClone(bucket.themeLinkedPlugins ?? {});
    this.state.activeDashboardThemeId = bucket.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    this.state.previousDashboardThemeId =
      bucket.previousDashboardThemeId ?? bucket.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    this.state.dashboardThemeConfigs = structuredClone(bucket.dashboardThemeConfigs ?? {});
    this.state.dashboardThemeLinkedPlugins = structuredClone(bucket.dashboardThemeLinkedPlugins ?? {});
  }

  /**
   * Reconciles live kernel registrations (routes, hooks, services, commands, slots, menus)
   * whenever the active project context changes so plugins activated in Project A never stay
   * mounted inside Project B or Studio.
   */
  private async reconcileProjectRuntimeExtensions(
    previousEnabledIds: readonly string[],
    nextEnabledIds: readonly string[]
  ): Promise<void> {
    const prevSet = new Set(previousEnabledIds);
    const nextSet = new Set(nextEnabledIds);

    // 1. Dispose non-core plugins active in the outgoing scope that are not enabled in target scope.
    for (const pid of prevSet) {
      if (this.isCorePlugin(pid) || PROTECTED_CORE_PLUGIN_IDS.has(pid)) continue;
      if (nextSet.has(pid)) {
        // Still dispose and re-mount so routes/services/cache re-bind strictly to the new scope.
        this.disposal.disposeExtension(pid);
        this.pluginFingerprints.delete(pid);
        continue;
      }
      const plugin = this.plugins.get(pid);
      if (plugin?.onDeactivate) {
        try {
          await plugin.onDeactivate(this.createApiFor(plugin));
        } catch (err) {
          this.addLog(
            'warn',
            'project-isolation',
            `Error deactivating "${pid}" during project switch; continuing disposal.`,
            err instanceof Error ? err.message : String(err)
          );
        }
      }
      this.disposal.disposeExtension(pid);
      this.pluginFingerprints.delete(pid);
      this.npmRegistry.clearPluginConsumption(pid);
    }

    // 2. Mount non-core plugins enabled in the incoming scope (isolated per plugin so faults cannot crash Studio).
    for (const pid of nextSet) {
      if (this.isCorePlugin(pid) || PROTECTED_CORE_PLUGIN_IDS.has(pid)) continue;
      try {
        const plugin = await this.ensurePluginLoaded(pid);
        if (!plugin) continue;
        this.disposal.disposeExtension(pid);
        this.pluginFingerprints.delete(pid);
        const api = this.createApiFor(plugin);
        await Promise.resolve(plugin.onActivate(api));
      } catch (err) {
        this.disposal.disposeExtension(pid);
        this.addLog(
          'error',
          'project-isolation',
          `Failed to mount plugin "${pid}" in scope "${this.getEffectiveExtensionScope()}". Studio and other projects remain isolated.`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    this.syncVwfExtensionContributions();
    this.queryClient.invalidate();
  }

  private pushProjectAudit(event: ValdevraProjectAuditEvent): void {
    const existing = this.state.projectAuditLog ?? [];
    this.state.projectAuditLog = [event, ...existing].slice(0, 300);
  }

  private ensureProjectsInitialized(): void {
    const detectedHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? normalizeHostname(window.location.hostname)
        : '';
    const primaryDomain =
      this.state.primaryRootDomain ||
      (detectedHost && detectedHost !== 'localhost' && detectedHost !== '127.0.0.1'
        ? detectedHost
        : DEFAULT_PRIMARY_DOMAIN);
    this.state.primaryRootDomain = primaryDomain;

    const ensured = ensureDefaultRootProject({
      projects: this.state.projects,
      rootProjectId: this.state.rootProjectId,
      primaryRootDomain: primaryDomain,
      ownerId: this.state.activeUserId || 'user-superadmin',
    });

    this.state.projects = ensured.projects;
    this.state.rootProjectId = ensured.rootProjectId;
    this.state.projectData = this.state.projectData ?? {};
    this.state.projectMembers = this.state.projectMembers ?? [];
    this.state.projectDeployments = this.state.projectDeployments ?? {};
    this.state.projectBackups = this.state.projectBackups ?? {};
    this.state.projectApiKeys = this.state.projectApiKeys ?? {};
    this.state.projectDnsRecords = this.state.projectDnsRecords ?? {};

    for (const ev of ensured.auditEvents) {
      this.pushProjectAudit(ev);
    }

    // One-time migration of existing root-level content into Default Root Project
    if (!this.state.projectData[ensured.rootProjectId]) {
      this.state.projectData[ensured.rootProjectId] = this.captureWorkingProjectState();
      if (!this.state.studioRootContentMigrated) {
        this.state.studioRootContentMigrated = true;
        this.pushProjectAudit(
          createProjectAuditEvent({
            action: 'root-content-migrated',
            projectId: ensured.rootProjectId,
            actorId: 'system',
            summary: `Migrated ${this.state.entries.length} entries, ${this.state.media.length} media items, and ${this.state.menus.length} menus into "${ensured.projects.find((p) => p.id === ensured.rootProjectId)?.name ?? 'Default Project'}".`,
          })
        );
      }
    }

    // Seed initial owner membership on Default Root Project if missing
    if (!this.state.projectMembers.some((m) => m.projectId === ensured.rootProjectId)) {
      const ownerId =
        this.state.projects.find((p) => p.id === ensured.rootProjectId)?.ownerId ??
        'user-superadmin';
      this.state.projectMembers.push({
        id: `pmem-${ensured.rootProjectId}-owner`,
        projectId: ensured.rootProjectId,
        userId: ownerId,
        roleId: 'owner',
        addedAt: new Date().toISOString(),
      });
    }

    // Register persisted custom application blueprints
    for (const bp of this.state.customBlueprints ?? []) {
      defaultBlueprintRegistry.register(bp);
    }

    // Ensure every project has an isolated content bucket
    for (const proj of this.state.projects) {
      if (!this.state.projectData[proj.id]) {
        this.state.projectData[proj.id] = this.createBlankProjectState(proj);
      }
    }

    // Ensure initial deployment record for root project
    if (!this.state.projectDeployments[ensured.rootProjectId]?.length) {
      const rootProj = this.state.projects.find((p) => p.id === ensured.rootProjectId);
      if (rootProj) {
        this.state.projectDeployments[ensured.rootProjectId] = [
          {
            id: `dep-${ensured.rootProjectId}-init`,
            projectId: ensured.rootProjectId,
            environment: 'production',
            version: '1.0.0',
            status: 'succeeded',
            triggeredBy: rootProj.ownerId,
            provider: rootProj.hostingProvider,
            durationMs: 1420,
            steps: [
              { label: 'Validate project & permissions', status: 'ok' },
              { label: 'Verify theme & plugin manifests', status: 'ok' },
              { label: 'Build isolated frontend bundle', status: 'ok' },
              { label: 'Verify root-domain health probe', status: 'ok' },
            ],
            createdAt: rootProj.createdAt,
          },
        ];
      }
    }
  }

  private createBlankProjectState(
    project: ValdevraProject,
    options?: { themeId?: string; pluginIds?: string[] }
  ): ValdevraProjectContentState<
    ValdevraSiteSettings,
    ValdevraContentTypeSchema,
    ValdevraContentEntry,
    ValdevraMediaItem,
    ValdevraMenu
  > {
    const bp =
      defaultBlueprintRegistry.get(project.blueprintId) ??
      defaultBlueprintRegistry.get('custom-application')!;
    const now = new Date().toISOString();
    const themeId = options?.themeId || bp.recommendedThemeId || 'valdevra-core-theme';
    const enabledPlugins = Array.from(
      new Set(['valdevra-core-pro', ...(bp.requiredPluginIds ?? []), ...(options?.pluginIds ?? [])])
    );

    const entries: ValdevraContentEntry[] = bp.defaultPages.map((pg, idx) => ({
      id: `${project.id}-page-${idx + 1}`,
      typeId: 'page',
      title: pg.title,
      slug: pg.slug,
      status: 'published',
      publishedAt: now,
      authorId: project.ownerId,
      fields: {
        excerpt: pg.excerpt,
        seoTitle: `${pg.title} — ${project.name}`,
        seoDescription: pg.excerpt,
      },
      blocks: [
        {
          id: `blk-${project.id}-${idx}-1`,
          type: 'heading',
          data: { level: 2, text: pg.title },
        },
        {
          id: `blk-${project.id}-${idx}-2`,
          type: 'paragraph',
          data: { text: pg.body },
        },
      ],
      i18n: {},
      revisions: [],
      createdAt: now,
      updatedAt: now,
    }));

    const headerItems = bp.defaultMenus
      .filter((m) => m.location === 'header')
      .map((m, i) => ({
        id: `mitem-${project.id}-${i + 1}`,
        label: m.label,
        href: m.href,
        order: i,
      }));

    return {
      activeThemeId: themeId,
      installedThemes: [themeId],
      enabledPlugins,
      installedPlugins: [...enabledPlugins],
      siteSettings: {
        siteTitle: project.name,
        tagline: bp.defaultSiteTagline,
        defaultLocale: 'en',
        postsPerPage: 10,
        maintenanceMode: false,
        submenuLayout: 'accordion',
      },
      contentTypes: [],
      entries,
      media: [],
      menus:
        headerItems.length > 0
          ? [
              {
                id: `menu-${project.id}-header`,
                name: 'Main Navigation',
                location: 'header',
                items: headerItems,
                updatedAt: new Date().toISOString(),
              },
            ]
          : [],
      pluginSettings: {},
      pluginStorage: {},
      themeCustomizers: {},
      themeLinkedPlugins: {},
      activeDashboardThemeId: DEFAULT_DASHBOARD_THEME_ID,
      previousDashboardThemeId: DEFAULT_DASHBOARD_THEME_ID,
      dashboardThemeConfigs: {},
      dashboardThemeLinkedPlugins: {},
    };
  }

  getProjects(): ValdevraProject[] {
    return this.state.projects ?? [];
  }

  getRootProject(): ValdevraProject | undefined {
    const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
    return (this.state.projects ?? []).find((p) => p.id === rootId) ?? this.state.projects?.[0];
  }

  getProjectById(projectId: string): ValdevraProject | undefined {
    return (this.state.projects ?? []).find((p) => p.id === projectId);
  }

  getProjectState(projectId: string) {
    return this.state.projectData?.[projectId];
  }

  resolveFrontendRoute(pathname: string, hostname?: string): ProjectRouteResolution {
    return resolveProjectRequest({
      pathname,
      hostname,
      primaryRootDomain: this.state.primaryRootDomain ?? DEFAULT_PRIMARY_DOMAIN,
      projects: this.state.projects ?? [],
      rootProjectId: this.state.rootProjectId,
    });
  }

  async switchProjectContext(projectId: string | null): Promise<ValdevraProject | null> {
    const run = async (): Promise<ValdevraProject | null> => {
      this.ensureProjectsInitialized();
      const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
      const prevEnabledPlugins = [...this.state.enabledPlugins];

      // Persist outgoing working state ONLY when an explicit project context is active;
      // never overwrite rootProjectId with unattributed working state left in storage after reload.
      if (
        this.activeProjectContextId &&
        this.state.projectData &&
        this.getProjectById(this.activeProjectContextId)
      ) {
        this.state.projectData[this.activeProjectContextId] = this.captureWorkingProjectState();
      }

      if (!projectId) {
        this.activeProjectContextId = null;
        const rootBucket = this.state.projectData?.[rootId];
        if (rootBucket) {
          this.applyWorkingProjectState(rootBucket);
          await this.reconcileProjectRuntimeExtensions(prevEnabledPlugins, rootBucket.enabledPlugins);
        }
        this.state.workingContextProjectId = null;
        await this.persist('STATE_UPDATED', 'context:studio');
        this.emit();
        return null;
      }

      const target = this.getProjectById(projectId);
      if (!target) {
        return null;
      }

      this.activeProjectContextId = target.id;
      const targetBucket = this.state.projectData?.[target.id];
      if (targetBucket) {
        this.applyWorkingProjectState(targetBucket);
        await this.ensureThemeLoaded(targetBucket.activeThemeId);
        await this.reconcileProjectRuntimeExtensions(prevEnabledPlugins, targetBucket.enabledPlugins);
      }

      const now = new Date().toISOString();
      this.state.projects = (this.state.projects ?? []).map((p) =>
        p.id === target.id ? { ...p, lastAccessedAt: now } : p
      );

      await this.persist('STATE_UPDATED', `context:${target.id}`);
      this.emit();
      return target;
    };

    const next = this.projectSwitchQueue.then(run, run);
    this.projectSwitchQueue = next.catch(() => undefined);
    return next;
  }

  async createProject(
    input: Omit<CreateProjectInput, 'ownerId'> & { ownerId?: string }
  ): Promise<{ ok: true; project: ValdevraProject } | { ok: false; error: string }> {
    this.ensureProjectsInitialized();
    const ownerId = input.ownerId || this.state.activeUserId || 'user-superadmin';
    const created = createProjectRecord(
      { ...input, ownerId },
      this.state.projects ?? [],
      this.state.primaryRootDomain ?? DEFAULT_PRIMARY_DOMAIN
    );
    if (!created.ok) {
      return { ok: false, error: created.error };
    }

    const initStartedAt = Date.now();
    const { project, members, auditEvent } = created;
    this.state.projects = [...(this.state.projects ?? []), project];
    this.state.projectData = this.state.projectData ?? {};
    this.state.projectData[project.id] = this.createBlankProjectState(project, {
      themeId: input.themeId,
      pluginIds: input.pluginIds,
    });
    const bucket = this.state.projectData[project.id]!;
    const isLocalRuntime = project.hostingProvider === 'valdevra-cloud';
    const initDurationMs = Math.max(1, Date.now() - initStartedAt);
    this.state.projectMembers = [...(this.state.projectMembers ?? []), ...members];
    this.state.projectDeployments = this.state.projectDeployments ?? {};
    this.state.projectDeployments[project.id] = [
      {
        id: `dep-${project.id}-init`,
        projectId: project.id,
        environment: 'production',
        version: '1.0.0',
        status: isLocalRuntime ? 'succeeded' : 'pending-external',
        executionMode: isLocalRuntime ? 'local-runtime' : 'external-unconfigured',
        triggeredBy: ownerId,
        provider: project.hostingProvider,
        durationMs: initDurationMs,
        steps: [
          { label: 'Validate blueprint & slug', status: 'ok' },
          { label: 'Create isolated project bucket', status: 'ok' },
          { label: `Apply theme (${bucket.activeThemeId}) & ${bucket.enabledPlugins.length} plugin(s)`, status: 'ok' },
          isLocalRuntime
            ? { label: 'Register local project routing rule', status: 'ok' }
            : {
                label: `External target (${project.hostingProvider}) requires provider configuration`,
                status: 'skipped',
                detail: 'Local project bucket initialized; remote hosting deployment has not been executed.',
              },
        ],
        createdAt: project.createdAt,
      },
    ];
    this.pushProjectAudit(auditEvent);

    await this.persist('STATE_UPDATED', `project:create:${project.id}`);
    this.notify({
      title: `Created "${project.name}"`,
      description: `Isolated project initialized with ${bucket.entries.length} starter page(s).`,
      variant: 'success',
    });
    this.emit();
    return { ok: true, project };
  }

  async updateProject(
    projectId: string,
    patch: Partial<
      Pick<
        ValdevraProject,
        | 'name'
        | 'description'
        | 'icon'
        | 'category'
        | 'favorite'
        | 'isolationStrategy'
        | 'hostingProvider'
        | 'dnsProvider'
      >
    > & { status?: 'active' | 'paused' }
  ): Promise<ProjectLifecycleResult> {
    this.ensureProjectsInitialized();
    const target = this.getProjectById(projectId);
    if (!target) {
      return { ok: false, code: 'NOT_FOUND', error: 'Project not found.' };
    }
    const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
    if (patch.status !== undefined) {
      if (target.status === 'archived') {
        return {
          ok: false,
          code: 'INVALID_STATE',
          error: 'Archived projects must be restored before changing active/paused status.',
        };
      }
      if (
        patch.status === 'paused' &&
        (target.id === rootId || target.isRootProject || target.protectedRoot)
      ) {
        return {
          ok: false,
          code: 'ROOT_PROTECTED',
          error: 'Cannot pause the active Root Project. Assign another project to the root domain first.',
        };
      }
    }
    const now = new Date().toISOString();
    this.state.projects = (this.state.projects ?? []).map((p) =>
      p.id === projectId ? { ...p, ...patch, updatedAt: now } : p
    );
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary:
          patch.status !== undefined && patch.status !== target.status
            ? `${patch.status === 'paused' ? 'Paused' : 'Resumed'} project "${patch.name ?? target.name}".`
            : `Updated project "${patch.name ?? target.name}".`,
      })
    );
    await this.persist('STATE_UPDATED', `project:update:${projectId}`);
    this.emit();
    return { ok: true };
  }

  async togglePauseProject(projectId: string): Promise<ProjectLifecycleResult> {
    this.ensureProjectsInitialized();
    const target = this.getProjectById(projectId);
    if (!target) {
      return { ok: false, code: 'NOT_FOUND', error: 'Project not found.' };
    }
    const nextStatus = target.status === 'paused' ? 'active' : 'paused';
    return this.updateProject(projectId, { status: nextStatus });
  }

  async setRootProject(targetProjectId: string): Promise<RootReassignmentResult> {
    this.ensureProjectsInitialized();
    // Flush current active context ONLY when explicitly inside a project context
    const currentRootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
    if (
      this.activeProjectContextId &&
      this.state.projectData &&
      this.getProjectById(this.activeProjectContextId)
    ) {
      this.state.projectData[this.activeProjectContextId] = this.captureWorkingProjectState();
    }

    const canManageRoot = this.can('settings:write') || this.can('auth:manage');
    const targetBucket = this.state.projectData?.[targetProjectId];
    const result = reassignRootProject({
      projects: this.state.projects ?? [],
      currentRootProjectId: currentRootId,
      targetProjectId,
      primaryRootDomain: this.state.primaryRootDomain ?? DEFAULT_PRIMARY_DOMAIN,
      actorId: this.state.activeUserId,
      actorCanManageRoot: canManageRoot,
      targetHasValidTheme: Boolean(targetBucket?.activeThemeId),
    });

    this.pushProjectAudit(result.auditEvent);
    if (!result.ok) {
      await this.persist('STATE_UPDATED', `project:root-failed:${targetProjectId}`);
      this.notify({
        title: 'Root reassignment blocked',
        description: result.error,
        variant: 'error',
      });
      this.emit();
      return result;
    }

    this.state.projects = result.projects;
    this.state.rootProjectId = result.newRootProjectId ?? currentRootId;
    this.invalidateQueryCache();
    await this.cache.clear?.();

    // If not actively inside a specific project sub-context, point root working state at the new Root Project
    if (!this.activeProjectContextId) {
      const newRootBucket = this.state.projectData?.[this.state.rootProjectId];
      if (newRootBucket) {
        this.applyWorkingProjectState(newRootBucket);
        await this.ensureThemeLoaded(newRootBucket.activeThemeId);
      }
    }

    await this.persist('STATE_UPDATED', `project:root:${this.state.rootProjectId}`);
    this.notify({
      title: 'Root Project updated',
      description: `Public root URL now serves "${this.getRootProject()?.name ?? targetProjectId}". The previous Root Project remains intact.`,
      variant: 'success',
    });
    this.emit();
    return result;
  }

  async archiveProject(projectId: string): Promise<ProjectLifecycleResult> {
    this.ensureProjectsInitialized();
    const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
    const target = this.getProjectById(projectId);
    const guard = canArchiveProject(target, rootId, this.state.activeUserId);
    if (!guard.ok) {
      if (guard.auditEvent) this.pushProjectAudit(guard.auditEvent);
      await this.persist('STATE_UPDATED', `project:archive-blocked:${projectId}`);
      this.notify({
        title: 'Root Project protected',
        description: guard.error,
        variant: 'warning',
      });
      this.emit();
      return guard;
    }

    const nextStatus = target!.status === 'archived' ? 'active' : 'archived';
    this.state.projects = (this.state.projects ?? []).map((p) =>
      p.id === projectId ? { ...p, status: nextStatus, updatedAt: new Date().toISOString() } : p
    );
    const ev = createProjectAuditEvent({
      action: 'project-archived',
      projectId,
      actorId: this.state.activeUserId,
      summary: `${nextStatus === 'archived' ? 'Archived' : 'Restored'} project "${target!.name}".`,
    });
    this.pushProjectAudit(ev);
    await this.persist('STATE_UPDATED', `project:${nextStatus}:${projectId}`);
    this.emit();
    return { ok: true, auditEvent: ev };
  }

  async deleteProject(
    projectId: string,
    options?: { retentionPolicy?: ProjectRetentionPolicy }
  ): Promise<ProjectLifecycleResult> {
    this.ensureProjectsInitialized();
    const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
    const target = this.getProjectById(projectId);
    const guard = canDeleteProject(target, rootId, this.state.activeUserId);
    if (!guard.ok) {
      if (guard.auditEvent) this.pushProjectAudit(guard.auditEvent);
      await this.persist('STATE_UPDATED', `project:delete-blocked:${projectId}`);
      this.notify({
        title: 'Cannot delete active Root Project',
        description: guard.error,
        variant: 'error',
      });
      this.emit();
      return guard;
    }

    const retentionPolicy: ProjectRetentionPolicy = options?.retentionPolicy ?? 'purge';
    const wasActive = this.activeProjectContextId === projectId;
    const outgoingEnabled = wasActive ? [...this.state.enabledPlugins] : [];
    const retainedBackupId =
      retentionPolicy === 'archive-backup'
        ? (await this.createProjectBackup(projectId, `Pre-deletion Archive (${target!.name})`))?.id ?? null
        : null;

    // Clear project-scoped cache namespace and browser storage so orphaned keys never linger.
    await this.cache.delByPrefix?.(buildScopedCachePrefix(`project:${projectId}`));
    evictComponentSnapshotsScope(projectId);
    purgeProjectBrowserScope(projectId);

    this.state.projects = (this.state.projects ?? []).filter((p) => p.id !== projectId);
    if (this.state.projectData) delete this.state.projectData[projectId];
    if (this.state.projectDeployments) delete this.state.projectDeployments[projectId];
    if (this.state.projectApiKeys) delete this.state.projectApiKeys[projectId];
    if (this.state.projectDnsRecords) delete this.state.projectDnsRecords[projectId];
    if (retentionPolicy === 'purge' && this.state.projectBackups) {
      delete this.state.projectBackups[projectId];
    }
    this.state.projectMembers = (this.state.projectMembers ?? []).filter(
      (m) => m.projectId !== projectId
    );
    if (wasActive) {
      this.activeProjectContextId = null;
      const rootBucket = this.state.projectData?.[rootId];
      if (rootBucket) {
        this.applyWorkingProjectState(rootBucket);
        await this.reconcileProjectRuntimeExtensions(outgoingEnabled, rootBucket.enabledPlugins);
      }
    }

    const ev = createProjectAuditEvent({
      action: 'project-deleted',
      projectId,
      actorId: this.state.activeUserId,
      summary:
        retentionPolicy === 'archive-backup'
          ? `Deleted project "${target!.name}" (${target!.slug}) with retained backup archive${retainedBackupId ? ` (${retainedBackupId})` : ''}.`
          : `Deleted project "${target!.name}" (${target!.slug}) and purged isolated resources.`,
    });
    this.pushProjectAudit(ev);
    await this.persist('STATE_UPDATED', `project:delete:${projectId}`);
    this.notify({
      title: `Deleted "${target!.name}"`,
      description:
        retentionPolicy === 'archive-backup'
          ? 'Live resources removed; pre-deletion backup retained.'
          : 'Project data, domains, cache, and isolated resources were purged.',
      variant: 'default',
    });
    this.emit();
    return { ok: true, auditEvent: ev };
  }

  async addProjectDomain(
    projectId: string,
    input: { hostname: string; strategy: 'subdomain' | 'custom' | 'path'; dnsProvider?: DnsProviderId }
  ): Promise<ProjectLifecycleResult> {
    this.ensureProjectsInitialized();
    const target = this.getProjectById(projectId);
    if (!target) return { ok: false, code: 'NOT_FOUND', error: 'Project not found.' };
    const rootDomain = this.state.primaryRootDomain ?? DEFAULT_PRIMARY_DOMAIN;
    const host =
      input.strategy === 'path' ? rootDomain : normalizeHostname(input.hostname);
    if (input.strategy !== 'path' && (!host || !host.includes('.'))) {
      return { ok: false, code: 'INVALID_STATE', error: 'Enter a valid hostname (e.g. app.example.com).' };
    }
    if (input.strategy !== 'path') {
      const conflictProject = (this.state.projects ?? []).find((p) =>
        p.domains.some(
          (d) => d.strategy !== 'path' && normalizeHostname(d.hostname) === host
        )
      );
      if (conflictProject) {
        return {
          ok: false,
          code: 'DOMAIN_CONFLICT',
          error: `Domain "${host}" is already mapped to project "${conflictProject.name}".`,
        };
      }
    }
    const now = new Date().toISOString();
    const randSuffix =
      typeof globalThis.crypto?.getRandomValues === 'function'
        ? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(6)))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
        : Date.now().toString(36);
    const dom: ValdevraProjectDomain = {
      id: `dom-${projectId}-${Date.now().toString(36)}`,
      projectId,
      hostname: host,
      strategy: input.strategy,
      pathPrefix: input.strategy === 'path' ? `/${target.slug}` : undefined,
      isPrimary: false,
      isRootMapping: false,
      verified: input.strategy === 'path',
      sslStatus: input.strategy === 'path' ? 'active' : 'pending',
      dnsProvider: input.dnsProvider ?? target.dnsProvider,
      verificationToken: `valdevra-verify-${target.slug}-${randSuffix}`,
      createdAt: now,
    };
    this.state.projects = (this.state.projects ?? []).map((p) =>
      p.id === projectId ? { ...p, domains: [...p.domains, dom], updatedAt: now } : p
    );
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-domain-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Added ${dom.strategy} domain "${dom.hostname}" to "${target.name}".`,
      })
    );
    await this.persist('STATE_UPDATED', `project:domain:${projectId}`);
    this.emit();
    return { ok: true };
  }

  async verifyProjectDomain(
    projectId: string,
    domainId: string
  ): Promise<{ verified: boolean; message: string; method: 'platform-origin' | 'dns-txt-lookup' | 'unavailable' }> {
    this.ensureProjectsInitialized();
    const project = this.getProjectById(projectId);
    const dom = project?.domains.find((d) => d.id === domainId);
    if (!project || !dom) {
      return { verified: false, method: 'unavailable', message: 'Domain mapping not found.' };
    }
    const checkedAt = new Date().toISOString();
    if (dom.strategy === 'path' || dom.isRootMapping) {
      return {
        verified: dom.verified,
        method: 'platform-origin',
        message: 'Path/root routing uses the primary Studio origin; external TXT verification is not required.',
      };
    }

    let verified = false;
    let verificationError: string | undefined;
    let method: 'dns-txt-lookup' | 'unavailable' = 'unavailable';

    if (typeof fetch === 'function') {
      try {
        const res = await fetch(
          `/api/studio/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domainId)}/verify`,
          { method: 'POST', headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() } }
        );
        if (res.ok) {
          const data = (await res.json()) as { verified?: boolean; error?: string; message?: string };
          method = 'dns-txt-lookup';
          verified = Boolean(data.verified);
          verificationError = verified ? undefined : data.error || data.message || 'TXT record did not match.';
        } else {
          verificationError = `Live DNS verification endpoint returned HTTP ${res.status}. Add TXT record "${dom.verificationToken}" at _valdevra-verify.${dom.hostname} and retry once connected.`;
        }
      } catch {
        verificationError = `Live DNS verification is unavailable in this environment. Add TXT record "${dom.verificationToken}" at _valdevra-verify.${dom.hostname} manually.`;
      }
    } else {
      verificationError = `Live DNS verification requires a network server. Expected TXT "${dom.verificationToken}" at _valdevra-verify.${dom.hostname}.`;
    }

    this.state.projects = (this.state.projects ?? []).map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        domains: p.domains.map((d) =>
          d.id === domainId
            ? {
                ...d,
                verified,
                // Never fabricate active SSL certificates on DNS ownership check alone.
                sslStatus: verified ? d.sslStatus : 'pending',
                lastCheckedAt: checkedAt,
                verificationError,
              }
            : d
        ),
        updatedAt: checkedAt,
      };
    });
    await this.persist('STATE_UPDATED', `project:domain-verify:${projectId}`);
    this.emit();
    return {
      verified,
      method,
      message: verified
        ? 'Domain ownership verified via live DNS TXT record. Configure TLS/SSL on your hosting proxy or provider.'
        : verificationError || 'Domain TXT record was not verified.',
    };
  }

  async removeProjectDomain(projectId: string, domainId: string): Promise<ProjectLifecycleResult> {
    this.ensureProjectsInitialized();
    const target = this.getProjectById(projectId);
    if (!target) return { ok: false, code: 'NOT_FOUND', error: 'Project not found.' };
    const dom = target.domains.find((d) => d.id === domainId);
    if (dom?.isRootMapping || dom?.strategy === 'root') {
      return {
        ok: false,
        code: 'ROOT_PROTECTED',
        error: 'The active root-domain mapping cannot be removed. Assign another project as Root Project first.',
      };
    }
    this.state.projects = (this.state.projects ?? []).map((p) =>
      p.id === projectId
        ? { ...p, domains: p.domains.filter((d) => d.id !== domainId), updatedAt: new Date().toISOString() }
        : p
    );
    await this.persist('STATE_UPDATED', `project:domain-remove:${projectId}`);
    this.emit();
    return { ok: true };
  }

  async addProjectDnsRecord(
    projectId: string,
    record: { domainId: string; type: DnsRecordType; name: string; value: string; ttl?: number }
  ): Promise<void> {
    this.ensureProjectsInitialized();
    const list = this.state.projectDnsRecords?.[projectId] ?? [];
    const next: ValdevraProjectDnsRecord = {
      id: `dns-${Date.now().toString(36)}`,
      projectId,
      domainId: record.domainId,
      type: record.type,
      name: record.name.trim() || '@',
      value: record.value.trim(),
      ttl: record.ttl ?? 300,
      status: 'unverified',
      updatedAt: new Date().toISOString(),
    };
    this.state.projectDnsRecords = {
      ...(this.state.projectDnsRecords ?? {}),
      [projectId]: [next, ...list],
    };
    await this.persist('STATE_UPDATED', `project:dns:${projectId}`);
    this.emit();
  }

  async removeProjectDnsRecord(projectId: string, recordId: string): Promise<void> {
    const list = this.state.projectDnsRecords?.[projectId] ?? [];
    this.state.projectDnsRecords = {
      ...(this.state.projectDnsRecords ?? {}),
      [projectId]: list.filter((r) => r.id !== recordId),
    };
    await this.persist('STATE_UPDATED', `project:dns-remove:${projectId}`);
    this.emit();
  }

  async addProjectMember(
    projectId: string,
    userId: string,
    roleId: ProjectRoleId
  ): Promise<void> {
    this.ensureProjectsInitialized();
    const others = (this.state.projectMembers ?? []).filter(
      (m) => !(m.projectId === projectId && m.userId === userId)
    );
    this.state.projectMembers = [
      ...others,
      {
        id: `pmem-${projectId}-${userId}`,
        projectId,
        userId,
        roleId,
        addedAt: new Date().toISOString(),
      },
    ];
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-member-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Assigned role "${roleId}" to user "${userId}".`,
      })
    );
    await this.persist('STATE_UPDATED', `project:member:${projectId}`);
    this.emit();
  }

  async removeProjectMember(projectId: string, userId: string): Promise<void> {
    this.state.projectMembers = (this.state.projectMembers ?? []).filter(
      (m) => !(m.projectId === projectId && m.userId === userId)
    );
    await this.persist('STATE_UPDATED', `project:member-remove:${projectId}`);
    this.emit();
  }

  async createProjectApiKey(
    projectId: string,
    name: string
  ): Promise<{ key: ValdevraProjectApiKey; plainToken: string }> {
    const bytes = new Uint8Array(18);
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      throw new Error('Secure Web Crypto API is unavailable for API key generation.');
    }
    const randomPart = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const plainToken = `vld_${projectId.replace(/[^a-z0-9]/g, '').slice(0, 6)}_${randomPart}`;
    const key: ValdevraProjectApiKey = {
      id: `pak-${Date.now().toString(36)}`,
      projectId,
      name: name.trim() || 'Project API Token',
      prefix: `${plainToken.slice(0, 14)}…`,
      scopes: ['projects:read', 'projects:content:read'],
      createdAt: new Date().toISOString(),
    };
    const existing = this.state.projectApiKeys?.[projectId] ?? [];
    this.state.projectApiKeys = {
      ...(this.state.projectApiKeys ?? {}),
      [projectId]: [key, ...existing],
    };
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-api-key-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Created project API key "${key.name}" (${key.prefix}).`,
      })
    );
    await this.persist('STATE_UPDATED', `project:apikey:${projectId}`);
    this.emit();
    return { key, plainToken };
  }

  async revokeProjectApiKey(projectId: string, keyId: string): Promise<void> {
    const existing = this.state.projectApiKeys?.[projectId] ?? [];
    this.state.projectApiKeys = {
      ...(this.state.projectApiKeys ?? {}),
      [projectId]: existing.map((k) =>
        k.id === keyId ? { ...k, revokedAt: new Date().toISOString() } : k
      ),
    };
    await this.persist('STATE_UPDATED', `project:apikey-revoke:${projectId}`);
    this.emit();
  }

  async updateProjectEnvVar(
    projectId: string,
    envName: ProjectEnvironmentName,
    key: string,
    value: string | null
  ): Promise<{ ok: boolean; error?: string }> {
    const trimmedKey = key.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(trimmedKey)) {
      return { ok: false, error: 'Variable name must use uppercase letters, numbers, and underscores (e.g. PUBLIC_API_URL).' };
    }
    if (/(SECRET|PASSWORD|TOKEN|PRIVATE|CREDENTIAL|API_KEY|SIGNING_KEY)/i.test(trimmedKey)) {
      return {
        ok: false,
        error: 'Secret-like variable names cannot be stored in public client environment variables. Configure secrets server-side only.',
      };
    }
    const target = this.getProjectById(projectId);
    if (!target) return { ok: false, error: 'Project not found.' };
    this.state.projects = (this.state.projects ?? []).map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        environments: p.environments.map((env) => {
          if (env.name !== envName) return env;
          const nextVars = { ...env.publicVars };
          if (value === null) {
            delete nextVars[trimmedKey];
          } else {
            nextVars[trimmedKey] = value.slice(0, 500);
          }
          return { ...env, publicVars: nextVars };
        }),
        updatedAt: new Date().toISOString(),
      };
    });
    await this.persist('STATE_UPDATED', `project:env:${projectId}:${envName}`);
    this.emit();
    return { ok: true };
  }

  async triggerProjectDeployment(
    projectId: string,
    environment: ProjectEnvironmentName,
    provider?: HostingProviderId
  ): Promise<ValdevraProjectDeployment | null> {
    const target = this.getProjectById(projectId);
    if (!target) return null;
    const startedAt = Date.now();
    const now = new Date().toISOString();
    const existing = this.state.projectDeployments?.[projectId] ?? [];
    const nextVersion = `1.0.${existing.length}`;
    const bucket = this.state.projectData?.[projectId];
    const effectiveProvider = provider ?? target.hostingProvider;
    const isLocalRuntime = effectiveProvider === 'valdevra-cloud';
    const themeCatalogIds = new Set(this.getThemeCatalog().map((t) => t.id));
    const pluginCatalogIds = new Set(this.getPluginCatalog().map((p) => p.id));
    const hasTheme = Boolean(
      bucket?.activeThemeId &&
        (this.themes.has(bucket.activeThemeId) || themeCatalogIds.has(bucket.activeThemeId))
    );
    const missingPlugins = (bucket?.enabledPlugins ?? []).filter(
      (pid) => !this.plugins.has(pid) && !pluginCatalogIds.has(pid)
    );
    const hasBlockingError = !hasTheme;
    const status: ValdevraProjectDeployment['status'] = hasBlockingError
      ? 'failed'
      : isLocalRuntime
        ? 'succeeded'
        : 'pending-external';
    const executionMode: ValdevraProjectDeployment['executionMode'] = isLocalRuntime
      ? 'local-runtime'
      : 'external-unconfigured';

    const steps: ValdevraProjectDeployment['steps'] = [
      { label: 'Validate project context & isolation bucket', status: bucket ? 'ok' : 'error' },
      {
        label: `Verify active theme (${bucket?.activeThemeId ?? 'none'})`,
        status: hasTheme ? 'ok' : 'error',
        detail: hasTheme ? 'Theme registered in runtime.' : 'Active theme is not registered in the runtime.',
      },
      {
        label: `Check ${bucket?.enabledPlugins.length ?? 0} enabled plugin(s)`,
        status: missingPlugins.length === 0 ? 'ok' : 'skipped',
        detail:
          missingPlugins.length === 0
            ? 'All enabled plugins are registered.'
            : `Not loaded in current client runtime: ${missingPlugins.join(', ')}`,
      },
      isLocalRuntime
        ? {
            label: `Record ${environment} release v${nextVersion} for local Valdevra Runtime`,
            status: hasBlockingError ? 'error' : 'ok',
          }
        : {
            label: `Remote deploy to ${effectiveProvider} not executed`,
            status: 'skipped',
            detail: `External hosting adapter "${effectiveProvider}" is not configured with credentials/runner in this environment.`,
          },
    ];

    const dep: ValdevraProjectDeployment = {
      id: `dep-${Date.now().toString(36)}`,
      projectId,
      environment,
      version: nextVersion,
      status,
      executionMode,
      triggeredBy: this.state.activeUserId,
      provider: effectiveProvider,
      durationMs: Math.max(1, Date.now() - startedAt),
      steps,
      createdAt: now,
    };
    this.state.projectDeployments = {
      ...(this.state.projectDeployments ?? {}),
      [projectId]: [dep, ...existing].slice(0, 30),
    };
    this.state.projects = (this.state.projects ?? []).map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        lastDeployedAt: status === 'succeeded' ? now : p.lastDeployedAt,
        environments: p.environments.map((env) =>
          env.name === environment
            ? {
                ...env,
                status:
                  status === 'succeeded'
                    ? ('healthy' as const)
                    : status === 'failed'
                      ? ('degraded' as const)
                      : env.status,
                lastDeployedAt: status === 'succeeded' ? now : env.lastDeployedAt,
              }
            : env
        ),
        updatedAt: now,
      };
    });
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-deployment',
        projectId,
        actorId: this.state.activeUserId,
        summary:
          status === 'succeeded'
            ? `Validated "${target.name}" v${nextVersion} for local ${environment} runtime.`
            : status === 'failed'
              ? `Validation failed for "${target.name}" v${nextVersion} (${environment}).`
              : `Recorded pending external release v${nextVersion} for "${target.name}" (${effectiveProvider} unconfigured).`,
      })
    );
    await this.persist('STATE_UPDATED', `project:deploy:${projectId}`);
    this.notify({
      title:
        status === 'succeeded'
          ? `Validated v${nextVersion} (Local Runtime)`
          : status === 'failed'
            ? `Release v${nextVersion} failed checks`
            : `Release v${nextVersion} pending external target`,
      description:
        status === 'pending-external'
          ? `${effectiveProvider} adapter is not configured; no remote deployment was run.`
          : `${target.name} (${environment})`,
      variant: status === 'succeeded' ? 'success' : status === 'failed' ? 'error' : 'warning',
    });
    this.emit();
    return dep;
  }

  async createProjectBackup(
    projectId: string,
    label?: string
  ): Promise<ValdevraProjectBackup | null> {
    const target = this.getProjectById(projectId);
    if (!target) return null;
    const activeCtx = this.activeProjectContextId ?? (this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID);
    const bucket =
      activeCtx === projectId
        ? this.captureWorkingProjectState()
        : this.state.projectData?.[projectId];
    if (!bucket) return null;
    const snapshotJson = JSON.stringify(bucket);
    const backup: ValdevraProjectBackup = {
      id: `pbk-${Date.now().toString(36)}`,
      projectId,
      label: label?.trim() || `${target.name} Backup`,
      scope: 'full',
      sizeBytes: new Blob([snapshotJson]).size,
      entryCount: bucket.entries.length,
      mediaCount: bucket.media.length,
      createdBy: this.state.activeUserId,
      createdAt: new Date().toISOString(),
      snapshotJson,
    };
    const existing = this.state.projectBackups?.[projectId] ?? [];
    this.state.projectBackups = {
      ...(this.state.projectBackups ?? {}),
      [projectId]: [backup, ...existing].slice(0, 15),
    };
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-backup',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Created isolated backup "${backup.label}" (${backup.entryCount} entries).`,
      })
    );
    await this.persist('STATE_UPDATED', `project:backup:${projectId}`);
    this.emit();
    return backup;
  }

  async restoreProjectBackup(projectId: string, backupId: string): Promise<boolean> {
    const list = this.state.projectBackups?.[projectId] ?? [];
    const backup = list.find((b) => b.id === backupId);
    if (!backup) return false;
    try {
      const parsed = JSON.parse(backup.snapshotJson) as ValdevraProjectContentState<
        ValdevraSiteSettings,
        ValdevraContentTypeSchema,
        ValdevraContentEntry,
        ValdevraMediaItem,
        ValdevraMenu
      >;
      this.state.projectData = this.state.projectData ?? {};
      this.state.projectData[projectId] = parsed;
      const activeCtx =
        this.activeProjectContextId ?? (this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID);
      if (activeCtx === projectId) {
        this.applyWorkingProjectState(parsed);
        await this.ensureThemeLoaded(parsed.activeThemeId);
      }
      await this.persist('STATE_UPDATED', `project:restore:${projectId}`);
      this.notify({
        title: 'Project backup restored',
        description: `Restored "${backup.label}" strictly inside this project context.`,
        variant: 'success',
      });
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  async updateProjectTheme(projectId: string, themeId: string): Promise<boolean> {
    const theme = await this.ensureThemeLoaded(themeId);
    if (!theme) {
      this.addLog('error', 'theme-engine', `Cannot switch project "${projectId}" to missing theme "${themeId}".`);
      return false;
    }
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const nextThemes = new Set(bucket.installedThemes ?? [bucket.activeThemeId]);
    nextThemes.add(themeId);
    bucket.installedThemes = Array.from(nextThemes);
    bucket.activeThemeId = themeId;
    if (this.activeProjectContextId === projectId) {
      return this.switchTheme(themeId);
    }
    await this.persist('THEME_CHANGED', `project:${projectId}:${themeId}`);
    this.notify({
      title: `Theme switched to ${theme.manifest.name}`,
      description: 'Updated strictly for this project.',
      variant: 'success',
    });
    this.emit();
    return true;
  }

  async switchDashboardThemeInProject(projectId: string, themeId: string): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const theme = this.getDashboardThemeById(themeId);
    if (!theme) {
      this.addLog('error', 'dashboard-theme', `Cannot activate missing dashboard theme "${themeId}" in project "${projectId}".`);
      return false;
    }
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const currentId = bucket.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    if (currentId !== themeId) {
      bucket.previousDashboardThemeId = currentId;
    }
    bucket.activeDashboardThemeId = themeId;
    const uid = this.state.activeUserId;
    const installed = this.getUserDashboardThemeIds(uid);
    if (!installed.includes(themeId)) {
      this.state.userDashboardThemeLibrary = {
        ...(this.state.userDashboardThemeLibrary ?? {}),
        [uid]: [...installed, themeId],
      };
    }
    if (!bucket.dashboardThemeConfigs?.[themeId]) {
      bucket.dashboardThemeConfigs = {
        ...(bucket.dashboardThemeConfigs ?? {}),
        [themeId]: { ...theme.configDefaults },
      };
    }
    if (this.activeProjectContextId === projectId) {
      return this.switchDashboardTheme(themeId);
    }
    await this.persist('THEME_CHANGED', `project:${projectId}:dashboard-switch:${themeId}`);
    this.notify({
      title: `Dashboard switched to ${theme.manifest.name}`,
      description: 'Updated strictly for this project.',
      variant: 'success',
    });
    this.emit();
    return true;
  }

  async rollbackDashboardThemeInProject(projectId: string): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const currentId = bucket.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    const prevId = bucket.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID;
    const targetId =
      prevId && prevId !== currentId && this.getDashboardThemeById(prevId)
        ? prevId
        : DEFAULT_DASHBOARD_THEME_ID;
    return this.switchDashboardThemeInProject(projectId, targetId);
  }

  getProjectDashboardThemeConfig(projectId: string, themeId: string): ValdevraDashboardThemeConfig {
    const theme =
      this.getDashboardThemeById(themeId) ??
      this.getDashboardThemeById(DEFAULT_DASHBOARD_THEME_ID)!;
    const bucket = this.getProjectState(projectId);
    const saved = (bucket?.dashboardThemeConfigs?.[themeId] ?? {}) as Partial<ValdevraDashboardThemeConfig>;
    return {
      ...theme.configDefaults,
      ...saved,
    };
  }

  async configureDashboardThemeInProject(
    projectId: string,
    themeId: string,
    patch: Partial<ValdevraDashboardThemeConfig>
  ): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const merged = {
      ...this.getProjectDashboardThemeConfig(projectId, themeId),
      ...patch,
    };
    const parsed = DashboardThemeConfigSchema.safeParse(merged);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid dashboard theme configuration: ${parsed.error.message}`,
        'INVALID_CUSTOMIZER'
      );
    }
    bucket.dashboardThemeConfigs = {
      ...(bucket.dashboardThemeConfigs ?? {}),
      [themeId]: parsed.data,
    };
    if (this.activeProjectContextId === projectId) {
      this.state.dashboardThemeConfigs = {
        ...(this.state.dashboardThemeConfigs ?? {}),
        [themeId]: parsed.data,
      };
    }
    await this.persist('THEME_CHANGED', `project:${projectId}:dashboard-config:${themeId}`);
    this.emit();
    return true;
  }

  async resetDashboardThemeConfigInProject(projectId: string, themeId: string): Promise<boolean> {
    if (!this.requirePermission('settings:write')) return false;
    const theme = this.getDashboardThemeById(themeId);
    if (!theme) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    bucket.dashboardThemeConfigs = {
      ...(bucket.dashboardThemeConfigs ?? {}),
      [themeId]: { ...theme.configDefaults },
    };
    if (this.activeProjectContextId === projectId) {
      this.state.dashboardThemeConfigs = {
        ...(this.state.dashboardThemeConfigs ?? {}),
        [themeId]: { ...theme.configDefaults },
      };
    }
    await this.persist('THEME_CHANGED', `project:${projectId}:dashboard-reset:${themeId}`);
    this.emit();
    return true;
  }

  async activatePluginFromThemeInProject(
    projectId: string,
    themeId: string,
    pluginId: string
  ): Promise<boolean> {
    if (!projectId || !themeId || !pluginId) return false;
    if (this.isCoreSdkPluginId(pluginId)) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    if (!this.getUserPluginIds().includes(pluginId)) {
      await this.addPluginToAccount(pluginId);
    }
    const enabled = bucket.enabledPlugins.includes(pluginId);
    if (!enabled) {
      const ok = await this.activatePluginInProject(projectId, pluginId);
      if (!ok) return false;
    }
    // Re-acquire bucket after async activation since persist()/captureWorkingProjectState replaces the object reference.
    const freshBucket = this.getMutableProjectBucket(projectId);
    if (!freshBucket) return false;
    const currentMap = freshBucket.themeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    if (!existing.includes(pluginId)) {
      freshBucket.themeLinkedPlugins = {
        ...currentMap,
        [themeId]: [...existing, pluginId],
      };
      if (this.activeProjectContextId === projectId) {
        this.state.themeLinkedPlugins = structuredClone(freshBucket.themeLinkedPlugins);
      }
      await this.persist('PLUGIN_TOGGLED', `project:${projectId}:theme-link:${themeId}:${pluginId}`);
      this.emit();
    }
    return true;
  }

  async activatePluginFromDashboardThemeInProject(
    projectId: string,
    themeId: string,
    pluginId: string
  ): Promise<boolean> {
    if (!projectId || !themeId || !pluginId) return false;
    if (!this.requirePermission('settings:write')) return false;
    if (this.isCoreSdkPluginId(pluginId)) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    if (!this.getUserPluginIds().includes(pluginId)) {
      await this.addPluginToAccount(pluginId);
    }
    const enabled = bucket.enabledPlugins.includes(pluginId);
    if (!enabled) {
      const ok = await this.activatePluginInProject(projectId, pluginId);
      if (!ok) return false;
    }
    // Re-acquire bucket after async activation since persist()/captureWorkingProjectState replaces the object reference.
    const freshBucket = this.getMutableProjectBucket(projectId);
    if (!freshBucket) return false;
    const currentMap = freshBucket.dashboardThemeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    if (!existing.includes(pluginId)) {
      freshBucket.dashboardThemeLinkedPlugins = {
        ...currentMap,
        [themeId]: [...existing, pluginId],
      };
      if (this.activeProjectContextId === projectId) {
        this.state.dashboardThemeLinkedPlugins = structuredClone(freshBucket.dashboardThemeLinkedPlugins);
      }
      await this.persist('PLUGIN_TOGGLED', `project:${projectId}:dash-link:${themeId}:${pluginId}`);
      this.emit();
    }
    return true;
  }

  async unlinkPluginFromThemeInProject(
    projectId: string,
    themeId: string,
    pluginId: string,
    options?: { deactivate?: boolean }
  ): Promise<boolean> {
    if (!projectId || !themeId || !pluginId) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const currentMap = bucket.themeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    bucket.themeLinkedPlugins = {
      ...currentMap,
      [themeId]: existing.filter((id) => id !== pluginId),
    };
    if (this.activeProjectContextId === projectId) {
      this.state.themeLinkedPlugins = structuredClone(bucket.themeLinkedPlugins);
    }
    if (options?.deactivate) {
      await this.deactivatePluginInProject(projectId, pluginId);
    } else {
      await this.persist('PLUGIN_TOGGLED', `project:${projectId}:theme-unlink:${themeId}:${pluginId}`);
      this.emit();
    }
    return true;
  }

  async unlinkPluginFromDashboardThemeInProject(
    projectId: string,
    themeId: string,
    pluginId: string,
    options?: { deactivate?: boolean }
  ): Promise<boolean> {
    if (!projectId || !themeId || !pluginId) return false;
    if (!this.requirePermission('settings:write')) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const currentMap = bucket.dashboardThemeLinkedPlugins ?? {};
    const existing = Array.isArray(currentMap[themeId]) ? currentMap[themeId] : [];
    bucket.dashboardThemeLinkedPlugins = {
      ...currentMap,
      [themeId]: existing.filter((id) => id !== pluginId),
    };
    if (this.activeProjectContextId === projectId) {
      this.state.dashboardThemeLinkedPlugins = structuredClone(bucket.dashboardThemeLinkedPlugins);
    }
    if (options?.deactivate) {
      await this.deactivatePluginInProject(projectId, pluginId);
    } else {
      await this.persist('PLUGIN_TOGGLED', `project:${projectId}:dash-unlink:${themeId}:${pluginId}`);
      this.emit();
    }
    return true;
  }

  async applyThemeDemoConfigInProject(
    projectId: string,
    themeId: string,
    themePatch?: Record<string, unknown>,
    pluginPatches?: Record<string, Record<string, unknown>>
  ): Promise<boolean> {
    if (!projectId || !themeId) return false;
    if (!this.requirePermission('settings:write')) return false;
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    if (themePatch && Object.keys(themePatch).length > 0) {
      const current = bucket.themeCustomizers?.[themeId] ?? {};
      await this.configureThemeInProject(projectId, themeId, { ...current, ...themePatch });
    }
    if (pluginPatches) {
      for (const [pluginId, patch] of Object.entries(pluginPatches)) {
        await this.configurePluginInProject(projectId, pluginId, patch);
      }
    }
    return true;
  }

  async toggleProjectPlugin(
    projectId: string,
    pluginId: string,
    enabled: boolean
  ): Promise<boolean> {
    if (enabled) {
      return this.activatePluginInProject(projectId, pluginId);
    }
    return this.deactivatePluginInProject(projectId, pluginId);
  }

  private getMutableProjectBucket(projectId: string) {
    this.ensureProjectsInitialized();
    if (this.activeProjectContextId === projectId && this.state.projectData?.[projectId]) {
      this.state.projectData[projectId] = this.captureWorkingProjectState();
    }
    return this.state.projectData?.[projectId] ?? null;
  }

  getProjectCache(projectId: string, pluginId?: string): CacheAdapter {
    return createScopedCacheAdapter(
      this.cache,
      buildScopedCachePrefix(`project:${projectId}`, pluginId)
    );
  }

  async installPluginInProject(projectId: string, pluginId: string): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const installed = new Set(bucket.installedPlugins);
    installed.add(pluginId);
    bucket.installedPlugins = Array.from(installed);
    const activeCtx = this.activeProjectContextId ?? (this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID);
    if (activeCtx === projectId) {
      this.state.installedPlugins = [...bucket.installedPlugins];
    }
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Installed plugin "${pluginId}" strictly in project "${projectId}".`,
      })
    );
    await this.persist('PLUGIN_TOGGLED', `project:${projectId}:install:${pluginId}`);
    this.emit();
    return true;
  }

  async activatePluginInProject(projectId: string, pluginId: string): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const wasInstalled = bucket.installedPlugins.includes(pluginId);
    const wasEnabled = bucket.enabledPlugins.includes(pluginId);
    const installed = new Set(bucket.installedPlugins);
    const enabled = new Set(bucket.enabledPlugins);
    installed.add(pluginId);
    enabled.add(pluginId);
    bucket.installedPlugins = Array.from(installed);
    bucket.enabledPlugins = Array.from(enabled);

    if (this.activeProjectContextId === projectId) {
      this.state.installedPlugins = [...bucket.installedPlugins];
      const ok = await this.activatePlugin(pluginId);
      if (!ok) {
        const freshBucket = this.getMutableProjectBucket(projectId);
        if (freshBucket) {
          if (!wasEnabled) {
            freshBucket.enabledPlugins = freshBucket.enabledPlugins.filter((id) => id !== pluginId);
          }
          if (!wasInstalled) {
            freshBucket.installedPlugins = freshBucket.installedPlugins.filter((id) => id !== pluginId);
            this.state.installedPlugins = [...freshBucket.installedPlugins];
          }
        }
        return false;
      }
    } else {
      this.pushProjectAudit(
        createProjectAuditEvent({
          action: 'project-extension-updated',
          projectId,
          actorId: this.state.activeUserId,
          summary: `Activated plugin "${pluginId}" strictly in project "${projectId}".`,
        })
      );
      await this.persist('PLUGIN_TOGGLED', `project:${projectId}:activate:${pluginId}`);
      this.emit();
    }
    return true;
  }

  async deactivatePluginInProject(projectId: string, pluginId: string): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    if (pluginId === 'valdevra-core-pro') return false;
    bucket.enabledPlugins = bucket.enabledPlugins.filter((id) => id !== pluginId);

    if (this.activeProjectContextId === projectId) {
      await this.deactivatePlugin(pluginId);
    } else {
      this.pushProjectAudit(
        createProjectAuditEvent({
          action: 'project-extension-updated',
          projectId,
          actorId: this.state.activeUserId,
          summary: `Deactivated plugin "${pluginId}" in project "${projectId}".`,
        })
      );
      await this.persist('PLUGIN_TOGGLED', `project:${projectId}:deactivate:${pluginId}`);
      this.emit();
    }
    return true;
  }

  async uninstallPluginFromProject(
    projectId: string,
    pluginId: string,
    options?: { purgeData?: boolean }
  ): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    if (pluginId === 'valdevra-core-pro') return false;

    if (this.activeProjectContextId === projectId && this.state.enabledPlugins.includes(pluginId)) {
      await this.deactivatePlugin(pluginId);
    }
    const targetBucket = this.getMutableProjectBucket(projectId);
    if (!targetBucket) return false;
    targetBucket.enabledPlugins = targetBucket.enabledPlugins.filter((id) => id !== pluginId);
    targetBucket.installedPlugins = targetBucket.installedPlugins.filter((id) => id !== pluginId);

    // Strip dangling links from this project's themes and dashboard themes only.
    if (targetBucket.themeLinkedPlugins) {
      const nextThemeLinks: Record<string, string[]> = {};
      for (const [tid, list] of Object.entries(targetBucket.themeLinkedPlugins)) {
        nextThemeLinks[tid] = (list ?? []).filter((id) => id !== pluginId);
      }
      targetBucket.themeLinkedPlugins = nextThemeLinks;
    }
    if (targetBucket.dashboardThemeLinkedPlugins) {
      const nextDashLinks: Record<string, string[]> = {};
      for (const [tid, list] of Object.entries(targetBucket.dashboardThemeLinkedPlugins)) {
        nextDashLinks[tid] = (list ?? []).filter((id) => id !== pluginId);
      }
      targetBucket.dashboardThemeLinkedPlugins = nextDashLinks;
    }

    if (options?.purgeData) {
      const nextSettings = { ...targetBucket.pluginSettings };
      delete nextSettings[pluginId];
      targetBucket.pluginSettings = nextSettings;
      const nextStorage = { ...(targetBucket.pluginStorage ?? {}) };
      delete nextStorage[pluginId];
      targetBucket.pluginStorage = nextStorage;
      if (this.activeProjectContextId === projectId) {
        this.state.pluginSettings = structuredClone(targetBucket.pluginSettings);
        this.state.pluginStorage = structuredClone(targetBucket.pluginStorage);
      }
    }
    if (this.activeProjectContextId === projectId) {
      this.state.installedPlugins = [...targetBucket.installedPlugins];
      this.state.enabledPlugins = [...targetBucket.enabledPlugins];
      if (targetBucket.themeLinkedPlugins) {
        this.state.themeLinkedPlugins = structuredClone(targetBucket.themeLinkedPlugins);
      }
      if (targetBucket.dashboardThemeLinkedPlugins) {
        this.state.dashboardThemeLinkedPlugins = structuredClone(targetBucket.dashboardThemeLinkedPlugins);
      }
    }

    await this.cache.delByPrefix?.(buildScopedCachePrefix(`project:${projectId}`, pluginId));
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Uninstalled plugin "${pluginId}" from project "${projectId}"${options?.purgeData ? ' (data purged)' : ' (data retained)'}. Shared catalog unchanged.`,
      })
    );
    await this.persist('PLUGIN_TOGGLED', `project:${projectId}:uninstall:${pluginId}`);
    this.emit();
    return true;
  }

  getProjectPluginConfig(projectId: string, pluginId: string): Record<string, unknown> {
    const bucket = this.getMutableProjectBucket(projectId);
    return structuredClone(bucket?.pluginSettings?.[pluginId] ?? {});
  }

  async configurePluginInProject(
    projectId: string,
    pluginId: string,
    patch: Record<string, unknown>
  ): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const nextConfig: Record<string, unknown> = {
      ...(bucket.pluginSettings?.[pluginId] ?? {}),
      ...patch,
    };
    bucket.pluginSettings = {
      ...bucket.pluginSettings,
      [pluginId]: nextConfig,
    };
    if (this.activeProjectContextId === projectId) {
      this.state.pluginSettings = {
        ...this.state.pluginSettings,
        [pluginId]: structuredClone(nextConfig),
      };
    }
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Updated configuration for plugin "${pluginId}" inside project "${projectId}".`,
      })
    );
    await this.persist('STATE_UPDATED', `project:${projectId}:plugin-config:${pluginId}`);
    this.emit();
    return true;
  }

  getProjectPluginStorage<T = unknown>(projectId: string, pluginId: string, key: string): T | null {
    const bucket = this.getMutableProjectBucket(projectId);
    const val = bucket?.pluginStorage?.[pluginId]?.data?.[key];
    return val === undefined ? null : (structuredClone(val) as T);
  }

  async setProjectPluginStorage(
    projectId: string,
    pluginId: string,
    key: string,
    value: unknown,
    schemaVersion = 1
  ): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const storageMap: Record<string, ValdevraProjectPluginStorageBucket> = {
      ...(bucket.pluginStorage ?? {}),
    };
    const existing = storageMap[pluginId] ?? { schemaVersion, data: {} };
    storageMap[pluginId] = {
      schemaVersion,
      data: { ...existing.data, [key]: structuredClone(value) },
    };
    bucket.pluginStorage = storageMap;
    if (this.activeProjectContextId === projectId) {
      this.state.pluginStorage = structuredClone(storageMap);
    }
    await this.persist('STATE_UPDATED', `project:${projectId}:plugin-storage:${pluginId}`);
    this.emit();
    return true;
  }

  async installThemeInProject(projectId: string, themeId: string): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const nextThemes = new Set(bucket.installedThemes ?? [bucket.activeThemeId]);
    nextThemes.add(themeId);
    bucket.installedThemes = Array.from(nextThemes);
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Installed theme "${themeId}" strictly in project "${projectId}".`,
      })
    );
    await this.persist('THEME_CHANGED', `project:${projectId}:theme-install:${themeId}`);
    this.emit();
    return true;
  }

  async activateThemeInProject(projectId: string, themeId: string): Promise<boolean> {
    const theme = await this.ensureThemeLoaded(themeId);
    if (!theme) {
      this.addLog('error', 'theme-engine', `Cannot activate missing theme "${themeId}" in project "${projectId}".`);
      return false;
    }
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    const nextThemes = new Set(bucket.installedThemes ?? [bucket.activeThemeId]);
    nextThemes.add(themeId);
    bucket.installedThemes = Array.from(nextThemes);
    bucket.activeThemeId = themeId;
    if (this.activeProjectContextId === projectId) {
      return this.switchTheme(themeId);
    }
    this.pushProjectAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Activated theme "${themeId}" strictly in project "${projectId}".`,
      })
    );
    await this.persist('THEME_CHANGED', `project:${projectId}:theme-activate:${themeId}`);
    this.emit();
    return true;
  }

  getProjectThemeConfig(projectId: string, themeId: string): Record<string, unknown> {
    const bucket = this.getMutableProjectBucket(projectId);
    return structuredClone(bucket?.themeCustomizers?.[themeId] ?? {});
  }

  async configureThemeInProject(
    projectId: string,
    themeId: string,
    values: Record<string, unknown>
  ): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    bucket.themeCustomizers = {
      ...bucket.themeCustomizers,
      [themeId]: structuredClone(values),
    };
    if (this.activeProjectContextId === projectId) {
      this.state.themeCustomizers = {
        ...this.state.themeCustomizers,
        [themeId]: structuredClone(values),
      };
    }
    await this.persist('THEME_CHANGED', `project:${projectId}:theme-config:${themeId}`);
    this.emit();
    return true;
  }

  async uninstallThemeFromProject(projectId: string, themeId: string): Promise<boolean> {
    const bucket = this.getMutableProjectBucket(projectId);
    if (!bucket) return false;
    if (bucket.activeThemeId === themeId) return false;
    bucket.installedThemes = (bucket.installedThemes ?? []).filter((id) => id !== themeId);
    const nextCustomizers = { ...bucket.themeCustomizers };
    delete nextCustomizers[themeId];
    bucket.themeCustomizers = nextCustomizers;
    if (bucket.themeLinkedPlugins) {
      const nextLinks = { ...bucket.themeLinkedPlugins };
      delete nextLinks[themeId];
      bucket.themeLinkedPlugins = nextLinks;
    }
    if (this.activeProjectContextId === projectId) {
      this.state.themeCustomizers = structuredClone(nextCustomizers);
      if (bucket.themeLinkedPlugins) {
        this.state.themeLinkedPlugins = structuredClone(bucket.themeLinkedPlugins);
      }
    }
    await this.persist('THEME_CHANGED', `project:${projectId}:theme-uninstall:${themeId}`);
    this.emit();
    return true;
  }

  getProjectIsolationReport(projectId: string) {
    const project = this.getProjectById(projectId);
    const bucket = this.state.projectData?.[projectId];
    if (!project || !bucket) return null;
    const installedThemes = Array.from(
      new Set([
        ...(bucket.installedThemes ?? []),
        bucket.activeThemeId,
        ...Object.keys(bucket.themeCustomizers ?? {}),
      ])
    ).filter(Boolean);
    const activePlugins = [...bucket.enabledPlugins];
    const installedPlugins = Array.from(new Set([...bucket.installedPlugins, ...activePlugins]));
    const inactivePlugins = installedPlugins.filter((id) => !activePlugins.includes(id));
    return {
      projectId: project.id,
      projectName: project.name,
      isolationStrategy: project.isolationStrategy,
      activeThemeId: bucket.activeThemeId,
      installedThemes,
      installedPlugins,
      activePlugins,
      inactivePlugins,
      configuredPluginCount: Object.keys(bucket.pluginSettings ?? {}).length,
      storagePluginCount: Object.keys(bucket.pluginStorage ?? {}).length,
      environmentCount: project.environments.length,
      publicVarCount: project.environments.reduce(
        (acc, e) => acc + Object.keys(e.publicVars ?? {}).length,
        0
      ),
      secretKeyCount: project.environments.reduce(
        (acc, e) => acc + (e.secretKeys?.length ?? 0),
        0
      ),
      cacheNamespace: buildScopedCachePrefix(`project:${project.id}`),
    };
  }

  async saveProjectAsBlueprint(
    projectId: string,
    input: { name: string; description?: string; category?: string; tags?: string[] }
  ): Promise<{ ok: true; blueprint: ValdevraApplicationBlueprint } | { ok: false; error: string }> {
    const project = this.getProjectById(projectId);
    const bucket = this.state.projectData?.[projectId];
    if (!project || !bucket) {
      return { ok: false, error: 'Project not found.' };
    }
    const cleanName = input.name.trim().slice(0, 80);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Blueprint name must be at least 2 characters.' };
    }
    const baseSlug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-blueprint';
    let id = `custom-${baseSlug}`;
    let counter = 2;
    while (defaultBlueprintRegistry.get(id)) {
      id = `custom-${baseSlug}-${counter}`;
      counter += 1;
    }
    const blueprint: ValdevraApplicationBlueprint = {
      id,
      name: cleanName,
      category: (input.category || project.category || 'Custom').trim().slice(0, 40),
      description: (input.description || project.description || `Saved from project "${project.name}".`).trim().slice(0, 300),
      icon: project.icon || 'Layers',
      recommendedThemeId: bucket.activeThemeId || 'valdevra-core-theme',
      requiredPluginIds: ['valdevra-core-pro'],
      optionalPluginIds: bucket.enabledPlugins.filter((pid) => pid !== 'valdevra-core-pro'),
      version: '1.0.0',
      defaultSiteTagline: bucket.siteSettings.tagline || `${cleanName} powered by ValdevraCMS Studio.`,
      defaultPages:
        bucket.entries.slice(0, 5).map((e) => ({
          title: e.title,
          slug: e.slug,
          excerpt: typeof e.fields?.excerpt === 'string' ? e.fields.excerpt : '',
          body: typeof e.fields?.body === 'string' ? e.fields.body : '',
        })) || [],
      defaultMenus: [
        { location: 'header', label: 'Home', href: '/' },
      ],
      defaultIsolation: project.isolationStrategy,
      requiredCapabilities: ['projects:content:read', 'projects:content:write'],
      tags: (input.tags ?? ['custom', project.slug]).map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 8),
    };
    defaultBlueprintRegistry.register(blueprint);
    this.state.customBlueprints = [blueprint, ...(this.state.customBlueprints ?? []).filter((b) => b.id !== blueprint.id)];
    this.state.projectAuditLog = [
      createProjectAuditEvent({
        action: 'project-blueprint-saved',
        projectId,
        actorId: this.state.activeUserId,
        summary: `Saved project "${project.name}" as reusable blueprint "${blueprint.name}" (${blueprint.id}).`,
      }),
      ...(this.state.projectAuditLog ?? []),
    ].slice(0, 300);
    await this.persist('STATE_UPDATED', `blueprint-saved:${blueprint.id}`);
    this.emit();
    return { ok: true, blueprint };
  }

  private async persist(
    event: 'STATE_UPDATED' | 'THEME_CHANGED' | 'PLUGIN_TOGGLED' | 'CONTENT_SAVED',
    detail?: string
  ): Promise<void> {
    // Only sync working state into projectData when an explicit project context is active;
    // never overwrite rootProjectId with unattributed working state from Studio or fresh boot.
    if (
      this.activeProjectContextId &&
      this.state.projectData &&
      this.getProjectById(this.activeProjectContextId)
    ) {
      this.state.projectData[this.activeProjectContextId] = this.captureWorkingProjectState();
      this.state.workingContextProjectId = this.activeProjectContextId;
    }
    await this.adapter.saveState(this.state);
    this.sync.publish(event, detail, this.activeProjectContextId);
  }

  private async reloadFromAdapter(): Promise<void> {
    const latest = await this.adapter.loadState();
    if (!latest) return;

    // Preserve this tab's active project context on cross-tab sync so activating a theme
    // in Project A in another tab never replaces Project B's working theme in this tab.
    const nextState = structuredClone(latest);
    const activeCtx = this.activeProjectContextId;
    const prevThemeId = this.state.activeThemeId;
    const prevEnabled = [...this.state.enabledPlugins];
    const corePluginsChanged =
      JSON.stringify(nextState.enabledCorePlugins ?? []) !==
      JSON.stringify(this.state.enabledCorePlugins ?? []);
    const coreLinkedChanged =
      JSON.stringify(nextState.coreLinkedModules ?? []) !==
      JSON.stringify(this.state.coreLinkedModules ?? []);

    this.state = nextState;
    const rootId = this.state.rootProjectId ?? DEFAULT_ROOT_PROJECT_ID;
    if (activeCtx && this.state.projectData?.[activeCtx]) {
      this.applyWorkingProjectState(this.state.projectData[activeCtx]!);
    } else if (activeCtx && !(this.state.projects ?? []).some((p) => p.id === activeCtx)) {
      this.activeProjectContextId = null;
      if (this.state.projectData?.[rootId]) {
        this.applyWorkingProjectState(this.state.projectData[rootId]!);
      }
    } else if (!activeCtx && this.state.projectData?.[rootId]) {
      this.applyWorkingProjectState(this.state.projectData[rootId]!);
    }

    const themeChanged = this.state.activeThemeId !== prevThemeId;
    const pluginsChanged =
      JSON.stringify(this.state.enabledPlugins) !== JSON.stringify(prevEnabled);

    this.queryClient.invalidate();
    await this.cache.clear?.();
    if (themeChanged) {
      await this.ensureThemeLoaded(this.state.activeThemeId);
    }
    if (pluginsChanged || corePluginsChanged) {
      await this.reconcileProjectRuntimeExtensions(prevEnabled, this.state.enabledPlugins);
    }
    if (themeChanged || coreLinkedChanged) {
      this.syncVwfExtensionContributions();
    }
    this.emit();
  }
}

export function pickContrastingAccentText(hex: string, fallback = '#FFFFFF'): string {
  const clean = hex.trim().replace(/^#/, '');
  let r: number;
  let g: number;
  let b: number;
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    r = parseInt(clean[0]! + clean[0]!, 16);
    g = parseInt(clean[1]! + clean[1]!, 16);
    b = parseInt(clean[2]! + clean[2]!, 16);
  } else {
    return fallback;
  }
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.2 ? '#0F172A' : '#FFFFFF';
}

export { ValdevraKernel as VyeronKernel };
export type { KernelSnapshot as VyeronKernelSnapshot };


