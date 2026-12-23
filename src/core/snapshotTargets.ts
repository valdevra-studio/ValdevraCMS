import { useSyncExternalStore } from 'react';
import type { ValdevraDashboardTheme, ValdevraPlugin, ValdevraTheme } from '@cmsvaldevra/sdk';
import {
  DASHBOARD_WIDGET_CATALOG,
  WEBSITE_WIDGET_CATALOG,
  type DashboardWidgetCatalogItem,
  type WebsiteWidgetCatalogItem,
} from '@/src/catalog/widgetsCatalog';
import { getDashboardPluginMeta, isDashboardPluginId } from '@/src/catalog/dashboardPluginsCatalog';
import type { KernelSnapshot, ValdevraKernel } from './kernel';
import {
  autoCaptureComponentFeaturedImage,
  buildSnapshotKey,
  extractSettingsPreviewFields,
  getComponentSnapshot,
  getSnapshotStudioSettings,
  isSnapshotOutdated,
  isSnapshotStudioActive,
  type ComponentSnapshotInput,
  type ComponentSnapshotPalette,
} from './componentSnapshots';

export interface SnapshotBatchProgress {
  running: boolean;
  done: number;
  total: number;
  generated: number;
  label?: string;
}

const IDLE_PROGRESS: SnapshotBatchProgress = {
  running: false,
  done: 0,
  total: 0,
  generated: 0,
};

let currentProgress: SnapshotBatchProgress = IDLE_PROGRESS;
let activeBatchToken = 0;
const progressListeners = new Set<() => void>();

function setBatchProgress(next: SnapshotBatchProgress): void {
  currentProgress = next;
  for (const listener of progressListeners) {
    listener();
  }
}

export function getSnapshotBatchProgress(): SnapshotBatchProgress {
  return currentProgress;
}

export function subscribeSnapshotBatchProgress(listener: () => void): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

export function useSnapshotBatchProgress(): SnapshotBatchProgress {
  return useSyncExternalStore(
    subscribeSnapshotBatchProgress,
    getSnapshotBatchProgress,
    () => IDLE_PROGRESS
  );
}

export function cancelSnapshotBatch(): void {
  activeBatchToken += 1;
  if (currentProgress.running) {
    setBatchProgress(IDLE_PROGRESS);
  }
}

type BatchRequestListener = (options: { onlyMissing: boolean }) => void;
const batchRequestListeners = new Set<BatchRequestListener>();

export function subscribeSnapshotBatchRequest(listener: BatchRequestListener): () => void {
  batchRequestListeners.add(listener);
  return () => {
    batchRequestListeners.delete(listener);
  };
}

export function requestSnapshotBatchRun(options: { onlyMissing: boolean }): void {
  for (const listener of batchRequestListeners) {
    listener(options);
  }
}

function toThemePalette(theme: ValdevraTheme | ValdevraDashboardTheme): ComponentSnapshotPalette {
  return {
    background: theme.tokens.colors.background,
    surface: theme.tokens.colors.surface,
    surfaceMuted: theme.tokens.colors.surfaceMuted,
    text: theme.tokens.colors.text,
    textMuted: theme.tokens.colors.textMuted,
    border: theme.tokens.colors.border,
    accent: theme.tokens.colors.accent,
    accentText: theme.tokens.colors.accentText,
    cardRadius: theme.tokens.radii.card,
  };
}

export function themeToSnapshotInput(
  theme: ValdevraTheme,
  meta?: { category?: string; tags?: readonly string[] }
): ComponentSnapshotInput {
  return {
    kind: 'website-theme',
    id: theme.manifest.id,
    title: theme.manifest.name,
    description: theme.manifest.description,
    version: theme.manifest.version,
    category: meta?.category ?? 'Theme',
    tags: meta?.tags,
    palette: toThemePalette(theme),
  };
}

export function dashboardThemeToSnapshotInput(
  theme: ValdevraDashboardTheme,
  meta?: { category?: string }
): ComponentSnapshotInput {
  return {
    kind: 'dashboard-theme',
    id: theme.manifest.id,
    title: theme.manifest.name,
    description: theme.manifest.description,
    version: theme.manifest.version,
    category: meta?.category ?? theme.manifest.category,
    navStyle: theme.manifest.navStyle,
    appearance: theme.manifest.appearance,
    palette: toThemePalette(theme),
  };
}

