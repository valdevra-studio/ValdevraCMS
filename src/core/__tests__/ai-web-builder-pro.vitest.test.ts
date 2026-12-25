import { describe, expect, it } from 'vitest';
import {
  DashboardThemeConfigSchema,
  DashboardThemeManifestSchema,
  ResponsiveContractSchema,
} from '@cmsvaldevra/sdk';
import {
  DASHBOARD_THEME_CATALOG_DATABASE,
  DEFAULT_DASHBOARD_THEME_ID,
} from '@/src/catalog/dashboardThemesCatalog';
import {
  AI_BUILDER_MODES,
  AI_BUILDER_STACKS,
  AI_BUILDER_TEMPLATES,
  AI_WEB_BUILDER_PRO_THEME_ID,
  DEVELOPER_WORKSPACE_TOOLS,
  aiWebBuilderProDashboardTheme,
  buildScopedThemeStyleVars,
  getDefaultAiBuilderProPrefs,
  isValidHexColor,
  mergeAiBuilderProPrefs,
} from '@/src/catalog/dashboard-themes/ai-web-builder-pro';
import { ValdevraKernel } from '../kernel';
import { cmsRoutes, parseAdminRoute } from '../routes';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';

async function createTestKernel(safeMode = false) {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
  });
  await kernel.boot({ safeMode });
  for (const entry of DASHBOARD_THEME_CATALOG_DATABASE) {
    kernel.registerCatalogDashboardTheme(entry);
  }
  return kernel;
}

