import { describe, expect, it } from 'vitest';
import {
  DashboardPreferencesSchema,
  DashboardThemeConfigSchema,
  DashboardThemeManifestSchema,
  ResponsiveContractSchema,
  validateExternalPlugin,
} from '@cmsvaldevra/sdk';
import {
  BUILTIN_DASHBOARD_THEMES,
  CORE_DASHBOARD_WIDGET_REGISTRY,
  DASHBOARD_THEME_CATALOG_DATABASE,
  DEFAULT_DASHBOARD_THEME_ID,
} from '@/src/catalog/dashboardThemesCatalog';
import {
  DASHBOARD_PLUGIN_CATALOG_META,
  getDashboardPluginMeta,
  getDashboardPluginsForPreset,
  isDashboardPluginId,
} from '@/src/catalog/dashboardPluginsCatalog';
import { valdevraDashEditorialCalendarPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-editorial-calendar';
import { valdevraDashContentInsightsPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-content-insights';
import { valdevraDashQuickDockPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-quick-dock';
import { valdevraDashGovernanceAuditPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-governance-audit';
import { valdevraDashRuntimeConsolePlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-runtime-console';
import { valdevraDashLayoutStudioPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-layout-studio';
import { checkPluginCompliance } from '../compliance';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';
import { cmsRoutes, parseAdminRoute } from '../routes';

const ALL_DASHBOARD_PLUGINS = [
  valdevraDashEditorialCalendarPlugin,
  valdevraDashContentInsightsPlugin,
  valdevraDashQuickDockPlugin,
  valdevraDashGovernanceAuditPlugin,
  valdevraDashRuntimeConsolePlugin,
  valdevraDashLayoutStudioPlugin,
];

async function createTestKernel(options?: { safeMode?: boolean }) {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
  });
  await kernel.boot({ safeMode: options?.safeMode ?? false });
  for (const entry of DASHBOARD_THEME_CATALOG_DATABASE) {
    kernel.registerCatalogDashboardTheme(entry);
  }
  for (const plugin of ALL_DASHBOARD_PLUGINS) {
    kernel.registerPlugin(plugin);
  }
  return kernel;
}

describe('Dashboard Themes & Plugins Platform', () => {
  it('ships 6 genuinely distinct built-in dashboard themes with valid manifests and responsive contracts', () => {
    expect(BUILTIN_DASHBOARD_THEMES.length).toBe(6);
    expect(DASHBOARD_THEME_CATALOG_DATABASE.length).toBe(6);

    const ids = new Set<string>();
    const appearances = new Set<string>();
    const navStyles = new Set<string>();
    const densities = new Set<string>();
    const homePresets = new Set<string>();

    for (const theme of BUILTIN_DASHBOARD_THEMES) {
      expect(ids.has(theme.manifest.id)).toBe(false);
      ids.add(theme.manifest.id);

      const manifestResult = DashboardThemeManifestSchema.safeParse(theme.manifest);
      expect(manifestResult.success, theme.manifest.id).toBe(true);

      const responsiveResult = ResponsiveContractSchema.safeParse(theme.manifest.responsive);
      expect(responsiveResult.success, theme.manifest.id).toBe(true);
      expect(theme.manifest.responsive.fluidLayout, theme.manifest.id).toBe(true);
      expect(theme.manifest.responsive.minViewportPx ?? 999, theme.manifest.id).toBeLessThanOrEqual(320);
      expect(theme.manifest.responsive.supportedViewports, theme.manifest.id).toEqual(
        expect.arrayContaining(['mobile', 'tablet', 'desktop', 'ultrawide'])
      );

      expect(DashboardThemeConfigSchema.safeParse(theme.configDefaults).success, theme.manifest.id).toBe(true);
      expect(
        DashboardPreferencesSchema.safeParse({
          activePreset: theme.manifest.homePreset,
          widgetOrder: theme.defaultWidgets,
        }).success,
        theme.manifest.id
      ).toBe(true);

      const knownWidgetIds = new Set(CORE_DASHBOARD_WIDGET_REGISTRY.map((w) => w.id));
      for (const w of theme.defaultWidgets) {
        expect(knownWidgetIds.has(w.id), `${theme.manifest.id}:${w.id}`).toBe(true);
      }

      appearances.add(theme.manifest.appearance);
      navStyles.add(theme.manifest.navStyle);
      densities.add(theme.manifest.density);
      homePresets.add(theme.manifest.homePreset);
    }

    expect(ids.has(DEFAULT_DASHBOARD_THEME_ID)).toBe(true);
    expect(appearances.has('light')).toBe(true);
    expect(appearances.has('dark')).toBe(true);
    expect(navStyles.size).toBeGreaterThanOrEqual(4);
    expect(densities.size).toBeGreaterThanOrEqual(3);
    expect(homePresets.size).toBe(5);
  });

  it('validates all 6 dashboard plugins against @cmsvaldevra/sdk contracts and catalog metadata', () => {
    expect(ALL_DASHBOARD_PLUGINS.length).toBe(6);

    for (const plugin of ALL_DASHBOARD_PLUGINS) {
      const contract = validateExternalPlugin(plugin);
      expect(contract.valid, `${plugin.manifest.id}: ${contract.errors.join(', ')}`).toBe(true);

      const compliance = checkPluginCompliance(plugin);
      expect(compliance.valid, plugin.manifest.id).toBe(true);
      expect(compliance.items.find((i) => i.id === 'responsive-contract')?.status, plugin.manifest.id).toBe('pass');

      expect(isDashboardPluginId(plugin.manifest.id), plugin.manifest.id).toBe(true);
      const meta = getDashboardPluginMeta(plugin.manifest.id);
      expect(meta, plugin.manifest.id).toBeDefined();
      expect(meta?.compatibleDashboardTypes.length).toBeGreaterThan(0);
    }

    expect(DASHBOARD_PLUGIN_CATALOG_META.length).toBe(9);
    expect(getDashboardPluginsForPreset('analytics').some((m) => m.pluginId === 'valdevra-dash-content-insights')).toBe(true);
    expect(getDashboardPluginsForPreset('editorial').some((m) => m.pluginId === 'valdevra-dash-editorial-calendar')).toBe(true);
    expect(getDashboardPluginsForPreset('console').some((m) => m.pluginId === 'valdevra-dash-runtime-console')).toBe(true);
  });

  it('manages dashboard theme library, switching, rollback, and Safe Mode fallback without auto-activating plugins', async () => {
    const kernel = await createTestKernel();

    expect(kernel.getActiveDashboardTheme().manifest.id).toBe(DEFAULT_DASHBOARD_THEME_ID);
    expect(kernel.getUserDashboardThemeIds()).toContain(DEFAULT_DASHBOARD_THEME_ID);

    // Cannot remove core fallback or currently active theme
    expect(await kernel.removeDashboardThemeFromAccount(DEFAULT_DASHBOARD_THEME_ID)).toBe(false);

    // Add and switch to Enterprise Administration
    expect(await kernel.addDashboardThemeToAccount('dashboard-enterprise-admin')).toBe(true);
    expect(kernel.getUserDashboardThemeIds()).toContain('dashboard-enterprise-admin');

    const pluginsBeforeSwitch = [...kernel.getSnapshot().enabledPlugins];
    expect(await kernel.switchDashboardTheme('dashboard-enterprise-admin')).toBe(true);
    expect(kernel.getActiveDashboardTheme().manifest.id).toBe('dashboard-enterprise-admin');
    expect(kernel.getSnapshot().previousDashboardThemeId).toBe(DEFAULT_DASHBOARD_THEME_ID);
    // Must NEVER silently auto-activate plugins when switching dashboard themes
    expect(kernel.getSnapshot().enabledPlugins).toEqual(pluginsBeforeSwitch);

    // Cannot remove active theme
    expect(await kernel.removeDashboardThemeFromAccount('dashboard-enterprise-admin')).toBe(false);

    // Switch to System Control Center and rollback
    expect(await kernel.switchDashboardTheme('dashboard-control-center')).toBe(true);
    expect(kernel.getActiveDashboardTheme().manifest.id).toBe('dashboard-control-center');
    expect(kernel.getSnapshot().previousDashboardThemeId).toBe('dashboard-enterprise-admin');

    expect(await kernel.rollbackDashboardTheme()).toBe(true);
    expect(kernel.getActiveDashboardTheme().manifest.id).toBe('dashboard-enterprise-admin');

    // Now safe to remove inactive theme
    expect(await kernel.removeDashboardThemeFromAccount('dashboard-control-center')).toBe(true);
    expect(kernel.getUserDashboardThemeIds()).not.toContain('dashboard-control-center');

    // Safe Mode always forces Classic CMS fallback
    const safeKernel = await createTestKernel({ safeMode: true });
    expect(safeKernel.getActiveDashboardTheme().manifest.id).toBe(DEFAULT_DASHBOARD_THEME_ID);
    expect(safeKernel.getSnapshot().activeDashboardThemeId).toBe(DEFAULT_DASHBOARD_THEME_ID);
  });

  it('persists dashboard theme config overrides, rejects invalid values, and resets cleanly', async () => {
    const kernel = await createTestKernel();

    const updated = await kernel.updateDashboardThemeConfig('dashboard-editorial-studio', {
      accentColor: '#be123c',
      showBreadcrumbs: false,
      densityOverride: 'compact',
      welcomeMessage: 'Daily newsroom edition',
    });
    expect(updated).toBe(true);

    const cfg = kernel.getDashboardThemeConfig('dashboard-editorial-studio');
    expect(cfg.accentColor).toBe('#be123c');
    expect(cfg.showBreadcrumbs).toBe(false);
    expect(cfg.densityOverride).toBe('compact');
    expect(cfg.welcomeMessage).toBe('Daily newsroom edition');

    // Invalid accent color must be rejected
    await expect(
      kernel.updateDashboardThemeConfig('dashboard-editorial-studio', {
        accentColor: 'url(javascript:alert(1))',
      })
    ).rejects.toThrow(/Unsafe CSS color value/i);

    // Reset restores defaults
    expect(await kernel.resetDashboardThemeConfig('dashboard-editorial-studio')).toBe(true);
    expect(kernel.getDashboardThemeConfig('dashboard-editorial-studio').accentColor).toBe('#9f1239');
    expect(kernel.getDashboardThemeConfig('dashboard-editorial-studio').showBreadcrumbs).toBe(true);
  });

  it('persists widget preferences and explicit dashboard plugin linking', async () => {
    const kernel = await createTestKernel();

    const customWidgets = [
      { id: 'core-runtime-health', size: 'full' as const, visible: true },
      { id: 'core-recent-entries', size: 'half' as const, visible: true },
      { id: 'core-kpis', size: 'half' as const, visible: false },
    ];
    expect(
      await kernel.updateDashboardPreferences('dashboard-analytics-studio', {
        activePreset: 'analytics',
        widgetOrder: customWidgets,
      })
    ).toBe(true);
    const savedOrder = kernel.getDashboardPreferences('dashboard-analytics-studio').widgetOrder;
    expect(savedOrder.slice(0, 3)).toEqual(customWidgets);
    expect(savedOrder.length).toBe(CORE_DASHBOARD_WIDGET_REGISTRY.length);

    expect(await kernel.resetDashboardPreferences('dashboard-analytics-studio')).toBe(true);
    expect(kernel.getDashboardPreferences('dashboard-analytics-studio').widgetOrder[0]?.id).toBe('core-kpis');

    // Explicit plugin link + unlink with deactivate
    const activated = await kernel.activatePluginFromDashboardTheme(
      'dashboard-analytics-studio',
      'valdevra-dash-content-insights'
    );
    expect(activated).toBe(true);
    expect(kernel.getDashboardThemeLinkedPlugins('dashboard-analytics-studio')).toContain(
      'valdevra-dash-content-insights'
    );
    expect(kernel.getSnapshot().enabledPlugins).toContain('valdevra-dash-content-insights');

    await kernel.unlinkPluginFromDashboardTheme(
      'dashboard-analytics-studio',
      'valdevra-dash-content-insights',
      { deactivate: true }
    );
    expect(kernel.getDashboardThemeLinkedPlugins('dashboard-analytics-studio')).not.toContain(
      'valdevra-dash-content-insights'
    );
    expect(kernel.getSnapshot().enabledPlugins).not.toContain('valdevra-dash-content-insights');
  });

  it('round-trips dashboard theme state through backup export/import and handles legacy backups', async () => {
    const kernel = await createTestKernel();
    await kernel.switchDashboardTheme('dashboard-control-center');
    await kernel.updateDashboardThemeConfig('dashboard-control-center', {
      accentColor: '#06b6d4',
      welcomeMessage: 'Ops active',
    });

    const backup = kernel.exportBackup();
    expect(backup.activeDashboardThemeId).toBe('dashboard-control-center');
    expect(backup.dashboardThemeConfigs?.['dashboard-control-center']?.accentColor).toBe('#06b6d4');

    const freshKernel = await createTestKernel();
    await freshKernel.importBackup(backup);
    expect(freshKernel.getActiveDashboardTheme().manifest.id).toBe('dashboard-control-center');
    expect(freshKernel.getDashboardThemeConfig('dashboard-control-center').accentColor).toBe('#06b6d4');

    // Legacy backup omitting all optional dashboard theme fields must still import cleanly
    const legacyBackup = { ...backup };
    delete legacyBackup.activeDashboardThemeId;
    delete legacyBackup.previousDashboardThemeId;
    delete legacyBackup.userDashboardThemeLibrary;
    delete legacyBackup.dashboardThemeConfigs;
    delete legacyBackup.dashboardThemeLinkedPlugins;
    delete legacyBackup.dashboardPreferences;
    await expect(freshKernel.importBackup(legacyBackup)).resolves.toBeUndefined();
  });

  it('parses and generates canonical dashboard theme & catalog routes', () => {
    expect(cmsRoutes.dashboardTheme()).toBe('/admin/dashboard-theme');
    expect(cmsRoutes.dashboardTheme('widgets')).toBe('/admin/dashboard-theme/widgets');
    expect(cmsRoutes.dashboardThemes()).toBe('/admin/themes/dashboard');
    expect(cmsRoutes.dashboardThemeSettings('dashboard-editorial-studio', 'appearance')).toBe(
      '/admin/themes/dashboard/dashboard-editorial-studio/appearance'
    );
    expect(cmsRoutes.catalog('dashboard-themes')).toBe('/admin/catalog/dashboard-themes');
    expect(cmsRoutes.catalog('dashboard-plugins')).toBe('/admin/catalog/dashboard-plugins');
    expect(cmsRoutes.catalogDashboardTheme('dashboard-control-center', 'plugins')).toBe(
      '/admin/catalog/dashboard-themes/dashboard-control-center/plugins'
    );

    expect(parseAdminRoute('/admin/dashboard-theme')).toEqual({
      kind: 'dashboard-theme',
      sectionId: undefined,
    });
    expect(parseAdminRoute('/admin/dashboard-theme/widgets')).toEqual({
      kind: 'dashboard-theme',
      sectionId: 'widgets',
    });
    expect(parseAdminRoute('/admin/themes/dashboard')).toEqual({ kind: 'dashboard-themes' });
    expect(parseAdminRoute('/admin/themes/dashboard/dashboard-editorial-studio/appearance')).toEqual({
      kind: 'dashboard-theme-settings',
      themeId: 'dashboard-editorial-studio',
      sectionId: 'appearance',
    });
    expect(parseAdminRoute('/admin/catalog/dashboard-themes')).toEqual({
      kind: 'catalog',
      tab: 'dashboard-themes',
    });
    expect(parseAdminRoute('/admin/catalog/dashboard-plugins')).toEqual({
      kind: 'catalog',
      tab: 'dashboard-plugins',
    });
    expect(parseAdminRoute('/admin/catalog/dashboard-themes/dashboard-control-center/plugins')).toEqual({
      kind: 'catalog-dashboard-theme',
      themeId: 'dashboard-control-center',
      sectionId: 'plugins',
    });
    expect(cmsRoutes.dashboardTheme('plugin:valdevra-dash-content-insights')).toBe(
      '/admin/dashboard-theme/plugin%3Avaldevra-dash-content-insights'
    );
    expect(parseAdminRoute('/admin/dashboard-theme/plugin%3Avaldevra-dash-content-insights')).toEqual({
      kind: 'dashboard-theme',
      sectionId: 'plugin:valdevra-dash-content-insights',
    });
  });

  it('installs explicitly approved companion dashboard plugins and exposes synced plugin settings inside dashboard themes', async () => {
    const kernel = await createTestKernel();

    // Activate one plugin separately first to confirm it is linked (not duplicated)
    expect(await kernel.activatePlugin('valdevra-dash-quick-dock')).toBe(true);

    // Batch-install explicitly approved plugins for dashboard-editorial-studio
    const result = await kernel.installRecommendedPluginsForDashboardTheme(
      'dashboard-editorial-studio',
      ['valdevra-dash-editorial-calendar', 'valdevra-dash-quick-dock']
    );
    expect(result.activated).toEqual(['valdevra-dash-editorial-calendar']);
    expect(result.alreadyActiveLinked).toEqual(['valdevra-dash-quick-dock']);
    expect(result.failed).toEqual([]);

    const linked = kernel.getDashboardThemeLinkedPlugins('dashboard-editorial-studio');
    expect(linked).toContain('valdevra-dash-editorial-calendar');
    expect(linked).toContain('valdevra-dash-quick-dock');
    // Unrequested recommended plugin stays inactive
    expect(kernel.getSnapshot().enabledPlugins).not.toContain('valdevra-dash-layout-studio');

    // Synced settings schema is immediately available inside Dashboard Theme settings
    const settingsCfg = kernel.getPluginSettingsConfig('valdevra-dash-editorial-calendar');
    expect(settingsCfg).toBeTruthy();
    await kernel.updatePluginSettings(settingsCfg!.id, {
      maxItems: 10,
      showDrafts: true,
      showScheduled: false,
      showPublished: true,
    });
    expect(kernel.getPluginSettingsValues('valdevra-dash-editorial-calendar')).toEqual({
      maxItems: 10,
      showDrafts: true,
      showScheduled: false,
      showPublished: true,
    });
  });
});
