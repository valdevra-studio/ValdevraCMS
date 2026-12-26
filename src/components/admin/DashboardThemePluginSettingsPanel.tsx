import React, { useMemo } from 'react';
import { ExternalLink, Plug, PowerOff, RotateCcw } from '@/src/valdevra/iconsReact';
import { getDashboardPluginMeta } from '@/src/catalog/dashboardPluginsCatalog';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { SchemaForm } from './SchemaForm';

interface DashboardThemePluginSettingsPanelProps {
  dashboardThemeId: string;
  pluginId: string;
  canManage: boolean;
  onUnlinked?: () => void;
  /** Compact mode when embedded directly inside a plugin card accordion. */
  compact?: boolean;
}

export function DashboardThemePluginSettingsPanel({
  dashboardThemeId,
  pluginId,
  canManage,
  onUnlinked,
  compact = false,
}: DashboardThemePluginSettingsPanelProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();

  const plugin =
    kernel?.getPluginById(pluginId) ?? kernel?.getCatalogPluginEntry(pluginId)?.plugin ?? null;
  const settingsCfg = kernel?.getPluginSettingsConfig(pluginId) ?? null;
  const meta = getDashboardPluginMeta(pluginId);

  const projectBucket = activeProjectId ? snapshot?.projectData?.[activeProjectId] : undefined;
  const currentValues = useMemo(
    () =>
      !kernel
        ? {}
        : activeProjectId && projectBucket
          ? (projectBucket.pluginSettings?.[pluginId] ??
              (settingsCfg?.defaults as Record<string, unknown> | undefined) ??
              {})
          : kernel.getPluginSettingsValues(pluginId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kernel, pluginId, activeProjectId, projectBucket?.pluginSettings, snapshot?.pluginSettings, snapshot?.revision]
  );

  if (!kernel || !snapshot || !plugin) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
        Dashboard plugin <code className="font-mono">{pluginId}</code> is not available.
      </div>
    );
  }

  const isEnabled =
    activeProjectId && projectBucket
      ? projectBucket.enabledPlugins.includes(pluginId)
      : snapshot.enabledPlugins.includes(pluginId);
  const handleSave = async (nextValues: Record<string, unknown>) => {
    if (!settingsCfg) return;
    if (activeProjectId) {
      await kernel.configurePluginInProject(activeProjectId, settingsCfg.id, nextValues);
    } else {
      await kernel.updatePluginSettings(settingsCfg.id, nextValues);
    }
    kernel.notify({
      title: `${plugin.manifest.name} settings saved`,
      description: activeProjectId
        ? 'Saved strictly inside this project.'
        : 'Synced across this dashboard theme and the standalone plugin settings page.',
      variant: 'success',
    });
  };

  const handleReset = async () => {
    if (!settingsCfg) return;
    const defs = (settingsCfg.defaults ?? {}) as Record<string, unknown>;
    if (activeProjectId) {
      await kernel.configurePluginInProject(activeProjectId, settingsCfg.id, { ...defs });
    } else {
      await kernel.updatePluginSettings(settingsCfg.id, { ...defs });
    }
    kernel.notify({
      title: `${plugin.manifest.name} reset`,
      description: 'Restored default plugin settings.',
      variant: 'default',
    });
  };

  const handleDeactivate = async () => {
    if (activeProjectId) {
      await kernel.unlinkPluginFromDashboardThemeInProject(
        activeProjectId,
        dashboardThemeId,
        pluginId,
        { deactivate: true }
      );
    } else {
      await kernel.unlinkPluginFromDashboardTheme(dashboardThemeId, pluginId, { deactivate: true });
    }
    onUnlinked?.();
  };

  return (
    <div
      className={
        compact
          ? 'rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4'
          : 'rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-5'
      }
    >
      {!compact ? (
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Plug className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">{plugin.manifest.name}</h2>
              <span className="font-mono text-[10px] text-slate-500">
                v{plugin.manifest.version}
              </span>
              <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                {isEnabled ? 'Active & Linked' : 'Inactive'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {meta?.summary ?? plugin.manifest.description}
            </p>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {plugin.manifest.permissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                navigateWithValdevra(
                  activeProjectId
                    ? cmsRoutes.projectPluginSettings(activeProjectId, pluginId)
                    : cmsRoutes.pluginSettings(pluginId, undefined, { from: 'dashboard-theme' })
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Standalone Page
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void handleDeactivate()}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
            >
              <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
              Deactivate
            </button>
          </div>
        </div>
      ) : null}

      {settingsCfg ? (
        <div className="space-y-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-slate-900">{settingsCfg.title}</h3>
            {settingsCfg.description ? (
              <p className="text-xs text-slate-600">{settingsCfg.description}</p>
            ) : null}
          </div>

          <SchemaForm
            schema={settingsCfg.schema}
            values={currentValues}
            disabled={!canManage}
            submitLabel={`Save ${plugin.manifest.name} Settings`}
            onSubmit={handleSave}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
            <p className="text-[11px] text-slate-500">
              Synced directly with <code className="font-mono">{pluginId}</code> plugin settings.
            </p>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Defaults
            </button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          This dashboard plugin does not expose configurable settings fields.
        </p>
      )}
    </div>
  );
}