describe('AI Web Builder Pro Dashboard Theme', () => {
  it('validates manifest, responsive contract, and config defaults against @cmsvaldevra/sdk', () => {
    expect(aiWebBuilderProDashboardTheme.manifest.id).toBe('ai-web-builder-pro');
    expect(aiWebBuilderProDashboardTheme.manifest.id).toBe(AI_WEB_BUILDER_PRO_THEME_ID);
    expect(aiWebBuilderProDashboardTheme.manifest.appearance).toBe('dark');
    expect(aiWebBuilderProDashboardTheme.manifest.responsive.mobileNavigation).toBe('drawer');

    expect(DashboardThemeManifestSchema.safeParse(aiWebBuilderProDashboardTheme.manifest).success).toBe(true);
    expect(ResponsiveContractSchema.safeParse(aiWebBuilderProDashboardTheme.manifest.responsive).success).toBe(true);
    expect(DashboardThemeConfigSchema.safeParse(aiWebBuilderProDashboardTheme.configDefaults).success).toBe(true);

    // Ensure zero secrets or API keys exist in config defaults
    const defaultKeys = Object.keys(aiWebBuilderProDashboardTheme.configDefaults).join(' ').toLowerCase();
    expect(defaultKeys).not.toMatch(/key|secret|token|password/);
  });

  it('registers in catalog and supports install, switch, rollback, removal, and Safe Mode fallback', async () => {
    const kernel = await createTestKernel(false);
    expect(kernel.getDashboardThemeById(AI_WEB_BUILDER_PRO_THEME_ID)).toBeDefined();

    const pluginsBefore = [...kernel.getSnapshot().enabledPlugins];
    expect(await kernel.addDashboardThemeToAccount(AI_WEB_BUILDER_PRO_THEME_ID)).toBe(true);
    expect(await kernel.switchDashboardTheme(AI_WEB_BUILDER_PRO_THEME_ID)).toBe(true);
    expect(kernel.getActiveDashboardTheme().manifest.id).toBe(AI_WEB_BUILDER_PRO_THEME_ID);
    expect(kernel.getSnapshot().previousDashboardThemeId).toBe(DEFAULT_DASHBOARD_THEME_ID);
    // Switching theme must not silently auto-activate plugins
    expect(kernel.getSnapshot().enabledPlugins).toEqual(pluginsBefore);

    // Reject unsafe CSS override values
    await expect(
      kernel.updateDashboardThemeConfig(AI_WEB_BUILDER_PRO_THEME_ID, {
        accentColor: 'javascript:alert(1)',
      })
    ).rejects.toThrow(/Unsafe CSS color value/i);

    // Valid customization persists and resets
    await kernel.updateDashboardThemeConfig(AI_WEB_BUILDER_PRO_THEME_ID, {
      accentColor: '#22d3ee',
      densityOverride: 'compact',
    });
    expect(kernel.getDashboardThemeConfig(AI_WEB_BUILDER_PRO_THEME_ID).accentColor).toBe('#22d3ee');
    await kernel.resetDashboardThemeConfig(AI_WEB_BUILDER_PRO_THEME_ID);
    expect(kernel.getDashboardThemeConfig(AI_WEB_BUILDER_PRO_THEME_ID).accentColor).toBe('#06b6d4');

    // Rollback & remove
    expect(await kernel.rollbackDashboardTheme()).toBe(true);
    expect(kernel.getActiveDashboardTheme().manifest.id).toBe(DEFAULT_DASHBOARD_THEME_ID);
    expect(await kernel.removeDashboardThemeFromAccount(AI_WEB_BUILDER_PRO_THEME_ID)).toBe(true);

    // Safe Mode forces Classic CMS fallback
    const safeKernel = await createTestKernel(true);
    expect(safeKernel.getActiveDashboardTheme().manifest.id).toBe(DEFAULT_DASHBOARD_THEME_ID);
  });

  it('exposes valid workspace preferences, hex validation, and scoped CSS vars', () => {
    expect(isValidHexColor('#06b6d4')).toBe(true);
    expect(isValidHexColor('#8B5CF6')).toBe(true);
    expect(isValidHexColor('red')).toBe(false);
    expect(isValidHexColor('url(x)')).toBe(false);

    const defaults = getDefaultAiBuilderProPrefs();
    const merged = mergeAiBuilderProPrefs({
      secondaryAccent: 'invalid',
      surfaceTone: 'deep-indigo',
      sidebarWidth: 'wide',
      compactNav: true,
      cardDensity: 'compact',
      typographyPreset: 'technical-mono',
      sidebarCollapsed: true,
    });
    expect(merged.secondaryAccent).toBe(defaults.secondaryAccent);
    expect(merged.surfaceTone).toBe('deep-indigo');
    expect(merged.sidebarWidth).toBe('wide');
    expect(merged.compactNav).toBe(true);
    expect(merged.sidebarCollapsed).toBe(true);

    const vars = buildScopedThemeStyleVars(merged, true) as Record<string, string>;
    expect(vars['--awbp-accent-2']).toBe('#8b5cf6');
    expect(vars['--awbp-sidebar-w']).toBe('68px');
    expect(vars['--dash-bg']).toBe('#090a19');
  });

  it('includes all 11 Developer Workspace tools with proper project scoping', () => {
    expect(DEVELOPER_WORKSPACE_TOOLS.length).toBe(11);
    const ids = DEVELOPER_WORKSPACE_TOOLS.map((t) => t.id);
    expect(ids).toEqual([
      'projects',
      'agent-builder',
      'workflow-builder',
      'valdevra-sdk',
      'code-editor',
      'file-explorer',
      'live-preview',
      'terminal',
      'api-manager',
      'git-control',
      'settings-ai',
    ]);

    const projectRequired = DEVELOPER_WORKSPACE_TOOLS.filter((t) => t.requiresProject).map((t) => t.id);
    expect(projectRequired).toEqual(
      expect.arrayContaining(['code-editor', 'file-explorer', 'live-preview', 'api-manager', 'git-control'])
    );

    const codeTool = DEVELOPER_WORKSPACE_TOOLS.find((t) => t.id === 'code-editor')!;
    expect(codeTool.getRoute('proj-alpha')).toBe('/admin/projects/proj-alpha/content');
    expect(AI_BUILDER_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    expect(AI_BUILDER_MODES.length).toBe(4);
    expect(AI_BUILDER_STACKS.length).toBeGreaterThanOrEqual(4);
  });

  it('parses and generates canonical workspace, ai-builder, and agent-studio routes', () => {
    expect(cmsRoutes.workspace()).toBe('/admin/workspace');
    expect(cmsRoutes.aiBuilder()).toBe('/admin/ai-builder');
    expect(cmsRoutes.agentStudio()).toBe('/admin/agent-studio');

    expect(parseAdminRoute('/admin/workspace')).toEqual({ kind: 'workspace' });
    expect(parseAdminRoute('/admin/ai-builder')).toEqual({ kind: 'ai-builder' });
    expect(parseAdminRoute('/admin/agent-studio')).toEqual({ kind: 'agent-studio' });
  });
});
