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
  const userPluginIds = kernel.getUserPluginIds();
  const hiddenPluginIds = kernel.getUserHiddenPluginIds();
  const enabledPluginSet = new Set(snapshot.enabledPlugins);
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

  const filteredUserPlugins = userPlugins.filter((plugin) => {
    const id = plugin.manifest.id;
    const isHidden = hiddenPluginIds.includes(id);
    const isActive = enabledPluginSet.has(id);

    if (visibilityFilter === 'visible' && isHidden) return false;
    if (visibilityFilter === 'hidden' && !isHidden) return false;
    if (statusFilter === 'active' && !isActive) return false;
    if (statusFilter === 'inactive' && isActive) return false;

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

      <div className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 max-w-full">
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
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-lg bg-slate-100 p-1 max-w-full">
              {(['all', 'active', 'inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => updateFilters({ status: st })}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 sm:py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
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
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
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

        {filteredUserPlugins.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No plugins match your current visibility or status filters.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hiddenInAccountCount > 0 ? (
                <button
                  type="button"
                  onClick={() => updateFilters({ visibility: 'all', status: 'all' })}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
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
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Open Plugin Catalog
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredUserPlugins.map((plugin) => {
              const id = plugin.manifest.id;
              const enabled = enabledPluginSet.has(id);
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
                  className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between ${
                    isHidden ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                    {showThumb ? (
                      <div className="w-full sm:w-40 shrink-0">
                        <FeaturedImageBanner
                          kernel={kernel}
                          input={pluginSnapInput}
                          snapshotRecord={pluginSnapRec}
                          compact
                          showSourceBadge={false}
                        />
                      </div>
                    ) : null}
                    <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <h2 className="font-semibold text-slate-900">{plugin.manifest.name}</h2>
                      <span className="text-xs text-slate-500 font-mono">
                        v{plugin.manifest.version} · API {plugin.manifest.apiVersion}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          isCore
                            ? 'text-slate-600'
                            : enabled
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        · {isCore ? 'Core Module' : enabled ? 'Active' : 'Inactive'}
                      </span>
                      {id === AI_PLATFORM_PLUGIN_ID ? (
                        <span className="inline-flex items-center gap-1 rounded border border-slate-900/20 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-800">
                          <Boxes className="h-3 w-3" aria-hidden="true" />
                          Master Plugin · {enabled ? `${aiActiveModuleCount}/${AI_PLATFORM_MODULES.length}` : `${AI_PLATFORM_MODULES.length}`} modules
                        </span>
                      ) : null}
                      {id === SOCIAL_MASTER_PLUGIN_ID ? (
                        <span className="inline-flex items-center gap-1 rounded border border-slate-900/20 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-800">
                          <Boxes className="h-3 w-3" aria-hidden="true" />
                          Master Plugin · {enabled ? `${socialActiveModuleCount}/${SOCIAL_MODULES_CATALOG.length}` : `${SOCIAL_MODULES_CATALOG.length}`} modules
                        </span>
                      ) : null}
                      {isExternal ? (
                        <span className="text-xs font-mono font-semibold text-sky-700">· External</span>
                      ) : null}
                      {isHidden ? (
                        <span className="text-xs font-medium text-slate-500">· Hidden</span>
                      ) : null}
                    </div>
                    <p className="text-sm text-slate-600">{plugin.manifest.description}</p>
                    <p className="font-mono text-xs text-slate-500 break-words">
                      Permissions: {plugin.manifest.permissions.join(', ')} · Disposals:{' '}
                      <span className="tabular-nums">{trackedDisposals}</span>
                    </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Core Pro
                      </button>
                    ) : null}
                    {id === AI_PLATFORM_PLUGIN_ID && enabled ? (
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
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                        Open AI Platform
                      </button>
                    ) : null}
                    {id === SOCIAL_MASTER_PLUGIN_ID && enabled ? (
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
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Social Network
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-label={`Settings for ${plugin.manifest.name}`}
                      title={`Configure ${plugin.manifest.name} settings`}
                      onClick={() =>
                        navigateView(
                          id === CORE_PRO_PLUGIN_ID
                            ? activeProjectId
                              ? cmsRoutes.projectCore(activeProjectId, undefined, { from: 'plugins' })
                              : cmsRoutes.core(undefined, { from: 'plugins' })
                            : id === AI_PLATFORM_PLUGIN_ID && enabled
                              ? resolveProjectPluginRoute(
                                  snapshot.adminRoutes,
                                  activeProjectId,
                                  AI_PLATFORM_PLUGIN_ID,
                                  '/admin/ai-platform',
                                  'view=settings'
                                )
                              : id === SOCIAL_MASTER_PLUGIN_ID && enabled
                                ? resolveProjectPluginRoute(
                                    snapshot.adminRoutes,
                                    activeProjectId,
                                    SOCIAL_MASTER_PLUGIN_ID,
                                    '/admin/social-master'
                                  )
                                : activeProjectId
                                  ? cmsRoutes.projectPluginSettings(activeProjectId, id)
                                  : cmsRoutes.pluginSettings(id, undefined, { from: 'plugins' })
                        )
                      }
                      className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-40"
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
                          aria-label={`${enabled ? 'Deactivate' : 'Activate'} ${plugin.manifest.name}`}
                          onClick={() => {
                            if (enabled) {
                              void kernel.deactivatePlugin(id);
                              return;
                            }
                            if (getElevatedPermissions(plugin.manifest.permissions).length > 0) {
                              setConsentTarget(plugin);
                              return;
                            }
                            void kernel.activatePlugin(id);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 ${
                            enabled
                              ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          {enabled ? 'Deactivate' : 'Activate'}
                        </button>

                        {isExternal ? (
                          <button
                            type="button"
                            aria-label={`Export ${plugin.manifest.name} package`}
                            title={`Export ${plugin.manifest.name} as .valdevra.json`}
                            onClick={() => handleExportExternalPlugin(id)}
                            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={!canManage || enabled}
                          title={
                            enabled
                              ? 'Deactivate this plugin before removing it'
                              : activeProjectId
                                ? 'Remove from this project (remains in catalog)'
                                : 'Remove from your account (remains in catalog)'
                          }
                          aria-label={
                            activeProjectId
                              ? `Remove ${plugin.manifest.name} from project`
                              : `Remove ${plugin.manifest.name} from account`
                          }
                          onClick={() => {
                            if (enabled) return;
                            void (activeProjectId
                              ? kernel.uninstallPluginFromProject(activeProjectId, id)
                              : isExternal
                                ? kernel.removeExternalPackage('plugin', id)
                                : kernel.removePluginFromAccount(id));
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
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
                  void kernel.activatePlugin(targetId);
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
