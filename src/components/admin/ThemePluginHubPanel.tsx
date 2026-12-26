import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  Link2,
  Plug,
  PowerOff,
  RotateCcw,
  Search,
  Sparkles,
  Unlink,
  Wand2,
  X,
} from '@/src/valdevra/iconsReact';
import { safeParseSettingsSchema, type ValdevraTheme } from '@cmsvaldevra/sdk';
import {
  BUSINESS_PLUGIN_BUNDLES,
  getRequiredPluginIdsForTheme,
  getThemeRecipe,
  isMasterPluginId,
} from '@/src/catalog/themeRecipes';
import { useValdevraStore } from '@/src/core/store';
import { SchemaFieldControl, inspectZodObject } from './SchemaForm';
import { buildPluginSettingsSections, partitionAdvancedKeys } from './extensionSettingsSections';
import { SocialMasterModuleTabsPanel } from './SocialMasterModuleTabsPanel';

type HubStatusFilter = 'all' | 'linked' | 'available' | 'global';

interface ThemePluginHubPanelProps {
  theme: ValdevraTheme;
  canManage: boolean;
  onJumpToSection: (sectionId: string) => void;
}

export function ThemePluginHubPanel({
  theme,
  canManage,
  onJumpToSection,
}: ThemePluginHubPanelProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<HubStatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);

  const catalog = useMemo(() => (kernel ? kernel.getPluginCatalog() : []), [kernel]);
  const installableCatalog = useMemo(
    () => catalog.filter((entry) => !entry.isCore && entry.id !== 'valdevra-core-pro'),
    [catalog]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const entry of installableCatalog) {
      set.add(entry.category);
    }
    return ['All', ...Array.from(set)];
  }, [installableCatalog]);

  if (!kernel || !snapshot) {
    return (
      <p className="text-xs text-slate-500">
        Runtime unavailable. Open this drawer inside the live Admin Studio to manage theme-linked plugins.
      </p>
    );
  }

  const themeId = theme.manifest.id;
  const projectBucket = activeProjectId ? snapshot.projectData?.[activeProjectId] : undefined;
  const enabledSet = new Set(
    activeProjectId && projectBucket ? projectBucket.enabledPlugins : snapshot.enabledPlugins
  );
  const userPluginSet = new Set(
    activeProjectId && projectBucket
      ? [...(projectBucket.installedPlugins ?? []), ...(projectBucket.enabledPlugins ?? [])]
      : kernel.getUserPluginIds()
  );
  const linkedIds =
    (activeProjectId && projectBucket
      ? projectBucket.themeLinkedPlugins?.[themeId]
      : snapshot.themeLinkedPlugins?.[themeId]) ?? [];
  const linkedSet = new Set(linkedIds.filter((id) => enabledSet.has(id)));
  const globalOnlyCount = installableCatalog.filter(
    (entry) => enabledSet.has(entry.id) && !linkedSet.has(entry.id)
  ).length;
  const availableCount = installableCatalog.length - linkedSet.size - globalOnlyCount;

  const recipe = getThemeRecipe(themeId);
  const requiredIds = getRequiredPluginIdsForTheme(themeId);
  const missingRequiredIds = requiredIds.filter((id) => !linkedSet.has(id));

  const normalizedQuery = query.trim().toLowerCase();
  const visiblePlugins = installableCatalog.filter((entry) => {
    const isLinked = linkedSet.has(entry.id);
    const isGlobalOnly = enabledSet.has(entry.id) && !isLinked;
    if (statusFilter === 'linked' && !isLinked) return false;
    if (statusFilter === 'global' && !isGlobalOnly) return false;
    if (statusFilter === 'available' && (isLinked || isGlobalOnly)) return false;
    if (selectedCategory !== 'All' && entry.category !== selectedCategory) return false;
    if (!normalizedQuery) return true;
    const m = entry.plugin.manifest;
    return (
      m.name.toLowerCase().includes(normalizedQuery) ||
      m.id.toLowerCase().includes(normalizedQuery) ||
      m.description.toLowerCase().includes(normalizedQuery) ||
      entry.category.toLowerCase().includes(normalizedQuery) ||
      entry.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
    );
  });

  const handleActivateInTheme = async (pluginId: string) => {
    if (!canManage) return;
    setBusyId(pluginId);
    try {
      if (activeProjectId) {
        await kernel.activatePluginFromThemeInProject(activeProjectId, themeId, pluginId);
      } else {
        await kernel.activatePluginFromTheme(themeId, pluginId);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlink = async (pluginId: string, deactivate = false) => {
    if (!canManage) return;
    setBusyId(pluginId);
    try {
      if (activeProjectId) {
        await kernel.unlinkPluginFromThemeInProject(activeProjectId, themeId, pluginId, {
          deactivate,
        });
      } else {
        await kernel.unlinkPluginFromTheme(themeId, pluginId, { deactivate });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleInstallRecommended = async () => {
    if (!canManage || !recipe) return;
    setBulkBusy('install');
    try {
      const targetIds =
        requiredIds.length > 0 ? requiredIds : recipe.plugins.map((p) => p.id);
      if (activeProjectId) {
        for (const pid of targetIds) {
          await kernel.activatePluginFromThemeInProject(activeProjectId, themeId, pid);
        }
      } else {
        await kernel.installRecommendedPluginsForTheme(themeId, targetIds);
      }
    } finally {
      setBulkBusy(null);
    }
  };

  const handleInstallBundle = async (bundleId: string, pluginIds: readonly string[]) => {
    if (!canManage) return;
    setBulkBusy(`bundle:${bundleId}`);
    try {
      const targetIds = pluginIds.filter((id) => !linkedSet.has(id));
      if (targetIds.length > 0) {
        if (activeProjectId) {
          for (const pid of targetIds) {
            await kernel.activatePluginFromThemeInProject(activeProjectId, themeId, pid);
          }
        } else {
          await kernel.installRecommendedPluginsForTheme(themeId, targetIds);
        }
      }
    } finally {
      setBulkBusy(null);
    }
  };

  const handleApplyDemo = async () => {
    if (!canManage || !recipe) return;
    setBulkBusy('demo');
    try {
      if (missingRequiredIds.length > 0) {
        if (activeProjectId) {
          for (const pid of missingRequiredIds) {
            await kernel.activatePluginFromThemeInProject(activeProjectId, themeId, pid);
          }
        } else {
          await kernel.installRecommendedPluginsForTheme(themeId, missingRequiredIds);
        }
      }
      if (activeProjectId) {
        await kernel.applyThemeDemoConfigInProject(
          activeProjectId,
          themeId,
          recipe.demoThemeCustomizer,
          recipe.demoPluginSettings
        );
      } else {
        await kernel.applyThemeDemoConfig(
          themeId,
          recipe.demoThemeCustomizer,
          recipe.demoPluginSettings
        );
      }
    } finally {
      setBulkBusy(null);
    }
  };

  const statusTabs: Array<{ id: HubStatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: installableCatalog.length },
    { id: 'linked', label: 'Linked', count: linkedSet.size },
    { id: 'available', label: 'Available', count: availableCount },
    { id: 'global', label: 'Global Only', count: globalOnlyCount },
  ];

  return (
    <div className="space-y-5">
      {/* Scope Visibility Rule Callout */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
        <strong className="text-slate-900">How Theme-Linked Plugins work:</strong> Plugins activated
        from this panel appear in <strong>both</strong> Plugin Settings and this theme&apos;s left menu
        (labeled with the plugin&apos;s name). Plugins activated from the global{' '}
        <strong>Plugins</strong> page stay strictly inside Plugin Settings unless you link them here.
      </div>

      {/* Recommended Plugins & Demo Setup Card (when recipe exists for this theme) */}
      {recipe ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                {recipe.headline}
              </h4>
              <p className="text-[11px] text-slate-600 leading-relaxed">{recipe.summary}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {requiredIds.length > 0 ? (
              <button
                type="button"
                disabled={!canManage || bulkBusy !== null || missingRequiredIds.length === 0}
                onClick={() => void handleInstallRecommended()}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                {bulkBusy === 'install'
                  ? 'Installing...'
                  : missingRequiredIds.length === 0
                    ? `All ${requiredIds.length} Required Active in Theme`
                    : `Install & Activate ${missingRequiredIds.length} Required`}
              </button>
            ) : null}

            <button
              type="button"
              disabled={!canManage || bulkBusy !== null}
              onClick={() => void handleApplyDemo()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
              {bulkBusy === 'demo' ? 'Applying Demo...' : recipe.demoLabel}
            </button>
          </div>

          <ul className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {recipe.plugins.map((spec) => {
              const catEntry = catalog.find((c) => c.id === spec.id);
              if (!catEntry) return null;
              const isLinked = linkedSet.has(spec.id);
              const isGlobalActive = enabledSet.has(spec.id) && !isLinked;
              const isBusy = busyId === spec.id;

              return (
                <li key={spec.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {catEntry.plugin.manifest.name}{' '}
                      <span className="font-normal text-[11px] text-slate-500">
                        · {isMasterPluginId(spec.id) ? 'Master · ' : ''}
                        {spec.role === 'required' ? 'Required' : 'Optional'}
                        {isLinked ? ' · In theme menu' : isGlobalActive ? ' · Active globally' : ''}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{spec.reason}</p>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5">
                    {isLinked ? (
                      <button
                        type="button"
                        onClick={() => onJumpToSection(`linked-plugin:${spec.id}`)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Settings
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canManage || isBusy}
                        onClick={() => void handleActivateInTheme(spec.id)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        {isBusy ? 'Working...' : isGlobalActive ? 'Link to Theme' : 'Activate'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {/* Universal 1-Click Business Starter Bundles (works for EVERY active theme) */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
            Business Starter Bundles
          </h4>
          <span className="text-[11px] text-slate-500">
            1-click install into {theme.manifest.name}
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {BUSINESS_PLUGIN_BUNDLES.map((bundle) => {
            const linkedInBundle = bundle.pluginIds.filter((id) => linkedSet.has(id)).length;
            const remaining = bundle.pluginIds.length - linkedInBundle;
            const isWorking = bulkBusy === `bundle:${bundle.id}`;

            return (
              <div
                key={bundle.id}
                className="rounded-md border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{bundle.name}</p>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                      {linkedInBundle}/{bundle.pluginIds.length} linked
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{bundle.summary}</p>
                </div>
                <div>
                  <button
                    type="button"
                    disabled={!canManage || bulkBusy !== null || remaining === 0}
                    onClick={() => void handleInstallBundle(bundle.id, bundle.pluginIds)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:cursor-default ${
                      remaining === 0
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-900 hover:text-white hover:border-slate-900 disabled:opacity-45'
                    }`}
                  >
                    {remaining === 0 ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Bundle Active in Theme
                      </>
                    ) : isWorking ? (
                      'Installing bundle...'
                    ) : (
                      <>
                        <Plug className="h-3 w-3" aria-hidden="true" />
                        Install {remaining} {remaining === 1 ? 'Plugin' : 'Plugins'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Searchable Full Catalog Database (universal for ALL themes) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-900">
            Search Plugin Catalog Database
          </h4>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {linkedSet.size} linked · {visiblePlugins.length} of {installableCatalog.length} catalog plugins
          </span>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plugins by name, category, or tag (e.g. booking, pricing, gdpr)..."
            aria-label={`Search plugin catalog for ${theme.manifest.name}`}
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear plugin search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Status filter tabs */}
        <div
          role="tablist"
          aria-label="Filter plugins by installation status"
          className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1"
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
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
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

        {/* Wrapped Category filter bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Catalog List */}
        {visiblePlugins.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">
            No catalog plugins match the current filters{query ? ` for "${query}"` : ''}.
          </p>
        ) : (
          <div className="space-y-2">
            {visiblePlugins.map((entry) => {
              const m = entry.plugin.manifest;
              const isEnabled = enabledSet.has(entry.id);
              const isLinked = linkedSet.has(entry.id);
              const inAccount = userPluginSet.has(entry.id);
              const isBusy = busyId === entry.id;

              return (
                <div
                  key={entry.id}
                  className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {m.name}{' '}
                      <span className="font-mono text-[10px] font-normal text-slate-400">
                        v{m.version}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {entry.category} ·{' '}
                      {isLinked ? (
                        <span className="font-semibold text-emerald-700">
                          Active via Theme · In menu
                        </span>
                      ) : isEnabled ? (
                        <span className="font-semibold text-amber-700">
                          Active via Plugins page · Global only
                        </span>
                      ) : inAccount ? (
                        'In account · Inactive'
                      ) : (
                        'Available in Catalog'
                      )}
                    </p>
                    <p className="text-[11px] text-slate-600 line-clamp-2">{m.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isLinked ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onJumpToSection(`linked-plugin:${entry.id}`)}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          Open Settings
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!canManage || isBusy}
                          title="Remove tab from theme menu (keeps plugin active globally)"
                          onClick={() => void handleUnlink(entry.id, false)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                        >
                          <Unlink className="h-3 w-3" aria-hidden="true" />
                          Unlink
                        </button>
                      </>
                    ) : isEnabled ? (
                      <button
                        type="button"
                        disabled={!canManage || isBusy}
                        onClick={() => void handleActivateInTheme(entry.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        {isBusy ? 'Linking...' : 'Link into Theme'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canManage || isBusy}
                        onClick={() => void handleActivateInTheme(entry.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        <Plug className="h-3 w-3" aria-hidden="true" />
                        {isBusy
                          ? 'Activating...'
                          : inAccount
                            ? 'Activate in Theme'
                            : 'Install & Activate'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface LinkedPluginSettingsPanelProps {
  theme: ValdevraTheme;
  pluginId: string;
  canManage: boolean;
  onJumpToHub: () => void;
  onJumpToSection?: (sectionId: string) => void;
}

export function LinkedPluginSettingsPanel({
  theme,
  pluginId,
  canManage,
  onJumpToHub,
  onJumpToSection,
}: LinkedPluginSettingsPanelProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const [activeSubTab, setActiveSubTab] = useState<string>('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const plugin = kernel?.getPluginById(pluginId) ?? kernel?.getCatalogPluginEntry(pluginId)?.plugin;
  const settingsCfg = kernel?.getPluginSettingsConfig(pluginId) ?? null;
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

  const serialized = JSON.stringify(currentValues);
  const [prevSerialized, setPrevSerialized] = useState(serialized);
  const [draft, setDraft] = useState<Record<string, unknown>>(currentValues);

  if (serialized !== prevSerialized) {
    setPrevSerialized(serialized);
    setDraft(currentValues);
    setErrorMsg(null);
  }

  const allFields = useMemo(
    () => (settingsCfg ? inspectZodObject(settingsCfg.schema) : []),
    [settingsCfg]
  );

  const fieldMap = useMemo(() => {
    const map = new Map(allFields.map((f) => [f.key, f]));
    return map;
  }, [allFields]);

  const subSections = useMemo(
    () =>
      buildPluginSettingsSections(
        pluginId,
        allFields.map((f) => f.key),
        { includeManifestPanel: false }
      ),
    [pluginId, allFields]
  );

  if (!kernel || !snapshot || !plugin) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
        Plugin <code className="font-mono">{pluginId}</code> is no longer available.
      </div>
    );
  }

  const resolvedSubId = subSections.some((s) => s.id === activeSubTab)
    ? activeSubTab
    : (subSections[0]?.id ?? '');
  const activeSub = subSections.find((s) => s.id === resolvedSubId) ?? subSections[0];
  const visibleFields = activeSub
    ? activeSub.fieldKeys.map((k) => fieldMap.get(k)).filter((f): f is NonNullable<typeof f> => Boolean(f))
    : allFields;

  const { standardKeys: visibleStandardKeys, advancedKeys: visibleAdvancedKeys } =
    partitionAdvancedKeys(
      visibleFields.map((f) => f.key),
      'plugin',
      pluginId
    );
  const standardFields = visibleStandardKeys
    .map((k) => fieldMap.get(k))
    .filter((f): f is NonNullable<typeof f> => Boolean(f));
  const advancedFields = visibleAdvancedKeys
    .map((k) => fieldMap.get(k))
    .filter((f): f is NonNullable<typeof f> => Boolean(f));

  const dirtyCount = allFields.filter(
    (f) => JSON.stringify(draft[f.key]) !== JSON.stringify(currentValues[f.key])
  ).length;

  const handleSave = async () => {
    if (!canManage || !settingsCfg) return;
    const parsed = safeParseSettingsSchema(settingsCfg.schema, draft);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const badKey = typeof issue?.path[0] === 'string' ? issue.path[0] : undefined;
      if (badKey && partitionAdvancedKeys([badKey], 'plugin', pluginId).advancedKeys.length > 0) {
        setAdvancedOpen(true);
      }
      setErrorMsg(issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid settings values.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      if (activeProjectId) {
        await kernel.configurePluginInProject(
          activeProjectId,
          settingsCfg.id,
          parsed.data as Record<string, unknown>
        );
      } else {
        await kernel.updatePluginSettings(settingsCfg.id, parsed.data as Record<string, unknown>);
      }
      kernel.notify({
        title: `${plugin.manifest.name} updated`,
        description: `Synced plugin settings from inside ${theme.manifest.name}.`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save plugin settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canManage || !settingsCfg) return;
    const defs = (settingsCfg.defaults ?? {}) as Record<string, unknown>;
    setDraft(defs);
    setSaving(true);
    try {
      if (activeProjectId) {
        await kernel.configurePluginInProject(activeProjectId, settingsCfg.id, defs);
      } else {
        await kernel.updatePluginSettings(settingsCfg.id, defs);
      }
      kernel.notify({
        title: `${plugin.manifest.name} reset`,
        description: 'Restored default plugin configuration.',
        variant: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUnlink = async (deactivate: boolean) => {
    if (!canManage) return;
    if (activeProjectId) {
      await kernel.unlinkPluginFromThemeInProject(activeProjectId, theme.manifest.id, pluginId, {
        deactivate,
      });
    } else {
      await kernel.unlinkPluginFromTheme(theme.manifest.id, pluginId, { deactivate });
    }
    onJumpToHub();
  };

  return (
    <div className="space-y-4">
      {/* Explicit Plugin Source Attribution Banner */}
      <div className="rounded-lg border border-sky-200 bg-sky-50/75 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
              <Plug className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Plugin Settings · From {plugin.manifest.name}
            </p>
            <p className="mt-0.5 text-[11px] text-sky-900/80 leading-relaxed">
              This menu tab belongs to{' '}
              <code className="font-mono font-semibold">{plugin.manifest.id}</code> (v
              {plugin.manifest.version}) activated inside{' '}
              <strong>{theme.manifest.name}</strong>. Changes automatically stay in sync with the
              global Plugins settings page.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {((activeProjectId && projectBucket
            ? projectBucket.themeLinkedPlugins?.[theme.manifest.id]
            : snapshot.themeLinkedPlugins?.[theme.manifest.id]) ?? []
          ).includes(pluginId) ? (
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void handleUnlink(false)}
              className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
            >
              <Unlink className="h-3 w-3" aria-hidden="true" />
              Unlink from Theme
            </button>
          ) : (
            <span className="text-[11px] font-medium text-sky-900">
              Active plugin loaded automatically in Theme Settings
            </span>
          )}
          <button
            type="button"
            disabled={!canManage}
            onClick={() => void handleUnlink(true)}
            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-45 cursor-pointer"
          >
            <PowerOff className="h-3 w-3" aria-hidden="true" />
            Deactivate Plugin
          </button>
        </div>
      </div>

      {!settingsCfg || allFields.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
          {plugin.manifest.name} does not declare configurable Zod settings fields.
        </p>
      ) : (
        <>
          {/* Nested Plugin Sub-Section Tabs when >1 curated group */}
          {subSections.length > 1 ? (
            <div
              role="tablist"
              aria-label={`${plugin.manifest.name} setting groups`}
              className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5"
            >
              {subSections.map((sub) => {
                const active = sub.id === resolvedSubId;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveSubTab(sub.id)}
                    className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {sub.label} ({sub.fieldKeys.length})
                  </button>
                );
              })}
            </div>
          ) : null}

          {errorMsg ? (
            <p
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {errorMsg}
            </p>
          ) : null}

          <fieldset disabled={!canManage || saving} className="space-y-4 disabled:opacity-70">
            {standardFields.length > 0 ? (
              standardFields.map((field) => (
                <SchemaFieldControl
                  key={field.key}
                  field={field}
                  value={draft[field.key]}
                  isDirty={JSON.stringify(draft[field.key]) !== JSON.stringify(currentValues[field.key])}
                  onChange={(nextVal) =>
                    setDraft((prev) => ({
                      ...prev,
                      [field.key]: nextVal,
                    }))
                  }
                />
              ))
            ) : (
              <p className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5 text-[11px] text-slate-600">
                All configurable fields in this group are under Advanced Settings below.
              </p>
            )}

            {/* Collapsible Advanced Settings Section (hidden by default) */}
            <div className="border-t border-slate-200 pt-3">
              <button
                type="button"
                data-testid="linked-plugin-advanced-toggle"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((prev) => !prev)}
                className="inline-flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <span>
                  {advancedOpen ? 'Hide Advanced Settings' : 'Show Advanced Settings'}
                  {advancedFields.length > 0 ? (
                    <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-500 tabular-nums">
                      ({advancedFields.length})
                    </span>
                  ) : null}
                </span>
                {advancedOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                )}
              </button>

              {advancedOpen ? (
                <div
                  data-testid="linked-plugin-advanced-panel"
                  className="mt-3 space-y-4 rounded-md border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  {advancedFields.map((field) => (
                    <SchemaFieldControl
                      key={field.key}
                      field={field}
                      value={draft[field.key]}
                      isDirty={JSON.stringify(draft[field.key]) !== JSON.stringify(currentValues[field.key])}
                      onChange={(nextVal) =>
                        setDraft((prev) => ({
                          ...prev,
                          [field.key]: nextVal,
                        }))
                      }
                    />
                  ))}

                  <div className="space-y-1.5 border-t border-slate-200/80 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Live Synced JSON Config
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            void navigator.clipboard.writeText(JSON.stringify(draft, null, 2));
                            setCopiedJson(true);
                            setTimeout(() => setCopiedJson(false), 1800);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        {copiedJson ? (
                          <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        )}
                        {copiedJson ? 'Copied' : 'Copy JSON'}
                      </button>
                    </div>
                    <pre className="max-h-36 overflow-auto rounded border border-slate-200 bg-white p-2.5 font-mono text-[10px] text-slate-700">
                      {JSON.stringify(draft, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : null}
            </div>
          </fieldset>

          {/* Inline Plugin Save / Reset Action Bar */}
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white pt-3 pb-1">
            <span className="text-[11px] text-slate-500 tabular-nums">
              {dirtyCount > 0
                ? `${dirtyCount} unsaved plugin ${dirtyCount === 1 ? 'change' : 'changes'}`
                : 'Synced with plugin settings'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canManage || saving}
                onClick={() => void handleReset()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                disabled={!canManage || saving}
                onClick={() => void handleSave()}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                {saving ? 'Saving...' : `Save ${plugin.manifest.name}`}
              </button>
            </div>
          </div>
        </>
      )}

      {pluginId === 'valdevra-social-master' ? (
        <SocialMasterModuleTabsPanel
          canManage={canManage}
          onOpenModuleTab={
            onJumpToSection ? (moduleId) => onJumpToSection(`social-module:${moduleId}`) : undefined
          }
        />
      ) : null}
    </div>
  );
}
