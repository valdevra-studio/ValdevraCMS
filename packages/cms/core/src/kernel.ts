import type { z } from '@valdevra/core/zod-compat';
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
  API_VERSION,
  PLUGIN_STORAGE_MAX_BYTES,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraValidationError,
  createIsolatedEventBus,
  isApiVersionCompatible,
  resolvePluginLoadOrder,
  slugify,
  type EventBusInstance,
  type IValdevraDataAdapter,
  type ValdevraAdminMenuItem,
  type ValdevraCommandConfig,
  type ValdevraComponentRef,
  type ValdevraContentEntry,
  type ValdevraContentQueryFilter,
  type ValdevraContentRevision,
  type ValdevraContentTypeSchema,
  type ValdevraDiagnosticLog,
  type ValdevraExternalApiConfig,
  type ValdevraLocale,
  type ValdevraMediaItem,
  type ValdevraMenu,
  type ValdevraPersistedState,
  type ValdevraRole,
  type ValdevraRouteCollision,
  type ValdevraSiteBackup,
  type ValdevraSiteSettings,
  type ValdevraSlotName,
  type ValdevraToast,
  type ValdevraUser,
} from '@valdevra-cms/shared';
import { PluginManifestSchema, ThemeManifestSchema } from '@valdevra-cms/validation';
import { DiagnosticLogBuffer } from '@valdevra-cms/logger';
import { ExternalApiRegistry, normalizeSiteSettings } from '@valdevra-cms/config';
import {
  MemoryDataAdapter,
  createSeedState,
  exportSiteBackup,
  importSiteBackup,
  migratePersistedState,
  seedInitialData,
} from '@valdevra-cms/storage';
import { PermissionRegistry, canUserPerform, deepFreeze } from '@valdevra-cms/permissions';
import { UserDirectoryService } from '@valdevra-cms/users';
import { ContentTypeRegistry } from '@valdevra-cms/content-types';
import { ContentService, type ContentSaveOptions } from '@valdevra-cms/content';
import { MediaLibraryService } from '@valdevra-cms/media';
import { MenuManager, RouteRegistry, type MatchedPluginRoute } from '@valdevra-cms/navigation';
import { ThemeRegistry, computeThemeFrontendCssVars } from '@valdevra-cms/themes';
import {
  IsolatedHookEngine,
  ValdevraNpmLibraryRegistry,
  evaluatePluginConflicts,
  normalizeShortcut,
  parseExternalExtensionPackage,
  buildValdevraPluginFromPackage,
  buildValdevraThemeFromPackage,
  type ConflictResolutionMode,
  type LiveRegistryOverlapSnapshot,
  type NpmBridgePolicy,
  type ProbedPluginFingerprint,
  type ValdevraBlockDefinition,
  type ValdevraFieldTypeDefinition,
  type ValdevraPlugin,
  type ValdevraRouteConfig,
  type ValdevraSettingsConfig,
  type ValdevraSlotComponentProps,
  type ValdevraSlotRegistration,
  type ValdevraTheme,
} from '@valdevra-cms/extensions';
import { DisposalRegistry } from './disposal.js';
import { createFrozenPluginAPI } from './proxy.js';
import {
  CMS_CORE_MODULE_EXTENSION_POINT,
  CMS_PLUGIN_EXTENSION_POINT,
  CMS_THEME_EXTENSION_POINT,
  createCmsCoreLogger,
  createCmsValdevraApp,
  createCmsValdevraSignals,
  type CmsKernelSnapshotSummary,
  type CmsValdevraSignals,
  type ValdevraCoreRuntimeSummary,
} from './valdevraRuntime.js';

export interface HeadlessKernelOptions {
  adapter?: IValdevraDataAdapter;
  initialState?: Partial<ValdevraPersistedState>;
  conflictMode?: ConflictResolutionMode;
  bundledModules?: Record<string, unknown>;
  navigate?: (href: string) => void;
}

export interface HeadlessKernelSnapshot extends CmsKernelSnapshotSummary {
  booted: boolean;
  safeMode: boolean;
  activeThemeId: string;
  activeUserId: string;
  enabledPlugins: string[];
  enabledCorePlugins: string[];
  installedPlugins: string[];
  registeredPluginIds: string[];
  registeredThemeIds: string[];
  siteSettings: ValdevraSiteSettings;
  contentTypes: ValdevraContentTypeSchema[];
  entries: ValdevraContentEntry[];
  media: ValdevraMediaItem[];
  menus: ValdevraMenu[];
  roles: ValdevraRole[];
  users: ValdevraUser[];
  pluginSettings: Record<string, Record<string, unknown>>;
  themeCustomizers: Record<string, Record<string, unknown>>;
  externalApis: ValdevraExternalApiConfig[];
  slots: ValdevraSlotRegistration[];
  adminMenuItems: ValdevraAdminMenuItem[];
  adminRoutes: ValdevraRouteConfig[];
  publicRoutes: ValdevraRouteConfig[];
  routeCollisions: ValdevraRouteCollision[];
  commands: ValdevraCommandConfig[];
  blocks: ValdevraBlockDefinition[];
  fieldTypes: ValdevraFieldTypeDefinition[];
  settingsSchemas: ValdevraSettingsConfig[];
  diagnostics: ValdevraDiagnosticLog[];
  toasts: (ValdevraToast & { id: string })[];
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
  revision: number;
}

