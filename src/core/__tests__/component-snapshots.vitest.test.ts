import { beforeEach, describe, expect, it } from 'vitest';
import { z } from '@/src/valdevra/zodCompat';
import { validateExternalPlugin } from '@cmsvaldevra/sdk';
import { valdevraDashSnapshotStudioPlugin } from '../../catalog/dashboard-plugins/valdevra-dash-snapshot-studio';
import { PLUGIN_CATALOG_DATABASE } from '../../catalog/pluginsCatalog';
import { THEME_CATALOG_DATABASE } from '../../catalog/themesCatalog';
import { DASHBOARD_THEME_CATALOG_DATABASE } from '../../catalog/dashboardThemesCatalog';
import { CORE_PLUGIN_CATALOG_DATABASE } from '../../catalog/corePluginsCatalog';
import { DASHBOARD_WIDGET_CATALOG, WEBSITE_WIDGET_CATALOG } from '../../catalog/widgetsCatalog';
import {
  DEFAULT_SNAPSHOT_STUDIO_SETTINGS,
  REAL_DOM_SNAPSHOT_VERSION,
  SNAPSHOT_STUDIO_PLUGIN_ID,
  autoCaptureComponentFeaturedImage,
  buildSnapshotKey,
  clearComponentSnapshots,
  estimateDataUrlBytes,
  extractSettingsPreviewFields,
  getComponentSnapshot,
  getSnapshotActionVisibility,
  getSnapshotStudioSettings,
  hasLiveSnapshotProvider,
  isSnapshotOutdated,
  isSnapshotStudioActive,
  isValidSnapshotDataUrl,
  registerLiveSnapshotProvider,
  removeComponentSnapshot,
  saveComponentSnapshot,
  saveSnapshotToMediaLibrary,
  subscribeComponentSnapshots,
  type ComponentSnapshotRecord,
} from '../componentSnapshots';
import { buildPluginSettingsSections } from '../../components/admin/extensionSettingsSections';
import {
  collectAllCatalogAndAccountSnapshotTargets,
  generateAllFeaturedSnapshots,
} from '../snapshotTargets';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function makeRecord(overrides: Partial<ComponentSnapshotRecord> = {}): ComponentSnapshotRecord {
  const kind = overrides.kind ?? 'website-theme';
  const id = overrides.id ?? 'test-theme';
  return {
    key: buildSnapshotKey(kind, id),
    kind,
    id,
    title: overrides.title ?? 'Test Theme',
    dataUrl: overrides.dataUrl ?? SAMPLE_PNG_DATA_URL,
    mimeType: overrides.mimeType ?? 'image/png',
    width: overrides.width ?? 960,
    height: overrides.height ?? 540,
    sizeBytes: overrides.sizeBytes ?? estimateDataUrlBytes(SAMPLE_PNG_DATA_URL),
    source: overrides.source ?? 'auto-ui',
    capturedAt: overrides.capturedAt ?? new Date().toISOString(),
    ...(overrides.renderVersion !== undefined ? { renderVersion: overrides.renderVersion } : {}),
  };
}

