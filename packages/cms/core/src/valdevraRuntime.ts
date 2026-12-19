import {
  VALDEVRA_SDK_VERSION,
  adaptLogger,
  computed,
  createLogger,
  createMemoryCacheAdapter,
  createMetricsRegistry,
  createQueryClient,
  createToken,
  createTracer,
  createValdevraApp,
  defineExtensionPoint,
  defineModule,
  signal,
  type CacheAdapter,
  type ComputedSignal,
  type InjectionToken,
  type QueryStats,
  type ServiceGraphNode,
  type Signal,
  type SignalSnapshot,
  type TraceRecord,
  type ValdevraLoggerAdapter,
  type VwfApplication,
  type VwfCapabilityRecord,
  type VwfDiagnosticsReport,
  type VwfExtensionPoint,
  type VwfExtensionPointRecord,
  type VwfHealthReport,
  type VwfLifecyclePhase,
} from '@valdevra/core';
import type { IValdevraDataAdapter } from '@valdevra-cms/shared';
import type { IsolatedHookEngine, ValdevraNpmLibraryRegistry } from '@valdevra-cms/extensions';
import type { DisposalRegistry } from './disposal.js';

export type CmsQueryClient = ReturnType<typeof createQueryClient>;

export interface CmsKernelSnapshotSummary {
  revision: number;
  activeThemeId: string;
  enabledPlugins: string[];
  enabledCorePlugins: string[];
}

export interface ValdevraKernelRuntimeRef {
  readonly booted?: boolean;
}

export const CMS_ADAPTER_TOKEN: InjectionToken<IValdevraDataAdapter> =
  createToken<IValdevraDataAdapter>('cms.storage.adapter');

export const CMS_CACHE_TOKEN: InjectionToken<CacheAdapter> =
  createToken<CacheAdapter>('cms.cache.adapter');

export const CMS_LOGGER_TOKEN: InjectionToken<ValdevraLoggerAdapter> =
  createToken<ValdevraLoggerAdapter>('cms.logger');

export const CMS_QUERY_CLIENT_TOKEN: InjectionToken<CmsQueryClient> =
  createToken<CmsQueryClient>('cms.query.client');

export const CMS_HOOKS_TOKEN: InjectionToken<IsolatedHookEngine> =
  createToken<IsolatedHookEngine>('cms.hooks.engine');

export const CMS_DISPOSAL_TOKEN: InjectionToken<DisposalRegistry> =
  createToken<DisposalRegistry>('cms.disposal.registry');

export const CMS_NPM_REGISTRY_TOKEN: InjectionToken<ValdevraNpmLibraryRegistry> =
  createToken<ValdevraNpmLibraryRegistry>('cms.npm.registry');

export const CMS_TRACER_TOKEN: InjectionToken<ReturnType<typeof createTracer>> =
  createToken<ReturnType<typeof createTracer>>('cms.telemetry.tracer');

export const CMS_METRICS_TOKEN: InjectionToken<ReturnType<typeof createMetricsRegistry>> =
  createToken<ReturnType<typeof createMetricsRegistry>>('cms.telemetry.metrics');

export const CMS_KERNEL_TOKEN: InjectionToken<ValdevraKernelRuntimeRef> =
  createToken<ValdevraKernelRuntimeRef>('cms.kernel');

export interface CmsThemeContribution {
  themeId: string;
  name: string;
  version: string;
  active: boolean;
}

export interface CmsPluginContribution {
  pluginId: string;
  name: string;
  version: string;
  isCoreModule: boolean;
}

export interface CmsCoreModuleContribution {
  moduleId: string;
  name: string;
  version: string;
  exclusiveDomain?: string;
  docked: boolean;
}

export const CMS_THEME_EXTENSION_POINT: VwfExtensionPoint<CmsThemeContribution> =
  defineExtensionPoint<CmsThemeContribution>(
    'cms:themes',
    'Hot-swappable frontend themes registered on Valdevra.js Core.'
  );

export const CMS_PLUGIN_EXTENSION_POINT: VwfExtensionPoint<CmsPluginContribution> =
  defineExtensionPoint<CmsPluginContribution>(
    'cms:plugins',
    'Capability-isolated CMS plugins running on Valdevra.js Core.'
  );

export const CMS_CORE_MODULE_EXTENSION_POINT: VwfExtensionPoint<CmsCoreModuleContribution> =
  defineExtensionPoint<CmsCoreModuleContribution>(
    'cms:core-modules',
    'Core SDK Pro extension modules docked into ValdevraCMS.'
  );

