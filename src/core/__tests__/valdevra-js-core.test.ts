import test from 'node:test';
import assert from 'node:assert/strict';
import * as valdevraCoreNamespace from '@valdevra/core';
import {
  VALDEVRA_RELEASE,
  VALDEVRA_SDK_VERSION,
  batch,
  computed,
  createContainer,
  createMemoryCacheAdapter,
  createMetricsRegistry,
  createToken,
  createTracer,
  createValdevraApp,
  effect,
  getSignalSnapshots,
  signal,
  v,
} from '@valdevra/core';
import { signal as subpathSignal } from '@valdevra/core/signals';
import { v as subpathValidator } from '@valdevra/core/validator';
import { createStore as subpathCreateStore } from '@valdevra/core/store';
import { createTestSuite } from '@valdevra/core/testing';
import {
  API_VERSION,
  VALDEVRA_SDK_VERSION as SDK_REEXPORTED_VWF_VERSION,
  ValdevraCoreValidationError,
  ValdevraErrorBoundary,
  ValdevraValidationError,
  createScopedMemoryCache,
  signal as sdkSignal,
  v as sdkValidator,
  type ValdevraTheme,
} from '@cmsvaldevra/sdk';
import { z } from '@/src/valdevra/zodCompat';
import { ValdevraKernel } from '../kernel';
import {
  CMS_ADAPTER_TOKEN,
  CMS_CACHE_TOKEN,
  CMS_CORE_MODULE_EXTENSION_POINT,
  CMS_DISPOSAL_TOKEN,
  CMS_HOOKS_TOKEN,
  CMS_KERNEL_TOKEN,
  CMS_LOGGER_TOKEN,
  CMS_METRICS_TOKEN,
  CMS_NPM_REGISTRY_TOKEN,
  CMS_PLUGIN_EXTENSION_POINT,
  CMS_QUERY_CLIENT_TOKEN,
  CMS_THEME_EXTENSION_POINT,
  CMS_TRACER_TOKEN,
} from '../valdevraRuntime';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';
import { valdevraRuntimeStore } from '../store';
import { coreProPlugin } from '../../modules/core-pro';
import { valdevraSeoProPlugin } from '../../plugins/valdevra-seo-pro';
import { CORE_PLUGIN_CATALOG_DATABASE } from '../../catalog/corePluginsCatalog';

