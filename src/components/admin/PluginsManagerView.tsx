import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Code2,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Power,
  Search,
  Settings,
  Store,
  Trash2,
  Upload,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type { ValdevraComplianceReport, ValdevraPlugin } from '@cmsvaldevra/sdk';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveProjectPluginRoute } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { CORE_PRO_PLUGIN_ID } from '@/src/modules/core-pro';
import { isDashboardPluginId } from '@/src/catalog/dashboardPluginsCatalog';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { AI_PLATFORM_MODULES } from '@/src/plugins/valdevra-ai-agent-development-platform/modules/catalog';
import type { AiPlatformController } from '@/src/plugins/valdevra-ai-agent-development-platform/core/platformController';
import type { AiModuleStateRecord } from '@/src/plugins/valdevra-ai-agent-development-platform/core/contracts';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { SOCIAL_MODULES_CATALOG } from '@/src/plugins/valdevra-social-master/modules/catalog';
import type { SocialMasterController } from '@/src/plugins/valdevra-social-master/core/socialController';
import type { SocialModuleStateRecord } from '@/src/plugins/valdevra-social-master/core/contracts';
import {
  buildSnapshotKey,
  getSnapshotStudioSettings,
  isSnapshotStudioActive,
  useComponentSnapshots,
} from '@/src/core/componentSnapshots';
import { pluginToSnapshotInput } from '@/src/core/snapshotTargets';
import { CatalogSnapshotBar } from './snapshots/CatalogSnapshotBar';
import { FeaturedImageBanner } from './snapshots/FeaturedImageBanner';

type VisibilityFilter = 'visible' | 'all' | 'hidden';
type StatusFilter = 'all' | 'active' | 'inactive';

const ELEVATED_PERMISSION_LABELS: Readonly<Record<string, string>> = {
  'auth:read': 'Read authentication & session context',
  'content:read': 'Read project content entries',
  'storage:write': 'Write persistent plugin storage',
  'routes:admin': 'Register custom admin routes',
  'routes:public': 'Expose public frontend routes',
  'services:register': 'Register runtime services for other extensions',
  'hooks:write': 'Mutate shared runtime hook payloads',
};

function getElevatedPermissions(permissions: readonly string[] | undefined): string[] {
  return (permissions ?? []).filter((perm) => Object.prototype.hasOwnProperty.call(ELEVATED_PERMISSION_LABELS, perm));
}

const EMPTY_AI_MODULE_STATES: Record<string, AiModuleStateRecord> = {};

function useAiActiveModuleCount(controller: AiPlatformController | undefined): number {
  const states = useSyncExternalStore(
    (onStoreChange) => (controller ? controller.subscribe(onStoreChange) : () => {}),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_AI_MODULE_STATES),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_AI_MODULE_STATES)
  );
  return AI_PLATFORM_MODULES.filter((m) => states[m.manifest.id]?.state === 'active').length;
}

const EMPTY_SOCIAL_MODULE_STATES: Record<string, SocialModuleStateRecord> = {};

function useSocialActiveModuleCount(controller: SocialMasterController | undefined): number {
  const states = useSyncExternalStore(
    (onStoreChange) => (controller ? controller.subscribe(onStoreChange) : () => {}),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_SOCIAL_MODULE_STATES),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_SOCIAL_MODULE_STATES)
  );
  return SOCIAL_MODULES_CATALOG.filter((m) => states[m.id]?.active).length;
}

