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

  if (projectId && projectId !== rootProjectId) {
    const switched = await kernel.updateProjectTheme(projectId, themeId);
    if (!switched) return buildEmptyResult(false);

    if (!kernel.can('settings:write')) return buildEmptyResult(true);

    const freshSnapshot = kernel.getSnapshot();
    const projectBucket = freshSnapshot.projectData?.[projectId];
    const projectEnabled = projectBucket?.enabledPlugins ?? [];
    const deps = resolveThemeDependencyStatus(themeId, projectEnabled, projectEnabled);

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
    const masterSet = new Set(deps.expandedMasterPluginIds);
    const autoActivated: string[] = [];
    const autoActivatedMasters: string[] = [];
    const alreadyActiveLinked: string[] = [];
    const failed: string[] = [];

    for (const pluginId of orderedTargets) {
      if (enabledSet.has(pluginId)) {
        alreadyActiveLinked.push(pluginId);
        continue;
      }
      const ok = await kernel.toggleProjectPlugin(projectId, pluginId, true);
      if (ok) {
        autoActivated.push(pluginId);
        if (masterSet.has(pluginId)) {
          autoActivatedMasters.push(pluginId);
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