function createDummyTheme(id = 'valdevra-core-theme'): ValdevraTheme {
  const EmptyComp = () => null;
  return {
    manifest: {
      id,
      name: `Theme ${id}`,
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Test theme',
      supports: { darkMode: false, menus: ['primary'], widgetAreas: ['frontend.sidebar'] },
    },
    tokens: {
      colors: {
        background: '#ffffff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#64748b',
        border: '#e2e8f0',
        accent: '#1d4ed8',
        accentText: '#ffffff',
      },
      typography: { displayFont: 'sans-serif', bodyFont: 'sans-serif', monoFont: 'monospace' },
      spacing: { containerMax: '1120px', sectionGap: '2rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizerSchema: z.object({ accentColor: z.string() }),
    customizerDefaults: { accentColor: '#1d4ed8' },
    templates: {
      Shell: EmptyComp,
      Home: EmptyComp,
      Single: EmptyComp,
      Page: EmptyComp,
      Archive: EmptyComp,
      NotFound: EmptyComp,
    },
  };
}

test('@valdevra/core primitives work natively, enforce core-only exports, and power CMS reactive store', async () => {
  assert.equal(VALDEVRA_RELEASE, '1.1.0');
  assert.equal(VALDEVRA_SDK_VERSION, '1.1.0');
  assert.equal(SDK_REEXPORTED_VWF_VERSION, VALDEVRA_SDK_VERSION);
  assert.equal(subpathSignal, signal);
  assert.equal(subpathValidator, v);
  assert.equal(typeof subpathCreateStore, 'function');
  assert.equal(typeof createTestSuite, 'function');
  assert.equal(typeof ValdevraErrorBoundary, 'function');
  assert.notEqual(
    ValdevraCoreValidationError as unknown,
    ValdevraValidationError as unknown
  );

  // Strict Core-only boundary: HTTP server middleware & CLI are NOT part of @valdevra/core
  const coreRecord = valdevraCoreNamespace as Record<string, unknown>;
  assert.equal(coreRecord.cors, undefined);
  assert.equal(coreRecord.bearerAuth, undefined);
  assert.equal(coreRecord.rateLimit, undefined);
  assert.equal(coreRecord.securityHeaders, undefined);

  // Signals + Computed + Effect + Batch
  const count = signal(2);
  const tripled = computed(() => count.get() * 3);
  const observed: number[] = [];
  const dispose = effect(() => {
    observed.push(tripled.get());
  });
  batch(() => {
    count.set(4);
    count.set(5);
  });
  assert.equal(tripled.get(), 15);
  assert.deepEqual(observed, [6, 15]);
  dispose();
  const sigCountBeforeDispose = getSignalSnapshots().length;
  tripled.dispose();
  count.dispose();
  assert.equal(getSignalSnapshots().length, sigCountBeforeDispose - 2);

  // DI Container + Schema validator + Cache + Telemetry
  const svcToken = createToken<{ ok: boolean }>('test.service');
  const container = createContainer();
  container.registerValue(svcToken, { ok: true });
  assert.equal(container.resolve(svcToken).ok, true);
  assert.equal(container.validateGraph().length, 1);

  const schema = v.object({ title: v.string().min(2) });
  assert.equal(schema.parse({ title: 'Valdevra' }).title, 'Valdevra');
  assert.equal(sdkValidator.string().parse('ok'), 'ok');
  assert.equal(sdkSignal(1).get(), 1);

  const standaloneApp = createValdevraApp({ config: { appName: 'test-vwf' } });
  assert.equal(standaloneApp.getPhase(), 'idle');
  const backingCache = createMemoryCacheAdapter();
  const scopedCache = createScopedMemoryCache(8, {
    backingCache,
    namespace: 'plugin:demo:',
  });
  scopedCache.set('alpha', { count: 42 }, 5_000);
  assert.deepEqual(scopedCache.get<{ count: number }>('alpha'), { count: 42 });
  // Yield microtask for async backing cache sync
  await Promise.resolve();
  assert.equal(await backingCache.has('plugin:demo:alpha'), true);
  scopedCache.clear();
  await Promise.resolve();
  assert.equal(await backingCache.has('plugin:demo:alpha'), false);

  const tracer = createTracer({ service: 'test' });
  const metrics = createMetricsRegistry();
  assert.ok(tracer && metrics);

  // CMS reactive store powered by @valdevra/core createStore (not Zustand)
  assert.equal(valdevraRuntimeStore.peek().commandPaletteOpen, false);
  valdevraRuntimeStore.actions.toggleCommandPalette();
  assert.equal(valdevraRuntimeStore.peek().commandPaletteOpen, true);
  valdevraRuntimeStore.actions.setCommandPaletteOpen(false);
  assert.equal(valdevraRuntimeStore.peek().commandPaletteOpen, false);
});

test('ValdevraKernel boots through @valdevra/core VwfApplication, DI, Structured Logger, QueryClient & Health Probes', async () => {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
    disableBroadcast: true,
  });
  kernel.registerTheme(createDummyTheme('valdevra-core-theme'));
  kernel.registerTheme(createDummyTheme('valdevra-minimal'));
  kernel.registerPlugin(coreProPlugin);
  kernel.registerPlugin(valdevraSeoProPlugin);
  for (const c of CORE_PLUGIN_CATALOG_DATABASE) {
    kernel.registerCoreCatalogPlugin(c);
  }

  await kernel.boot();

  const vwfApp = kernel.getValdevraCoreApp();
  assert.equal(vwfApp.getPhase(), 'ready');

  const diag = kernel.getValdevraCoreDiagnostics();
  assert.equal(diag.framework, 'Valdevra Web Framework Pro (VWF)');
  assert.equal(diag.phase, 'ready');

  const expectedModules = [
    'cms-storage',
    'cms-logger',
    'cms-cache',
    'cms-query',
    'cms-hooks',
    'cms-disposal',
    'cms-npm-bridge',
    'cms-telemetry',
    'cms-kernel-engine',
  ];
  const moduleIds = diag.modules.map((m) => m.id);
  for (const expectedModule of expectedModules) {
    assert.ok(moduleIds.includes(expectedModule), `Expected VWF module ${expectedModule}`);
    const rec = diag.modules.find((m) => m.id === expectedModule);
    assert.equal(rec?.status, 'ready');
  }

  // Typed DI token resolution + dependency graph validation
  const graphNodes = vwfApp.container.validateGraph();
  assert.ok(Array.isArray(graphNodes) && graphNodes.length >= 10);
  assert.equal(kernel.resolveCoreService(CMS_KERNEL_TOKEN), kernel);
  assert.ok(kernel.resolveCoreService(CMS_ADAPTER_TOKEN));
  assert.equal(kernel.resolveCoreService(CMS_CACHE_TOKEN), kernel.cache);
  assert.equal(kernel.resolveCoreService(CMS_LOGGER_TOKEN), kernel.coreLogger);
  assert.equal(kernel.resolveCoreService(CMS_QUERY_CLIENT_TOKEN), kernel.queryClient);
  assert.equal(kernel.resolveCoreService(CMS_HOOKS_TOKEN), kernel.hooks);
  assert.equal(kernel.resolveCoreService(CMS_DISPOSAL_TOKEN), kernel.disposal);
  assert.equal(kernel.resolveCoreService(CMS_NPM_REGISTRY_TOKEN), kernel.npmRegistry);
  assert.equal(kernel.resolveCoreService(CMS_TRACER_TOKEN), kernel.tracer);
  assert.equal(kernel.resolveCoreService(CMS_METRICS_TOKEN), kernel.metrics);

  // Structured Logger via @valdevra/core createLogger + adaptLogger feeds diagnostics cleanly
  kernel.addLog('info', 'core-test', 'Structured log check', 'unit-test-detail');
  const recentLog = kernel.getSnapshot().diagnostics[0];
  assert.equal(recentLog?.source, 'core-test');
  assert.equal(recentLog?.message, 'Structured log check');
  assert.equal(recentLog?.details, 'unit-test-detail');

  // QueryClient stale caching + invalidation on write
  const initialQueryStats = kernel.getQueryStats();
  const firstPosts = await kernel.queryEntries('post', { status: 'published' });
  const afterMissStats = kernel.getQueryStats();
  assert.equal(afterMissStats.misses, initialQueryStats.misses + 1);

  const cachedPosts = await kernel.queryEntries('post', { status: 'published' });
  const afterHitStats = kernel.getQueryStats();
  assert.equal(cachedPosts.length, firstPosts.length);
  assert.equal(afterHitStats.hits, afterMissStats.hits + 1);

  const created = await kernel.saveEntry({
    typeId: 'post',
    title: 'Query Invalidation Verification Post',
    slug: '/query-invalidation-test',
    status: 'published',
  });
  const afterInvalidateEntries = await kernel.queryEntries('post', { status: 'published' });
  assert.ok(afterInvalidateEntries.some((item) => item.id === created.id));
  await kernel.deleteEntry(created.id);

  // Extension points populated for themes & plugins
  assert.ok(vwfApp.getExtensions(CMS_THEME_EXTENSION_POINT).length >= 2);
  assert.ok(vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).length >= 1);
  assert.ok(vwfApp.hasCapability('cms:core-framework'));
  assert.ok(vwfApp.hasCapability('cms:storage'));
  assert.ok(vwfApp.hasCapability('cms:cache'));
  assert.ok(vwfApp.hasCapability('cms:logger'));
  assert.ok(vwfApp.hasCapability('cms:query'));

  // Health Probe check
  const health = await kernel.checkValdevraCoreHealth();
  assert.equal(health.healthy, true);
  assert.equal(health.status, 'healthy');
  assert.equal(health.phase, 'ready');
  assert.equal(health.checks['storage-adapter']?.ok, true);
  assert.equal(health.checks['cache-adapter']?.ok, true);
  assert.equal(health.checks['query-client']?.ok, true);
  assert.equal(health.checks['hook-engine']?.ok, true);
  assert.equal(health.checks['disposal-registry']?.ok, true);
  assert.equal(health.checks['cms-kernel-boot']?.ok, true);
  assert.equal(health.checks['active-theme']?.ok, true);
  assert.equal(health.checks['core-pro-engine']?.ok, true);

  // Snapshot telemetry, DI graph, query stats & traces
  const summary = kernel.getValdevraCoreRuntimeSummary();
  assert.equal(summary.phase, 'ready');
  assert.ok(summary.tracesCount >= 1);
  assert.ok(summary.diGraph.length >= 10);
  assert.ok(summary.extensionPoints.length >= 3);
  assert.ok(summary.queryStats.misses >= 1);
  const bootTraceRecord = summary.telemetry.traces.find((t) => t.rootName === 'kernel.boot');
  assert.ok(bootTraceRecord, 'Expected kernel.boot trace record');
  assert.ok(bootTraceRecord.spans.some((s) => s.name === 'vwf.start'));
  assert.ok((summary.telemetry.metrics.counters['kernel.boots'] ?? 0) >= 1);
  assert.ok(summary.telemetry.metrics.histograms.some((h) => h.key === 'kernel.boot'));

  const snap = kernel.getSnapshot();
  assert.equal(snap.valdevraCore.phase, 'ready');
  assert.equal(snap.valdevraCore.sdkVersion, VALDEVRA_SDK_VERSION);
  assert.equal(snap.valdevraCore.modulesCount, expectedModules.length);
  assert.ok(snap.valdevraCore.queryStats);

  // Reactive signals + dynamic Core Module capability & extension sync
  assert.equal(kernel.valdevraSignals.activeCoreModuleCount.get(), 0);
  const activated = await kernel.activateModuleFromCorePro('valdevra-core-cache-pro');
  assert.equal(activated, true);
  assert.equal(kernel.valdevraSignals.activeCoreModuleCount.get(), 1);
  assert.ok(vwfApp.hasCapability('core-module:valdevra-core-cache-pro'));
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'core-module:valdevra-core-cache-pro')?.metadata
      ?.status,
    'active'
  );
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'core-module:valdevra-core-cache-pro')?.metadata
      ?.docked,
    true
  );
  assert.equal(vwfApp.getExtensions(CMS_CORE_MODULE_EXTENSION_POINT).length, 1);

  await kernel.activateCorePlugin('valdevra-core-i18n-pro');
  assert.equal(kernel.valdevraSignals.activeCoreModuleCount.get(), 2);
  assert.ok(vwfApp.hasCapability('core-module:valdevra-core-i18n-pro'));
  assert.equal(vwfApp.getExtensions(CMS_CORE_MODULE_EXTENSION_POINT).length, 2);

  // Deactivating a Core Module marks its capability inactive without duplicating extension entries
  await kernel.deactivateCorePlugin('valdevra-core-i18n-pro');
  assert.equal(kernel.valdevraSignals.activeCoreModuleCount.get(), 1);
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'core-module:valdevra-core-i18n-pro')?.metadata
      ?.status,
    'inactive'
  );
  assert.equal(vwfApp.getExtensions(CMS_CORE_MODULE_EXTENSION_POINT).length, 2);

  // Unlinking updates capability docked metadata without duplicates
  await kernel.unlinkModuleFromCorePro('valdevra-core-cache-pro');
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'core-module:valdevra-core-cache-pro')?.metadata
      ?.docked,
    false
  );
  assert.equal(vwfApp.getExtensions(CMS_CORE_MODULE_EXTENSION_POINT).length, 2);

  // Dynamic theme registration + switchTheme stay synced via capabilities & signals without duplicates
  kernel.registerTheme(createDummyTheme('valdevra-obsidian'));
  await kernel.switchTheme('valdevra-obsidian');
  assert.equal(kernel.valdevraSignals.activeThemeId.get(), 'valdevra-obsidian');
  const themeExts = vwfApp.getExtensions(CMS_THEME_EXTENSION_POINT);
  assert.equal(themeExts.length, 3);
  const themeCaps = vwfApp.getCapabilities().filter((c) => c.id.startsWith('theme:'));
  assert.equal(themeCaps.find((c) => c.id === 'theme:valdevra-obsidian')?.metadata?.active, true);
  assert.equal(themeCaps.filter((c) => c.metadata?.active === true).length, 1);

  // Standard plugin activation, quarantine, restore, and deactivation keep capabilities & extensions synced
  const seoActivated = await kernel.activatePlugin('valdevra-seo-pro');
  assert.equal(seoActivated, true);
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'plugin:valdevra-seo-pro')?.metadata?.status,
    'active'
  );
  assert.equal(vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).length, 2);

  await kernel.quarantinePlugin('valdevra-seo-pro', 'Audit test quarantine');
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'plugin:valdevra-seo-pro')?.metadata?.status,
    'quarantined'
  );
  assert.equal(vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).length, 2);

  await kernel.restoreQuarantinedPlugin('valdevra-seo-pro', true);
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'plugin:valdevra-seo-pro')?.metadata?.status,
    'active'
  );
  assert.equal(vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).length, 2);

  await kernel.deactivatePlugin('valdevra-seo-pro');
  assert.equal(
    vwfApp.getCapabilities().find((c) => c.id === 'plugin:valdevra-seo-pro')?.metadata?.status,
    'inactive'
  );
  assert.equal(vwfApp.getExtensions(CMS_PLUGIN_EXTENSION_POINT).length, 2);

  // Clean teardown stops VwfApplication and disposes all 6 kernel signals from registry
  const registeredSignalIdsBeforeDestroy = new Set(getSignalSnapshots().map((s) => s.id));
  assert.ok(registeredSignalIdsBeforeDestroy.has(kernel.valdevraSignals.snapshot.id));
  assert.ok(registeredSignalIdsBeforeDestroy.has(kernel.valdevraSignals.revision.id));

  await kernel.destroy();
  assert.equal(vwfApp.getPhase(), 'stopped');
  assert.equal(kernel.getSnapshot().booted, false);

  const registeredSignalIdsAfterDestroy = new Set(getSignalSnapshots().map((s) => s.id));
  assert.equal(registeredSignalIdsAfterDestroy.has(kernel.valdevraSignals.snapshot.id), false);
  assert.equal(registeredSignalIdsAfterDestroy.has(kernel.valdevraSignals.phase.id), false);
  assert.equal(registeredSignalIdsAfterDestroy.has(kernel.valdevraSignals.revision.id), false);
  assert.equal(registeredSignalIdsAfterDestroy.has(kernel.valdevraSignals.activeThemeId.id), false);
  assert.equal(registeredSignalIdsAfterDestroy.has(kernel.valdevraSignals.activePluginCount.id), false);
  assert.equal(registeredSignalIdsAfterDestroy.has(kernel.valdevraSignals.activeCoreModuleCount.id), false);

  // Re-booting after destroy() re-creates live signals cleanly
  await kernel.boot();
  assert.equal(kernel.getValdevraCoreApp().getPhase(), 'ready');
  assert.ok(getSignalSnapshots().some((s) => s.id === kernel.valdevraSignals.snapshot.id));
  await kernel.destroy();
});