function PluginIconTile({
  name,
  active,
  isMaster,
  isCore,
}: {
  name: string;
  active: boolean;
  isMaster?: boolean;
  isCore?: boolean;
}) {
  const initials = name
    .replace(/^Valdevra\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      aria-hidden="true"
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-xs font-bold tracking-tight ${
        active
          ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 text-emerald-800 shadow-[0_1px_2px_rgba(16,185,129,0.12)] dark:border-emerald-800/70 dark:from-emerald-950/60 dark:to-slate-900 dark:text-emerald-300'
          : 'border-slate-200 bg-gradient-to-br from-slate-50 to-slate-100 text-slate-600 dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-300'
      }`}
    >
      {isMaster ? (
        <Boxes className="h-5 w-5" />
      ) : isCore ? (
        <Cpu className="h-5 w-5" />
      ) : (
        <span>{initials || 'PL'}</span>
      )}
    </div>
  );
}

export function PluginsManagerView() {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const query = parseQueryString(navSearch);
  const visibilityFilter: VisibilityFilter =
    query.visibility === 'all' || query.visibility === 'hidden' ? query.visibility : 'visible';
  const statusFilter: StatusFilter =
    query.status === 'active' || query.status === 'inactive' ? query.status : 'all';
  const search = query.q ?? '';
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [consentTarget, setConsentTarget] = useState<ValdevraPlugin | null>(null);

  const updateFilters = (next: {
    visibility?: VisibilityFilter;
    status?: StatusFilter;
    q?: string;
  }) => {
    const base = activeProjectId ? cmsRoutes.projectPlugins(activeProjectId) : cmsRoutes.plugins();
    const sp = new URLSearchParams();
    const vis = next.visibility ?? visibilityFilter;
    const st = next.status ?? statusFilter;
    const q = (next.q !== undefined ? next.q : search).trim();
    if (vis && vis !== 'visible') sp.set('visibility', vis);
    if (st && st !== 'all') sp.set('status', st);
    if (q) sp.set('q', q);
    const qs = sp.toString();
    navigateWithValdevra(qs ? `${base}?${qs}` : base, { replace: true });
  };

  const catalogEntries = useMemo(() => (kernel ? kernel.getPluginCatalog() : []), [kernel]);
  const snapshots = useComponentSnapshots();
  const aiController =
    kernel && snapshot?.enabledPlugins.includes(AI_PLATFORM_PLUGIN_ID)
      ? kernel.getRegisteredService<AiPlatformController>('ai-platform:core')
      : undefined;
  const aiActiveModuleCount = useAiActiveModuleCount(aiController);
  const socialController =
    kernel && snapshot?.enabledPlugins.includes(SOCIAL_MASTER_PLUGIN_ID)
      ? kernel.getRegisteredService<SocialMasterController>('social-master:core')
      : undefined;
  const socialActiveModuleCount = useSocialActiveModuleCount(socialController);

  if (!kernel || !snapshot) return null;

  const canManage = kernel.can('settings:write');
  const projectBucket = activeProjectId ? snapshot.projectData?.[activeProjectId] : undefined;
  const userPluginIds =
    activeProjectId && projectBucket
      ? Array.from(
          new Set([...(projectBucket.installedPlugins ?? []), ...(projectBucket.enabledPlugins ?? [])])
        )
      : kernel.getUserPluginIds();
  const hiddenPluginIds = kernel.getUserHiddenPluginIds();
  const enabledPluginSet = new Set(
    activeProjectId && projectBucket ? projectBucket.enabledPlugins : snapshot.enabledPlugins
  );
  const externalPluginSet = new Set(snapshot.externalPluginPackageIds ?? []);

  const handleExportExternalPlugin = (pluginId: string) => {
    if (typeof window === 'undefined') return;
    const pkg = kernel.exportExternalPackage('plugin', pluginId);
    if (!pkg) return;
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${pluginId}.valdevra.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resolvePlugin = (pluginId: string): ValdevraPlugin | undefined =>
    kernel.getPluginById(pluginId) ?? kernel.getCatalogPluginEntry(pluginId)?.plugin;

  const userPlugins = userPluginIds
    .map((id) => resolvePlugin(id))
    .filter((p): p is ValdevraPlugin => Boolean(p));

  const hiddenInAccountCount = userPlugins.filter((p) => hiddenPluginIds.includes(p.manifest.id)).length;
  const totalActiveCount = userPlugins.filter((p) => enabledPluginSet.has(p.manifest.id)).length;

  const matchingPlugins = userPlugins.filter((plugin) => {
    const id = plugin.manifest.id;
    const isHidden = hiddenPluginIds.includes(id);

    if (visibilityFilter === 'visible' && isHidden) return false;
    if (visibilityFilter === 'hidden' && !isHidden) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        plugin.manifest.name.toLowerCase().includes(q) ||
        plugin.manifest.description.toLowerCase().includes(q) ||
        id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activePlugins = matchingPlugins
    .filter((plugin) => enabledPluginSet.has(plugin.manifest.id))
    .sort((a, b) => {
      const aCore = Number(Boolean(a.manifest.isCoreModule || kernel.getCatalogPluginEntry(a.manifest.id)?.isCore));
      const bCore = Number(Boolean(b.manifest.isCoreModule || kernel.getCatalogPluginEntry(b.manifest.id)?.isCore));
      if (aCore !== bCore) return aCore - bCore;
      return a.manifest.name.localeCompare(b.manifest.name);
    });

  const inactivePlugins = matchingPlugins
    .filter((plugin) => !enabledPluginSet.has(plugin.manifest.id))
    .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));

  const navigateView = (path: string) => {
    navigateWithValdevra(path);
  };

  const activeScopeProject = activeProjectId
    ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
    : undefined;

  return (
    <div className="space-y-6">
      <div
        role="status"
        className={`rounded-lg border px-3.5 py-2 text-xs ${
          activeProjectId
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100'
            : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200'
        }`}
      >
        {activeProjectId ? (
          <span>
            <strong>Project Scope:</strong> {activeScopeProject?.name ?? activeProjectId}{' '}
            <code className="font-mono text-[11px]">({activeProjectId})</code> — Installing, activating, or configuring plugins here affects this project only and never changes Valdevra Studio or other projects.
          </span>
        ) : (
          <span>
            <strong>Studio Scope:</strong> Viewing Valdevra Studio&apos;s global extension manager. To isolate plugins inside an individual project, open that project from Projects.
          </span>
        )}
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeProjectId ? `${activeScopeProject?.name ?? activeProjectId} Plugins` : 'My Plugins'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage installed plugins, hide or reveal inactive extensions, and click each plugin&apos;s settings icon to configure it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-auto">
          <button
            type="button"
            disabled={!canManage}
            onClick={() => {
              navigateView(
                activeProjectId
                  ? cmsRoutes.projectPluginsInstall(activeProjectId)
                  : cmsRoutes.pluginsInstall({ from: 'plugins' })
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Plugin
          </button>
          <button
            type="button"
            onClick={() =>
              navigateView(
                activeProjectId
                  ? cmsRoutes.projectApi(activeProjectId, 'builder')
                  : cmsRoutes.api('builder')
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Developer API
          </button>
          <button
            type="button"
            onClick={() =>
              navigateView(
                activeProjectId
                  ? cmsRoutes.projectCatalog(activeProjectId, 'plugins')
                  : cmsRoutes.catalog('plugins')
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            Open Plugin Catalog ({catalogEntries.length})
          </button>
        </div>
      </div>

      {complianceReport ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                SDK Contract Report: <code className="font-mono">{complianceReport.targetId}</code>
              </h2>
              <p className="text-xs text-slate-500">
                Status:{' '}
                <span className={complianceReport.valid ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                  {complianceReport.valid ? 'COMPLIANT' : 'FAILED'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setComplianceReport(null)}
              className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Dismiss
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {complianceReport.items.map((item) => (
              <div key={item.id} className="flex items-start gap-2 text-xs">
                {item.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : item.status === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                )}
                <div>
                  <p className="font-medium text-slate-900">{item.label}</p>
                  <p className="text-slate-600">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between min-w-0 shadow-sm dark:border-slate-700/80 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 max-w-full dark:bg-slate-800">
              {(
                [
                  { id: 'visible', label: 'Visible' },
                  { id: 'all', label: `All (${userPlugins.length})` },
                  { id: 'hidden', label: `Hidden (${hiddenInAccountCount})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateFilters({ visibility: opt.id })}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 sm:py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    visibilityFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 max-w-full dark:bg-slate-800">
              {(['all', 'active', 'inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => updateFilters({ status: st })}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 sm:py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search my plugins"
              value={search}
              onChange={(e) => updateFilters({ q: e.target.value })}
              placeholder="Search my plugins..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <CatalogSnapshotBar
          kernel={kernel}
          kind="plugin"
          label="My Plugins"
          items={userPlugins.map((plugin) => {
            const pid = plugin.manifest.id;
            const meta = kernel.getCatalogPluginEntry(pid);
            return pluginToSnapshotInput(kernel, snapshot, plugin, {
              kind: isDashboardPluginId(pid) ? 'dashboard-plugin' : 'plugin',
              category: meta?.category,
              tags: meta?.tags,
            });
          })}
          snapshots={snapshots}
        />

        {statusFilter !== 'inactive' ? (
          <section
            aria-label="Active plugins"
            data-testid="active-plugins-spotlight"
            className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-14px_rgba(16,185,129,0.22)] dark:border-slate-700/80 dark:border-l-emerald-500 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    Active Plugins
                  </span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {totalActiveCount} active of {userPlugins.length} installed
                  </span>
                  {activePlugins.length !== totalActiveCount ? (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      · Showing {activePlugins.length} matching
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeProjectId
                    ? 'Extensions currently running inside this project. Manage, configure, or deactivate them directly here.'
                    : 'Extensions currently running in Valdevra Studio. Manage, configure, or deactivate them directly here.'}
                </p>
              </div>
              {statusFilter !== 'active' && activePlugins.length > 0 ? (
                <button
                  type="button"
                  onClick={() => updateFilters({ status: 'active' })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Focus Active Only
                </button>
              ) : statusFilter === 'active' ? (
                <button
                  type="button"
                  onClick={() => updateFilters({ status: 'all' })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Show Inactive Too
                </button>
              ) : null}
            </div>

            <div className="p-4 sm:p-6 bg-slate-50/40 dark:bg-slate-900/40">
              {activePlugins.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {totalActiveCount === 0
                    ? 'No plugins are currently active. Activate a plugin below or browse the Plugin Catalog to get started.'
                    : 'No active plugins match your current search or visibility filters.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
                  {activePlugins.map((plugin) => {
                    const id = plugin.manifest.id;
                    const isHidden = hiddenPluginIds.includes(id);
                    const catalogMeta = kernel.getCatalogPluginEntry(id);
                    const isCore = Boolean(plugin.manifest.isCoreModule || catalogMeta?.isCore);
                    const isExternal = externalPluginSet.has(id);
                    const trackedDisposals = kernel.disposal.getCount(id);
                    const pluginKind = isDashboardPluginId(id) ? 'dashboard-plugin' : 'plugin';
                    const pluginSnapInput = pluginToSnapshotInput(kernel, snapshot, plugin, {
                      kind: pluginKind,
                      category: catalogMeta?.category,
                      tags: catalogMeta?.tags,
                    });
                    const pluginSnapRec = snapshots[buildSnapshotKey(pluginKind, id)];
                    const showThumb =
                      isSnapshotStudioActive(snapshot) &&
                      getSnapshotStudioSettings(kernel, snapshot).showFeaturedImages;

                    const settingsPath =
                      id === CORE_PRO_PLUGIN_ID
                        ? activeProjectId
                          ? cmsRoutes.projectCore(activeProjectId, undefined, { from: 'plugins' })
                          : cmsRoutes.core(undefined, { from: 'plugins' })
                        : id === AI_PLATFORM_PLUGIN_ID
                          ? resolveProjectPluginRoute(
                              snapshot.adminRoutes,
                              activeProjectId,
                              AI_PLATFORM_PLUGIN_ID,
                              '/admin/ai-platform',
                              'view=settings'
                            )
                          : id === SOCIAL_MASTER_PLUGIN_ID
                            ? resolveProjectPluginRoute(
                                snapshot.adminRoutes,
                                activeProjectId,
                                SOCIAL_MASTER_PLUGIN_ID,
                                '/admin/social-master'
                              )
                            : activeProjectId
                              ? cmsRoutes.projectPluginSettings(activeProjectId, id)
                              : cmsRoutes.pluginSettings(id, undefined, { from: 'plugins' });

                    return (
                      <article
                        key={id}
                        data-plugin-id={id}
                        className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-white shadow-sm transition-all hover:shadow-md dark:bg-slate-900 ${
                          isHidden
                            ? 'border-slate-200 opacity-85 dark:border-slate-700'
                            : 'border-emerald-200/80 hover:border-emerald-300 dark:border-emerald-800/60'
                        }`}
                      >
                        <div className="flex items-start gap-3.5 p-4">
                          {showThumb && pluginSnapRec ? (
                            <div className="hidden sm:block sm:w-32 shrink-0">
                              <FeaturedImageBanner
                                kernel={kernel}
                                input={pluginSnapInput}
                                snapshotRecord={pluginSnapRec}
                                compact
                                showSourceBadge={false}
                              />
                            </div>
                          ) : (
                            <PluginIconTile
                              name={plugin.manifest.name}
                              active
                              isMaster={id === AI_PLATFORM_PLUGIN_ID || id === SOCIAL_MASTER_PLUGIN_ID}
                              isCore={isCore}
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20"
                                aria-hidden="true"
                              />
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {plugin.manifest.name}
                              </h3>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                v{plugin.manifest.version} · API {plugin.manifest.apiVersion}
                              </span>
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                {isCore ? 'Core Module' : 'Active'}
                              </span>
                              {isExternal ? (
                                <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20">
                                  External
                                </span>
                              ) : null}
                              {isHidden ? (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                  Hidden
                                </span>
                              ) : null}
                            </div>

                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {plugin.manifest.description}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {id === AI_PLATFORM_PLUGIN_ID ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  <Boxes className="h-3 w-3" aria-hidden="true" />
                                  Master · {aiActiveModuleCount}/{AI_PLATFORM_MODULES.length} modules
                                </span>
                              ) : null}
                              {id === SOCIAL_MASTER_PLUGIN_ID ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  <Boxes className="h-3 w-3" aria-hidden="true" />
                                  Master · {socialActiveModuleCount}/{SOCIAL_MODULES_CATALOG.length} modules
                                </span>
                              ) : null}
                              <span className="font-mono text-[11px] text-slate-400 break-words">
                                {plugin.manifest.permissions.join(', ')} · Disposals:{' '}
                                <span className="tabular-nums text-slate-600 dark:text-slate-300">
                                  {trackedDisposals}
                                </span>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                          <div className="flex flex-wrap items-center gap-2">
                            {id === CORE_PRO_PLUGIN_ID ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateView(
                                    activeProjectId
                                      ? cmsRoutes.projectCore(activeProjectId, undefined, { from: 'plugins' })
                                      : cmsRoutes.core(undefined, { from: 'plugins' })
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                              >
                                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                                Open Core Pro
                              </button>
                            ) : null}
                            {id === AI_PLATFORM_PLUGIN_ID ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateView(
                                    resolveProjectPluginRoute(
                                      snapshot.adminRoutes,
                                      activeProjectId,
                                      AI_PLATFORM_PLUGIN_ID,
                                      '/admin/ai-platform'
                                    )
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                              >
                                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                                Open AI Platform
                              </button>
                            ) : null}
                            {id === SOCIAL_MASTER_PLUGIN_ID ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateView(
                                    resolveProjectPluginRoute(
                                      snapshot.adminRoutes,
                                      activeProjectId,
                                      SOCIAL_MASTER_PLUGIN_ID,
                                      '/admin/social-master'
                                    )
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                              >
                                <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                                Open Social Network
                              </button>
                            ) : null}
                            <button
                              type="button"
                              aria-label={`Settings for ${plugin.manifest.name}`}
                              title={`Configure ${plugin.manifest.name} settings`}
                              onClick={() => navigateView(settingsPath)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                              Settings
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {isExternal ? (
                              <button
                                type="button"
                                aria-label={`Export ${plugin.manifest.name} package`}
                                title={`Export ${plugin.manifest.name} as .valdevra.json`}
                                onClick={() => handleExportExternalPlugin(id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            ) : null}
                            {!isCore ? (
                              <>
                                <button
                                  type="button"
                                  disabled={!canManage}
                                  aria-label={`${isHidden ? 'Show' : 'Hide'} ${plugin.manifest.name}`}
                                  onClick={() =>
                                    void (isHidden
                                      ? kernel.unhidePluginForUser(id)
                                      : kernel.hidePluginForUser(id))
                                  }
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                >
                                  {isHidden ? (
                                    <>
                                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                      Show
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                      Hide
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={!canManage}
                                  aria-label={`Deactivate ${plugin.manifest.name}`}
                                  onClick={() =>
                                    void (activeProjectId
                                      ? kernel.deactivatePluginInProject(activeProjectId, id)
                                      : kernel.deactivatePlugin(id))
                                  }
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200/80 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap disabled:opacity-40 cursor-pointer"
                                >
                                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                                  Deactivate
                                </button>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {statusFilter !== 'active' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Inactive Plugins
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                    {inactivePlugins.length}
                  </span>{' '}
                  inactive extension{inactivePlugins.length === 1 ? '' : 's'} ready to activate
                </p>
              </div>
            </div>

            {inactivePlugins.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center space-y-3 dark:border-slate-700 dark:bg-slate-900/40">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {activePlugins.length > 0 && statusFilter === 'all' && !search.trim()
                    ? 'All matching plugins are currently active in the block above.'
                    : 'No inactive plugins match your current visibility or search filters.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hiddenInAccountCount > 0 && visibilityFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => updateFilters({ visibility: 'all', status: 'all' })}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Show All (incl. {hiddenInAccountCount} Hidden)
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      navigateView(
                        activeProjectId
                          ? cmsRoutes.projectCatalog(activeProjectId, 'plugins')
                          : cmsRoutes.catalog('plugins')
                      )
                    }
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Open Plugin Catalog
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {inactivePlugins.map((plugin) => {
                  const id = plugin.manifest.id;
                  const isHidden = hiddenPluginIds.includes(id);
                  const catalogMeta = kernel.getCatalogPluginEntry(id);
                  const isCore = Boolean(plugin.manifest.isCoreModule || catalogMeta?.isCore);
                  const isExternal = externalPluginSet.has(id);
                  const trackedDisposals = kernel.disposal.getCount(id);
                  const pluginKind = isDashboardPluginId(id) ? 'dashboard-plugin' : 'plugin';
                  const pluginSnapInput = pluginToSnapshotInput(kernel, snapshot, plugin, {
                    kind: pluginKind,
                    category: catalogMeta?.category,
                    tags: catalogMeta?.tags,
                  });
                  const pluginSnapRec = snapshots[buildSnapshotKey(pluginKind, id)];
                  const showThumb =
                    isSnapshotStudioActive(snapshot) &&
                    getSnapshotStudioSettings(kernel, snapshot).showFeaturedImages;

                  return (
                    <div
                      key={id}
                      data-plugin-id={id}
                      className={`min-w-0 rounded-xl border p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-700/80 ${
                        isHidden
                          ? 'border-slate-200 bg-slate-50/70 dark:bg-slate-900/50'
                          : 'border-slate-200/90 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        {showThumb && pluginSnapRec ? (
                          <div className="hidden sm:block sm:w-32 shrink-0">
                            <FeaturedImageBanner
                              kernel={kernel}
                              input={pluginSnapInput}
                              snapshotRecord={pluginSnapRec}
                              compact
                              showSourceBadge={false}
                            />
                          </div>
                        ) : (
                          <PluginIconTile
                            name={plugin.manifest.name}
                            active={false}
                            isMaster={id === AI_PLATFORM_PLUGIN_ID || id === SOCIAL_MASTER_PLUGIN_ID}
                            isCore={isCore}
                          />
                        )}
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <h3 className="font-semibold text-slate-900 dark:text-white">
                              {plugin.manifest.name}
                            </h3>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              v{plugin.manifest.version} · API {plugin.manifest.apiVersion}
                            </span>
                            <span className="text-xs font-medium text-slate-500">
                              {isCore ? 'Core Module' : 'Inactive'}
                            </span>
                            {id === AI_PLATFORM_PLUGIN_ID ? (
                              <span className="inline-flex items-center gap-1 rounded border border-slate-900/15 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-800">
                                <Boxes className="h-3 w-3" aria-hidden="true" />
                                Master Plugin · {AI_PLATFORM_MODULES.length} modules
                              </span>
                            ) : null}
                            {id === SOCIAL_MASTER_PLUGIN_ID ? (
                              <span className="inline-flex items-center gap-1 rounded border border-slate-900/15 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-800">
                                <Boxes className="h-3 w-3" aria-hidden="true" />
                                Master Plugin · {SOCIAL_MODULES_CATALOG.length} modules
                              </span>
                            ) : null}
                            {isExternal ? (
                              <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20">
                                External
                              </span>
                            ) : null}
                            {isHidden ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                Hidden
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {plugin.manifest.description}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400 break-words">
                            Permissions: {plugin.manifest.permissions.join(', ')} · Disposals:{' '}
                            <span className="tabular-nums">{trackedDisposals}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          aria-label={`Settings for ${plugin.manifest.name}`}
                          title={`Configure ${plugin.manifest.name} settings`}
                          onClick={() =>
                            navigateView(
                              activeProjectId
                                ? cmsRoutes.projectPluginSettings(activeProjectId, id)
                                : cmsRoutes.pluginSettings(id, undefined, { from: 'plugins' })
                            )
                          }
                          className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </button>

                        {!isCore ? (
                          <>
                            <button
                              type="button"
                              disabled={!canManage}
                              aria-label={`${isHidden ? 'Show' : 'Hide'} ${plugin.manifest.name}`}
                              onClick={() =>
                                void (isHidden
                                  ? kernel.unhidePluginForUser(id)
                                  : kernel.hidePluginForUser(id))
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {isHidden ? (
                                <>
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  Show
                                </>
                              ) : (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                  Hide
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={!canManage}
                              aria-label={`Activate ${plugin.manifest.name}`}
                              onClick={() => {
                                if (getElevatedPermissions(plugin.manifest.permissions).length > 0) {
                                  setConsentTarget(plugin);
                                  return;
                                }
                                void (activeProjectId
                                  ? kernel.activatePluginInProject(activeProjectId, id)
                                  : kernel.activatePlugin(id));
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap disabled:opacity-40 cursor-pointer"
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden="true" />
                              Activate
                            </button>

                            {isExternal ? (
                              <button
                                type="button"
                                aria-label={`Export ${plugin.manifest.name} package`}
                                title={`Export ${plugin.manifest.name} as .valdevra.json`}
                                onClick={() => handleExportExternalPlugin(id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <Download className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ) : null}

                            <button
                              type="button"
                              disabled={!canManage}
                              title={
                                activeProjectId
                                  ? 'Remove from this project (remains in catalog)'
                                  : 'Remove from your account (remains in catalog)'
                              }
                              aria-label={
                                activeProjectId
                                  ? `Remove ${plugin.manifest.name} from project`
                                  : `Remove ${plugin.manifest.name} from account`
                              }
                              onClick={() => {
                                void (activeProjectId
                                  ? kernel.uninstallPluginFromProject(activeProjectId, id)
                                  : isExternal
                                    ? kernel.removeExternalPackage('plugin', id)
                                    : kernel.removePluginFromAccount(id));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {activeProjectId ? 'Remove from Project' : isExternal ? 'Uninstall' : 'Remove'}
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {consentTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plugin-consent-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="min-w-0">
                <h2 id="plugin-consent-title" className="text-sm font-bold text-slate-900">
                  Review permissions for {consentTarget.manifest.name}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Version <span className="font-mono">{consentTarget.manifest.version}</span> requests elevated runtime access before activating
                  {activeProjectId ? ' in this project' : ''}.
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                Elevated permissions
              </p>
              <ul className="space-y-1.5 text-xs text-slate-800">
                {getElevatedPermissions(consentTarget.manifest.permissions).map((perm) => (
                  <li key={perm} className="flex flex-col">
                    <span className="font-mono text-[11px] font-semibold text-amber-950">{perm}</span>
                    <span className="text-[11px] text-slate-600">{ELEVATED_PERMISSION_LABELS[perm]}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConsentTarget(null)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = consentTarget.manifest.id;
                  setConsentTarget(null);
                  void (activeProjectId
                    ? kernel.activatePluginInProject(activeProjectId, targetId)
                    : kernel.activatePlugin(targetId));
                }}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Grant &amp; Activate
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