const PROTECTED_CORE_PLUGIN_IDS = new Set([
  'valdevra-core-pro',
  'valdevra-core-content',
  'valdevra-core-admin',
]);

export class HeadlessValdevraKernel {
  private readonly adapter: IValdevraDataAdapter;
  readonly disposal = new DisposalRegistry();
  readonly hooks: IsolatedHookEngine;
  readonly npmRegistry: ValdevraNpmLibraryRegistry;
  readonly logBuffer: DiagnosticLogBuffer;
  readonly tracer = createTracer({ service: 'valdevracms', maxTraces: 50 });
  readonly metrics = createMetricsRegistry();
  readonly cache: CacheAdapter = createMemoryCacheAdapter();
  readonly queryClient = createQueryClient();
  readonly coreLogger: ValdevraLoggerAdapter;
  readonly eventBus: EventBusInstance;
  readonly valdevraSignals: CmsValdevraSignals<HeadlessKernelSnapshot> =
    createCmsValdevraSignals<HeadlessKernelSnapshot>();

  private vwfApp: VwfApplication;
  private latestVwfHealth: VwfHealthReport | null = null;
  private signalsDisposed = false;
  private _booted = false;
  private safeMode = false;
  private seq = 0;
  private revision = 0;
  private readonly navigateCb?: (href: string) => void;
  private conflictMode: ConflictResolutionMode;

  get booted(): boolean {
    return this._booted;
  }

  private state: ValdevraPersistedState;
  private readonly contentTypeRegistry = new ContentTypeRegistry();
  private contentService: ContentService;
  private mediaService: MediaLibraryService;
  private menuManager: MenuManager;
  private userDirectory: UserDirectoryService;
  private readonly permissionRegistry = new PermissionRegistry();
  private readonly routeRegistry = new RouteRegistry<ValdevraRouteConfig>();
  private readonly themeRegistry = new ThemeRegistry<ValdevraTheme>();
  private externalApiRegistry = new ExternalApiRegistry();

  private readonly plugins = new Map<string, ValdevraPlugin>();
  private readonly themes = new Map<string, ValdevraTheme>();
  private readonly services = new Map<string, { pluginId: string; impl: unknown }>();
  private readonly slots = new Map<string, ValdevraSlotRegistration>();
  private readonly adminMenus = new Map<string, ValdevraAdminMenuItem>();
  private readonly commands = new Map<string, ValdevraCommandConfig>();
  private readonly blocks = new Map<string, ValdevraBlockDefinition>();
  private readonly fieldTypes = new Map<string, ValdevraFieldTypeDefinition>();
  private readonly settingsSchemas = new Map<string, ValdevraSettingsConfig>();
  private readonly pluginFingerprints = new Map<string, ProbedPluginFingerprint>();
  private readonly telemetryErrors = new Map<string, number>();

  private toasts: (ValdevraToast & { id: string })[] = [];
  private listeners = new Set<() => void>();

  constructor(options: HeadlessKernelOptions = {}) {
    const seed = createSeedState();
    this.state = {
      ...seed,
      ...(options.initialState ?? {}),
    };
    this.adapter = options.adapter ?? new MemoryDataAdapter(this.state);
    this.conflictMode = options.conflictMode ?? 'smart';
    this.navigateCb = options.navigate;
    this.npmRegistry = new ValdevraNpmLibraryRegistry({
      bundledModules: options.bundledModules,
    });
    this.logBuffer = new DiagnosticLogBuffer({ maxEntries: 250 });

    this.hooks = new IsolatedHookEngine({
      maxDepth: 12,
      onDiagnostic: (level, source, message, details) => {
        this.addLog(level, source, message, details);
      },
    });

    const isolatedBus = createIsolatedEventBus({
      onError: (src, ev, err) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.addLog('error', src, `Unhandled error in event listener "${ev}".`, msg);
      },
    });
    this.eventBus = {
      on: isolatedBus.on,
      once: isolatedBus.once,
      emit: async <T = unknown>(event: string, payload?: T) => {
        this.metrics.increment('cms.events.emitted');
        await isolatedBus.emit(event, payload as T);
        await this.vwfApp.events.emit(event, { payload });
      },
      listenerCount: isolatedBus.listenerCount,
      clear: isolatedBus.clear,
    };

    this.coreLogger = createCmsCoreLogger((level, source, message, details) => {
      this.logBuffer.record(level, source, message, details);
    });

    this.contentService = new ContentService(this.adapter, this.contentTypeRegistry, this.state.entries);
    this.mediaService = new MediaLibraryService(this.adapter, undefined, this.state.media);
    this.menuManager = new MenuManager(this.state.menus);
    this.userDirectory = new UserDirectoryService({
      users: this.state.users,
      roles: this.state.roles,
      activeUserId: this.state.activeUserId,
      userPluginLibrary: this.state.userPluginLibrary,
      userHiddenPlugins: this.state.userHiddenPlugins,
      userThemeLibrary: this.state.userThemeLibrary,
    });
    this.externalApiRegistry = new ExternalApiRegistry(this.state.externalApis ?? []);

