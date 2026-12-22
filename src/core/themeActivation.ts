import { resolveThemeDependencyStatus } from '@/src/catalog/themeRecipes';
import type { ValdevraKernel } from './kernel';

export interface ActivateThemeWithDependenciesResult {
  switched: boolean;
  autoActivated: string[];
  alreadyActiveLinked: string[];
  failed: string[];
}

/**
 * Switches to the requested website theme and automatically installs, activates,
 * and links any missing required dependency plugins declared in its theme recipe.
 * Raw `kernel.switchTheme()` stays pure for low-level and programmatic callers.
 */
export async function activateThemeWithDependencies(
  kernel: ValdevraKernel,
  themeId: string
): Promise<ActivateThemeWithDependenciesResult> {
  const switched = await kernel.switchTheme(themeId);
  if (!switched) {
    return {
      switched: false,
      autoActivated: [],
      alreadyActiveLinked: [],
      failed: [],
    };
  }

  const freshSnapshot = kernel.getSnapshot();
  const deps = resolveThemeDependencyStatus(
    themeId,
    freshSnapshot.enabledPlugins,
    freshSnapshot.themeLinkedPlugins?.[themeId] ?? []
  );

  if (deps.missingRequiredIds.length === 0 || !kernel.can('settings:write')) {
    return {
      switched: true,
      autoActivated: [],
      alreadyActiveLinked: [],
      failed: [],
    };
  }

  const res = await kernel.installRecommendedPluginsForTheme(themeId, deps.missingRequiredIds);
  return {
    switched: true,
    autoActivated: res.activated,
    alreadyActiveLinked: res.alreadyActiveLinked,
    failed: res.failed,
  };
}
