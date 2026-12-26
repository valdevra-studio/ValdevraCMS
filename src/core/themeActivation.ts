import { getMasterPluginsContainingPlugin } from '@/src/catalog/masterPluginsCatalog';
import {
  resolveThemeDependencyStatus,
} from '@/src/catalog/themeRecipes';
import type { ValdevraKernel } from './kernel';

export interface ActivateThemeOptions {
  /** Optional target sub-project ID when activating a theme inside an isolated project workspace. */
  projectId?: string;
  /** Also auto-activate optional companion plugins declared in the theme recipe. Defaults to false. */
  includeOptional?: boolean;
}

export interface ActivateThemeWithDependenciesResult {
  switched: boolean;
  autoActivated: string[];
  autoActivatedMasters: string[];
  alreadyActiveLinked: string[];
  failed: string[];
}

function buildEmptyResult(switched: boolean): ActivateThemeWithDependenciesResult {
  return {
    switched,
    autoActivated: [],
    autoActivatedMasters: [],
    alreadyActiveLinked: [],
    failed: [],
  };
}

/**
 * Switches to the requested theme (globally or inside a sub-project) and
 * automatically installs, activates, and links every missing required dependency
 * plugin — including one or more required Master Plugins (standalone master
 * orchestrators and/or expanded MASTER_PLUGIN_CATALOG suites).
 *
 * Raw `kernel.switchTheme()` remains pure for low-level and programmatic callers.
 */
