import { describe, expect, it } from 'vitest';
import { PLUGIN_CATALOG_DATABASE } from '../../catalog/pluginsCatalog';
import { THEME_CATALOG_DATABASE } from '../../catalog/themesCatalog';
import {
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

  it('returns switched: false safely for an unknown theme id', async () => {
    const kernel = createBootedKernel();
    await kernel.boot();

    const res = await activateThemeWithDependencies(kernel, 'does-not-exist-theme');
    expect(res).toEqual({
      switched: false,
      autoActivated: [],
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