export function pluginToSnapshotInput(
  kernel: ValdevraKernel,
  snapshot: Pick<KernelSnapshot, 'pluginSettings'>,
  plugin: ValdevraPlugin,
  options?: {
    kind?: 'plugin' | 'dashboard-plugin' | 'core-plugin';
    category?: string;
    tags?: readonly string[];
    palette?: ComponentSnapshotPalette;
  }
): ComponentSnapshotInput {
  const id = plugin.manifest.id;
  const kind = options?.kind ?? (isDashboardPluginId(id) ? 'dashboard-plugin' : 'plugin');
  const settingsCfg = kernel.getPluginSettingsConfig(id);
  const values = snapshot.pluginSettings?.[id] as Record<string, unknown> | undefined;
  return {
    kind,
    id,
    title: plugin.manifest.name,
    description: plugin.manifest.description,
    version: plugin.manifest.version,
    category:
      options?.category ??
      (kind === 'dashboard-plugin' ? getDashboardPluginMeta(id)?.category : undefined) ??
      (kind === 'core-plugin' ? 'Core Module' : 'Plugin'),
    tags: options?.tags,
    permissions: plugin.manifest.permissions,
    palette: options?.palette,
    settingsFields: extractSettingsPreviewFields(settingsCfg?.schema, values),
  };
}

export function websiteWidgetToSnapshotInput(
  widget: WebsiteWidgetCatalogItem,
  sitePalette: ComponentSnapshotPalette,
  themeName?: string
): ComponentSnapshotInput {
  return {
    kind: 'website-widget',
    id: widget.id,
    title: widget.title,
    description: widget.description,
    category: widget.category,
    badge: widget.slotTarget.toUpperCase(),
    tags: widget.tags,
    previewKind: widget.previewKind,
    palette: sitePalette,
    themeName,
  };
}

export function dashboardWidgetToSnapshotInput(
  widget: DashboardWidgetCatalogItem,
  dashPalette: ComponentSnapshotPalette,
  themeName?: string
): ComponentSnapshotInput {
  return {
    kind: 'dashboard-widget',
    id: widget.id,
    title: widget.title,
    description: widget.description,
    category: widget.category,
    badge: widget.defaultSize.toUpperCase(),
    tags: widget.tags,
    previewKind: widget.previewKind,
    palette: dashPalette,
    themeName,
  };
}

/**
 * Collects a deduplicated list of snapshot targets covering:
 * - Every catalog website theme + every website theme installed in the user's account
 * - Every catalog dashboard theme + every dashboard theme installed in the user's account
 * - Every catalog website widget & dashboard widget
 * - Every catalog plugin / dashboard plugin + every plugin installed in the user's account
 * - Every Core SDK Pro module
 */
export function collectAllCatalogAndAccountSnapshotTargets(
  kernel: ValdevraKernel,
  snapshot: KernelSnapshot = kernel.getSnapshot()
): ComponentSnapshotInput[] {
  const seen = new Set<string>();
  const targets: ComponentSnapshotInput[] = [];

  const push = (input: ComponentSnapshotInput) => {
    const key = buildSnapshotKey(input.kind, input.id);
    if (seen.has(key)) return;
    seen.add(key);
    targets.push(input);
  };

  const activeSiteTheme = kernel.getThemeById(snapshot.activeThemeId) ?? kernel.getActiveTheme();
  const activeDashTheme =
    kernel.getDashboardThemeById(snapshot.activeDashboardThemeId) ?? kernel.getActiveDashboardTheme();
  const sitePalette = toThemePalette(activeSiteTheme);
  const dashPalette = toThemePalette(activeDashTheme);

  // 1. Website themes (active + user account first, then catalog)
  for (const themeId of [snapshot.activeThemeId, ...kernel.getUserThemeIds()]) {
    const theme = kernel.getThemeById(themeId) ?? kernel.getCatalogThemeEntry(themeId)?.theme;
    if (theme) {
      const meta = kernel.getCatalogThemeEntry(themeId);
      push(themeToSnapshotInput(theme, { category: meta?.category, tags: meta?.tags }));
    }
  }
  for (const entry of kernel.getThemeCatalog()) {
    push(themeToSnapshotInput(entry.theme, { category: entry.category, tags: entry.tags }));
  }

  // 2. Dashboard themes (active + user account first, then catalog)
  for (const dashId of [snapshot.activeDashboardThemeId, ...kernel.getUserDashboardThemeIds()]) {
    const dt = kernel.getDashboardThemeById(dashId);
    if (dt) {
      const meta = kernel.getDashboardThemeCatalog().find((e) => e.id === dashId);
      push(dashboardThemeToSnapshotInput(dt, { category: meta?.category }));
    }
  }
  for (const entry of kernel.getDashboardThemeCatalog()) {
    push(dashboardThemeToSnapshotInput(entry.theme, { category: entry.category }));
  }

  // 3. Website widgets & dashboard widgets
  for (const widget of WEBSITE_WIDGET_CATALOG) {
    push(websiteWidgetToSnapshotInput(widget, sitePalette, activeSiteTheme.manifest.name));
  }
  for (const widget of DASHBOARD_WIDGET_CATALOG) {
    push(dashboardWidgetToSnapshotInput(widget, dashPalette, activeDashTheme.manifest.name));
  }

  // 4. Plugins & dashboard plugins (catalog + user account, including uploaded external plugins)
  for (const entry of kernel.getPluginCatalog()) {
    const isDash = isDashboardPluginId(entry.id);
    push(
      pluginToSnapshotInput(kernel, snapshot, entry.plugin, {
        kind: isDash ? 'dashboard-plugin' : 'plugin',
        category: isDash ? getDashboardPluginMeta(entry.id)?.category ?? entry.category : entry.category,
        tags: entry.tags,
        palette: isDash ? dashPalette : undefined,
      })
    );
  }
  for (const pluginId of kernel.getUserPluginIds()) {
    const plugin = kernel.getPluginById(pluginId);
    if (plugin) {
      const meta = kernel.getCatalogPluginEntry(pluginId);
      const isDash = isDashboardPluginId(pluginId);
      push(
        pluginToSnapshotInput(kernel, snapshot, plugin, {
          kind: isDash ? 'dashboard-plugin' : 'plugin',
          category: isDash
            ? getDashboardPluginMeta(pluginId)?.category ?? meta?.category
            : meta?.category,
          tags: meta?.tags,
          palette: isDash ? dashPalette : undefined,
        })
      );
    }
  }

  // 5. Core SDK Pro modules
  for (const entry of kernel.getCorePluginCatalog()) {
    push(
      pluginToSnapshotInput(kernel, snapshot, entry.plugin, {
        kind: 'core-plugin',
        category: entry.coreSubsystem ?? entry.category,
        tags: entry.tags,
      })
    );
  }

  return targets;
}