export interface CmsValdevraSignals<TSnapshot extends CmsKernelSnapshotSummary = CmsKernelSnapshotSummary> {
  readonly snapshot: Signal<TSnapshot | null>;
  readonly phase: Signal<VwfLifecyclePhase>;
  readonly revision: ComputedSignal<number>;
  readonly activeThemeId: ComputedSignal<string>;
  readonly activePluginCount: ComputedSignal<number>;
  readonly activeCoreModuleCount: ComputedSignal<number>;
  readonly dispose: () => void;
}

export function createCmsValdevraSignals<
  TSnapshot extends CmsKernelSnapshotSummary = CmsKernelSnapshotSummary,
>(): CmsValdevraSignals<TSnapshot> {
  const snapshot = signal<TSnapshot | null>(null, {
    name: 'cms.kernelSnapshot',
  });
  const phase = signal<VwfLifecyclePhase>('idle', {
    name: 'vwf.phase',
  });
  const revision = computed(() => snapshot.get()?.revision ?? 0, {
    name: 'cms.revision',
  });
  const activeThemeId = computed(
    () => snapshot.get()?.activeThemeId ?? 'valdevra-core-theme',
    { name: 'cms.activeThemeId' }
  );
  const activePluginCount = computed(
    () => snapshot.get()?.enabledPlugins.length ?? 0,
    { name: 'cms.activePluginCount' }
  );
  const activeCoreModuleCount = computed(
    () => snapshot.get()?.enabledCorePlugins.length ?? 0,
    { name: 'cms.activeCoreModuleCount' }
  );

  return {
    snapshot,
    phase,
    revision,
    activeThemeId,
    activePluginCount,
    activeCoreModuleCount,
    dispose: () => {
      revision.dispose();
      activeThemeId.dispose();
      activePluginCount.dispose();
      activeCoreModuleCount.dispose();
      snapshot.dispose();
      phase.dispose();
    },
  };
}

function formatLogContextDetails(context?: Record<string, unknown>): string | undefined {
  if (!context || Object.keys(context).length === 0) return undefined;
  const filtered: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(context)) {
    if (k === 'source' || k === 'details' || v === undefined) continue;
    filtered[k] = v;
  }
  if (typeof context.details === 'string' && context.details.trim().length > 0) {
    return Object.keys(filtered).length > 0
      ? `${context.details} ${JSON.stringify(filtered)}`
      : context.details;
  }
  if (Object.keys(filtered).length === 0) return undefined;
  try {
    return JSON.stringify(filtered);
  } catch {
    return undefined;
  }
}

export function createCmsCoreLogger(
  onLog: (
    level: 'info' | 'warn' | 'error',
    source: string,
    message: string,
    details?: string
  ) => void
): ValdevraLoggerAdapter {
  const rawLogger = createLogger({
    service: 'valdevracms',
    minLevel: 'info',
    format: 'json',
    sink: (entry) => {
      const ctx = entry.context ?? {};
      const src =
        typeof ctx.source === 'string' && ctx.source.trim().length > 0
          ? ctx.source
          : typeof ctx.pluginId === 'string' && ctx.pluginId.trim().length > 0
            ? `valdevra-core:${ctx.pluginId}`
            : 'valdevra-core';
      const mappedLevel: 'info' | 'warn' | 'error' =
        entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : 'info';
      onLog(mappedLevel, src, entry.message, formatLogContextDetails(ctx));
    },
  });
  return adaptLogger(rawLogger, { style: 'valdevra' });
}

export interface CreateCmsVwfAppDeps<
  TKernel extends ValdevraKernelRuntimeRef = ValdevraKernelRuntimeRef,
  TSnapshot extends CmsKernelSnapshotSummary = CmsKernelSnapshotSummary,
> {
  kernel: TKernel;
  adapter: IValdevraDataAdapter;
  hooks: IsolatedHookEngine;
  disposal: DisposalRegistry;
  npmRegistry: ValdevraNpmLibraryRegistry;
  tracer: ReturnType<typeof createTracer>;
  metrics: ReturnType<typeof createMetricsRegistry>;
  cache?: CacheAdapter;
  queryClient?: CmsQueryClient;
  logger?: ValdevraLoggerAdapter;
  signals: CmsValdevraSignals<TSnapshot>;
  onLog: (
    level: 'info' | 'warn' | 'error',
    source: string,
    message: string,
    details?: string
  ) => void;
  getBootState: () => {
    booted: boolean;
    safeMode: boolean;
    activeThemeId: string;
    hasActiveTheme: boolean;
    coreProActive: boolean;
    enabledPluginCount: number;
    enabledCoreCount: number;
  };
}

export function createCmsValdevraApp<
  TKernel extends ValdevraKernelRuntimeRef = ValdevraKernelRuntimeRef,
  TSnapshot extends CmsKernelSnapshotSummary = CmsKernelSnapshotSummary,
