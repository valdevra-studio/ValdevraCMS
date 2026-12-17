import React, { useEffect, useMemo, useState } from 'react';
import {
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
  X,
  XCircle,
} from 'lucide-react';
import type { ValdevraComplianceReport, ValdevraPlugin } from '@cmsvaldevra/sdk';
import { checkPluginCompliance } from '@/src/core/compliance';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { useValdevraStore } from '@/src/core/store';
import { PluginSettingsStudio } from './ExtensionSettingsStudio';
import { InstallExternalModal } from './InstallExternalModal';
import { CoreProView } from './CoreProView';
import { CORE_PRO_PLUGIN_ID } from '@/src/modules/core-pro';

type VisibilityFilter = 'visible' | 'all' | 'hidden';
type StatusFilter = 'all' | 'active' | 'inactive';

export function PluginsManagerView() {
  const { kernel, snapshot } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const urlPlugin = parseQueryString(navSearch).plugin || null;
  const [search, setSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('visible');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [drawerPluginId, setDrawerPluginId] = useState<string | null>(urlPlugin);
  const [prevUrlPlugin, setPrevUrlPlugin] = useState<string | null>(urlPlugin);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  if (urlPlugin !== prevUrlPlugin) {
    setPrevUrlPlugin(urlPlugin);
    if (urlPlugin) {
      setDrawerPluginId(urlPlugin);
    }
  }

  useEffect(() => {
    if (!drawerPluginId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerPluginId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerPluginId]);

  const catalogEntries = useMemo(() => (kernel ? kernel.getPluginCatalog() : []), [kernel]);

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

  const drawerPlugin = drawerPluginId ? resolvePlugin(drawerPluginId) : undefined;
  const drawerSettingsCfg = drawerPluginId ? kernel.getPluginSettingsConfig(drawerPluginId) : undefined;
  const drawerSettingsValues = drawerPluginId ? kernel.getPluginSettingsValues(drawerPluginId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Plugins</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage installed plugins, hide or reveal inactive extensions, and click each plugin&apos;s settings icon to configure it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-auto">
          <button
            type="button"
            disabled={!canManage}
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Plugin
          </button>
          <button
            type="button"
            onClick={() => navigateView('/admin/api')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Developer API
          </button>
          <button
            type="button"
            onClick={() => navigateView('/admin/catalog?tab=plugins')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
        <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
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
                  onClick={() => setVisibilityFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    visibilityFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['all', 'active', 'inactive'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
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

          <div className="relative w-full lg:w-64">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search my plugins"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search my plugins..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
            />
          </div>
        </div>

        {filteredUserPlugins.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No plugins match your current visibility or status filters.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hiddenInAccountCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setVisibilityFilter('all');
                    setStatusFilter('all');
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Show All (incl. {hiddenInAccountCount} Hidden)
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => navigateView('/admin/catalog?tab=plugins')}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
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

              return (
                <div
                  key={id}
                  className={`rounded-lg border bg-white p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between ${
                    isHidden ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200'
                  }`}
                >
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

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {id === CORE_PRO_PLUGIN_ID ? (
                      <button
                        type="button"
                        onClick={() => navigateView('/admin/core')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Core Pro
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-label={`Settings for ${plugin.manifest.name}`}
                      title={`Configure ${plugin.manifest.name} settings`}
                      onClick={() => setDrawerPluginId(id)}
                      className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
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
                          onClick={() =>
                            void (enabled
                              ? kernel.deactivatePlugin(id)
                              : kernel.activatePlugin(id))
                          }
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
                          disabled={!canManage}
                          aria-label={`Remove ${plugin.manifest.name} from account`}
                          onClick={() =>
                            void (isExternal
                              ? kernel.removeExternalPackage('plugin', id)
                              : kernel.removePluginFromAccount(id))
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {isExternal ? 'Uninstall' : 'Remove'}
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

      {/* Per-Plugin Settings Drawer (expands cleanly to full Core Pro Studio for valdevra-core-pro) */}
      {drawerPluginId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            drawerPluginId === CORE_PRO_PLUGIN_ID
              ? 'ValdevraCMS Core Pro configuration modal'
              : `${drawerPlugin?.manifest.name ?? 'Plugin'} settings`
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDrawerPluginId(null);
            }
          }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
        >
          {drawerPluginId === CORE_PRO_PLUGIN_ID ? (
            <div className="relative w-full max-w-4xl bg-white h-full overflow-y-auto p-5 flex flex-col gap-4 shadow-xl border-l border-slate-200">
              <button
                type="button"
                aria-label="Close plugin settings"
                onClick={() => setDrawerPluginId(null)}
                className="absolute right-4 top-4 z-10 rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="pr-10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    ValdevraCMS Core Pro Studio
                  </h2>
                  <p className="text-xs text-slate-500">
                    All-in-one core settings with icon-only expandable vertical menu.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerPluginId(null);
                    navigateView('/admin/core');
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Full Page View
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <CoreProView embedded onCloseEmbedded={() => setDrawerPluginId(null)} />
              </div>
            </div>
          ) : drawerPlugin ? (
            <div className="relative w-full max-w-3xl bg-white h-full flex flex-col overflow-hidden shadow-xl border-l border-slate-200">
              <PluginSettingsStudio
                key={`${drawerPluginId}:${drawerSettingsCfg?.id ?? 'none'}`}
                plugin={drawerPlugin}
                settingsSchema={drawerSettingsCfg?.schema}
                settingsValues={drawerSettingsValues}
                settingsDefaults={drawerSettingsCfg?.defaults as Record<string, unknown> | undefined}
                canManage={canManage}
                isActive={enabledPluginSet.has(drawerPluginId)}
                isCore={Boolean(
                  drawerPlugin.manifest.isCoreModule ||
                    kernel.getCatalogPluginEntry(drawerPluginId)?.isCore
                )}
                isHidden={hiddenPluginIds.includes(drawerPluginId)}
                inAccount={userPluginIds.includes(drawerPluginId)}
                trackedDisposals={kernel.disposal.getCount(drawerPluginId)}
                onAddToAccount={() => kernel.addPluginToAccount(drawerPluginId)}
                onToggleActive={() =>
                  enabledPluginSet.has(drawerPluginId)
                    ? kernel.deactivatePlugin(drawerPluginId)
                    : kernel.activatePlugin(drawerPluginId)
                }
                onToggleHidden={() =>
                  hiddenPluginIds.includes(drawerPluginId)
                    ? kernel.unhidePluginForUser(drawerPluginId)
                    : kernel.hidePluginForUser(drawerPluginId)
                }
                onRunSdkCheck={() =>
                  setComplianceReport(
                    checkPluginCompliance(drawerPlugin, new Set(snapshot.registeredPluginIds))
                  )
                }
                onClose={() => setDrawerPluginId(null)}
                onSave={
                  drawerSettingsCfg
                    ? async (next) => {
                        if (!canManage) return;
                        await kernel.updatePluginSettings(drawerSettingsCfg.id, next);
                        kernel.notify({
                          title: 'Plugin settings saved',
                          description: `Updated configuration for ${drawerPlugin.manifest.name}.`,
                          variant: 'success',
                        });
                      }
                    : undefined
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}
      <InstallExternalModal
        open={uploadOpen}
        expectedKind="plugin"
        onClose={() => setUploadOpen(false)}
      />
    </div>
  );
}