export interface GenerateAllSnapshotsOptions {
  /** Skip targets that already have a captured featured image (default: true). */
  onlyMissing?: boolean;
  /** True when triggered automatically on activation / boot; honors autoGenerateAllOnActivate setting. */
  isAutoTrigger?: boolean;
  /** Suppress completion toast notification. */
  quiet?: boolean;
  /** Optional custom target list (defaults to all catalog + account components). */
  targets?: ComponentSnapshotInput[];
  /** Optional label for progress indicator. */
  label?: string;
}

export interface GenerateAllSnapshotsResult {
  generated: number;
  skipped: number;
  total: number;
  stopped: boolean;
}

/**
 * Generates featured screenshots across all catalog products and user-account themes/plugins.
 * Safely yields between items and stops immediately if the Snapshot Studio plugin is deactivated mid-run.
 */
export async function generateAllFeaturedSnapshots(
  kernel: ValdevraKernel,
  options?: GenerateAllSnapshotsOptions
): Promise<GenerateAllSnapshotsResult> {
  if (!isSnapshotStudioActive(kernel)) {
    return { generated: 0, skipped: 0, total: 0, stopped: true };
  }

  const settings = getSnapshotStudioSettings(kernel);
  if (options?.isAutoTrigger && !settings.autoGenerateAllOnActivate) {
    return { generated: 0, skipped: 0, total: 0, stopped: true };
  }

  const allTargets = options?.targets ?? collectAllCatalogAndAccountSnapshotTargets(kernel);
  const onlyMissing = options?.onlyMissing ?? true;
  const queue = onlyMissing
    ? allTargets.filter((t) => isSnapshotOutdated(getComponentSnapshot(t.kind, t.id)))
    : allTargets;
  const skipped = allTargets.length - queue.length;

  if (queue.length === 0) {
    return { generated: 0, skipped, total: allTargets.length, stopped: false };
  }

  const token = ++activeBatchToken;
  let generated = 0;
  setBatchProgress({
    running: true,
    done: 0,
    total: queue.length,
    generated: 0,
    label: options?.label ?? 'Catalog & account items',
  });

  try {
    for (let i = 0; i < queue.length; i++) {
      if (token !== activeBatchToken || !isSnapshotStudioActive(kernel)) {
        return { generated, skipped, total: allTargets.length, stopped: true };
      }

      const target = queue[i]!;
      const rec = await autoCaptureComponentFeaturedImage(kernel, target, {
        quiet: true,
        // We already checked autoGenerateAllOnActivate above; allow batch capture even if autoCaptureOnSave is off.
        isAutoTrigger: false,
      });
      if (rec) generated += 1;

      if (token === activeBatchToken) {
        setBatchProgress({
          running: true,
          done: i + 1,
          total: queue.length,
          generated,
          label: options?.label ?? 'Catalog & account items',
        });
      }

      // Yield between captures so admin UI remains responsive.
      if (typeof window !== 'undefined') {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
    }

    if (!options?.quiet && generated > 0 && isSnapshotStudioActive(kernel)) {
      kernel.notify({
        title: `Generated ${generated} featured image${generated === 1 ? '' : 's'}`,
        description:
          'All catalog products and your account themes & plugins now have featured screenshots.',
        variant: 'success',
      });
    }

    return { generated, skipped, total: allTargets.length, stopped: false };
  } finally {
    if (token === activeBatchToken) {
      setBatchProgress(IDLE_PROGRESS);
    }
  }
}