    this.vwfApp = this.buildVwfApp();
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
      signals: this.valdevraSignals,
      onLog: (level, source, message, details) => {
        this.logBuffer.record(level, source, message, details);
      },
      getBootState: () => ({
        booted: this.booted,
        safeMode: this.safeMode,
        activeThemeId: this.state.activeThemeId,
        hasActiveTheme: this.themes.has(this.state.activeThemeId) || this.themeRegistry.getById(this.state.activeThemeId) !== undefined,
        coreProActive: !this.safeMode && this.state.enabledPlugins.includes('valdevra-core-pro'),
        enabledPluginCount: this.state.enabledPlugins.length,
        enabledCoreCount: (this.state.enabledCorePlugins ?? []).length,
      }),
    });
  }

  addLog(level: 'info' | 'warn' | 'error', source: string, message: string, details?: string): void {
    this.coreLogger[level](message, {
      source,
      ...(details !== undefined ? { details } : {}),
    });
    this.emit();
  }

  notify(toast: ValdevraToast): void {
    const id = toast.id ?? `toast-${++this.seq}`;
    this.toasts = [...this.toasts, { ...toast, id }].slice(-3);
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.revision += 1;
    if (!this.signalsDisposed) {
      this.valdevraSignals.snapshot.set(this.getSnapshot());
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  private syncVwfExtensionContributions(): void {
    const existingThemes = new Set(
      this.vwfApp.getExtensions(CMS_THEME_EXTENSION_POINT).map((t) => t.themeId)
    );
    for (const [tid, theme] of this.themes.entries()) {
      if (!existingThemes.has(tid)) {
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
        metadata: { active: tid === this.state.activeThemeId },
      });
    }

    const existingPlugins = new Set(
      this.vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).map((p) => p.pluginId)
    );
    for (const pid of this.state.enabledPlugins) {
      const plugin = this.plugins.get(pid);
      if (!plugin) continue;
      if (!existingPlugins.has(pid)) {
        existingPlugins.add(pid);
        this.vwfApp.contributeExtension(CMS_PLUGIN_EXTENSION_POINT, {
          pluginId: pid,
          name: plugin.manifest.name,
          version: plugin.manifest.version,
          isCoreModule: Boolean(plugin.manifest.isCoreModule),
        });
      }
      this.vwfApp.registerCapability(`plugin:${pid}`, {
        version: plugin.manifest.version,
        provider: pid,
        metadata: { status: 'active' },
      });
    }

    // Keep CMS_CORE_MODULE_EXTENSION_POINT wired cleanly
    const existingCore = new Set(
      this.vwfApp.getExtensions(CMS_CORE_MODULE_EXTENSION_POINT).map((m) => m.moduleId)
    );
    for (const cid of this.state.enabledCorePlugins ?? []) {
      const plugin = this.plugins.get(cid);
      if (!plugin || existingCore.has(cid)) continue;
      existingCore.add(cid);
      this.vwfApp.contributeExtension(CMS_CORE_MODULE_EXTENSION_POINT, {
        moduleId: cid,
        name: plugin.manifest.name,
        version: plugin.manifest.version,
        exclusiveDomain: plugin.manifest.exclusiveDomain,
        docked: (this.state.coreLinkedModules ?? []).includes(cid),
      });
    }
  }

  private async persistState(): Promise<void> {
    this.state = {
      ...this.state,
      siteSettings: normalizeSiteSettings(this.state.siteSettings),
      contentTypes: this.contentTypeRegistry.list().filter((ct) => !this.contentTypeRegistry.isBuiltIn(ct.id)),
      entries: this.contentService.listAll(),
      media: this.mediaService.listSync(),
      menus: this.menuManager.list(),
      roles: this.userDirectory.listRoles(),
      users: this.userDirectory.listUsers(),
      activeUserId: this.userDirectory.getActiveUserId(),
      activeThemeId: this.themeRegistry.getActiveThemeId(),
      externalApis: this.externalApiRegistry.list(),
    };
    await this.adapter.saveState(this.state);
  }

  private syncRegistriesFromState(): void {
    this.contentTypeRegistry.list().forEach((ct) => {
      if (!this.contentTypeRegistry.isBuiltIn(ct.id)) {
        this.contentTypeRegistry.unregister(ct.id);
      }
    });
    for (const ct of this.state.contentTypes ?? []) {
      this.contentTypeRegistry.register(ct);
    }

    this.contentService = new ContentService(this.adapter, this.contentTypeRegistry, this.state.entries);
    this.mediaService = new MediaLibraryService(this.adapter, undefined, this.state.media);
    this.menuManager = new MenuManager(this.state.menus);
    this.userDirectory = new UserDirectoryService({
      users: this.state.users,
      roles: this.state.roles,
      activeUserId: this.state.activeUserId,
      userPluginLibrary: this.state.userPluginLibrary,
      userHiddenPlugins: this.state.userHiddenPlugins,
      userThemeLibrary: this.state.userThemeLibrary,
    });
    this.externalApiRegistry = new ExternalApiRegistry(this.state.externalApis ?? []);
    if (this.themeRegistry.getById(this.state.activeThemeId)) {
      this.themeRegistry.setActiveTheme(this.state.activeThemeId);
    }

    for (const extPkg of this.state.externalPluginPackages ?? []) {
      if (!this.plugins.has(extPkg.manifest.id)) {
        const parsed = parseExternalExtensionPackage(extPkg);
        if (parsed.valid && parsed.kind === 'plugin') {
          this.registerPlugin(buildValdevraPluginFromPackage(parsed.packageData));
        }
      }
    }
    for (const extThemePkg of this.state.externalThemePackages ?? []) {
      if (!this.themes.has(extThemePkg.manifest.id)) {
        const parsed = parseExternalExtensionPackage(extThemePkg);
        if (parsed.valid && parsed.kind === 'theme') {
          this.registerTheme(buildValdevraThemeFromPackage(parsed.packageData));
        }
      }
    }
  }

  async boot(options?: { safeMode?: boolean }): Promise<HeadlessKernelSnapshot> {
    this.safeMode = Boolean(options?.safeMode);
    if (!this._booted) {
      // Initial boot path
    }
    if (this._booted) {
      return this.getSnapshot();
    }

    const loaded = await this.adapter.loadState();
    const migrated = loaded ? migratePersistedState(loaded) : null;
    if (migrated) {
      this.state = migrated;
    } else {
      await seedInitialData(this.adapter);
      const seeded = await this.adapter.loadState();
      this.state = seeded ?? createSeedState();
    }

    this.syncRegistriesFromState();

    if (this.vwfApp.getPhase() === 'idle' || this.vwfApp.getPhase() === 'stopped') {
      await this.vwfApp.start();
    }

    if (!this.safeMode) {
      const registeredPlugins = [...this.plugins.values()];
      const activeIds = this.state.enabledPlugins.filter((id) => this.plugins.has(id));
      const { order } = resolvePluginLoadOrder(
        registeredPlugins.filter((p) => activeIds.includes(p.manifest.id)).map((p) => p.manifest)
      );
      for (const pid of order) {
        if (!this.pluginFingerprints.has(pid)) {
          await this.activateRegisteredPlugin(pid, false);
        }
      }
    }

    this._booted = true;
    this.syncVwfExtensionContributions();
    await this.hooks.doAction('kernel:booted', { safeMode: this.safeMode });
    this.addLog('info', 'valdevra-core', 'HeadlessValdevraKernel booted cleanly.', `v${API_VERSION}`);
    return this.getSnapshot();
  }

  registerPlugin(plugin: ValdevraPlugin): void {
    const parsed = PluginManifestSchema.safeParse(plugin.manifest);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid plugin manifest for "${plugin.manifest?.id ?? 'unknown'}": ${parsed.error.message}`,
        VALDEVRA_ERROR_CODES.INVALID_MANIFEST
      );
    }
    if (!isApiVersionCompatible(plugin.manifest.apiVersion, API_VERSION)) {
      throw new ValdevraError(
        `Plugin "${plugin.manifest.id}" targets API ${plugin.manifest.apiVersion}, incompatible with ${API_VERSION}.`,
        VALDEVRA_ERROR_CODES.INCOMPATIBLE_API_VERSION
      );
    }
    const frozenManifest = deepFreeze({ ...plugin.manifest });
    this.plugins.set(plugin.manifest.id, { ...plugin, manifest: frozenManifest });
    if (!this.state.installedPlugins.includes(plugin.manifest.id)) {
      this.state.installedPlugins = [...this.state.installedPlugins, plugin.manifest.id];
    }
    if (this.booted) {
      this.syncVwfExtensionContributions();
    }
  }

  registerTheme(theme: ValdevraTheme): void {
    const parsed = ThemeManifestSchema.safeParse(theme.manifest);
    if (!parsed.success) {
      throw new ValdevraError(
        `Invalid theme manifest for "${theme.manifest?.id ?? 'unknown'}": ${parsed.error.message}`,
        VALDEVRA_ERROR_CODES.INVALID_MANIFEST
      );
    }
    this.themes.set(theme.manifest.id, theme);
    this.themeRegistry.register(theme);
    if (this._booted) {
      this.syncVwfExtensionContributions();
    }
  }

  private getOverlapSnapshot(excludePluginId?: string): LiveRegistryOverlapSnapshot {
    const activeTheme = this.themeRegistry.getActiveTheme() ?? this.themes.get(this.state.activeThemeId);
    const declaredThemeSlots = new Set<string>(activeTheme?.manifest.supports?.widgetAreas ?? []);
    const activePlugins: { plugin: ValdevraPlugin; fingerprint: ProbedPluginFingerprint }[] = [];
    for (const id of this.state.enabledPlugins) {
      if (id === excludePluginId) continue;
      const p = this.plugins.get(id);
      if (!p) continue;
      activePlugins.push({
        plugin: p,
        fingerprint: this.pluginFingerprints.get(id) ?? {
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
        },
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
    for (const ct of this.contentTypeRegistry.list()) {
      if (!this.contentTypeRegistry.isBuiltIn(ct.id) && ct.registeredBy !== excludePluginId) {
        contentTypes.set(ct.id, ct.registeredBy);
      }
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
    for (const perm of this.permissionRegistry.list()) {
      if (perm.registeredBy && perm.registeredBy !== 'core' && perm.registeredBy !== excludePluginId) {
        permissions.set(perm.key, perm.registeredBy);
      }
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
      adminRoutes: this.routeRegistry
        .resolve('admin')
        .winners.filter((r) => r.registeredBy !== excludePluginId)
        .map((r) => ({
          id: r.id,
          path: r.path,
          priority: r.priority ?? 10,
          registeredBy: r.registeredBy ?? 'valdevra-core-pro',
        })),
      publicRoutes: this.routeRegistry
        .resolve('public')
        .winners.filter((r) => r.registeredBy !== excludePluginId)
        .map((r) => ({
          id: r.id,
          path: r.path,
          priority: r.priority ?? 10,
          registeredBy: r.registeredBy ?? 'valdevra-core-pro',
        })),
      commandShortcuts,
      protectedBlocks: new Set<string>(),
      protectedContentTypes: new Set<string>(['page', 'post']),
      protectedSettingsIds: new Set<string>(PROTECTED_CORE_PLUGIN_IDS),
      isCorePlugin: (id: string) => PROTECTED_CORE_PLUGIN_IDS.has(id),
    };
  }

  private buildPluginApi(pluginId: string): ReturnType<typeof createFrozenPluginAPI> {
    const plugin = this.plugins.get(pluginId);
    const permissions = plugin?.manifest.permissions ?? [];
    return createFrozenPluginAPI(pluginId, permissions, {
      disposal: this.disposal,
      hooks: this.hooks,
      eventBus: this.eventBus,
      cache: this.cache,
      navigate: this.navigateCb,
      registerSlot: (pid, slotName: ValdevraSlotName, Component: ValdevraComponentRef<ValdevraSlotComponentProps>, opts) => {
        const id = `${pid}:slot:${slotName}:${++this.seq}`;
        this.slots.set(id, {
          id,
          slotName,
          pluginId: pid,
          Component,
          priority: opts?.priority ?? 10,
          permission: opts?.permission,
        });
        return () => {
          this.slots.delete(id);
        };
      },
      registerAdminMenuItem: (pid, item) => {
        this.adminMenus.set(item.id, { ...item, registeredBy: pid });
        return () => {
          this.adminMenus.delete(item.id);
        };
      },
      notify: (toast) => this.notify(toast),
      registerCommand: (pid, config) => {
        this.commands.set(config.id, { ...config, registeredBy: pid });
        return () => {
          this.commands.delete(config.id);
        };
      },
      registerAdminRoute: (pid, config) => {
        this.routeRegistry.registerAdmin({ ...config, registeredBy: pid });
        return () => {
          this.routeRegistry.unregisterByPlugin(pid);
        };
      },
      registerPublicRoute: (pid, config) => {
        this.routeRegistry.registerPublic({ ...config, registeredBy: pid });
        return () => {
          this.routeRegistry.unregisterByPlugin(pid);
        };
      },
      registerContentType: (pid, schema) => {
        this.contentTypeRegistry.register({ ...schema, registeredBy: pid });
        return () => {
          this.contentTypeRegistry.unregister(schema.id);
        };
      },
      listContentTypes: () => this.contentTypeRegistry.list(),
      queryContent: (typeId, filter) => this.contentService.query(typeId, filter),
      getContentById: (entryId) => this.contentService.getById(entryId),
      getContentBySlug: (typeId, slug) => this.contentService.getBySlug(typeId, slug),
      saveContent: async (entry) => {
        const saved = await this.contentService.save(entry);
        await this.persistState();
        this.emit();
        return saved;
      },
      listContentRevisions: (entryId) => this.contentService.listRevisions(entryId),
      restoreContentRevision: (entryId, revId) => this.contentService.restoreRevision(entryId, revId),
      deleteContent: async (entryId) => {
        await this.contentService.delete(entryId);
        await this.persistState();
        this.emit();
      },
      registerBlock: (pid, def) => {
        this.blocks.set(def.type, { ...def, registeredBy: pid });
        return () => {
          this.blocks.delete(def.type);
        };
      },
      registerFieldType: (pid, def) => {
        this.fieldTypes.set(def.type, { ...def, registeredBy: pid });
        return () => {
          this.fieldTypes.delete(def.type);
        };
      },
      registerSettingsSchema: <T extends z.ZodTypeAny>(
        pid: string,
        config: Omit<ValdevraSettingsConfig<T>, 'registeredBy'>
      ) => {
        this.settingsSchemas.set(config.id, { ...(config as unknown as ValdevraSettingsConfig), registeredBy: pid });
        return () => {
          this.settingsSchemas.delete(config.id);
        };
      },
      getSettings: async <T = Record<string, unknown>>(schemaId: string) =>
        structuredClone((this.state.pluginSettings[schemaId] ?? {}) as T),
      updateSettings: async (schemaId, patch) => {
        this.state.pluginSettings[schemaId] = {
          ...(this.state.pluginSettings[schemaId] ?? {}),
          ...patch,
        };
        await this.persistState();
        await this.hooks.doAction('settings:updated', {
          schemaId,
          settings: this.state.pluginSettings[schemaId],
        });
        this.emit();
      },
      getSiteSettings: () => structuredClone(this.state.siteSettings),
      getThemeConfig: () => {
        const active = this.themeRegistry.getActiveTheme();
        return {
          themeId: this.state.activeThemeId,
          name: active?.manifest.name ?? this.state.activeThemeId,
          values: this.themeRegistry.getCustomizer(this.state.activeThemeId),
        };
      },
      getAllowedExternalApis: () => this.externalApiRegistry.list(),
      getActiveThemeId: () => this.state.activeThemeId,
      isPluginActive: (pid) => this.state.enabledPlugins.includes(pid),
      listActivePluginIds: () => [...this.state.enabledPlugins],
      getDefaultLocale: (): ValdevraLocale => this.state.siteSettings.defaultLocale,
      registerService: (pid, key, impl) => {
        this.services.set(key, { pluginId: pid, impl });
        return () => {
          this.services.delete(key);
        };
      },
      getService: <T = unknown>(key: string) => this.services.get(key)?.impl as T | undefined,
      hasService: (key) => this.services.has(key),
      listServiceKeys: () => [...this.services.keys()],
      getPluginStorageSchemaVersion: (pid) => this.state.pluginStorage?.[pid]?.schemaVersion ?? 1,
      getPluginStorageUsageBytes: (pid) =>
        Buffer.byteLength(JSON.stringify(this.state.pluginStorage?.[pid]?.data ?? {}), 'utf8'),
      getPluginStorageMaxBytes: () => PLUGIN_STORAGE_MAX_BYTES,
      readPluginStorage: async <T = unknown>(pid: string, key: string) => {
        const data = this.state.pluginStorage?.[pid]?.data ?? {};
        return key in data ? structuredClone(data[key] as T) : null;
      },
      readAllPluginStorage: async (pid) =>
        structuredClone(this.state.pluginStorage?.[pid]?.data ?? {}),
      writePluginStorage: async (pid, key, value, schemaVersion = 1) => {
        if (!this.state.pluginStorage) this.state.pluginStorage = {};
        const prev = this.state.pluginStorage[pid] ?? { schemaVersion, data: {} };
        const nextData = { ...prev.data, [key]: structuredClone(value) };
        if (Buffer.byteLength(JSON.stringify(nextData), 'utf8') > PLUGIN_STORAGE_MAX_BYTES) {
          throw new ValdevraError(
            `Plugin "${pid}" exceeded ${PLUGIN_STORAGE_MAX_BYTES} byte storage limit.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pid
          );
        }
        this.state.pluginStorage[pid] = {
          schemaVersion,
          data: nextData,
        };
        await this.persistState();
      },
      removePluginStorage: async (pid, key) => {
        if (!this.state.pluginStorage?.[pid]) return;
        delete this.state.pluginStorage[pid].data[key];
        await this.persistState();
      },
      listPluginStorageKeys: async (pid) => Object.keys(this.state.pluginStorage?.[pid]?.data ?? {}),
      clearPluginStorage: async (pid) => {
        if (this.state.pluginStorage) {
          delete this.state.pluginStorage[pid];
          await this.persistState();
        }
      },
      migratePluginStorage: async <T extends Record<string, unknown>>(
        pid: string,
        targetVersion: number,
        migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
      ) => {
        const bucket = this.state.pluginStorage?.[pid] ?? { schemaVersion: 1, data: {} };
        const nextData = await migrator(structuredClone(bucket.data), bucket.schemaVersion);
        if (!this.state.pluginStorage) this.state.pluginStorage = {};
        this.state.pluginStorage[pid] = {
          schemaVersion: targetVersion,
          data: nextData,
        };
        await this.persistState();
        return nextData;
      },
      registerPermission: (pid, key, description) => {
        this.permissionRegistry.register(key, description, pid);
        return () => {
          this.permissionRegistry.unregisterByPlugin(pid);
        };
      },
      can: (permission) => this.can(permission),
      getCurrentUser: () => this.userDirectory.getActiveUser(),
      getCurrentRole: () => {
        const u = this.userDirectory.getActiveUser();
        return u ? this.userDirectory.getRoleById(u.roleId) ?? null : null;
      },
      getRoles: () => this.userDirectory.listRoles(),
      listUsers: () => this.userDirectory.listUsers(),
      listMedia: () => this.mediaService.list(),
      addMedia: async (item) => {
        const created = await this.mediaService.add(item);
        await this.persistState();
        this.emit();
        return created;
      },
      removeMedia: async (mediaId) => {
        await this.mediaService.remove(mediaId);
        await this.persistState();
        this.emit();
      },
      listMenus: async () => this.menuManager.list(),
      saveMenu: async (menu) => {
        this.menuManager.save(menu);
        await this.persistState();
        this.emit();
      },
      libs: this.npmRegistry.createPluginApi({
        pluginId,
        declaredNpmDependencies: plugin?.manifest.npmDependencies,
        getPolicy: () => this.getNpmBridgePolicy(),
      }),
      log: (level, source, message, details) => this.addLog(level, source, message, details),
    });
  }

  getNpmBridgePolicy(): NpmBridgePolicy {
    return {
      enableNpmLibraryBridge: true,
      requireDeclaredNpmDependencies: false,
      strictNpmSemverMatching: true,
      allowDynamicHostNpmRegistration: true,
      disabledNpmLibraries: [],
    };
  }

  private async activateRegisteredPlugin(pluginId: string, persist = true): Promise<boolean> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) return false;

    const analysis = evaluatePluginConflicts({
      plugin,
      fingerprint: null,
      live: this.getOverlapSnapshot(pluginId),
      mode: this.conflictMode,
      detectSimilarFunctionality: true,
      autoNamespaceCollisions: true,
      autoNamespaceCollidingRoutes: true,
      resolution: 'default',
      autoDependencies: [],
    });

    if (!analysis.allowed) {
      this.addLog('warn', 'plugin-guard', `Blocked activation of "${pluginId}": ${analysis.summary}`);
      return false;
    }

    const api = this.buildPluginApi(pluginId);
    try {
      await plugin.onActivate(api);
      if (!this.state.enabledPlugins.includes(pluginId)) {
        this.state.enabledPlugins = [...this.state.enabledPlugins, pluginId];
      }
      this.pluginFingerprints.set(pluginId, {
        slots: [...this.slots.values()]
          .filter((s) => s.pluginId === pluginId)
          .map((s) => ({ slotName: s.slotName, priority: s.priority })),
        adminRoutes: this.routeRegistry
          .resolve('admin')
          .winners.filter((r) => r.registeredBy === pluginId)
          .map((r) => ({ id: r.id, path: r.path, priority: r.priority ?? 10 })),
        publicRoutes: this.routeRegistry
          .resolve('public')
          .winners.filter((r) => r.registeredBy === pluginId)
          .map((r) => ({ id: r.id, path: r.path, priority: r.priority ?? 10 })),
        adminMenus: [...this.adminMenus.values()]
          .filter((m) => m.registeredBy === pluginId)
          .map((m) => ({ id: m.id, path: m.path, label: m.label })),
        commands: [...this.commands.values()]
          .filter((c) => c.registeredBy === pluginId)
          .map((c) => ({ id: c.id, label: c.label, shortcut: c.shortcut })),
        blocks: [...this.blocks.entries()].filter(([, v]) => v.registeredBy === pluginId).map(([k]) => k),
        fieldTypes: [...this.fieldTypes.entries()].filter(([, v]) => v.registeredBy === pluginId).map(([k]) => k),
        contentTypes: this.contentTypeRegistry.list().filter((c) => c.registeredBy === pluginId).map((c) => c.id),
        settingsSchemas: [...this.settingsSchemas.entries()].filter(([, v]) => v.registeredBy === pluginId).map(([k]) => k),
        services: [...this.services.entries()].filter(([, v]) => v.pluginId === pluginId).map(([k]) => k),
        permissions: this.permissionRegistry
          .list()
          .filter((p) => p.registeredBy === pluginId)
          .map((p) => p.key),
        actionHooks: [],
        filterHooks: [],
      });
      if (persist) {
        await this.persistState();
      }
      this.syncVwfExtensionContributions();
      this.emit();
      return true;
    } catch (err) {
      // Transactional rollback on error
      this.disposal.disposeExtension(pluginId);
      this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
      const count = (this.telemetryErrors.get(pluginId) ?? 0) + 1;
      this.telemetryErrors.set(pluginId, count);
      this.addLog(
        'error',
        pluginId,
        `Activation failed; rolled back registrations.`,
        err instanceof Error ? err.message : String(err)
      );
      return false;
    }
  }

  async activatePlugin(pluginId: string): Promise<boolean> {
    return this.activateRegisteredPlugin(pluginId, true);
  }

  async deactivatePlugin(pluginId: string): Promise<boolean> {
    if (PROTECTED_CORE_PLUGIN_IDS.has(pluginId)) {
      return false;
    }
    const plugin = this.plugins.get(pluginId);
    if (!plugin) return false;
    try {
      if (plugin.onDeactivate) {
        await plugin.onDeactivate(this.buildPluginApi(pluginId));
      }
    } catch (err) {
      this.addLog('warn', pluginId, 'Error during onDeactivate()', err instanceof Error ? err.message : String(err));
    }
    this.disposal.disposeExtension(pluginId);
    this.pluginFingerprints.delete(pluginId);
    this.npmRegistry.clearPluginConsumption(pluginId);
    this.state.enabledPlugins = this.state.enabledPlugins.filter((id) => id !== pluginId);
    await this.persistState();
    this.syncVwfExtensionContributions();
    this.emit();
    return true;
  }

  async switchTheme(themeId: string): Promise<boolean> {
    if (!this.themes.has(themeId) && !this.themeRegistry.getById(themeId)) {
      return false;
    }
    this.state.activeThemeId = themeId;
    this.themeRegistry.setActiveTheme(themeId);
    await this.persistState();
    this.syncVwfExtensionContributions();
    this.emit();
    return true;
  }

  getActiveThemeCssVars(): Record<string, string> {
    const theme = this.themeRegistry.getActiveTheme();
    if (!theme) return {};
    return computeThemeFrontendCssVars(
      theme.tokens,
      this.state.themeCustomizers[theme.manifest.id] ?? {}
    );
  }

  // Content & Media & Navigation & Settings delegation
  getContentService(): ContentService {
    return this.contentService;
  }

  getContentTypeRegistry(): ContentTypeRegistry {
    return this.contentTypeRegistry;
  }

  getMediaService(): MediaLibraryService {
    return this.mediaService;
  }

  getMenuManager(): MenuManager {
    return this.menuManager;
  }

  getUserDirectory(): UserDirectoryService {
    return this.userDirectory;
  }

  async queryContent(typeId: string, filter?: ValdevraContentQueryFilter): Promise<ValdevraContentEntry[]> {
    return this.contentService.query(typeId, filter);
  }

  async saveContent(
    entry: Partial<ValdevraContentEntry> & Pick<ValdevraContentEntry, 'title'> & { type?: string },
    options?: ContentSaveOptions
  ): Promise<ValdevraContentEntry> {
    const saved = await this.contentService.save(entry, options);
    await this.persistState();
    this.emit();
    return saved;
  }

  async deleteContent(entryId: string): Promise<boolean> {
    const deleted = await this.contentService.delete(entryId);
    if (deleted) {
      await this.persistState();
      this.emit();
    }
    return deleted;
  }

  async updateSiteSettings(patch: Partial<ValdevraSiteSettings>): Promise<ValdevraSiteSettings> {
    this.state.siteSettings = normalizeSiteSettings({
      ...this.state.siteSettings,
      ...patch,
    });
    await this.persistState();
    this.emit();
    return structuredClone(this.state.siteSettings);
  }

  getSiteSettings(): ValdevraSiteSettings {
    return structuredClone(this.state.siteSettings);
  }

  can(permission: string): boolean {
    return canUserPerform(
      this.userDirectory.getActiveUser(),
      this.userDirectory.listRoles(),
      permission
    );
  }

  matchPublicRoute(pathname: string): MatchedPluginRoute<ValdevraRouteConfig> | null {
    return this.routeRegistry.match('public', pathname);
  }

  exportBackup(): ValdevraSiteBackup {
    return exportSiteBackup(this.state);
  }

  async restoreBackup(rawPayload: unknown): Promise<ValdevraPersistedState> {
    const nextState = importSiteBackup(rawPayload, this.state);
    this.state = nextState;
    this.syncRegistriesFromState();
    await this.adapter.saveState(this.state);
    this.emit();
    return structuredClone(this.state);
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

  getSnapshot(): HeadlessKernelSnapshot {
    const diag = this.vwfApp.diagnose();
    const adminResolved = this.routeRegistry.resolve('admin');
    const publicResolved = this.routeRegistry.resolve('public');

    return {
      booted: this.booted,
      safeMode: this.safeMode,
      activeThemeId: this.state.activeThemeId,
      activeUserId: this.userDirectory.getActiveUserId(),
      enabledPlugins: [...this.state.enabledPlugins],
      enabledCorePlugins: [...(this.state.enabledCorePlugins ?? [])],
      installedPlugins: [...this.state.installedPlugins],
      registeredPluginIds: [...this.plugins.keys()],
      registeredThemeIds: [...this.themes.keys()],
      siteSettings: structuredClone(this.state.siteSettings),
      contentTypes: this.contentTypeRegistry.list(),
      entries: this.contentService.listAll(),
      media: this.mediaService.listSync(),
      menus: this.menuManager.list(),
      roles: this.userDirectory.listRoles(),
      users: this.userDirectory.listUsers(),
      pluginSettings: structuredClone(this.state.pluginSettings),
      themeCustomizers: structuredClone(this.state.themeCustomizers),
      externalApis: this.externalApiRegistry.list(),
      slots: [...this.slots.values()],
      adminMenuItems: [...this.adminMenus.values()],
      adminRoutes: adminResolved.winners,
      publicRoutes: publicResolved.winners,
      routeCollisions: [...adminResolved.collisions, ...publicResolved.collisions],
      commands: [...this.commands.values()],
      blocks: [...this.blocks.values()],
      fieldTypes: [...this.fieldTypes.values()],
      settingsSchemas: [...this.settingsSchemas.values()],
      diagnostics: this.logBuffer.list(),
      toasts: [...this.toasts],
      valdevraCore: {
        framework: diag.framework,
        sdkVersion: diag.sdkVersion || VALDEVRA_SDK_VERSION,
        phase: diag.phase,
        modulesCount: diag.modules.length,
        servicesCount: diag.servicesCount,
        capabilitiesCount: diag.capabilities.length,
        extensionPointsCount: diag.extensionPoints.length,
        queryStats: this.queryClient.getStats(),
      },
      revision: this.revision,
    };
  }

  async destroy(): Promise<void> {
    this.disposal.clear();
    this.hooks.clear();
    this.eventBus.clear();
    this.queryClient.invalidate();
    await this.cache.clear?.();
    if (this.vwfApp.getPhase() !== 'idle' && this.vwfApp.getPhase() !== 'stopped') {
      await this.vwfApp.stop();
    }
    this._booted = false;
    this.emit();
    this.valdevraSignals.dispose();
    this.signalsDisposed = true;
  }
}

export function createValdevraKernel(options?: HeadlessKernelOptions): HeadlessValdevraKernel {
  return new HeadlessValdevraKernel(options);
}

export { slugify, ValdevraValidationError };
