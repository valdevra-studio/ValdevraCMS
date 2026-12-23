import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, ShieldCheck, Square, X } from '@/src/valdevra/iconsReact';
import type { ValdevraDashboardTheme } from '@cmsvaldevra/sdk';
import { getDashboardPluginMeta } from '@/src/catalog/dashboardPluginsCatalog';
import { useValdevraStore } from '@/src/core/store';

interface DashboardPluginApprovalModalProps {
  theme: ValdevraDashboardTheme;
  /** 'activate' switches the dashboard theme first; 'install-only' keeps the current theme active. */
  mode?: 'activate' | 'install-only';
  onClose: () => void;
  onCompleted?: (result: { activatedTheme: boolean; installedPlugins: string[] }) => void;
}

export function DashboardPluginApprovalModal({
  theme,
  mode = 'activate',
  onClose,
  onCompleted,
}: DashboardPluginApprovalModalProps) {
  const { kernel, snapshot, setPreviewDashboardThemeId } = useValdevraStore();
  const [busy, setBusy] = useState(false);

  const pendingDependencies = useMemo(() => {
    if (!kernel || !snapshot) return [];
    const enabledSet = new Set(snapshot.enabledPlugins);
    const linkedSet = new Set(kernel.getDashboardThemeLinkedPlugins(theme.manifest.id));
    return theme.manifest.dependencies
      .map((dep) => {
        const plugin =
          kernel.getPluginById(dep.pluginId) ?? kernel.getCatalogPluginEntry(dep.pluginId)?.plugin;
        if (!plugin) return null;
        const isActive = enabledSet.has(dep.pluginId);
        const isLinked = linkedSet.has(dep.pluginId) && isActive;
        if (isLinked) return null;
        return {
          dep,
          plugin,
          isActive,
          meta: getDashboardPluginMeta(dep.pluginId),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [kernel, snapshot, theme]);

  const depsKey = `${theme.manifest.id}:${pendingDependencies.map((item) => item.dep.pluginId).join(',')}`;
  const [prevDepsKey, setPrevDepsKey] = useState(depsKey);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    pendingDependencies.map((item) => item.dep.pluginId)
  );

  if (depsKey !== prevDepsKey) {
    setPrevDepsKey(depsKey);
    setSelectedIds(pendingDependencies.map((item) => item.dep.pluginId));
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  if (!kernel || !snapshot) return null;

  const toggleId = (pluginId: string) => {
    setSelectedIds((prev) =>
      prev.includes(pluginId) ? prev.filter((id) => id !== pluginId) : [...prev, pluginId]
    );
  };

  const allSelected =
    pendingDependencies.length > 0 && selectedIds.length === pendingDependencies.length;

  const handleToggleAll = () => {
    setSelectedIds(allSelected ? [] : pendingDependencies.map((item) => item.dep.pluginId));
  };

  const handleConfirm = async (installSelected: boolean) => {
    setBusy(true);
    try {
      let activatedTheme = false;
      if (mode === 'activate') {
        setPreviewDashboardThemeId(null);
        activatedTheme = await kernel.switchDashboardTheme(theme.manifest.id);
      }

      const toInstall = installSelected ? selectedIds : [];
      let installedPlugins: string[] = [];
      if (toInstall.length > 0) {
        const res = await kernel.installRecommendedPluginsForDashboardTheme(
          theme.manifest.id,
          toInstall
        );
        installedPlugins = [...res.activated, ...res.alreadyActiveLinked];
      }

      onCompleted?.({ activatedTheme, installedPlugins });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dash-plugin-approval-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="space-y-1 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Explicit Plugin Approval
            </p>
            <h2
              id="dash-plugin-approval-title"
              className="text-base sm:text-lg font-bold text-slate-900"
            >
              {mode === 'activate'
                ? `Activate "${theme.manifest.name}"`
                : `Companion Plugins for "${theme.manifest.name}"`}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              This dashboard theme requests the specific dashboard plugins below to enable its full
              functionality. Their settings will appear directly inside{' '}
              <strong className="text-slate-900">Dashboard Theme</strong> settings once installed.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label="Close dialog"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-3">
          {pendingDependencies.length > 1 ? (
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-xs text-slate-600">
                {selectedIds.length} of {pendingDependencies.length} plugin
                {pendingDependencies.length === 1 ? '' : 's'} selected
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleAll}
                className="text-xs font-semibold text-blue-700 hover:underline disabled:opacity-40"
              >
                {allSelected ? 'Deselect all' : 'Select all'}
              </button>
            </div>
          ) : null}

          {pendingDependencies.map(({ dep, plugin, isActive, meta }) => {
            const checked = selectedIds.includes(dep.pluginId);
            return (
              <div
                key={dep.pluginId}
                className={`rounded-lg border p-3.5 transition-colors ${
                  checked ? 'border-slate-900 bg-slate-50/70' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${checked ? 'Deselect' : 'Select'} ${plugin.manifest.name}`}
                    aria-pressed={checked}
                    onClick={() => toggleId(dep.pluginId)}
                    className="mt-0.5 shrink-0 text-slate-800 hover:text-slate-950 disabled:opacity-40"
                  >
                    {checked ? (
                      <CheckSquare className="h-4.5 w-4.5 text-slate-900" aria-hidden="true" />
                    ) : (
                      <Square className="h-4.5 w-4.5 text-slate-400" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {plugin.manifest.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        v{plugin.manifest.version}
                      </span>
                      {dep.required ? (
                        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Required
                        </span>
                      ) : (
                        <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Recommended
                        </span>
                      )}
                      {isActive ? (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Already Active · Will Link
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong className="font-semibold text-slate-900">Functionality:</strong>{' '}
                      {dep.reason}
                    </p>

                    {meta?.category ? (
                      <p className="text-[11px] text-slate-500">Category: {meta.category}</p>
                    ) : null}

                    <div className="space-y-1 pt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Requested Permissions
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {plugin.manifest.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
            ValdevraCMS never silently installs plugins or escalates theme permissions. You can
            configure, unlink, or remove any plugin later from{' '}
            <span className="font-medium text-slate-700">Dashboard Theme → Dashboard Plugins</span>.
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            Cancel
          </button>

          {mode === 'activate' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirm(false)}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40"
            >
              Activate Theme Only
            </button>
          ) : null}

          <button
            type="button"
            disabled={busy || (mode === 'install-only' && selectedIds.length === 0)}
            onClick={() => void handleConfirm(true)}
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            {busy
              ? 'Applying...'
              : mode === 'activate'
                ? selectedIds.length > 0
                  ? `Activate & Install Selected (${selectedIds.length})`
                  : 'Activate Theme'
                : `Install Selected (${selectedIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