describe('Component Snapshot & Featured Image Engine', () => {
  beforeEach(() => {
    clearComponentSnapshots();
  });

  it('validates snapshot image data URLs and blocks SVG or arbitrary schemes', () => {
    expect(isValidSnapshotDataUrl(SAMPLE_PNG_DATA_URL)).toBe(true);
    expect(isValidSnapshotDataUrl('data:image/webp;base64,AAAA')).toBe(true);
    expect(isValidSnapshotDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidSnapshotDataUrl('javascript:alert(1)')).toBe(false);
    expect(isValidSnapshotDataUrl('https://example.com/pic.png')).toBe(false);
  });

  it('supports save, get, remove, scoped clear, and subscriber notifications', () => {
    let notifications = 0;
    const unsub = subscribeComponentSnapshots(() => {
      notifications += 1;
    });

    const themeRec = makeRecord({ kind: 'website-theme', id: 'editorial', title: 'Editorial' });
    const pluginRec = makeRecord({ kind: 'plugin', id: 'seo-pro', title: 'SEO Pro', source: 'settings-bg' });

    saveComponentSnapshot(themeRec);
    saveComponentSnapshot(pluginRec);

    expect(getComponentSnapshot('website-theme', 'editorial')?.title).toBe('Editorial');
    expect(getComponentSnapshot('plugin', 'seo-pro')?.source).toBe('settings-bg');
    expect(notifications).toBe(2);

    clearComponentSnapshots('website-theme');
    expect(getComponentSnapshot('website-theme', 'editorial')).toBeUndefined();
    expect(getComponentSnapshot('plugin', 'seo-pro')?.title).toBe('SEO Pro');

    removeComponentSnapshot('plugin', 'seo-pro');
    expect(getComponentSnapshot('plugin', 'seo-pro')).toBeUndefined();

    unsub();
  });

  it('extracts real settings field previews from Valdevra Zod-compat schemas', () => {
    const schema = z.object({
      enableBanner: z.boolean().default(true),
      accentColor: z.string().default('#2563eb'),
      maxItems: z.number().default(12),
      layout: z.enum(['grid', 'list']),
    });

    const fields = extractSettingsPreviewFields(schema, {
      enableBanner: false,
      accentColor: '#0f172a',
      maxItems: 8,
      layout: 'grid',
    });

    expect(fields).toHaveLength(4);
    expect(fields[0]).toMatchObject({ key: 'enableBanner', kind: 'boolean', value: false });
    expect(fields[1]).toMatchObject({ key: 'accentColor', value: '#0f172a' });
    expect(fields[2]).toMatchObject({ key: 'maxItems', kind: 'number', value: 8 });
    expect(fields[3]).toMatchObject({ key: 'layout', kind: 'enum', options: ['grid', 'list'] });
  });

  it('syncs captured featured screenshots to Media Library with RBAC and deduplication', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
    });
    await kernel.boot();

    const record = saveComponentSnapshot(
      makeRecord({ kind: 'dashboard-widget', id: 'dash-pulse', title: 'Publishing Pulse' })
    );

    // Admin can save & re-sync without duplicating the media entry
    const first = await saveSnapshotToMediaLibrary(kernel, record);
    expect(first.ok).toBe(true);
    const countAfterFirst = kernel.getSnapshot().media.length;

    const second = await saveSnapshotToMediaLibrary(kernel, record);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.mediaId).toBe(first.mediaId);
    }
    expect(kernel.getSnapshot().media.length).toBe(countAfterFirst);

    // Viewer cannot write snapshots to Media Library
    const viewer = kernel.getSnapshot().users.find((u) => u.roleId === 'role-viewer');
    expect(viewer).toBeDefined();
    await kernel.switchActiveUser(viewer!.id);
    const denied = await saveSnapshotToMediaLibrary(kernel, record);
    expect(denied.ok).toBe(false);

    await kernel.destroy();
  });

  it('validates the modular Snapshot Studio plugin contract and catalog entry', () => {
    const contract = validateExternalPlugin(valdevraDashSnapshotStudioPlugin);
    expect(contract.valid, contract.errors.join(' | ')).toBe(true);
    expect(valdevraDashSnapshotStudioPlugin.manifest.id).toBe(SNAPSHOT_STUDIO_PLUGIN_ID);
    expect(PLUGIN_CATALOG_DATABASE.some((p) => p.id === SNAPSHOT_STUDIO_PLUGIN_ID)).toBe(true);
  });

  it('disables auto-capture and reports inactive immediately when Snapshot Studio plugin is deactivated', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
    await kernel.boot();

    // Active by default on fresh seed
    expect(isSnapshotStudioActive(kernel)).toBe(true);
    expect(isSnapshotStudioActive(kernel.getSnapshot())).toBe(true);

    const mediaBefore = kernel.getSnapshot().media.length;

    // Update settings and confirm getSnapshotStudioSettings reflects changes
    await kernel.updatePluginSettings(SNAPSHOT_STUDIO_PLUGIN_ID, {
      autoCaptureOnSave: false,
      showFeaturedImages: false,
      imageFormat: 'png',
    });
    const updated = getSnapshotStudioSettings(kernel, kernel.getSnapshot());
    expect(updated.autoCaptureOnSave).toBe(false);
    expect(updated.showFeaturedImages).toBe(false);
    expect(updated.imageFormat).toBe('png');

    // Auto-triggered capture must be skipped when autoCaptureOnSave is false
    const skippedAuto = await autoCaptureComponentFeaturedImage(
      kernel,
      {
        kind: 'plugin',
        id: 'test-plugin',
        title: 'Test Plugin',
      },
      { quiet: true, isAutoTrigger: true }
    );
    expect(skippedAuto).toBeNull();
    expect(getComponentSnapshot('plugin', 'test-plugin')).toBeUndefined();
    expect(kernel.getSnapshot().media.length).toBe(mediaBefore);

    // Deactivate plugin completely: active check turns false and even manual captures return null
    await kernel.updatePluginSettings(SNAPSHOT_STUDIO_PLUGIN_ID, {
      autoCaptureOnSave: true,
      showFeaturedImages: true,
    });
    await kernel.deactivatePlugin(SNAPSHOT_STUDIO_PLUGIN_ID);
    expect(isSnapshotStudioActive(kernel)).toBe(false);
    expect(isSnapshotStudioActive(kernel.getSnapshot())).toBe(false);

    const skippedInactive = await autoCaptureComponentFeaturedImage(kernel, {
      kind: 'website-theme',
      id: 'blocked-theme',
      title: 'Blocked Theme',
    });
    expect(skippedInactive).toBeNull();
    expect(getComponentSnapshot('website-theme', 'blocked-theme')).toBeUndefined();
    expect(kernel.getSnapshot().media.length).toBe(mediaBefore);

    await kernel.destroy();
  });

  it('collects all catalog and user-account targets and respects auto-generate vs manual mode', async () => {
    expect(DEFAULT_SNAPSHOT_STUDIO_SETTINGS.autoGenerateAllOnActivate).toBe(true);

    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    for (const t of THEME_CATALOG_DATABASE) kernel.registerCatalogTheme(t);
    for (const dt of DASHBOARD_THEME_CATALOG_DATABASE) kernel.registerCatalogDashboardTheme(dt);
    for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
    for (const c of CORE_PLUGIN_CATALOG_DATABASE) kernel.registerCoreCatalogPlugin(c);
    await kernel.boot();

    const targets = collectAllCatalogAndAccountSnapshotTargets(kernel);
    const byKind = targets.reduce<Record<string, number>>((acc, t) => {
      acc[t.kind] = (acc[t.kind] ?? 0) + 1;
      return acc;
    }, {});

    expect(byKind['website-theme']).toBeGreaterThanOrEqual(THEME_CATALOG_DATABASE.length);
    expect(byKind['dashboard-theme']).toBeGreaterThanOrEqual(DASHBOARD_THEME_CATALOG_DATABASE.length);
    expect(byKind['website-widget']).toBe(WEBSITE_WIDGET_CATALOG.length);
    expect(byKind['dashboard-widget']).toBe(DASHBOARD_WIDGET_CATALOG.length);
    expect((byKind['plugin'] ?? 0) + (byKind['dashboard-plugin'] ?? 0)).toBeGreaterThanOrEqual(
      PLUGIN_CATALOG_DATABASE.length
    );
    expect(byKind['core-plugin']).toBe(CORE_PLUGIN_CATALOG_DATABASE.length);

    // Confirm no duplicate keys
    const keys = targets.map((t) => buildSnapshotKey(t.kind, t.id));
    expect(new Set(keys).size).toBe(keys.length);

    // Active + autoGenerateAllOnActivate: true proceeds through queue
    const autoRun = await generateAllFeaturedSnapshots(kernel, {
      onlyMissing: true,
      isAutoTrigger: true,
      quiet: true,
      targets,
    });
    expect(autoRun.stopped).toBe(false);
    expect(autoRun.total).toBe(targets.length);

    // Switch to manual mode (autoGenerateAllOnActivate: false): auto-triggers stop immediately
    await kernel.updatePluginSettings(SNAPSHOT_STUDIO_PLUGIN_ID, {
      autoGenerateAllOnActivate: false,
    });
    const skippedAuto = await generateAllFeaturedSnapshots(kernel, {
      onlyMissing: true,
      isAutoTrigger: true,
      quiet: true,
      targets,
    });
    expect(skippedAuto.stopped).toBe(true);
    expect(skippedAuto.total).toBe(0);

    // Manual trigger still runs while plugin is active even in manual mode
    const manualRun = await generateAllFeaturedSnapshots(kernel, {
      onlyMissing: true,
      isAutoTrigger: false,
      quiet: true,
      targets,
    });
    expect(manualRun.stopped).toBe(false);
    expect(manualRun.total).toBe(targets.length);

    // Deactivated plugin blocks even manual batch generation
    await kernel.deactivatePlugin(SNAPSHOT_STUDIO_PLUGIN_ID);
    const blockedRun = await generateAllFeaturedSnapshots(kernel, {
      onlyMissing: false,
      isAutoTrigger: false,
      quiet: true,
      targets,
    });
    expect(blockedRun.stopped).toBe(true);
    expect(blockedRun.total).toBe(0);

    await kernel.destroy();
  });

  it('auto-hides manual Update/Capture/Remove buttons while automation is active and respects individual toggles and curated sections', async () => {
    const allKeys = Object.keys(DEFAULT_SNAPSHOT_STUDIO_SETTINGS);
    const sections = buildPluginSettingsSections(SNAPSHOT_STUDIO_PLUGIN_ID, allKeys, {
      includeManifestPanel: false,
    });
    expect(sections.length).toBe(4);
    const mappedKeys = sections.flatMap((s) => s.fieldKeys);
    expect(new Set(mappedKeys).size).toBe(allKeys.length);
    expect([...mappedKeys].sort()).toEqual([...allKeys].sort());

    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
    await kernel.boot();

    // Default: active + autoGenerateAllOnActivate: true + hideManualButtonsWhenAutoActive: true
    const defaultVis = getSnapshotActionVisibility(kernel, kernel.getSnapshot());
    expect(defaultVis.active).toBe(true);
    expect(defaultVis.autoHidingManualControls).toBe(true);
    expect(defaultVis.showFeaturedImages).toBe(true);
    expect(defaultVis.showCaptureButtons).toBe(false);
    expect(defaultVis.showRemoveButtons).toBe(false);
    expect(defaultVis.showBatchToolbar).toBe(false);
    expect(defaultVis.showSettingsCaptureButtons).toBe(false);
    expect(defaultVis.showInspectButton).toBe(true);

    // Disable auto-hide while keeping automation enabled -> manual buttons reappear
    await kernel.updatePluginSettings(SNAPSHOT_STUDIO_PLUGIN_ID, {
      hideManualButtonsWhenAutoActive: false,
    });
    const shownVis = getSnapshotActionVisibility(kernel, kernel.getSnapshot());
    expect(shownVis.autoHidingManualControls).toBe(false);
    expect(shownVis.showCaptureButtons).toBe(true);
    expect(shownVis.showRemoveButtons).toBe(true);
    expect(shownVis.showBatchToolbar).toBe(true);
    expect(shownVis.showSettingsCaptureButtons).toBe(true);

    // Individual per-button toggles work independently
    await kernel.updatePluginSettings(SNAPSHOT_STUDIO_PLUGIN_ID, {
      showCardCaptureButtons: false,
      showRemoveButtons: false,
      showDownloadButton: false,
      showSaveToMediaButton: false,
    });
    const customVis = getSnapshotActionVisibility(kernel, kernel.getSnapshot());
    expect(customVis.showCaptureButtons).toBe(false);
    expect(customVis.showRemoveButtons).toBe(false);
    expect(customVis.showDownloadButton).toBe(false);
    expect(customVis.showSaveToMediaButton).toBe(false);
    expect(customVis.showBatchToolbar).toBe(true);

    // Deactivated plugin hides everything
    await kernel.deactivatePlugin(SNAPSHOT_STUDIO_PLUGIN_ID);
    const offVis = getSnapshotActionVisibility(kernel, kernel.getSnapshot());
    expect(offVis.active).toBe(false);
    expect(offVis.showFeaturedImages).toBe(false);
    expect(offVis.showCaptureButtons).toBe(false);
    expect(offVis.showRemoveButtons).toBe(false);
    expect(offVis.showInspectButton).toBe(false);

    await kernel.destroy();
  });

  it('routes captures through the live DOM provider and auto-upgrades legacy v1 snapshots to v2', async () => {
    expect(isSnapshotOutdated(undefined)).toBe(true);
    expect(isSnapshotOutdated(makeRecord({ id: 'legacy-no-ver' }))).toBe(true);
    expect(isSnapshotOutdated(makeRecord({ id: 'legacy-v1', renderVersion: 1 }))).toBe(true);
    expect(
      isSnapshotOutdated(makeRecord({ id: 'current-v2', renderVersion: REAL_DOM_SNAPSHOT_VERSION }))
    ).toBe(false);

    const legacy = saveComponentSnapshot(
      makeRecord({ kind: 'website-theme', id: 'legacy-theme', title: 'Legacy Theme', renderVersion: 1 })
    );
    const current = saveComponentSnapshot(
      makeRecord({
        kind: 'website-theme',
        id: 'current-theme',
        title: 'Current Theme',
        source: 'live-dom',
        renderVersion: REAL_DOM_SNAPSHOT_VERSION,
      })
    );
    expect(isSnapshotOutdated(legacy)).toBe(true);
    expect(isSnapshotOutdated(current)).toBe(false);

    const capturedIds: string[] = [];
    expect(hasLiveSnapshotProvider()).toBe(false);
    const unregister = registerLiveSnapshotProvider(async (input) => {
      capturedIds.push(input.id);
      return saveComponentSnapshot(
        makeRecord({
          kind: input.kind,
          id: input.id,
          title: input.title,
          source: 'live-dom',
          renderVersion: REAL_DOM_SNAPSHOT_VERSION,
        })
      );
    });
    expect(hasLiveSnapshotProvider()).toBe(true);

    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    for (const p of PLUGIN_CATALOG_DATABASE) kernel.registerCatalogPlugin(p);
    await kernel.boot();

    try {
      const res = await generateAllFeaturedSnapshots(kernel, {
        onlyMissing: true,
        isAutoTrigger: true,
        quiet: true,
        targets: [
          { kind: 'website-theme', id: 'legacy-theme', title: 'Legacy Theme' },
          { kind: 'website-theme', id: 'current-theme', title: 'Current Theme' },
        ],
      });

      expect(res.stopped).toBe(false);
      expect(res.skipped).toBe(1);
      expect(res.generated).toBe(1);
      expect(capturedIds).toEqual(['legacy-theme']);
      expect(getComponentSnapshot('website-theme', 'legacy-theme')?.source).toBe('live-dom');
      expect(getComponentSnapshot('website-theme', 'legacy-theme')?.renderVersion).toBe(
        REAL_DOM_SNAPSHOT_VERSION
      );
    } finally {
      unregister();
      await kernel.destroy();
    }

    expect(hasLiveSnapshotProvider()).toBe(false);
  });
});
