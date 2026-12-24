import { describe, expect, it } from 'vitest';
import { getMasterPluginById } from '../../catalog/masterPluginsCatalog';
import { PLUGIN_CATALOG_DATABASE } from '../../catalog/pluginsCatalog';
import { THEME_CATALOG_DATABASE } from '../../catalog/themesCatalog';
import {
  expandMasterPluginIds,
  getRequiredMasterPluginIdsForTheme,
  getRequiredPluginIdsForTheme,
  resolveThemeDependencyStatus,
} from '../../catalog/themeRecipes';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';
import { activateThemeWithDependencies } from '../themeActivation';

function createBootedKernel() {
  const seed = createSeedState();
  seed.enabledPlugins = [];
  seed.themeLinkedPlugins = {};
  seed.activeThemeId = 'valdevra-minimal';
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(seed),
    disableBroadcast: true,
  });
  for (const entry of THEME_CATALOG_DATABASE) {
    kernel.registerCatalogTheme(entry);
    kernel.registerTheme(entry.theme);
  }
  for (const entry of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(entry);
    kernel.registerPlugin(entry.plugin);
  }
  return kernel;
}

describe('activateThemeWithDependencies', () => {
  it('switches theme and automatically installs, activates, and links all required dependency plugins', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    const requiredIds = getRequiredPluginIdsForTheme('valdevra-store-pro');
    expect(requiredIds.length).toBeGreaterThan(0);

    const res = await activateThemeWithDependencies(kernel, 'valdevra-store-pro');
    expect(res.switched).toBe(true);
    expect(res.failed).toEqual([]);

    const snap = kernel.getSnapshot();
    expect(snap.activeThemeId).toBe('valdevra-store-pro');

    const status = resolveThemeDependencyStatus(
      'valdevra-store-pro',
      snap.enabledPlugins,
      snap.themeLinkedPlugins?.['valdevra-store-pro'] ?? []
    );
    expect(status.missingRequiredIds).toEqual([]);
    expect(status.allRequiredSatisfied).toBe(true);
    for (const pid of requiredIds) {
      expect(snap.enabledPlugins).toContain(pid);
      expect(snap.themeLinkedPlugins?.['valdevra-store-pro'] ?? []).toContain(pid);
    }
  });

  it('auto-activates single required Master Plugin for valdevra-social-network', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    expect(getRequiredMasterPluginIdsForTheme('valdevra-social-network')).toEqual([
      'valdevra-social-master',
    ]);

    const res = await activateThemeWithDependencies(kernel, 'valdevra-social-network');
    expect(res.switched).toBe(true);
    expect(res.failed).toEqual([]);
    expect(res.autoActivatedMasters).toContain('valdevra-social-master');

    const snap = kernel.getSnapshot();
    expect(snap.enabledPlugins).toContain('valdevra-social-master');
    expect(snap.themeLinkedPlugins?.['valdevra-social-network'] ?? []).toContain(
      'valdevra-social-master'
    );
  });

  it('auto-activates multiple required Master Plugins for valdevra-ai-software-engineering-theme', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    const masters = getRequiredMasterPluginIdsForTheme('valdevra-ai-software-engineering-theme');
    expect(masters).toEqual([
      'valdevra-ai-software-engineering',
      'valdevra-ai-agent-development-platform',
    ]);

    const res = await activateThemeWithDependencies(
      kernel,
      'valdevra-ai-software-engineering-theme'
    );
    expect(res.switched).toBe(true);
    expect(res.failed).toEqual([]);
    expect(res.autoActivatedMasters).toEqual(
      expect.arrayContaining([
        'valdevra-ai-software-engineering',
        'valdevra-ai-agent-development-platform',
      ])
    );

    const snap = kernel.getSnapshot();
    const status = resolveThemeDependencyStatus(
      'valdevra-ai-software-engineering-theme',
      snap.enabledPlugins,
      snap.themeLinkedPlugins?.['valdevra-ai-software-engineering-theme'] ?? []
    );
    expect(status.missingMasterIds).toEqual([]);
    expect(status.missingRequiredIds).toEqual([]);
    expect(status.allRequiredSatisfied).toBe(true);
  });

  it('expands one or more MASTER_PLUGIN_CATALOG suites and standalone master IDs without duplicates', () => {
    const editorialSuite = getMasterPluginById('master-editorial-publishing');
    const seoSuite = getMasterPluginById('master-seo-growth');
    expect(editorialSuite).toBeDefined();
    expect(seoSuite).toBeDefined();

    const expanded = expandMasterPluginIds([
      'master-editorial-publishing',
      'master-seo-growth',
      'valdevra-social-master',
      'master-editorial-publishing',
    ]);
    expect(expanded.suiteIds).toEqual(['master-editorial-publishing', 'master-seo-growth']);
    expect(expanded.standaloneMasterIds).toEqual(['valdevra-social-master']);
    expect(new Set(expanded.pluginIds).size).toBe(expanded.pluginIds.length);
    expect(expanded.pluginIds).toContain('valdevra-reading-time');
    expect(expanded.pluginIds).toContain('valdevra-seo-pro');
    expect(expanded.pluginIds).toContain('valdevra-social-master');
  });

  it('activates every catalog theme cleanly with zero failed or unsatisfied required dependencies', async () => {
    for (const entry of THEME_CATALOG_DATABASE) {
      const kernel = createBootedKernel();
      await kernel.boot();

      const res = await activateThemeWithDependencies(kernel, entry.id);
      expect(res.switched).toBe(true);
      expect(res.failed).toEqual([]);

      const snap = kernel.getSnapshot();
      const status = resolveThemeDependencyStatus(
        entry.id,
        snap.enabledPlugins,
        snap.themeLinkedPlugins?.[entry.id] ?? []
      );
      expect(status.missingMasterIds).toEqual([]);
      expect(status.missingRequiredIds).toEqual([]);
      expect(status.allRequiredSatisfied).toBe(true);
    }
  });

  it('auto-activates required plugins and master plugins inside an isolated sub-project', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    const created = await kernel.createProject({
      name: 'AI Studio Sandbox',
      slug: 'ai-studio-sandbox',
      blueprintId: 'saas-application',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const projectId = created.project.id;

    const res = await activateThemeWithDependencies(
      kernel,
      'valdevra-ai-software-engineering-theme',
      { projectId }
    );
    expect(res.switched).toBe(true);
    expect(res.failed).toEqual([]);
    expect(res.autoActivatedMasters).toEqual(
      expect.arrayContaining([
        'valdevra-ai-software-engineering',
        'valdevra-ai-agent-development-platform',
      ])
    );

    const snap = kernel.getSnapshot();
    const bucket = snap.projectData?.[projectId];
    expect(bucket?.activeThemeId).toBe('valdevra-ai-software-engineering-theme');
    expect(bucket?.enabledPlugins).toContain('valdevra-ai-software-engineering');
    expect(bucket?.enabledPlugins).toContain('valdevra-ai-agent-development-platform');
  });

  it('returns switched: false safely for an unknown theme id', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    const res = await activateThemeWithDependencies(kernel, 'does-not-exist-theme');
    expect(res).toEqual({
      switched: false,
      autoActivated: [],
      autoActivatedMasters: [],
      alreadyActiveLinked: [],
      failed: [],
    });
  });

  it('keeps raw kernel.switchTheme pure without auto-activating dependency plugins', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    const ok = await kernel.switchTheme('valdevra-store-pro');
    expect(ok).toBe(true);

    const snap = kernel.getSnapshot();
    const status = resolveThemeDependencyStatus(
      'valdevra-store-pro',
      snap.enabledPlugins,
      snap.themeLinkedPlugins?.['valdevra-store-pro'] ?? []
    );
    expect(status.missingRequiredIds.length).toBeGreaterThan(0);
  });
});
