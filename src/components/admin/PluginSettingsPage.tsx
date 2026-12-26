import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Power,
  ShieldCheck,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type { ValdevraComplianceReport } from '@cmsvaldevra/sdk';
import { checkPluginCompliance } from '@/src/core/compliance';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import {
  cmsRoutes,
  resolveProjectBackTarget,
  resolveProjectPluginRoute,
  resolveProjectPreviewHref,
  type RouteOriginKey,
} from '@/src/core/routes';
import {
  autoCaptureComponentFeaturedImage,
  extractSettingsPreviewFields,
  getSnapshotActionVisibility,
} from '@/src/core/componentSnapshots';
import { useValdevraStore } from '@/src/core/store';
import { CORE_PRO_PLUGIN_ID } from '@/src/modules/core-pro';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { AI_PLATFORM_MODULES } from '@/src/plugins/valdevra-ai-agent-development-platform/modules/catalog';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { SOCIAL_MODULES_CATALOG } from '@/src/plugins/valdevra-social-master/modules/catalog';
import { PluginSettingsStudio } from './ExtensionSettingsStudio';

interface PluginSettingsPageProps {
  pluginId: string;
  sectionId?: string;
  source: 'library' | 'catalog';
}

export function PluginSettingsPage({
  pluginId,
  sectionId,
  source,
}: PluginSettingsPageProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const query = parseQueryString(navSearch);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);

  const plugin = useMemo(() => {
    if (!kernel) return undefined;
    return kernel.getPluginById(pluginId) ?? kernel.getCatalogPluginEntry(pluginId)?.plugin;
  }, [kernel, pluginId]);

  if (!kernel || !snapshot) return null;

  const fallbackBack = activeProjectId
    ? source === 'catalog'
      ? { label: 'Plugin Catalog', href: cmsRoutes.projectCatalog(activeProjectId, 'plugins') }
      : { label: 'Project Plugins', href: cmsRoutes.projectPlugins(activeProjectId) }
    : source === 'catalog'
      ? { label: 'Plugin Catalog', href: cmsRoutes.catalog('plugins') }
      : { label: 'My Plugins', href: cmsRoutes.plugins() };
  const backTarget = resolveProjectBackTarget(query.from, activeProjectId, fallbackBack);
  const originKey = query.from as RouteOriginKey | undefined;
  const activeProject = activeProjectId
    ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
    : undefined;
  const projectBucket = activeProjectId ? snapshot.projectData?.[activeProjectId] : undefined;
  const scopedEnabledPlugins =
    activeProjectId && projectBucket ? projectBucket.enabledPlugins : snapshot.enabledPlugins;

  if (!plugin) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
        <button
          type="button"
          onClick={() => navigateWithValdevra(backTarget.href)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backTarget.label}</span>
        </button>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-slate-900">Plugin Not Found</h1>
          <p className="text-sm text-slate-600">
            No installed or catalog plugin matches <code className="font-mono text-xs">{pluginId}</code>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              navigateWithValdevra(
                activeProjectId ? cmsRoutes.projectPlugins(activeProjectId) : cmsRoutes.plugins()
              )
            }
            className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Open My Plugins
          </button>
          <button
            type="button"
            onClick={() =>
              navigateWithValdevra(
                activeProjectId
                  ? cmsRoutes.projectCatalog(activeProjectId, 'plugins')
                  : cmsRoutes.catalog('plugins')
              )
            }
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Browse Plugin Catalog
          </button>
        </div>
      </div>
    );
  }

  // Core Pro has its own dedicated multi-section studio route
  if (plugin.manifest.id === CORE_PRO_PLUGIN_ID) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
        <button
          type="button"
          onClick={() => navigateWithValdevra(backTarget.href)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backTarget.label}</span>
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-slate-700" aria-hidden="true" />
              <h1 className="text-xl font-bold text-slate-900">{plugin.manifest.name}</h1>
            </div>
            <p className="text-sm text-slate-600">
              Core Pro opens in its own dedicated full-screen studio so every module and configuration panel has room to resize cleanly.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              navigateWithValdevra(
                activeProjectId
                  ? cmsRoutes.projectCore(activeProjectId, undefined, { from: originKey ?? 'plugins' })
                  : cmsRoutes.core(undefined, { from: originKey ?? 'plugins' })
              )
            }
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            Open Core Pro Studio
          </button>
        </div>
      </div>
    );
  }

  // Social Network Master plugin has its own dedicated orchestration console
  if (plugin.manifest.id === SOCIAL_MASTER_PLUGIN_ID) {
    const socialActive = scopedEnabledPlugins.includes(SOCIAL_MASTER_PLUGIN_ID);
    const canToggleSocial = kernel.can('settings:write');
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
        <button
          type="button"
          onClick={() => navigateWithValdevra(backTarget.href)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backTarget.label}</span>
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900">{plugin.manifest.name}</h1>
            <p className="text-sm text-slate-600">
              Manage network presets, the setup wizard, moderation queue, and all {SOCIAL_MODULES_CATALOG.length} independent specialist modules inside the Social Network Master console.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {socialActive ? (
              <button
                type="button"
                onClick={() =>
                  navigateWithValdevra(
                    resolveProjectPluginRoute(
                      snapshot.adminRoutes,
                      activeProjectId,
                      SOCIAL_MASTER_PLUGIN_ID,
                      '/admin/social-master'
                    )
                  )
                }
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Open Social Master Console
              </button>
            ) : (
              <button
                type="button"
                disabled={!canToggleSocial}
                onClick={() => {
                  const activate = activeProjectId
                    ? kernel.activatePluginInProject(activeProjectId, SOCIAL_MASTER_PLUGIN_ID)
                    : kernel.activatePlugin(SOCIAL_MASTER_PLUGIN_ID);
                  void activate.then((ok) => {
                    if (ok) {
                      navigateWithValdevra(
                        resolveProjectPluginRoute(
                          kernel.getSnapshot().adminRoutes,
                          activeProjectId,
                          SOCIAL_MASTER_PLUGIN_ID,
                          '/admin/social-master'
                        )
                      );
                    }
                  });
                }}
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                Activate &amp; Open Console
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                navigateWithValdevra(
                  activeProjectId
                    ? resolveProjectPreviewHref(activeProject, {
                        previewTheme: 'valdevra-social-network',
                        from: 'plugins',
                        fromProjectId: activeProjectId,
                      })
                    : '/?previewTheme=valdevra-social-network'
                )
              }
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              Preview Social Theme
            </button>
          </div>
        </div>
      </div>
    );
  }

  // AI Platform master plugin has its own dedicated multi-module workspace & settings console
  if (plugin.manifest.id === AI_PLATFORM_PLUGIN_ID) {
    const aiActive = scopedEnabledPlugins.includes(AI_PLATFORM_PLUGIN_ID);
    const canToggleAi = kernel.can('settings:write');
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
        <button
          type="button"
          onClick={() => navigateWithValdevra(backTarget.href)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backTarget.label}</span>
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-slate-700" aria-hidden="true" />
              <h1 className="text-xl font-bold text-slate-900">{plugin.manifest.name}</h1>
            </div>
            <p className="text-sm text-slate-600">
              Manage platform governance and all {AI_PLATFORM_MODULES.length} internal modules inside the dedicated AI Agent Platform console.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {aiActive ? (
              <button
                type="button"
                onClick={() =>
                  navigateWithValdevra(
                    resolveProjectPluginRoute(
                      snapshot.adminRoutes,
                      activeProjectId,
                      AI_PLATFORM_PLUGIN_ID,
                      '/admin/ai-platform',
                      'view=settings'
                    )
                  )
                }
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Open AI Platform Settings
              </button>
            ) : (
              <button
                type="button"
                disabled={!canToggleAi}
                onClick={() => {
                  const activate = activeProjectId
                    ? kernel.activatePluginInProject(activeProjectId, AI_PLATFORM_PLUGIN_ID)
                    : kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
                  void activate.then((ok) => {
                    if (ok) {
                      navigateWithValdevra(
                        resolveProjectPluginRoute(
                          kernel.getSnapshot().adminRoutes,
                          activeProjectId,
                          AI_PLATFORM_PLUGIN_ID,
                          '/admin/ai-platform',
                          'view=settings'
                        )
                      );
                    }
                  });
                }}
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                Activate &amp; Open Settings
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                navigateWithValdevra(
                  activeProjectId
                    ? cmsRoutes.projectCatalog(activeProjectId, 'master-plugins')
                    : cmsRoutes.catalog('master-plugins')
                )
              }
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              View in Master Plugins
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canManage = kernel.can('settings:write');
  const inAccount =
    activeProjectId && projectBucket
      ? projectBucket.installedPlugins.includes(plugin.manifest.id) ||
        projectBucket.enabledPlugins.includes(plugin.manifest.id)
      : kernel.getUserPluginIds().includes(plugin.manifest.id);
  const catalogMeta = kernel.getCatalogPluginEntry(plugin.manifest.id);
  const isCore = Boolean(plugin.manifest.isCoreModule || catalogMeta?.isCore);
  const isActive = isCore || scopedEnabledPlugins.includes(plugin.manifest.id);
  const isHidden = kernel.getUserHiddenPluginIds().includes(plugin.manifest.id);
  const settingsConfig = kernel.getPluginSettingsConfig(plugin.manifest.id);
  const pluginValues =
    activeProjectId && projectBucket
      ? (projectBucket.pluginSettings?.[plugin.manifest.id] ??
          (settingsConfig?.defaults as Record<string, unknown> | undefined) ??
          {})
      : (kernel.getPluginSettingsValues(plugin.manifest.id) ?? {});

  const handleSectionChange = (nextSectionId: string) => {
    const nextUrl = activeProjectId
      ? cmsRoutes.projectPluginSettings(activeProjectId, plugin.manifest.id, nextSectionId)
      : source === 'catalog'
        ? cmsRoutes.catalogPlugin(plugin.manifest.id, nextSectionId, { from: originKey })
        : cmsRoutes.pluginSettings(plugin.manifest.id, nextSectionId, { from: originKey });
    navigateWithValdevra(nextUrl, { replace: true });
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Dedicated Window Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateWithValdevra(backTarget.href)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to {backTarget.label}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {source === 'catalog' && inAccount ? (
              <button
                type="button"
                onClick={() =>
                  navigateWithValdevra(
                    activeProjectId
                      ? cmsRoutes.projectPluginSettings(activeProjectId, plugin.manifest.id, sectionId)
                      : cmsRoutes.pluginSettings(plugin.manifest.id, sectionId, {
                          from: 'catalog-plugins',
                        })
                  )
                }
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Open in My Plugins
              </button>
            ) : null}
            {getSnapshotActionVisibility(kernel, snapshot).showSettingsCaptureButtons ? (
              <button
                type="button"
                onClick={() =>
                  void autoCaptureComponentFeaturedImage(kernel, {
                    kind: plugin.manifest.isCoreSdkPlugin ? 'core-plugin' : 'plugin',
                    id: plugin.manifest.id,
                    title: plugin.manifest.name,
                    description: plugin.manifest.description,
                    version: plugin.manifest.version,
                    category: catalogMeta?.category,
                    tags: catalogMeta?.tags,
                    permissions: plugin.manifest.permissions,
                    settingsFields: extractSettingsPreviewFields(settingsConfig?.schema, pluginValues),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Capture Screenshot</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() =>
                setComplianceReport(
                  checkPluginCompliance(plugin, new Set(snapshot.registeredPluginIds))
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SDK Check</span>
            </button>
            {!inAccount ? (
              <button
                type="button"
                disabled={!canManage}
                onClick={async () => {
                  await kernel.addPluginToAccount(plugin.manifest.id);
                }}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Add to My Plugins
              </button>
            ) : !isCore ? (
              <>
                <button
                  type="button"
                  disabled={!canManage}
                onClick={async () => {
                  if (activeProjectId) {
                    if (isActive) {
                      await kernel.deactivatePluginInProject(activeProjectId, plugin.manifest.id);
                    } else {
                      await kernel.activatePluginInProject(activeProjectId, plugin.manifest.id);
                    }
                  } else if (isActive) {
                    await kernel.deactivatePlugin(plugin.manifest.id);
                  } else {
                    await kernel.activatePlugin(plugin.manifest.id);
                  }
                }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                    isActive
                      ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isActive ? 'Deactivate' : 'Activate'}</span>
                </button>
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={async () => {
                    if (isHidden) {
                      await kernel.unhidePluginForUser(plugin.manifest.id);
                    } else {
                      await kernel.hidePluginForUser(plugin.manifest.id);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  {isHidden ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isHidden ? 'Show' : 'Hide'}</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {plugin.manifest.name}
            </h1>
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                isCore
                  ? 'border-slate-200 bg-slate-100 text-slate-700'
                  : isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {isCore ? 'Core Module' : isActive ? 'Active' : 'Inactive'}
              {isHidden ? ' · Hidden' : ''}
            </span>
          </div>
          <p className="text-sm text-slate-600 max-w-3xl">{plugin.manifest.description}</p>
          <p className="font-mono text-[11px] text-slate-400 break-all">
            {plugin.manifest.id} · v{plugin.manifest.version} · API {plugin.manifest.apiVersion} · by {plugin.manifest.author}
          </p>
        </div>
      </div>

      {/* Inline Compliance Report */}
      {complianceReport ? (
        <div
          className={`rounded-lg border p-4 text-xs space-y-2 ${
            complianceReport.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {complianceReport.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
              )}
              SDK Contract Audit: {complianceReport.targetId} (
              {complianceReport.valid ? 'COMPLIANT' : 'FAILED'})
            </span>
            <button
              type="button"
              onClick={() => setComplianceReport(null)}
              className="underline text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 pt-1">
            {complianceReport.items.map((item) => (
              <div key={item.id} className="flex items-start gap-2">
                {item.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="font-medium">{item.label}</p>
                  <p className="opacity-85 break-words">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Full-Page Responsive Plugin Settings Workspace */}
      <PluginSettingsStudio
        plugin={plugin}
        settingsSchema={settingsConfig?.schema}
        settingsValues={pluginValues}
        settingsDefaults={settingsConfig?.defaults as Record<string, unknown> | undefined}
        canManage={canManage}
        isActive={isActive}
        isCore={isCore}
        isHidden={isHidden}
        inAccount={inAccount}
        trackedDisposals={kernel.disposal.getCount(plugin.manifest.id)}
        fullPage
        initialSectionId={sectionId}
        onSectionChange={handleSectionChange}
        onSave={
          settingsConfig
            ? async (next) => {
                if (activeProjectId) {
                  await kernel.configurePluginInProject(activeProjectId, settingsConfig.id, next);
                } else {
                  await kernel.updatePluginSettings(settingsConfig.id, next);
                }
                kernel.notify({ title: `${plugin.manifest.name} settings saved`, variant: 'success' });
              }
            : undefined
        }
        onRunSdkCheck={() =>
          setComplianceReport(
            checkPluginCompliance(plugin, new Set(snapshot.registeredPluginIds))
          )
        }
      />
    </div>
  );
}