export async function activateThemeWithDependencies(
  kernel: ValdevraKernel,
  themeId: string,
  options?: ActivateThemeOptions
): Promise<ActivateThemeWithDependenciesResult> {
  const projectId = options?.projectId;
  const includeOptional = Boolean(options?.includeOptional);
  const rootProjectId = kernel.getSnapshot().rootProjectId;

  if (projectId) {
    const switched = await kernel.updateProjectTheme(projectId, themeId);
    if (!switched) return buildEmptyResult(false);

    if (!kernel.can('settings:write')) return buildEmptyResult(true);

    const freshSnapshot = kernel.getSnapshot();
    const projectBucket = freshSnapshot.projectData?.[projectId];
    const projectEnabled = projectBucket?.enabledPlugins ?? [];
    const projectLinked = projectBucket?.themeLinkedPlugins?.[themeId] ?? [];
    const deps = resolveThemeDependencyStatus(themeId, projectEnabled, projectLinked);

    const orderedTargets: string[] = [];
    const seen = new Set<string>();
    for (const id of deps.expandedMasterPluginIds) {
      if (!seen.has(id)) {
        seen.add(id);
        orderedTargets.push(id);
      }
    }
    for (const id of deps.missingRequiredIds) {
      if (!seen.has(id)) {
        seen.add(id);
        orderedTargets.push(id);
      }
    }
    if (includeOptional) {
      for (const id of deps.optionalIds) {
        if (!seen.has(id)) {
          seen.add(id);
          orderedTargets.push(id);
        }
      }
    }

    const enabledSet = new Set(projectEnabled);
    const linkedSet = new Set(projectLinked);
    const masterSet = new Set(deps.expandedMasterPluginIds);
    const autoActivated: string[] = [];
    const autoActivatedMasters: string[] = [];
    const alreadyActiveLinked: string[] = [];
    const failed: string[] = [];

    for (const pluginId of orderedTargets) {
      if (enabledSet.has(pluginId) && linkedSet.has(pluginId)) {
        alreadyActiveLinked.push(pluginId);
        continue;
      }
      const wasEnabled = enabledSet.has(pluginId);
      const ok = await kernel.activatePluginFromThemeInProject(projectId, themeId, pluginId);
      if (ok) {
        if (wasEnabled) {
          alreadyActiveLinked.push(pluginId);
        } else {
          autoActivated.push(pluginId);
          if (masterSet.has(pluginId)) {
            autoActivatedMasters.push(pluginId);
          }
        }
      } else {
        failed.push(pluginId);
      }
    }

    if (autoActivated.length > 0 || failed.length > 0) {
      kernel.notify({
        title:
          autoActivatedMasters.length > 0
            ? `Theme & ${autoActivatedMasters.length} master plugin${autoActivatedMasters.length === 1 ? '' : 's'} activated`
            : 'Theme dependencies activated',
        description: `${autoActivated.length} plugin${autoActivated.length === 1 ? '' : 's'} enabled in project${failed.length > 0 ? `, ${failed.length} skipped` : ''}.`,
        variant: failed.length > 0 ? 'warning' : 'success',
      });
    }

    return {
      switched: true,
      autoActivated,
      autoActivatedMasters,
      alreadyActiveLinked,
      failed,
    };
  }

  void rootProjectId;

  const switched = await kernel.switchTheme(themeId);
  if (!switched) return buildEmptyResult(false);

  const freshSnapshot = kernel.getSnapshot();
  const deps = resolveThemeDependencyStatus(
    themeId,
    freshSnapshot.enabledPlugins,
    freshSnapshot.themeLinkedPlugins?.[themeId] ?? []
  );

  const orderedTargets: string[] = [];
  const seen = new Set<string>();
  // Master plugins first so shared services register before dependent plugins.
  const masterSet = new Set(deps.expandedMasterPluginIds);
  for (const id of deps.expandedMasterPluginIds) {
    if (!deps.activeLinkedIds.includes(id) && !seen.has(id)) {
      seen.add(id);
      orderedTargets.push(id);
    }
  }
  for (const id of deps.missingRequiredIds) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedTargets.push(id);
    }
  }
  if (includeOptional) {
    const activeLinkedSet = new Set(
      (freshSnapshot.themeLinkedPlugins?.[themeId] ?? []).filter((id) =>
        freshSnapshot.enabledPlugins.includes(id)
      )
    );
    for (const id of deps.optionalIds) {
      if (!activeLinkedSet.has(id) && !seen.has(id)) {
        seen.add(id);
        orderedTargets.push(id);
      }
    }
  }

  if (orderedTargets.length === 0 || !kernel.can('settings:write')) {
    return buildEmptyResult(true);
  }

  const res = await kernel.installRecommendedPluginsForTheme(themeId, orderedTargets, {
    silent: true,
  });
  const autoActivatedMasters = res.activated.filter((id) => masterSet.has(id));

  if (res.activated.length > 0 || res.alreadyActiveLinked.length > 0 || res.failed.length > 0) {
    const companionActivated = res.activated.length - autoActivatedMasters.length;
    const summaryParts: string[] = [];
    if (autoActivatedMasters.length > 0) {
      summaryParts.push(`Masters: ${autoActivatedMasters.join(', ')}`);
    }
    if (companionActivated > 0) {
      summaryParts.push(`${companionActivated} activated`);
    }
    if (res.alreadyActiveLinked.length > 0) {
      summaryParts.push(`${res.alreadyActiveLinked.length} linked`);
    }
    if (res.failed.length > 0) {
      summaryParts.push(`${res.failed.length} skipped`);
    }

    kernel.notify({
      title:
        autoActivatedMasters.length > 0
          ? `${autoActivatedMasters.length} master plugin${autoActivatedMasters.length === 1 ? '' : 's'} & dependencies ready`
          : 'Theme dependencies ready',
      description: `${summaryParts.join(' · ')}.`,
      variant: res.failed.length > 0 ? 'warning' : 'success',
    });
  }

  return {
    switched: true,
    autoActivated: res.activated,
    autoActivatedMasters,
    alreadyActiveLinked: res.alreadyActiveLinked,
    failed: res.failed,
  };
}

export interface DashboardThemeDependencyResolution {
  requiredIds: string[];
  optionalIds: string[];
  masterPluginIds: string[];
  orderedRequiredIds: string[];
  activeLinkedIds: string[];
  missingRequiredIds: string[];
  missingOptionalIds: string[];
  expandedMasterSuiteIds: string[];
}

/**
 * Resolves a dashboard theme's declared dependencies, identifies Master Plugins
 * and any matching MASTER_PLUGIN_CATALOG suites, and returns an activation order
 * that activates Master/engine plugins FIRST so DI services are registered before
 * dependent plugins and theme screens connect to them.
 */
