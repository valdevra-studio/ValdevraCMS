import {
  VALDEVRA_SDK_VERSION,
  createMemoryCacheAdapter,
  createMetricsRegistry,
  createQueryClient,
  createToken,
  createTracer,
  createValdevraApp,
  defineModule,
  type CacheAdapter,
  type InjectionToken,
  type ValdevraLoggerAdapter,
  type VwfApplication,
} from '@valdevra/core';
import {
  CMS_CACHE_TOKEN,
  CMS_LOGGER_TOKEN,
  CMS_QUERY_CLIENT_TOKEN,
  CMS_DISPOSAL_TOKEN,
  CMS_TRACER_TOKEN,
  CMS_METRICS_TOKEN,
  CMS_THEME_EXTENSION_POINT,
  CMS_PLUGIN_EXTENSION_POINT,
  CMS_CORE_MODULE_EXTENSION_POINT,
  createCmsCoreLogger,
  createCmsValdevraSignals as createCoreCmsValdevraSignals,
  type CmsQueryClient,
  type CmsThemeContribution,
  type CmsPluginContribution,
  type CmsCoreModuleContribution,
  type CmsValdevraSignals as CoreCmsValdevraSignals,
  type ValdevraCoreRuntimeSummary,
} from '@valdevra-cms/core/runtime';
import type { IValdevraDataAdapter } from '@cmsvaldevra/sdk';
import type { DisposalRegistry } from './disposal';
import type { IsolatedHookEngine } from './hooks';
import type { KernelSnapshot, ValdevraKernel } from './kernel';
import type { ValdevraNpmLibraryRegistry } from './npmRegistry';

export {
  CMS_CACHE_TOKEN,
  CMS_LOGGER_TOKEN,
  CMS_QUERY_CLIENT_TOKEN,
  CMS_DISPOSAL_TOKEN,
  CMS_TRACER_TOKEN,
  CMS_METRICS_TOKEN,
  CMS_THEME_EXTENSION_POINT,
  CMS_PLUGIN_EXTENSION_POINT,
  CMS_CORE_MODULE_EXTENSION_POINT,
  createCmsCoreLogger,
  type CmsQueryClient,
  type CmsThemeContribution,
  type CmsPluginContribution,
  type CmsCoreModuleContribution,
  type ValdevraCoreRuntimeSummary,
};

/**
 * Typed Valdevra.js Core DI Injection Tokens for root CMS kernel subsystems.
 */
export const CMS_ADAPTER_TOKEN: InjectionToken<IValdevraDataAdapter> =
  createToken<IValdevraDataAdapter>('cms.storage.adapter');

export const CMS_HOOKS_TOKEN: InjectionToken<IsolatedHookEngine> =
  createToken<IsolatedHookEngine>('cms.hooks.engine');

export const CMS_NPM_REGISTRY_TOKEN: InjectionToken<ValdevraNpmLibraryRegistry> =
  createToken<ValdevraNpmLibraryRegistry>('cms.npm.registry');

export const CMS_KERNEL_TOKEN: InjectionToken<ValdevraKernel> =
  createToken<ValdevraKernel>('cms.kernel');

export type CmsValdevraSignals = CoreCmsValdevraSignals<KernelSnapshot>;

export function createCmsValdevraSignals(): CmsValdevraSignals {
  return createCoreCmsValdevraSignals<KernelSnapshot>();
}

export interface CreateCmsVwfAppDeps {
  kernel: ValdevraKernel;
  adapter: IValdevraDataAdapter;
  hooks: IsolatedHookEngine;
  disposal: DisposalRegistry;
  npmRegistry: ValdevraNpmLibraryRegistry;
  tracer: ReturnType<typeof createTracer>;
  metrics: ReturnType<typeof createMetricsRegistry>;
  cache?: CacheAdapter;
  queryClient?: CmsQueryClient;
  logger?: ValdevraLoggerAdapter;
  signals: CmsValdevraSignals;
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

/**
 * Creates a Valdevra.js Core (`createValdevraApp`) runtime instance configured
 * with the CMS's topological core modules, DI tokens, extension points,
 * capabilities, and health probes.
 */
export function createCmsValdevraApp(deps: CreateCmsVwfAppDeps): VwfApplication {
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
              ok: state.hasActiveTheme,
              detail: state.hasActiveTheme
                ? `Theme "${state.activeThemeId}" loaded`
                : `Theme "${state.activeThemeId}" missing`,
            };
          },
          { critical: true }
        );

        ctx.registerHealthCheck(
          'core-pro-engine',
          () => {
            const state = deps.getBootState();
            return {
              ok: state.safeMode || state.coreProActive,
              detail: state.safeMode
                ? 'Safe Mode active'
                : state.coreProActive
                  ? 'valdevra-core-pro active on @valdevra/core'
                  : 'valdevra-core-pro inactive',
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

