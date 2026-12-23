import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Layers,
  Link2,
  Plug,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlink,
  X,
} from '@/src/valdevra/iconsReact';
import { CORE_PLUGIN_BUNDLES } from '@/src/catalog/corePluginsCatalog';
import type { CoreConflictAuditReport } from '@/src/core/coreConflictGuard';
import {
  autoCaptureComponentFeaturedImage,
  buildSnapshotKey,
  extractSettingsPreviewFields,
  useComponentSnapshots,
} from '@/src/core/componentSnapshots';
import { useValdevraStore } from '@/src/core/store';
import { CatalogSnapshotBar } from './snapshots/CatalogSnapshotBar';
import { FeaturedImageBanner } from './snapshots/FeaturedImageBanner';

type CoreCatalogStatusFilter = 'all' | 'docked' | 'available' | 'global';

interface CoreProCatalogPanelProps {
  canManage: boolean;
  onOpenCorePlugin: (pluginId: string) => void;
}

export function CoreProCatalogPanel({
  canManage,
  onOpenCorePlugin,
}: CoreProCatalogPanelProps) {
  const { kernel, snapshot } = useValdevraStore();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<CoreCatalogStatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bundleBusyId, setBundleBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [conflictReport, setConflictReport] = useState<CoreConflictAuditReport | null>(null);
  const snapshots = useComponentSnapshots();

  const coreCatalog = useMemo(
    () => (kernel ? kernel.getCorePluginCatalog() : []),
    [kernel]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const entry of coreCatalog) {
      set.add(entry.category);
    }
    return ['All', ...Array.from(set)];
  }, [coreCatalog]);

  if (!kernel || !snapshot) return null;

  const activeCoreSet = new Set(snapshot.enabledCorePlugins ?? []);
  const dockedCoreSet = new Set(
    (snapshot.coreLinkedModules ?? []).filter((id) => activeCoreSet.has(id))
  );

  const dockedCount = coreCatalog.filter((entry) => dockedCoreSet.has(entry.id)).length;
  const globalOnlyCount = coreCatalog.filter(
    (entry) => activeCoreSet.has(entry.id) && !dockedCoreSet.has(entry.id)
  ).length;
  const availableCount = coreCatalog.length - dockedCount - globalOnlyCount;

  const normalizedQuery = query.trim().toLowerCase();
  const filteredEntries = coreCatalog.filter((entry) => {
    const isActive = activeCoreSet.has(entry.id);
    const isDocked = dockedCoreSet.has(entry.id);
    const isGlobalOnly = isActive && !isDocked;

    if (statusFilter === 'docked' && !isDocked) return false;
    if (statusFilter === 'global' && !isGlobalOnly) return false;
    if (statusFilter === 'available' && (isDocked || isGlobalOnly)) return false;
    if (selectedCategory !== 'All' && entry.category !== selectedCategory) return false;
    if (!normalizedQuery) return true;

    const m = entry.plugin.manifest;
    return (
      m.name.toLowerCase().includes(normalizedQuery) ||
      m.id.toLowerCase().includes(normalizedQuery) ||
      m.description.toLowerCase().includes(normalizedQuery) ||
      entry.category.toLowerCase().includes(normalizedQuery) ||
      (entry.coreSubsystem ?? '').toLowerCase().includes(normalizedQuery) ||
      entry.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
    );
  });

  const captureCoreSnapshot = (pluginId: string) => {
    const entry = coreCatalog.find((e) => e.id === pluginId);
    if (!entry) return;
    const settingsCfg = kernel.getPluginSettingsConfig(pluginId);
    const values = snapshot.pluginSettings?.[pluginId] as Record<string, unknown> | undefined;
    void autoCaptureComponentFeaturedImage(
      kernel,
      {
        kind: 'core-plugin',
        id: entry.id,
        title: entry.plugin.manifest.name,
        description: entry.plugin.manifest.description,
        version: entry.plugin.manifest.version,
        category: entry.coreSubsystem ?? entry.category,
        tags: entry.tags,
        permissions: entry.plugin.manifest.permissions,
        settingsFields: extractSettingsPreviewFields(settingsCfg?.schema, values),
      },
      { quiet: true, isAutoTrigger: true }
    );
  };

  const handleActivateInCorePro = async (pluginId: string) => {
    if (!canManage) return;
    setBusyId(pluginId);
    try {
      await kernel.activateModuleFromCorePro(pluginId);
      captureCoreSnapshot(pluginId);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlinkFromCorePro = async (pluginId: string) => {
    if (!canManage) return;
    setBusyId(pluginId);
    try {
      await kernel.unlinkModuleFromCorePro(pluginId, { deactivate: false });
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckCoreConflicts = async (pluginId: string) => {
    setCheckingId(pluginId);
    try {
      await kernel.previewCoreModuleActivation(pluginId, { linkToCorePro: true });
    } finally {
      setCheckingId(null);
    }
  };

  const handleInstallBundle = async (bundleId: string, pluginIds: readonly string[]) => {
    if (!canManage) return;
    setBundleBusyId(bundleId);
    try {
      const res = await kernel.activateCoreModulesBatchFromCorePro(pluginIds);
      for (const pid of [...res.activated, ...res.linkedExisting]) {
        captureCoreSnapshot(pid);
      }
      const added = res.activated.length + res.linkedExisting.length;
      const blockedCount = res.blocked.length + res.failed.length;
      kernel.notify({
        title:
          blockedCount > 0
            ? `Docked ${added} module${added === 1 ? '' : 's'} (${blockedCount} conflict review)`
            : added > 0
              ? `Docked ${added} Core SDK module${added === 1 ? '' : 's'} into Core Pro`
              : 'Core bundle already docked',
        description:
          blockedCount > 0
            ? 'Review the paused Core module conflicts in the notice dialog.'
            : added > 0
              ? 'New module tabs and settings are ready in the Core Pro vertical menu.'
              : 'All modules in this Core SDK bundle are already docked in Core Pro.',
        variant: blockedCount > 0 ? 'warning' : added > 0 ? 'success' : 'default',
      });
    } finally {
      setBundleBusyId(null);
    }
  };

  const handleActivateAllMissing = async () => {
    if (!canManage) return;
    const missing = coreCatalog
      .map((e) => e.id)
      .filter((id) => !dockedCoreSet.has(id));
    if (missing.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await kernel.activateCoreModulesBatchFromCorePro(missing);
      for (const pid of [...res.activated, ...res.linkedExisting]) {
        captureCoreSnapshot(pid);
      }
      const totalAdded = res.activated.length + res.linkedExisting.length;
      const blockedCount = res.blocked.length + res.failed.length;
      kernel.notify({
        title:
          blockedCount > 0
            ? `Docked ${totalAdded} Core modules (${blockedCount} paused for conflicts)`
            : `Docked ${totalAdded} Core SDK Pro modules`,
        description:
          blockedCount > 0
            ? 'Conflicting modules were paused safely to protect Core SDK stability.'
            : 'All Core Catalog modules are now running and available inside Core Pro.',
        variant: blockedCount > 0 ? 'warning' : 'success',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const statusTabs: Array<{ id: CoreCatalogStatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: coreCatalog.length },
    { id: 'docked', label: 'In Core Pro', count: dockedCount },
    { id: 'available', label: 'Available', count: availableCount },
    { id: 'global', label: 'Global Only', count: globalOnlyCount },
  ];

  const remainingToDock = coreCatalog.length - dockedCount;

  return (
    <div className="space-y-5">
      {/* Scope Visibility Rule Callout (matches ThemePluginHubPanel) */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
        <strong className="text-slate-900">How Core Pro Modules work:</strong> Modules installed or
        linked from this search panel appear in <strong>both</strong> Core Module settings and
        ValdevraCMS Core Pro&apos;s left menu (labeled with each module&apos;s name and curated
        tabs). Modules activated from the global <strong>Catalog &rarr; Core Module</strong> tab
        run inside Core SDK globally unless you link them here.
      </div>

      {/* Summary Header & Bulk Activate */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-slate-800 shrink-0" aria-hidden="true" />
            <p className="text-xs font-bold text-slate-900">
              Core SDK Pro Modules · {dockedCount} in Core Pro · {globalOnlyCount} Global Only ·{' '}
              {availableCount} Available
            </p>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Activating a module adds live Core SDK capabilities (services, commands, and lifecycle
            hooks) and docks its full configuration directly into Core Pro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setConflictReport(kernel.verifyCoreStackConflicts())}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Verify Core Conflicts</span>
          </button>
          {canManage && remainingToDock > 0 ? (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleActivateAllMissing()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {bulkBusy ? 'Docking...' : `Install & Dock All (${remainingToDock})`}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {conflictReport ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {conflictReport.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
              )}
              <span className="font-semibold text-slate-900">
                Core Conflict Guard: {conflictReport.valid ? 'Conflict-Free' : 'Conflicts Detected'} ·{' '}
                {conflictReport.activeCoreModuleCount} Active
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConflictReport(null)}
              className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <p className="px-4 py-2.5 text-slate-600">{conflictReport.summary}</p>
          {conflictReport.blockingConflicts.length > 0 || conflictReport.warnings.length > 0 ? (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {[...conflictReport.blockingConflicts, ...conflictReport.warnings].map((c) => (
                <div key={c.id} className="px-4 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{c.title}</span>
                    <span
                      className={`font-mono text-[10px] uppercase font-semibold ${
                        c.severity === 'block' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {c.scope} · {c.severity}
                    </span>
                  </div>
                  <p className="text-slate-600">{c.reason}</p>
                  <p className="text-[11px] text-slate-500">Fix: {c.recommendation}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 1-Click Core SDK Pro Bundles */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              1-Click Core SDK Pro Bundles
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            {CORE_PLUGIN_BUNDLES.length} curated suites
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {CORE_PLUGIN_BUNDLES.map((bundle) => {
            const dockedInBundle = bundle.pluginIds.filter((id) => dockedCoreSet.has(id)).length;
            const totalInBundle = bundle.pluginIds.length;
            const allDocked = dockedInBundle === totalInBundle;
            const isWorking = bundleBusyId === bundle.id;

            return (
              <div
                key={bundle.id}
                data-core-bundle={bundle.id}
                className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="min-w-0 text-xs font-bold text-slate-900">{bundle.name}</p>
                    <span
                      className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums whitespace-nowrap ${
                        allDocked ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {dockedInBundle}/{totalInBundle} in Core Pro
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-500">{bundle.tagline}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{bundle.description}</p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <span className="font-mono text-[10px] text-slate-400 truncate">
                    {bundle.pluginIds.length} Core SDK modules
                  </span>
                  {allDocked ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Suite Active in Core Pro
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canManage || isWorking}
                      onClick={() => void handleInstallBundle(bundle.id, bundle.pluginIds)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <Plug className="h-3 w-3" aria-hidden="true" />
                      <span>{isWorking ? 'Activating...' : 'Install Suite'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Search + Status + Category Filter Controls */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search Core SDK Pro modules"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Core SDK Pro modules by subsystem, feature, or tag..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear Core module search"
                onClick={() => setQuery('')}
                className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            role="tablist"
            aria-label="Filter Core SDK modules by Core Pro docking status"
            className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 shrink-0"
          >
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <CatalogSnapshotBar
        kernel={kernel}
        kind="core-plugin"
        label="Core Modules"
        items={coreCatalog.map((entry) => {
          const settingsCfg = kernel.getPluginSettingsConfig(entry.id);
          const values = snapshot.pluginSettings?.[entry.id] as Record<string, unknown> | undefined;
          return {
            kind: 'core-plugin' as const,
            id: entry.id,
            title: entry.plugin.manifest.name,
            description: entry.plugin.manifest.description,
            version: entry.plugin.manifest.version,
            category: entry.coreSubsystem ?? entry.category,
            tags: entry.tags,
            permissions: entry.plugin.manifest.permissions,
            settingsFields: extractSettingsPreviewFields(settingsCfg?.schema, values),
          };
        })}
        snapshots={snapshots}
      />

      {/* Filtered Core SDK Pro Module Cards */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-600">
          No Core SDK Pro modules match your current search or filter{query ? ` for "${query}"` : ''}.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredEntries.map((entry) => {
            const { plugin } = entry;
            const isActive = activeCoreSet.has(entry.id);
            const isDocked = dockedCoreSet.has(entry.id);
            const isBusy = busyId === entry.id;
            const settingsCfg = kernel.getPluginSettingsConfig(entry.id);
            const values = snapshot.pluginSettings?.[entry.id] as Record<string, unknown> | undefined;
            const coreSnapInput = {
              kind: 'core-plugin' as const,
              id: entry.id,
              title: entry.plugin.manifest.name,
              description: entry.plugin.manifest.description,
              version: entry.plugin.manifest.version,
              category: entry.coreSubsystem ?? entry.category,
              tags: entry.tags,
              permissions: entry.plugin.manifest.permissions,
              settingsFields: extractSettingsPreviewFields(settingsCfg?.schema, values),
            };
            const coreSnapRec = snapshots[buildSnapshotKey('core-plugin', entry.id)];

            return (
              <div
                key={entry.id}
                data-core-catalog-card={entry.id}
                className={`rounded-lg border p-4 flex flex-col justify-between gap-3 ${
                  isDocked
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : isActive
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-2">
                  <FeaturedImageBanner
                    kernel={kernel}
                    input={coreSnapInput}
                    snapshotRecord={coreSnapRec}
                    compact
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {plugin.manifest.name}{' '}
                        <span className="font-mono text-[10px] font-normal text-slate-400">
                          v{plugin.manifest.version}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {entry.coreSubsystem ?? entry.category} ·{' '}
                        {isDocked ? (
                          <span className="font-semibold text-emerald-700">
                            Active via Core Pro · In menu
                          </span>
                        ) : isActive ? (
                          <span className="font-semibold text-amber-700">
                            Active via Core Catalog · Global only
                          </span>
                        ) : (
                          'Available in Core Catalog'
                        )}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {plugin.manifest.description}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400 truncate">
                    {entry.id}
                    {plugin.manifest.exclusiveDomain
                      ? ` · domain:${plugin.manifest.exclusiveDomain}`
                      : ''}
                    {plugin.manifest.conflicts && Object.keys(plugin.manifest.conflicts).length > 0
                      ? ` · conflicts:${Object.keys(plugin.manifest.conflicts).join(',')}`
                      : ''}
                    {` · ${entry.tags.join(' · ')}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isDocked ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenCorePlugin(entry.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          <span>Open Settings</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!canManage || isBusy}
                          title="Remove tab from Core Pro menu (keeps module active globally in Core SDK)"
                          onClick={() => void handleUnlinkFromCorePro(entry.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                        >
                          <Unlink className="h-3 w-3" aria-hidden="true" />
                          <span>{isBusy ? 'Updating...' : 'Unlink'}</span>
                        </button>
                      </>
                    ) : isActive ? (
                      <button
                        type="button"
                        disabled={!canManage || isBusy}
                        aria-label={`Link ${plugin.manifest.name} into Core Pro`}
                        onClick={() => void handleActivateInCorePro(entry.id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Linking...' : 'Link into Core Pro'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canManage || isBusy}
                        aria-label={`Install and activate ${plugin.manifest.name} in Core Pro`}
                        onClick={() => void handleActivateInCorePro(entry.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                      >
                        <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Installing...' : 'Install & Activate'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={checkingId === entry.id}
                      aria-label={`Check Core conflicts for ${plugin.manifest.name}`}
                      title="Run dry-run Core SDK Pro & module conflict verification"
                      onClick={() => void handleCheckCoreConflicts(entry.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      <span>{checkingId === entry.id ? 'Checking...' : 'Check'}</span>
                    </button>
                  </div>

                  <span className="font-mono text-[10px] text-slate-400">
                    Core SDK Pro
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