export function resolveDashboardThemeDependencies(
  kernel: ValdevraKernel,
  themeId: string,
  options?: { projectScope?: boolean; projectId?: string }
): DashboardThemeDependencyResolution {
  const theme =
    kernel.getDashboardThemeById(themeId) ??
    kernel.getDashboardThemeCatalog().find((e) => e.id === themeId)?.theme;
  if (!theme) {
    return {
      requiredIds: [],
      optionalIds: [],
      masterPluginIds: [],
      orderedRequiredIds: [],
      activeLinkedIds: [],
      missingRequiredIds: [],
      missingOptionalIds: [],
      expandedMasterSuiteIds: [],
    };
  }

  const snap = kernel.getSnapshot();
  const projectBucket = options?.projectId ? snap.projectData?.[options.projectId] : undefined;
  const enabledSet = new Set(projectBucket ? projectBucket.enabledPlugins : snap.enabledPlugins);
  const linkedSet = new Set(
    projectBucket
      ? (projectBucket.dashboardThemeLinkedPlugins?.[themeId] ?? [])
      : kernel.getDashboardThemeLinkedPlugins(themeId)
  );
  const inProjectScope = Boolean(options?.projectScope ?? options?.projectId ?? snap.activeProjectContextId);

  const isProjectOnly = (id: string) =>
    id === 'valdevra-multi-database' || id.startsWith('valdevra-db-');

  const pluginExists = (id: string) =>
    Boolean(kernel.getPluginById(id) ?? kernel.getCatalogPluginEntry(id)?.plugin);

  const requiredIds: string[] = [];
  const optionalIds: string[] = [];
  const masterPluginSet = new Set<string>();
  const expandedSuiteSet = new Set<string>();
  const requiredSet = new Set<string>();

  for (const dep of theme.manifest.dependencies) {
    if (!pluginExists(dep.pluginId)) continue;
    if (!inProjectScope && isProjectOnly(dep.pluginId)) continue;

    if (dep.required) {
      if (!requiredSet.has(dep.pluginId)) {
        requiredSet.add(dep.pluginId);
        requiredIds.push(dep.pluginId);
      }
      if (isMasterPluginOrEngine(dep.pluginId)) {
        masterPluginSet.add(dep.pluginId);
      }
      const suites = getMasterPluginsContainingPlugin(dep.pluginId);
      for (const suite of suites) {
        expandedSuiteSet.add(suite.id);
        for (const member of suite.members) {
          if (!member.defaultEnabled) continue;
          if (!pluginExists(member.pluginId)) continue;
          if (!inProjectScope && isProjectOnly(member.pluginId)) continue;
          if (!requiredSet.has(member.pluginId)) {
            requiredSet.add(member.pluginId);
            requiredIds.push(member.pluginId);
          }
          if (isMasterPluginOrEngine(member.pluginId)) {
            masterPluginSet.add(member.pluginId);
          }
        }
      }
    } else if (!optionalIds.includes(dep.pluginId)) {
      optionalIds.push(dep.pluginId);
    }
  }

  // Order: foundational AI agent platform first, then other Master Plugins, then remaining required plugins.
  const orderedRequiredIds = [...requiredIds].sort((a, b) => {
    const rank = (id: string) => {
      if (id === 'valdevra-ai-agent-development-platform') return 0;
      if (masterPluginSet.has(id)) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });

  const activeLinkedIds = orderedRequiredIds.filter(
    (id) => enabledSet.has(id) && linkedSet.has(id)
  );
  const missingRequiredIds = orderedRequiredIds.filter(
    (id) => !(enabledSet.has(id) && linkedSet.has(id))
  );
  const missingOptionalIds = optionalIds.filter(
    (id) => !requiredSet.has(id) && !(enabledSet.has(id) && linkedSet.has(id))
  );

  return {
    requiredIds,
    optionalIds: optionalIds.filter((id) => !requiredSet.has(id)),
    masterPluginIds: Array.from(masterPluginSet),
    orderedRequiredIds,
    activeLinkedIds,
    missingRequiredIds,
    missingOptionalIds,
    expandedMasterSuiteIds: Array.from(expandedSuiteSet),
  };
}

function isMasterPluginOrEngine(pluginId: string): boolean {
  if (
    pluginId === 'valdevra-ai-agent-development-platform' ||
    pluginId === 'valdevra-web-ai' ||
    pluginId === 'valdevra-ai-software-engineering' ||
    pluginId === 'valdevra-ai-software-engineering-builder' ||
    pluginId === 'valdevra-social-master' ||
    pluginId === 'valdevra-multi-database'
  ) {
    return true;
  }
  return pluginId.endsWith('-master');
}

/**
 * Installs (if needed) and activates a dashboard theme, then automatically installs,
 * activates, and links every required dependency plugin and Master Plugin engine
 * (ordered so Master services register before dependent modules).
 *
 * Raw `kernel.switchDashboardTheme()` stays pure for low-level callers and tests.
 */
export async function activateDashboardThemeWithDependencies(
  kernel: ValdevraKernel,
  themeId: string,
  options?: { projectId?: string; includeOptional?: boolean; extraPluginIds?: readonly string[] }
): Promise<ActivateThemeWithDependenciesResult> {
  const projectId = options?.projectId;
  if (!kernel.getUserDashboardThemeIds().includes(themeId)) {
    const added = await kernel.addDashboardThemeToAccount(themeId);
    if (!added && !kernel.getUserDashboardThemeIds().includes(themeId)) {
      return buildEmptyResult(false);
    }
  }

  const switched = projectId
    ? await kernel.switchDashboardThemeInProject(projectId, themeId)
    : await kernel.switchDashboardTheme(themeId);
  if (!switched) return buildEmptyResult(false);

  if (!kernel.can('settings:write')) return buildEmptyResult(true);

  const deps = resolveDashboardThemeDependencies(kernel, themeId, projectId ? { projectId } : undefined);
  const masterSet = new Set(deps.masterPluginIds);

  const orderedTargets: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (id: string) => {
    if (!seen.has(id)) {
      seen.add(id);
      orderedTargets.push(id);
    }
  };

  for (const id of deps.orderedRequiredIds) {
    pushUnique(id);
  }
  if (options?.includeOptional) {
    for (const id of deps.missingOptionalIds) {
      pushUnique(id);
    }
  }
  if (options?.extraPluginIds) {
    for (const id of options.extraPluginIds) {
      pushUnique(id);
    }
  }

  if (orderedTargets.length === 0) {
    return buildEmptyResult(true);
  }

  let res: { activated: string[]; alreadyActiveLinked: string[]; failed: string[] };
  if (projectId) {
    const snap = kernel.getSnapshot();
    const bucket = snap.projectData?.[projectId];
    const enabledSet = new Set(bucket?.enabledPlugins ?? []);
    const activated: string[] = [];
    const alreadyActiveLinked: string[] = [];
    const failed: string[] = [];
    for (const pid of orderedTargets) {
      const wasActive = enabledSet.has(pid);
      const ok = await kernel.activatePluginFromDashboardThemeInProject(projectId, themeId, pid);
      if (!ok) {
        failed.push(pid);
      } else if (wasActive) {
        alreadyActiveLinked.push(pid);
      } else {
        activated.push(pid);
      }
    }
    res = { activated, alreadyActiveLinked, failed };
  } else {
    res = await kernel.installRecommendedPluginsForDashboardTheme(themeId, orderedTargets, {
      silent: true,
    });
  }
  const autoActivatedMasters = res.activated.filter((id) => masterSet.has(id));

  if (res.activated.length > 0 || res.alreadyActiveLinked.length > 0 || res.failed.length > 0) {
    const companionActivated = res.activated.length - autoActivatedMasters.length;
    const summaryParts: string[] = [];
    if (autoActivatedMasters.length > 0) {
      summaryParts.push(`${autoActivatedMasters.length} master engine${autoActivatedMasters.length === 1 ? '' : 's'}`);
    }
    if (companionActivated > 0) {
      summaryParts.push(`${companionActivated} plugin${companionActivated === 1 ? '' : 's'} activated`);
    }
    if (res.alreadyActiveLinked.length > 0) {
      summaryParts.push(`${res.alreadyActiveLinked.length} linked`);
    }
    if (res.failed.length > 0) {
      summaryParts.push(`${res.failed.length} skipped`);
    }
    kernel.notify({
      title:
        autoActivatedMasters.length > 0
          ? 'Dashboard theme & master engines active'
          : 'Dashboard theme plugins active',
      description: `${summaryParts.join(' · ')}.`,
      variant: res.failed.length > 0 ? 'warning' : 'success',
    });
  }

  return {
    switched: true,
    autoActivated: res.activated,
    autoActivatedMasters,
    alreadyActiveLinked: res.alreadyActiveLinked,
    failed: res.failed,
  };
}