>(deps: CreateCmsVwfAppDeps<TKernel, TSnapshot>): VwfApplication {
  const cache = deps.cache ?? createMemoryCacheAdapter();
  const queryClient = deps.queryClient ?? createQueryClient();
  const logger = deps.logger ?? createCmsCoreLogger(deps.onLog);

  const app = createValdevraApp({
    config: {
      appName: 'valdevracms',
      target: 'edge',
      routing: 'declarative',
      plugins: {
        auth: true,
        cache: true,
        validation: true,
        telemetry: true,
        compression: false,
        realtime: false,
        openapi: true,
        di: true,
      },
    },
    sdkVersion: VALDEVRA_SDK_VERSION,
    logger,
    cache,
  });

  app.registerExtensionPoint(CMS_THEME_EXTENSION_POINT);
  app.registerExtensionPoint(CMS_PLUGIN_EXTENSION_POINT);
  app.registerExtensionPoint(CMS_CORE_MODULE_EXTENSION_POINT);

  app.registerModule(
    defineModule({
      id: 'cms-storage',
      version: VALDEVRA_SDK_VERSION,
      provides: [CMS_ADAPTER_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_ADAPTER_TOKEN, deps.adapter);
        ctx.registerCapability('cms:storage', {
          version: String(deps.adapter.schemaVersion),
          provider: 'cms-storage',
          metadata: { adapter: deps.adapter.name },
        });
        ctx.registerHealthCheck(
          'storage-adapter',
          async () => {
            const loaded = await deps.adapter.loadState();
            return {
              ok: true,
              detail: loaded
                ? `${deps.adapter.name} (schema v${deps.adapter.schemaVersion}, ${loaded.entries.length} entries)`
                : `${deps.adapter.name} ready (seed pending)`,
            };
          },
          { critical: true }
        );
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-logger',
      version: VALDEVRA_SDK_VERSION,
      provides: [CMS_LOGGER_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_LOGGER_TOKEN, logger);
        ctx.registerCapability('cms:logger', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-logger',
          metadata: { sink: 'structured-diagnostics' },
        });
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-cache',
      version: VALDEVRA_SDK_VERSION,
      provides: [CMS_CACHE_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_CACHE_TOKEN, cache);
        ctx.registerCapability('cms:cache', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-cache',
          metadata: { adapter: cache.provider },
        });
        ctx.registerHealthCheck(
          'cache-adapter',
          async () => {
            const probeKey = '__vwf_health_probe__';
            await cache.set(probeKey, true, 5);
            const present = await cache.has(probeKey);
            await cache.del(probeKey);
            return {
              ok: present,
              detail: `CacheAdapter(${cache.provider}) read/write verified`,
            };
          },
          { critical: false }
        );
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-query',
      version: VALDEVRA_SDK_VERSION,
      dependencies: ['cms-storage', 'cms-cache'],
      provides: [CMS_QUERY_CLIENT_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_QUERY_CLIENT_TOKEN, queryClient);
        ctx.registerCapability('cms:query', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-query',
          metadata: { engine: 'createQueryClient' },
        });
        ctx.registerHealthCheck(
          'query-client',
          () => {
            const stats = queryClient.getStats();
            return {
              ok: true,
              detail: `${stats.entries} cached queries, ${stats.hits} hits, ${stats.misses} misses`,
            };
          },
          { critical: false }
        );
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-hooks',
      version: VALDEVRA_SDK_VERSION,
      dependencies: ['cms-storage', 'cms-logger'],
      provides: [CMS_HOOKS_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_HOOKS_TOKEN, deps.hooks);
        ctx.registerCapability('cms:hooks', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-hooks',
          metadata: { maxDepth: deps.hooks.getMaxDepth() },
        });
        ctx.registerHealthCheck(
          'hook-engine',
          () => {
            const stats = deps.hooks.getStats();
            return {
              ok: true,
              detail: `${stats.actionCount} actions, ${stats.filterCount} filters (max depth ${deps.hooks.getMaxDepth()})`,
            };
          },
          { critical: true }
        );
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-disposal',
      version: VALDEVRA_SDK_VERSION,
      dependencies: ['cms-storage'],
      provides: [CMS_DISPOSAL_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_DISPOSAL_TOKEN, deps.disposal);
        ctx.registerCapability('cms:disposal', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-disposal',
        });
        ctx.registerHealthCheck(
          'disposal-registry',
          () => ({
            ok: true,
            detail: `${deps.disposal.getCount()} tracked disposables`,
          }),
          { critical: false }
        );
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-npm-bridge',
      version: VALDEVRA_SDK_VERSION,
      dependencies: ['cms-storage'],
      provides: [CMS_NPM_REGISTRY_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_NPM_REGISTRY_TOKEN, deps.npmRegistry);
        ctx.registerCapability('cms:npm-bridge', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-npm-bridge',
        });
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-telemetry',
      version: VALDEVRA_SDK_VERSION,
      provides: [CMS_TRACER_TOKEN, CMS_METRICS_TOKEN],
      onInit(ctx) {
        ctx.container.registerValue(CMS_TRACER_TOKEN, deps.tracer);
        ctx.container.registerValue(CMS_METRICS_TOKEN, deps.metrics);
        ctx.registerCapability('cms:telemetry', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-telemetry',
          metadata: { service: deps.tracer.service },
        });
      },
    })
  );

  app.registerModule(
    defineModule({
      id: 'cms-kernel-engine',
      version: VALDEVRA_SDK_VERSION,
      dependencies: [
        'cms-storage',
        'cms-logger',
        'cms-cache',
        'cms-query',
        'cms-hooks',
        'cms-disposal',
        'cms-npm-bridge',
        'cms-telemetry',
      ],
      provides: [CMS_KERNEL_TOKEN],
      onInit(ctx) {
        ctx.container.register(CMS_KERNEL_TOKEN, () => deps.kernel, {
          lifetime: 'singleton',
          dependencies: [
            CMS_ADAPTER_TOKEN,
            CMS_LOGGER_TOKEN,
            CMS_CACHE_TOKEN,
            CMS_QUERY_CLIENT_TOKEN,
            CMS_HOOKS_TOKEN,
            CMS_DISPOSAL_TOKEN,
            CMS_NPM_REGISTRY_TOKEN,
            CMS_TRACER_TOKEN,
            CMS_METRICS_TOKEN,
          ],
        });
        ctx.registerCapability('cms:core-framework', {
          version: VALDEVRA_SDK_VERSION,
          provider: '@valdevra/core',
          metadata: { engine: 'valdevra.js' },
        });
        ctx.registerCapability('cms:theme-slots', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-kernel-engine',
        });
        ctx.registerCapability('cms:core-conflict-guard', {
          version: VALDEVRA_SDK_VERSION,
          provider: 'cms-kernel-engine',
        });

        ctx.registerHealthCheck(
          'cms-kernel-boot',
          () => {
            const state = deps.getBootState();
            return {
              ok: state.booted || ctx.getPhase() === 'ready',
              detail: state.booted
                ? `Booted (${state.enabledPluginCount} plugins, ${state.enabledCoreCount} core modules${state.safeMode ? ', Safe Mode' : ''})`
                : `Phase: ${ctx.getPhase()}`,
            };
          },
          { critical: true }
        );

        ctx.registerHealthCheck(
          'active-theme',
          () => {
            const state = deps.getBootState();
            return {
              ok: state.hasActiveTheme || !state.booted,
              detail: state.hasActiveTheme
                ? `Theme "${state.activeThemeId}" loaded`
                : `Theme "${state.activeThemeId}" registered/pending`,
            };
          },
          { critical: false }
        );

        ctx.registerHealthCheck(
          'core-pro-engine',
          () => {
            const state = deps.getBootState();
            return {
              ok: state.safeMode || state.coreProActive || !state.booted,
              detail: state.safeMode
                ? 'Safe Mode active'
                : state.coreProActive
                  ? 'valdevra-core-pro active on @valdevra/core'
                  : 'headless kernel mode',
            };
          },
          { critical: false }
        );
      },
      onReady() {
        deps.signals.phase.set(app.getPhase());
      },
      onDestroy() {
        deps.signals.phase.set('stopped');
      },
    })
  );

  app.onHook('beforeInit', () => {
    deps.signals.phase.set('initializing');
  });
  app.onHook('afterInit', () => {
    deps.signals.phase.set('booted');
  });
  app.onHook('onReady', () => {
    deps.signals.phase.set('ready');
  });
  app.onHook('beforeStop', () => {
    deps.signals.phase.set('shutting_down');
  });
  app.onHook('afterStop', () => {
    deps.signals.phase.set('stopped');
  });
  app.onHook('onError', () => {
    deps.signals.phase.set('error');
  });

  return app;
}

export interface ValdevraCoreRuntimeSummary {
  framework: string;
  sdkVersion: string;
  phase: VwfLifecyclePhase;
  appName: string;
  uptimeMs: number;
  modulesCount: number;
  servicesCount: number;
  capabilitiesCount: number;
  extensionPointsCount: number;
  tracesCount: number;
  diagnostics: VwfDiagnosticsReport;
  capabilities: VwfCapabilityRecord[];
  diGraph: ServiceGraphNode[];
  extensionPoints: VwfExtensionPointRecord[];
  queryStats: QueryStats;
  latestHealth: VwfHealthReport | null;
  telemetry: {
    traces: TraceRecord[];
    metrics: ReturnType<ReturnType<typeof createMetricsRegistry>['snapshot']>;
    signals: SignalSnapshot[];
  };
}
