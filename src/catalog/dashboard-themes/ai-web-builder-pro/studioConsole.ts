export interface StudioConsoleProjectSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  isRootProject?: boolean;
  entriesCount: number;
  enabledPluginsCount: number;
  activeThemeId?: string | null;
  publicUrl: string;
}

export interface StudioConsoleState {
  activeProject: StudioConsoleProjectSummary | null;
  projects: StudioConsoleProjectSummary[];
  enabledPlugins: string[];
  catalogPluginsCount: number;
  catalogThemesCount: number;
  activeDashboardThemeId: string;
  diagnosticsCount: number;
  routeCollisionsCount: number;
  adminRoutePaths: string[];
}

export interface StudioConsoleResult {
  command: string;
  lines: string[];
  tone: 'default' | 'info' | 'warn' | 'error' | 'clear';
}

export interface LiveProjectConfigFile {
  filename: string;
  language: string;
  code: string;
}

export const STUDIO_CONSOLE_COMMANDS: readonly string[] = Object.freeze([
  'help',
  'status',
  'projects',
  'plugins',
  'themes',
  'routes',
  'diagnostics',
  'clear',
]);

export function runStudioConsoleCommand(
  rawInput: string,
  state: StudioConsoleState
): StudioConsoleResult {
  const trimmed = rawInput.trim();
  const cmd = trimmed.split(/\s+/)[0]?.toLowerCase() ?? '';

  if (!cmd || cmd === 'help') {
    return {
      command: trimmed || 'help',
      tone: 'info',
      lines: [
        'Local Studio Inspection Console (read-only · no remote shell execution)',
        'Commands:',
        '  status       Show active project, theme, and health counters',
        '  projects     List isolated Studio projects and entry counts',
        '  plugins      List active global plugins and catalog total',
        '  themes       Show active dashboard theme and project frontend theme',
        '  routes       Show active project and Studio route summary',
        '  diagnostics  Inspect recorded diagnostics and route collisions',
        '  clear        Clear console output',
      ],
    };
  }

  if (cmd === 'clear') {
    return { command: 'clear', tone: 'clear', lines: [] };
  }

  if (cmd === 'status') {
    return {
      command: trimmed,
      tone: 'default',
      lines: [
        `studio.projects:        ${state.projects.length}`,
        `studio.dashboardTheme:  ${state.activeDashboardThemeId}`,
        `studio.enabledPlugins:  ${state.enabledPlugins.length} / ${state.catalogPluginsCount}`,
        `studio.diagnostics:     ${state.diagnosticsCount}`,
        `studio.routeCollisions: ${state.routeCollisionsCount}`,
        state.activeProject
          ? `project.active:         ${state.activeProject.name} (${state.activeProject.id}) · ${state.activeProject.entriesCount} entries · ${state.activeProject.enabledPluginsCount} plugins`
          : 'project.active:         none (select a project above)',
      ],
    };
  }

  if (cmd === 'projects') {
    if (state.projects.length === 0) {
      return { command: trimmed, tone: 'warn', lines: ['No projects registered in Studio.'] };
    }
    return {
      command: trimmed,
      tone: 'default',
      lines: state.projects.map(
        (p) =>
          `${p.isRootProject ? '[ROOT] ' : '       '}${p.id.padEnd(20)} ${p.status.padEnd(8)} ${p.entriesCount} entries · ${p.publicUrl}`
      ),
    };
  }

  if (cmd === 'plugins') {
    const shown = state.enabledPlugins.slice(0, 24);
    const extra = state.enabledPlugins.length - shown.length;
    return {
      command: trimmed,
      tone: 'default',
      lines: [
        `Active global plugins (${state.enabledPlugins.length} / ${state.catalogPluginsCount} catalog):`,
        ...shown.map((id) => `  • ${id}`),
        ...(extra > 0 ? [`  ...and ${extra} more`] : []),
      ],
    };
  }

  if (cmd === 'themes') {
    return {
      command: trimmed,
      tone: 'default',
      lines: [
        `dashboard.theme: ${state.activeDashboardThemeId}`,
        `catalog.themes:  ${state.catalogThemesCount} frontend themes`,
        `project.theme:   ${state.activeProject?.activeThemeId ?? 'none selected'}`,
      ],
    };
  }

  if (cmd === 'routes') {
    const sample = state.adminRoutePaths.slice(0, 12);
    return {
      command: trimmed,
      tone: 'default',
      lines: [
        `Registered admin routes (${state.adminRoutePaths.length} total):`,
        ...(sample.length > 0 ? sample.map((r) => `  ${r}`) : ['  (no plugin-registered admin routes)']),
        ...(state.activeProject ? [`  preview: ${state.activeProject.publicUrl}`] : []),
      ],
    };
  }

  if (cmd === 'diagnostics') {
    return {
      command: trimmed,
      tone: state.diagnosticsCount > 0 || state.routeCollisionsCount > 0 ? 'warn' : 'info',
      lines: [
        `diagnostics.recorded: ${state.diagnosticsCount}`,
        `route.collisions:     ${state.routeCollisionsCount}`,
        'note: Run full checks in System Health or Project Monitoring.',
      ],
    };
  }

  return {
    command: trimmed,
    tone: 'error',
    lines: [
      `Unknown command "${cmd}". Type "help" for available read-only Studio commands.`,
    ],
  };
}

export function buildProjectConfigFiles(
  project: StudioConsoleProjectSummary | null,
  enabledPluginIds: string[],
  mediaCount: number,
  menusCount: number
): LiveProjectConfigFile[] {
  if (!project) return [];

  const projectJson = {
    id: project.id,
    name: project.name,
    slug: project.slug,
    status: project.status,
    isRootProject: Boolean(project.isRootProject),
    publicUrl: project.publicUrl,
    databaseProviders: ['postgresql', 'firestore'],
    counts: {
      entries: project.entriesCount,
      media: mediaCount,
      menus: menusCount,
      enabledPlugins: project.enabledPluginsCount,
    },
  };

  const routesJson = {
    projectId: project.id,
    adminBase: `/admin/projects/${project.id}`,
    content: `/admin/projects/${project.id}/content`,
    media: `/admin/projects/${project.id}/media`,
    themes: `/admin/projects/${project.id}/themes`,
    plugins: `/admin/projects/${project.id}/plugins`,
    apis: `/admin/projects/${project.id}/apis`,
    deployments: `/admin/projects/${project.id}/deployments`,
    monitoring: `/admin/projects/${project.id}/monitoring`,
    publicUrl: project.publicUrl,
  };

  const themeConfigTs = `// Scoped project configuration for ${project.name}
export const projectWorkspaceConfig = {
  projectId: ${JSON.stringify(project.id)},
  dashboardTheme: 'ai-web-builder-pro',
  frontendTheme: ${JSON.stringify(project.activeThemeId ?? 'valdevra-core-theme')},
  isolation: 'project-scoped',
  enabledPlugins: ${JSON.stringify(enabledPluginIds.slice(0, 12), null, 2)},
} as const;`;

  return [
    {
      filename: 'project.json',
      language: 'json',
      code: JSON.stringify(projectJson, null, 2),
    },
    {
      filename: 'theme.config.ts',
      language: 'ts',
      code: themeConfigTs,
    },
    {
      filename: 'routes.json',
      language: 'json',
      code: JSON.stringify(routesJson, null, 2),
    },
  ];
}
