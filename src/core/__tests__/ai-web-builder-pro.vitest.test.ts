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
  AWBP_HISTORY_STORAGE_PREFIX,
  AWBP_MAX_CONVERSATIONS,
  AWBP_MAX_MESSAGES_PER_CONVERSATION,
  DEVELOPER_WORKSPACE_TOOLS,
  STUDIO_CONSOLE_COMMANDS,
  aiWebBuilderProDashboardTheme,
  buildProjectConfigFiles,
  buildScopedThemeStyleVars,
  clearBuilderConversations,
  formatConversationMarkdown,
  generateBuilderBlueprint,
  getConversationStorageKey,
  getDefaultAiBuilderProPrefs,
  isValidHexColor,
  loadBuilderConversations,
  mergeAiBuilderProPrefs,
  redactBuilderText,
  runStudioConsoleCommand,
  saveBuilderConversations,
  toKebabSlug,
  toPascalName,
  type StoredBuilderConversation,
} from '@/src/catalog/dashboard-themes/ai-web-builder-pro';
import { PLUGIN_CATALOG_DATABASE } from '@/src/catalog/pluginsCatalog';
import {
  activateDashboardThemeWithDependencies,
  resolveDashboardThemeDependencies,
} from '../themeActivation';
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
    for (const tpl of AI_BUILDER_TEMPLATES) {
      expect(AI_BUILDER_STACKS).toContain(tpl.stack);
    }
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

  it('persists AI Builder conversations strictly per project with secret redaction and caps', () => {
    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };

    expect(getConversationStorageKey(null)).toBe(`${AWBP_HISTORY_STORAGE_PREFIX}studio-global`);
    expect(getConversationStorageKey('../escape')).toBe(`${AWBP_HISTORY_STORAGE_PREFIX}studio-global`);
    expect(getConversationStorageKey('new')).toBe(`${AWBP_HISTORY_STORAGE_PREFIX}studio-global`);
    expect(getConversationStorageKey('proj-alpha')).toBe(`${AWBP_HISTORY_STORAGE_PREFIX}proj-alpha`);

    expect(redactBuilderText('Use key sk-1234567890abcdef1234 and api_key="mysecretvalue99"'))
      .toBe('Use key [REDACTED] and api_key="[REDACTED]"');

    const alphaConv: StoredBuilderConversation = {
      id: 'c1',
      title: 'Alpha sk-1234567890abcdef1234 plan',
      updatedAt: '12:00 PM',
      mode: 'build',
      stack: 'Valdevra.js + React',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'Connect Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.xyz',
          timestamp: '12:00 PM',
          mode: 'code',
        },
      ],
    };
    saveBuilderConversations('proj-alpha', [alphaConv], memoryStorage);

    const loadedAlpha = loadBuilderConversations('proj-alpha', memoryStorage);
    expect(loadedAlpha).toHaveLength(1);
    expect(loadedAlpha[0].title).not.toContain('sk-1234567890');
    expect(loadedAlpha[0].messages[0].content).toBe('Connect [REDACTED]');
    // Strict project isolation
    expect(loadBuilderConversations('proj-beta', memoryStorage)).toEqual([]);

    // Malformed entries and JSON fail safely
    store.set(getConversationStorageKey('proj-corrupt'), '{not-json');
    expect(loadBuilderConversations('proj-corrupt', memoryStorage)).toEqual([]);

    store.set(
      getConversationStorageKey('proj-mixed'),
      JSON.stringify([{ id: 'bad' }, { ...alphaConv, id: 'valid-one' }])
    );
    expect(loadBuilderConversations('proj-mixed', memoryStorage).map((c) => c.id)).toEqual(['valid-one']);

    // Enforce conversation & message caps
    const manyMessages = Array.from({ length: AWBP_MAX_MESSAGES_PER_CONVERSATION + 10 }, (_, idx) => ({
      id: `msg-${idx}`,
      role: 'user' as const,
      content: `Prompt ${idx}`,
      timestamp: '12:01 PM',
    }));
    const manyConvs = Array.from({ length: AWBP_MAX_CONVERSATIONS + 5 }, (_, idx) => ({
      id: `conv-${idx}`,
      title: `Conv ${idx}`,
      updatedAt: '12:01 PM',
      mode: 'plan' as const,
      stack: 'Valdevra.js + React',
      messages: manyMessages,
    }));
    saveBuilderConversations('proj-cap', manyConvs, memoryStorage);
    const loadedCap = loadBuilderConversations('proj-cap', memoryStorage);
    expect(loadedCap).toHaveLength(AWBP_MAX_CONVERSATIONS);
    expect(loadedCap[0].messages).toHaveLength(AWBP_MAX_MESSAGES_PER_CONVERSATION);

    // Clear only targets selected project
    clearBuilderConversations('proj-alpha', memoryStorage);
    expect(loadBuilderConversations('proj-alpha', memoryStorage)).toEqual([]);
    expect(loadBuilderConversations('proj-cap', memoryStorage)).toHaveLength(AWBP_MAX_CONVERSATIONS);
  });

  it('generates tailored multi-file blueprints across stacks and modes with redaction and Markdown export', () => {
    expect(toKebabSlug('Build SEO Checklist Plugin!')).toBe('seo-checklist-plugin');
    expect(toPascalName('Build SEO Checklist Plugin!')).toBe('SeoChecklistPlugin');

    const pluginPlan = generateBuilderBlueprint({
      prompt: 'SEO checklist plugin using sk-1234567890abcdef1234',
      mode: 'build',
      stack: 'Valdevra Plugin SDK',
      projectId: 'project-default',
      projectName: 'Default Project',
      activeThemeId: 'valdevra-cine-review',
      entriesCount: 12,
      enabledPluginsCount: 8,
    });
    expect(pluginPlan.files.length).toBe(3);
    expect(pluginPlan.files.map((f) => f.filename.split('/').pop())).toEqual([
      'manifest.ts',
      'settings.ts',
      'index.tsx',
    ]);
    expect(pluginPlan.files[0].code).toContain("permissions: ['settings:read', 'settings:write', 'hooks:read', 'services:register']");
    expect(pluginPlan.files[0].code).not.toContain('sk-1234567890');
    expect(pluginPlan.checklist.length).toBeGreaterThanOrEqual(3);
    expect(pluginPlan.previewCard.route).toBe('/admin/projects/project-default/api/builder');

    const cmsPlan = generateBuilderBlueprint({
      prompt: 'Editorial publishing hub',
      mode: 'plan',
      stack: 'ValdevraCMS Blueprint',
      projectId: 'project-default',
      projectName: 'Default Project',
      activeThemeId: 'valdevra-editorial',
    });
    expect(cmsPlan.files).toHaveLength(2);
    const parsedBlueprint = JSON.parse(cmsPlan.files[0].code) as { databaseProviders: string[] };
    expect(parsedBlueprint.databaseProviders).toEqual(['postgresql', 'firestore']);

    const apiPlan = generateBuilderBlueprint({
      prompt: 'Webhook relay endpoint',
      mode: 'code',
      stack: 'Express + TypeScript API',
      projectId: 'project-alpha',
      projectName: 'Alpha',
    });
    expect(apiPlan.files).toHaveLength(2);
    expect(apiPlan.previewCard.route).toBe('/admin/projects/project-alpha/apis');

    const debugPlan = generateBuilderBlueprint({
      prompt: 'Audit collisions',
      mode: 'debug',
      stack: 'Valdevra.js + React',
      projectId: 'project-default',
      projectName: 'Default Project',
      diagnosticsCount: 2,
      collisionsCount: 1,
    });
    expect(debugPlan.files[0].code).toContain('"diagnosticsRecorded": 2');
    expect(debugPlan.files[0].code).toContain('"routeCollisions": 1');
    expect(debugPlan.previewCard.route).toBe('/admin/projects/project-default/monitoring');

    const conv: StoredBuilderConversation = {
      id: 'exp-1',
      title: 'SEO Plugin Plan',
      updatedAt: '04:30 PM',
      mode: 'build',
      stack: 'Valdevra Plugin SDK',
      messages: [
        { id: 'u1', role: 'user', content: 'Build SEO plugin', timestamp: '04:30 PM' },
        { id: 'a1', role: 'assistant', timestamp: '04:30 PM', ...pluginPlan },
      ],
    };
    const md = formatConversationMarkdown(conv, 'Default Project');
    expect(md).toContain('# SEO Plugin Plan');
    expect(md).toContain('manifest.ts');
    expect(md).toContain('### Checklist');
    expect(md).not.toContain('sk-1234567890');
  });

  it('runs read-only Studio console commands and builds live project config snapshots', () => {
    const project = {
      id: 'project-default',
      name: 'Default Project',
      slug: 'default',
      status: 'active',
      isRootProject: true,
      entriesCount: 10,
      enabledPluginsCount: 8,
      activeThemeId: 'valdevra-cine-review',
      publicUrl: 'https://domain.com',
    };
    const state = {
      activeProject: project,
      projects: [project],
      enabledPlugins: ['valdevra-core-pro', 'valdevra-return-to-project'],
      catalogPluginsCount: 57,
      catalogThemesCount: 13,
      activeDashboardThemeId: 'ai-web-builder-pro',
      diagnosticsCount: 2,
      routeCollisionsCount: 0,
      adminRoutePaths: ['/admin/projects/project-default'],
    };

    expect(STUDIO_CONSOLE_COMMANDS).toContain('status');
    expect(runStudioConsoleCommand('help', state).tone).toBe('info');
    expect(runStudioConsoleCommand('status', state).lines.join('\n')).toContain('ai-web-builder-pro');
    expect(runStudioConsoleCommand('projects', state).lines[0]).toContain('[ROOT]');
    expect(runStudioConsoleCommand('plugins', state).lines.join('\n')).toContain('valdevra-return-to-project');
    expect(runStudioConsoleCommand('themes', state).lines.join('\n')).toContain('valdevra-cine-review');
    expect(runStudioConsoleCommand('routes', state).lines.join('\n')).toContain('/admin/projects/project-default');
    expect(runStudioConsoleCommand('diagnostics', state).tone).toBe('warn');
    expect(runStudioConsoleCommand('clear', state).tone).toBe('clear');
    expect(runStudioConsoleCommand('rm -rf /', state).tone).toBe('error');

    expect(buildProjectConfigFiles(null, [], 0, 0)).toEqual([]);
    const files = buildProjectConfigFiles(project, ['valdevra-core-pro'], 4, 2);
    expect(files.map((f) => f.filename)).toEqual(['project.json', 'theme.config.ts', 'routes.json']);
    const parsed = JSON.parse(files[0].code) as { databaseProviders: string[]; counts: { entries: number } };
    expect(parsed.databaseProviders).toEqual(['postgresql', 'firestore']);
    expect(parsed.counts.entries).toBe(10);
    expect(files[1].code).toContain('valdevra-cine-review');
    expect(files[2].code).toContain('/admin/projects/project-default/apis');
  });

  it('auto-activates and links all 5 required Master Engines with zero failures when activated through themeActivation', async () => {
    const kernel = await createTestKernel(false);
    for (const entry of PLUGIN_CATALOG_DATABASE) {
      kernel.registerCatalogPlugin(entry);
    }

    const deps = resolveDashboardThemeDependencies(kernel, AI_WEB_BUILDER_PRO_THEME_ID);
    const expectedEngines = [
      'valdevra-ai-agent-development-platform',
      'valdevra-web-ai',
      'valdevra-ai-software-engineering',
      'valdevra-packages-registry',
      'valdevra-ai-software-engineering-builder',
    ];
    for (const id of expectedEngines) {
      expect(deps.orderedRequiredIds).toContain(id);
      expect(deps.masterPluginIds).toContain(id);
    }
    // Foundational AI agent platform activates first so downstream engines can consume ai-platform:core
    expect(deps.orderedRequiredIds[0]).toBe('valdevra-ai-agent-development-platform');
    // Strictly project-scoped multi-database plugin must never be required globally in Studio root
    expect(deps.orderedRequiredIds).not.toContain('valdevra-multi-database');

    const res = await activateDashboardThemeWithDependencies(kernel, AI_WEB_BUILDER_PRO_THEME_ID);
    expect(res.switched).toBe(true);
    expect(res.failed).toEqual([]);
    expect(kernel.getActiveDashboardTheme().manifest.id).toBe(AI_WEB_BUILDER_PRO_THEME_ID);

    const enabled = kernel.getSnapshot().enabledPlugins;
    const linked = kernel.getDashboardThemeLinkedPlugins(AI_WEB_BUILDER_PRO_THEME_ID);
    for (const id of expectedEngines) {
      expect(enabled, `enabled should include ${id}`).toContain(id);
      expect(linked, `linked should include ${id}`).toContain(id);
    }

    // All Master Engine DI services must be live and discoverable through kernel services registry
    expect(kernel.getRegisteredService('ai-platform:core')).toBeDefined();
    expect(kernel.getRegisteredService('web-ai:core')).toBeDefined();
    expect(kernel.getRegisteredService('web-ai:engine')).toBeDefined();
    expect(kernel.getRegisteredService('web-ai:compute')).toBeDefined();
    expect(kernel.getRegisteredService('ai-engineering:core')).toBeDefined();
    expect(kernel.getRegisteredService('packages-registry:core')).toBeDefined();
    expect(kernel.getRegisteredService('ai-eng-builder:core')).toBeDefined();
  });
});
