import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Download,
  FileText,
  Gauge,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Network,
  Package,
  Palette,
  Play,
  Plug,
  PowerOff,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Upload,
  Webhook,
  XCircle,
  Zap,
} from '@/src/valdevra/iconsReact';
import { API_VERSION, type ValdevraComplianceReport, type VwfHealthReport } from '@cmsvaldevra/sdk';
import { checkPluginCompliance } from '@/src/core/compliance';
import type { CoreConflictAuditReport } from '@/src/core/coreConflictGuard';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveProjectBackTarget } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import {
  CORE_ADMIN_PRO_DEFAULTS,
  CORE_CONTENT_PRO_DEFAULTS,
  CORE_MESH_PRO_DEFAULTS,
  CORE_PRO_DEFAULTS,
  CORE_PRO_PLUGIN_ID,
  CORE_PRO_REGISTERED_BLOCKS,
  CORE_PRO_SECTIONS,
  CORE_PRO_VERSION,
  CORE_SECURITY_PRO_DEFAULTS,
  LEGACY_CORE_PLUGIN_IDS,
  type CoreProIconName,
  coreAdminProSchema,
  coreContentProSchema,
  coreMeshProSchema,
  coreProPlugin,
  coreProUnifiedSchema,
  coreSecurityProSchema,
  resolveCoreProSettings,
} from '@/src/modules/core-pro';
import { CoreDockedModulePanel } from './CoreDockedModulePanel';
import { CoreObservabilityPanel } from './CoreObservabilityPanel';
import { CoreProCatalogPanel } from './CoreProCatalogPanel';
import { CoreProNpmLibrariesSection } from './CoreProNpmLibrariesSection';
import { SchemaForm } from './SchemaForm';

const SECTION_ICONS: Record<CoreProIconName, React.ComponentType<{ className?: string }>> = {
  LayoutGrid,
  Cpu,
  FileText,
  ShieldCheck,
  Network,
  Package,
  Activity,
  Lock,
  Puzzle,
};

const CORE_MODULE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'valdevra-core-i18n-pro': Globe,
  'valdevra-core-search-pro': Search,
  'valdevra-core-revisions-pro': FileText,
  'valdevra-core-schema-architect': Layers,
  'valdevra-core-media-pro': ImageIcon,
  'valdevra-core-scheduler-pro': Clock,
  'valdevra-core-cache-pro': Zap,
  'valdevra-core-backup-snapshots': Archive,
  'valdevra-core-rbac-audit-pro': ShieldCheck,
  'valdevra-core-content-shield': ShieldAlert,
  'valdevra-core-rate-shield': Gauge,
  'valdevra-core-webhooks-pro': Webhook,
  'valdevra-core-telemetry-profiler': Activity,
  'valdevra-core-workflow-stages': GitBranch,
  'valdevra-core-theme-token-bridge': Palette,
  'valdevra-core-cli-sync': Terminal,
};

function navigateAdmin(path: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: path }));
  }
}

function downloadJson(filename: string, data: unknown) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface CoreProViewProps {
  initialSection?: string;
  embedded?: boolean;
  onCloseEmbedded?: () => void;
}

export function CoreProView({
  initialSection = 'overview',
  embedded = false,
}: CoreProViewProps) {
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const navigateAdminScoped = (path: string) => {
    if (activeProjectId) {
      if (path === '/admin/plugins') return navigateAdmin(cmsRoutes.projectPlugins(activeProjectId));
      if (path === '/admin/themes') return navigateAdmin(cmsRoutes.projectThemes(activeProjectId));
      if (path === '/admin/content') return navigateAdmin(cmsRoutes.projectContent(activeProjectId));
      if (path === '/admin/media') return navigateAdmin(cmsRoutes.projectMedia(activeProjectId));
      if (path === '/admin/users') return navigateAdmin(cmsRoutes.projectSection(activeProjectId, 'users'));
      if (path === '/admin/settings') return navigateAdmin(cmsRoutes.projectSection(activeProjectId, 'settings'));
      if (path === '/admin/health') return navigateAdmin(cmsRoutes.project(activeProjectId));
    }
    navigateAdmin(path);
  };
  const search = useValdevraSearch();
  const queryParams = useMemo(() => parseQueryString(search), [search]);
  const [prevInitialSection, setPrevInitialSection] = useState<string>(initialSection);
  const [activeSection, setActiveSection] = useState<string>(initialSection);
  if (initialSection !== prevInitialSection) {
    setPrevInitialSection(initialSection);
    setActiveSection(initialSection);
  }
  const selectSection = (sectionId: string) => {
    setActiveSection(sectionId);
    if (!embedded) {
      navigateWithValdevra(
        activeProjectId
          ? cmsRoutes.projectCore(activeProjectId, sectionId)
          : cmsRoutes.core(sectionId)
      );
    }
  };
  const backTarget = queryParams.from
    ? resolveProjectBackTarget(
        queryParams.from,
        activeProjectId,
        activeProjectId
          ? { label: 'Project Plugins', href: cmsRoutes.projectPlugins(activeProjectId) }
          : { label: 'My Plugins', href: cmsRoutes.plugins() }
      )
    : null;
  // Vertical icon-only menu by default; user can expand to view full text labels
  const [railExpanded, setRailExpanded] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [confirmDeactivateNonCore, setConfirmDeactivateNonCore] = useState(false);
  const [meshBusy, setMeshBusy] = useState(false);
  const [meshQuery, setMeshQuery] = useState('');
  const [meshFilter, setMeshFilter] = useState<'all' | 'active' | 'quarantined'>('all');
  const [meshRefreshEpoch, setMeshRefreshEpoch] = useState(0);
  const [lastBatchSummary, setLastBatchSummary] = useState<string | null>(null);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [coreConflictReport, setCoreConflictReport] = useState<CoreConflictAuditReport | null>(null);
  const [healthReport, setHealthReport] = useState<VwfHealthReport | null>(null);
  const [healthRunning, setHealthRunning] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [formEpoch, setFormEpoch] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveSettings = useMemo(
    () => resolveCoreProSettings(snapshot?.pluginSettings),
    [snapshot?.pluginSettings]
  );

  const meshReport = useMemo(() => {
    if (!kernel || !snapshot) return null;
    void meshRefreshEpoch;
    void snapshot.revision;
    return kernel.getPluginMeshReport();
  }, [kernel, snapshot, meshRefreshEpoch]);

  const valdevraSummary = useMemo(() => {
    if (!kernel || !snapshot) return null;
    void meshRefreshEpoch;
    void snapshot.revision;
    return kernel.getValdevraCoreRuntimeSummary();
  }, [kernel, snapshot, meshRefreshEpoch]);

  if (!kernel || !snapshot || !meshReport || !valdevraSummary) return null;

  const canManage = kernel.can('settings:write');
  const trackedDisposals = kernel.disposal.getCount(CORE_PRO_PLUGIN_ID);
  const registeredCorePlugin = kernel.getPluginById(CORE_PRO_PLUGIN_ID) ?? coreProPlugin;
  const activeCoreSet = new Set(snapshot.enabledCorePlugins ?? []);
  const activeCoreEntries = (snapshot.enabledCorePlugins ?? [])
    .map((pid) => kernel.getCoreCatalogEntry(pid))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const dockedCoreEntries = (snapshot.coreLinkedModules ?? [])
    .filter((pid) => activeCoreSet.has(pid))
    .map((pid) => kernel.getCoreCatalogEntry(pid))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const activeCoreEntry = activeCoreEntries.find((entry) => entry.id === activeSection);
  const currentSectionSpec = activeCoreEntry
    ? {
        id: activeCoreEntry.id,
        label: activeCoreEntry.plugin.manifest.name,
        origin: `${activeCoreEntry.coreSubsystem ?? activeCoreEntry.category} · Core Module Settings`,
      }
    : CORE_PRO_SECTIONS.find((s) => s.id === activeSection) ?? CORE_PRO_SECTIONS[0]!;

  const externalApis = snapshot.externalApis ?? [];
  const enabledExternalApisCount = externalApis.filter((a) => a.enabled).length;
  const coreLegacySynced = {
    content: Boolean(snapshot.pluginSettings['valdevra-core-content']),
    admin: Boolean(snapshot.pluginSettings['valdevra-core-admin']),
  };

  const savePartialSettings = async (
    patch: Record<string, unknown>,
    sectionTitle: string
  ) => {
    if (!canManage) return;
    await kernel.updatePluginSettings(CORE_PRO_PLUGIN_ID, {
      ...effectiveSettings,
      ...patch,
    });
    setFormEpoch((prev) => prev + 1);
    kernel.notify({
      title: `${sectionTitle} saved`,
      description: 'Updated ValdevraCMS Core Pro settings and synced compatibility keys.',
      variant: 'success',
    });
  };

  const handleResetAllDefaults = async () => {
    if (!canManage) return;
    await kernel.updatePluginSettings(CORE_PRO_PLUGIN_ID, { ...CORE_PRO_DEFAULTS });
    setConfirmResetAll(false);
    setFormEpoch((prev) => prev + 1);
    kernel.notify({
      title: 'Core Pro defaults restored',
      description: 'All Core Pro sections have been reset to factory defaults.',
      variant: 'default',
    });
  };

  const handleExportCoreConfig = () => {
    downloadJson(`valdevracms-core-pro-config-v${CORE_PRO_VERSION}.json`, {
      format: 'valdevra-core-pro-config',
      coreId: CORE_PRO_PLUGIN_ID,
      coreVersion: CORE_PRO_VERSION,
      apiVersion: API_VERSION,
      exportedAt: new Date().toISOString(),
      settings: effectiveSettings,
    });
    kernel.notify({
      title: 'Core Pro configuration exported',
      description: 'Saved local JSON snapshot without touching external services.',
      variant: 'success',
    });
  };

  const handleImportCoreConfigFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as Record<string, unknown>;
      const candidate =
        raw && typeof raw === 'object' && 'settings' in raw && raw.settings && typeof raw.settings === 'object'
          ? (raw.settings as Record<string, unknown>)
          : raw;
      const merged = { ...CORE_PRO_DEFAULTS, ...candidate };
      const parsed = coreProUnifiedSchema.safeParse(merged);
      if (!parsed.success) {
        setImportError(`Invalid Core Pro config JSON: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}.`);
        return;
      }
      await savePartialSettings(parsed.data, 'Imported Core Pro configuration');
    } catch {
      setImportError('Could not parse JSON file. Choose a valid Core Pro configuration export.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const runCoreCompliance = () => {
    const report = checkPluginCompliance(
      registeredCorePlugin,
      new Set(snapshot.registeredPluginIds)
    );
    setComplianceReport(report);
  };

  const runCoreConflictVerification = () => {
    setCoreConflictReport(kernel.verifyCoreStackConflicts());
  };

  const runValdevraHealthProbe = async () => {
    if (healthRunning) return;
    setHealthRunning(true);
    try {
      const report = await kernel.checkValdevraCoreHealth();
      setHealthReport(report);
      setMeshRefreshEpoch((prev) => prev + 1);
    } finally {
      setHealthRunning(false);
    }
  };

  const sectionGroups: readonly ('Core Pro' | 'Subsystems' | 'Platform')[] = [
    'Core Pro',
    'Subsystems',
    'Platform',
  ];

  const contentValues = {
    autoTrimSlugs: effectiveSettings.autoTrimSlugs,
    defaultExcerptLength: effectiveSettings.defaultExcerptLength,
    enableCodeLineNumbers: effectiveSettings.enableCodeLineNumbers,
    defaultBlockType: effectiveSettings.defaultBlockType,
    autoGenerateExcerpt: effectiveSettings.autoGenerateExcerpt,
  };

  const adminValues = {
    enforceRevisionNotes: effectiveSettings.enforceRevisionNotes,
    maxRevisionsPerEntry: effectiveSettings.maxRevisionsPerEntry,
    defaultContentStatus: effectiveSettings.defaultContentStatus,
  };

  const securityValues = {
    strictPreInstallVerification: effectiveSettings.strictPreInstallVerification,
    autoRollbackOnActivationError: effectiveSettings.autoRollbackOnActivationError,
    maxPluginStorageQuotaKb: effectiveSettings.maxPluginStorageQuotaKb,
    maxExternalPackageSizeMb: effectiveSettings.maxExternalPackageSizeMb,
  };

  const meshValues = {
    maxConcurrentActivePlugins: effectiveSettings.maxConcurrentActivePlugins,
    conflictResolutionMode: effectiveSettings.conflictResolutionMode,
    detectSimilarFunctionality: effectiveSettings.detectSimilarFunctionality,
    showConflictModalOnBlock: effectiveSettings.showConflictModalOnBlock,
    autoNamespaceCollisions: effectiveSettings.autoNamespaceCollisions,
    autoNamespaceCollidingRoutes: effectiveSettings.autoNamespaceCollidingRoutes,
    autoActivateDependencies: effectiveSettings.autoActivateDependencies,
    batchEmitDuringBoot: effectiveSettings.batchEmitDuringBoot,
    autoQuarantineFaultyPlugins: effectiveSettings.autoQuarantineFaultyPlugins,
    faultQuarantineThreshold: effectiveSettings.faultQuarantineThreshold,
    enforceThemeSlotIsolation: effectiveSettings.enforceThemeSlotIsolation,
    hookRecursionMaxDepth: effectiveSettings.hookRecursionMaxDepth,
  };

  const handleBatchActivateAll = async () => {
    if (!canManage || meshBusy) return;
    setMeshBusy(true);
    try {
      const allIds = Array.from(
        new Set([
          ...snapshot.registeredPluginIds,
          ...snapshot.pluginCatalogIds,
          ...snapshot.externalPluginPackageIds,
        ])
      ).filter((id) => !snapshot.enabledPlugins.includes(id));
      if (allIds.length === 0) {
        setLastBatchSummary('All available catalog and user plugins are already active.');
        kernel.notify({
          title: 'All plugins already active',
          variant: 'default',
        });
        return;
      }
      const res = await kernel.activatePluginsBatch(allIds);
      const totalOn = res.activated.length + res.autoActivatedDependencies.length;
      const pausedCount = res.blocked.length > 0 ? res.blocked.length : res.failed.length;
      const summary = `Activated ${totalOn} plugin${totalOn === 1 ? '' : 's'} in ${res.durationMs}ms${
        pausedCount > 0 ? ` (${pausedCount} paused for review)` : ''
      }.`;
      setLastBatchSummary(summary);
      setMeshRefreshEpoch((prev) => prev + 1);
      kernel.notify({
        title: 'Batch activation complete',
        description: summary,
        variant: pausedCount > 0 ? 'warning' : 'success',
      });
    } finally {
      setMeshBusy(false);
    }
  };

  const handleBatchDeactivateNonCore = async () => {
    if (!canManage || meshBusy) return;
    setMeshBusy(true);
    try {
      const nonCore = snapshot.enabledPlugins.filter((id) => id !== CORE_PRO_PLUGIN_ID);
      const res = await kernel.deactivatePluginsBatch(nonCore);
      setConfirmDeactivateNonCore(false);
      const summary = `Deactivated ${res.deactivated.length} non-core plugin${
        res.deactivated.length === 1 ? '' : 's'
      } in ${res.durationMs}ms. Core Pro stayed protected.`;
      setLastBatchSummary(summary);
      setMeshRefreshEpoch((prev) => prev + 1);
      kernel.notify({
        title: 'Non-core plugins paused',
        description: summary,
        variant: 'default',
      });
    } finally {
      setMeshBusy(false);
    }
  };

  const filteredMeshNodes = meshReport.nodes.filter((node) => {
    if (meshFilter === 'active' && !node.active) return false;
    if (meshFilter === 'quarantined' && !node.quarantined) return false;
    const q = meshQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      node.pluginId.toLowerCase().includes(q) ||
      node.name.toLowerCase().includes(q)
    );
  });

  const inactiveAvailableCount = Array.from(
    new Set([
      ...snapshot.registeredPluginIds,
      ...snapshot.pluginCatalogIds,
      ...snapshot.externalPluginPackageIds,
    ])
  ).filter((id) => !snapshot.enabledPlugins.includes(id)).length;

  const activeNonCoreCount = snapshot.enabledPlugins.filter(
    (id) => id !== CORE_PRO_PLUGIN_ID
  ).length;

  return (
    <div
      className={
        embedded
          ? 'flex flex-col h-full min-h-0'
          : 'space-y-6'
      }
    >
      {/* Top Page Header (standalone view) */}
      {!embedded ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-[11px] text-slate-500">
              {CORE_PRO_PLUGIN_ID} · v{CORE_PRO_VERSION} · SDK v{API_VERSION} · Valdevra.js Core v
              {snapshot.valdevraCore.sdkVersion} ({snapshot.valdevraCore.phase})
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              ValdevraCMS Core Pro
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Strict SDK Core engine consolidating Content &amp; Blocks, Admin Governance,
              Multi-Plugin Mesh, Security Isolation, and dockable Core Catalog extension modules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {backTarget ? (
              <button
                type="button"
                onClick={() => navigateWithValdevra(backTarget.href)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to {backTarget.label}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleExportCoreConfig}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Core JSON</span>
            </button>
            <button
              type="button"
              onClick={() => navigateAdminScoped('/admin/plugins')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <span>{activeProjectId ? 'Project Plugins' : 'My Plugins'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Split Workspace: Horizontal tabs on mobile, expandable vertical rail on md+ */}
      <div
        className={`flex flex-col md:flex-row min-w-0 rounded-lg border border-slate-200 bg-white overflow-hidden ${
          embedded ? 'flex-1 min-h-[540px]' : 'min-h-[620px]'
        }`}
      >
        {/* Mobile Horizontal Scrollable Section Tabs */}
        <nav
          aria-label="Core Pro sections"
          className="md:hidden valdevra-scroll-strip flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2"
        >
          {CORE_PRO_SECTIONS.map((item) => {
            const Icon = SECTION_ICONS[item.icon];
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
          {dockedCoreEntries.map((entry) => {
            const active = activeSection === entry.id;
            const ModuleIcon = CORE_MODULE_ICONS[entry.id] ?? Plug;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => selectSection(entry.id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ModuleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{entry.plugin.manifest.name}</span>
              </button>
            );
          })}
        </nav>

        {/* Collapsible Vertical Rail — hidden on phones, ICONS ONLY by default on md+ */}
        <aside
          aria-label="Core Pro sections menu"
          data-expanded={railExpanded ? 'true' : 'false'}
          className={`hidden md:flex shrink-0 border-r border-slate-200 bg-slate-50/90 flex-col transition-[width] duration-150 ${
            railExpanded ? 'w-56 sm:w-60' : 'w-14'
          }`}
        >
          {/* Rail Header + Expand/Collapse Toggle */}
          <div
            className={`flex items-center border-b border-slate-200 h-12 px-2 ${
              railExpanded ? 'justify-between gap-2' : 'justify-center'
            }`}
          >
            {railExpanded ? (
              <div className="flex items-center gap-2 min-w-0 pl-1.5">
                <Cpu className="h-4 w-4 text-slate-900 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold tracking-tight text-slate-900 truncate">
                  Core Pro v{CORE_PRO_VERSION}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setRailExpanded((prev) => !prev)}
              aria-expanded={railExpanded}
              aria-label={railExpanded ? 'Collapse Core Pro menu to icons' : 'Expand Core Pro menu with labels'}
              title={railExpanded ? 'Collapse menu (icons only)' : 'Expand menu (show text)'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 shrink-0 cursor-pointer"
            >
              {railExpanded ? (
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Grouped Vertical Section Buttons */}
          <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-2">
            {sectionGroups.map((groupName, gIdx) => {
              const items = CORE_PRO_SECTIONS.filter((s) => s.group === groupName);
              return (
                <div key={groupName} className={gIdx > 0 ? 'border-t border-slate-200 pt-2' : ''}>
                  {railExpanded ? (
                    <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {groupName}
                    </p>
                  ) : null}
                  <div className="space-y-1">
                    {items.map((item) => {
                      const Icon = SECTION_ICONS[item.icon];
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectSection(item.id)}
                          aria-label={item.label}
                          aria-current={active ? 'page' : undefined}
                          title={railExpanded ? undefined : `${item.label} — ${item.origin}`}
                          className={`group relative flex w-full items-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                            railExpanded
                              ? 'gap-2.5 px-2.5 py-2 text-left'
                              : 'justify-center h-10 w-10 mx-auto'
                          } ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-950'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          {railExpanded ? (
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-medium leading-tight truncate">
                                {item.label}
                              </span>
                              <span
                                className={`block text-[10px] leading-tight truncate mt-0.5 ${
                                  active ? 'text-slate-300' : 'text-slate-400'
                                }`}
                              >
                                {item.id === 'core-catalog'
                                  ? `${dockedCoreEntries.length} Docked · ${snapshot.corePluginCatalogIds.length} Total`
                                  : item.id === 'content-engine'
                                    ? 'Core 01 · Blocks'
                                    : item.id === 'admin-governance'
                                      ? 'Core 02 · Rules'
                                      : item.id === 'plugin-mesh'
                                        ? '100+ Plugins'
                                        : item.id === 'npm-libraries'
                                          ? 'Verified Libs'
                                          : item.id === 'observability'
                                            ? 'DI · Signals · Traces'
                                            : item.id === 'overview'
                                              ? 'SDK Core Hub'
                                              : item.id === 'security-policy'
                                                ? '6-Gate Guard'
                                                : 'Bridge & Verify'}
                              </span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {dockedCoreEntries.length > 0 ? (
              <div className="border-t border-slate-200 pt-2">
                {railExpanded ? (
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Core Modules ({dockedCoreEntries.length})
                  </p>
                ) : null}
                <div className="space-y-1">
                  {dockedCoreEntries.map((entry) => {
                    const active = activeSection === entry.id;
                    const ModuleIcon = CORE_MODULE_ICONS[entry.id] ?? Plug;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => selectSection(entry.id)}
                        aria-label={entry.plugin.manifest.name}
                        aria-current={active ? 'page' : undefined}
                        title={
                          railExpanded
                            ? undefined
                            : `${entry.plugin.manifest.name} — From Core Module`
                        }
                        className={`group relative flex w-full items-center rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                          railExpanded
                            ? 'gap-2.5 px-2.5 py-2 text-left'
                            : 'justify-center h-10 w-10 mx-auto'
                        } ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-950'
                        }`}
                      >
                        <ModuleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {railExpanded ? (
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-medium leading-tight truncate">
                              {entry.plugin.manifest.name}
                            </span>
                            <span
                              className={`block text-[10px] leading-tight truncate mt-0.5 ${
                                active ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              {entry.coreSubsystem ?? entry.category}
                            </span>
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </nav>

          {/* Compact Footer Status in Vertical Rail */}
          <div className="border-t border-slate-200 p-2">
            <button
              type="button"
              onClick={() => setRailExpanded((prev) => !prev)}
              className={`flex w-full items-center rounded-md text-[11px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors ${
                railExpanded ? 'justify-between px-2.5 py-1.5' : 'justify-center h-8'
              }`}
              title={railExpanded ? 'Switch to icons only' : 'Show menu labels'}
            >
              {railExpanded ? (
                <>
                  <span>Icons only</span>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {CORE_PRO_SECTIONS.length + dockedCoreEntries.length}
                  </span>
                </>
              ) : (
                <span className="font-mono text-[10px] tabular-nums text-slate-500">
                  {CORE_PRO_SECTIONS.length + dockedCoreEntries.length}
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* Active Section Content Pane */}
        <div className="flex-1 min-w-0 overflow-y-auto">
          {/* Active Section Sticky Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 sm:px-6 py-3.5">
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-slate-500 truncate">
                {currentSectionSpec.origin}
              </p>
              <h2 className="text-base font-bold text-slate-900 truncate">
                {currentSectionSpec.label}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-xs text-slate-500">
              <span className="font-mono text-[11px] text-emerald-700 font-medium">
                {activeCoreEntry ? 'Active · Core SDK Pro' : 'Active · Protected'}
              </span>
              {!railExpanded ? (
                <button
                  type="button"
                  onClick={() => setRailExpanded(true)}
                  className="hidden sm:inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
                >
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                  <span>Show menu text</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {activeSection === 'core-catalog' ? (
              <CoreProCatalogPanel
                canManage={canManage}
                onOpenCorePlugin={(pluginId) => selectSection(pluginId)}
              />
            ) : null}

            {activeCoreEntry ? (
              <CoreDockedModulePanel
                key={activeCoreEntry.id}
                moduleId={activeCoreEntry.id}
                canManage={canManage}
                services={meshReport.services.filter(
                  (svc) => svc.pluginId === activeCoreEntry.id
                )}
                onJumpToCatalog={() => selectSection('core-catalog')}
              />
            ) : null}
            {/* =============================================================== */}
            {/* SECTION 1: OVERVIEW                                             */}
            {/* =============================================================== */}
            {activeSection === 'overview' ? (
              <>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 rounded-md border border-slate-200">
                  <div className="px-4 py-3">
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {snapshot.contentTypes.length}
                    </p>
                    <p className="text-xs text-slate-600">Content types</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {CORE_PRO_REGISTERED_BLOCKS.length}
                    </p>
                    <p className="text-xs text-slate-600">Core editor blocks</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {snapshot.adminMenuItems.length} / {snapshot.commands.length}
                    </p>
                    <p className="text-xs text-slate-600">Menus · Commands</p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {trackedDisposals}
                    </p>
                    <p className="text-xs text-slate-600">Tracked disposals</p>
                  </div>
                </div>

                {/* Valdevra.js Core Runtime Engine Panel */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Cpu className="h-3.5 w-3.5 text-slate-700 shrink-0" aria-hidden="true" />
                      <h3 className="text-xs font-semibold text-slate-900 truncate">
                        {valdevraSummary.framework}
                      </h3>
                      <span className="font-mono text-[10px] font-semibold uppercase text-emerald-700 shrink-0">
                        {snapshot.valdevraCore.phase}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">
                      @valdevra/core v{snapshot.valdevraCore.sdkVersion} ·{' '}
                      {valdevraSummary.tracesCount} traces
                    </span>
                  </div>
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
                    <div className="px-4 py-2.5">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {snapshot.valdevraCore.modulesCount}
                      </p>
                      <p className="text-[11px] text-slate-500">Core modules</p>
                    </div>
                    <div className="px-4 py-2.5">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {snapshot.valdevraCore.servicesCount}
                      </p>
                      <p className="text-[11px] text-slate-500">DI services</p>
                    </div>
                    <div className="px-4 py-2.5">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {snapshot.valdevraCore.capabilitiesCount}
                      </p>
                      <p className="text-[11px] text-slate-500">Capabilities</p>
                    </div>
                    <div className="px-4 py-2.5">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {snapshot.valdevraCore.extensionPointsCount}
                      </p>
                      <p className="text-[11px] text-slate-500">Extension points</p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 flex flex-col gap-2 text-[11px] bg-white">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-slate-600">
                      {valdevraSummary.diagnostics.modules.map((mod) => (
                        <span key={mod.id} className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                          <span>{mod.id}</span>
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                      <span className="font-mono text-slate-500 tabular-nums">
                        {valdevraSummary.queryStats.hits} query hits ·{' '}
                        {valdevraSummary.telemetry.signals.length} signals
                      </span>
                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => selectSection('observability')}
                          className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:text-slate-950 underline underline-offset-2 cursor-pointer"
                        >
                          <span>Inspect DI, Signals &amp; Traces</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void runValdevraHealthProbe()}
                          disabled={healthRunning}
                          className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-slate-700 underline underline-offset-2 disabled:opacity-50 cursor-pointer"
                        >
                          <Activity className="h-3 w-3" aria-hidden="true" />
                          <span>{healthRunning ? 'Probing...' : 'Run Health Probe'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Docked Core SDK Modules Hub Card */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Plug className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                      <h3 className="text-xs font-semibold text-slate-900">
                        Docked Core SDK Modules ({dockedCoreEntries.length})
                      </h3>
                      {activeCoreEntries.length > dockedCoreEntries.length ? (
                        <span className="font-mono text-[10px] text-amber-700">
                          · {activeCoreEntries.length - dockedCoreEntries.length} global-only
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => selectSection('core-catalog')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 hover:text-slate-950 underline underline-offset-2 cursor-pointer"
                    >
                      <span>Search &amp; Install Modules</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>

                  {dockedCoreEntries.length === 0 ? (
                    <div className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-600">
                      <p>
                        No Core SDK modules are docked in Core Pro yet. Search modules from the
                        Core Catalog to unlock new Core SDK capabilities and configure everything
                        in one place.
                      </p>
                      <button
                        type="button"
                        onClick={() => selectSection('core-catalog')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 shrink-0 whitespace-nowrap cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Search Core Modules</span>
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {dockedCoreEntries.map((entry) => {
                        const ModuleIcon = CORE_MODULE_ICONS[entry.id] ?? Plug;
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => selectSection(entry.id)}
                            className="w-full flex items-center justify-between gap-4 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <ModuleIcon
                                className="h-4 w-4 text-slate-700 shrink-0"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {entry.plugin.manifest.name}{' '}
                                  <span className="font-mono font-normal text-[10px] text-emerald-700">
                                    · Active in Core Pro
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {entry.coreSubsystem ?? entry.category}
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-medium text-slate-700 shrink-0">
                              Settings &rarr;
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Consolidated Subsystems Table */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Loaded Core Pro Subsystems ({CORE_PRO_SECTIONS.length - 1})
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500">
                      1 unified core module · 0 duplicate cores
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {CORE_PRO_SECTIONS.filter((s) => s.id !== 'overview').map((spec) => {
                      const Icon = SECTION_ICONS[spec.icon];
                      return (
                        <button
                          key={spec.id}
                          type="button"
                          onClick={() => selectSection(spec.id)}
                          className="w-full flex items-center justify-between gap-4 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <Icon className="h-4 w-4 text-slate-700 mt-0.5 shrink-0" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900">
                                {spec.label}{' '}
                                <span className="font-mono font-normal text-[11px] text-slate-500">
                                  · {spec.origin}
                                </span>
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">{spec.description}</p>
                            </div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Summary of Both Original Cores */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-md border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-900">
                        Core 01 · Content &amp; Block Engine
                      </p>
                      <button
                        type="button"
                        onClick={() => selectSection('content-engine')}
                        className="text-xs font-medium text-slate-700 hover:text-slate-950 underline underline-offset-2"
                      >
                        Configure
                      </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
                      <dt className="text-slate-500">Auto-trim slugs</dt>
                      <dd className="font-mono text-slate-900 text-right">
                        {effectiveSettings.autoTrimSlugs ? 'On' : 'Off'}
                      </dd>
                      <dt className="text-slate-500">Excerpt length</dt>
                      <dd className="font-mono tabular-nums text-slate-900 text-right">
                        {effectiveSettings.defaultExcerptLength} chars
                      </dd>
                      <dt className="text-slate-500">Default block</dt>
                      <dd className="font-mono text-slate-900 text-right">
                        {effectiveSettings.defaultBlockType}
                      </dd>
                      <dt className="text-slate-500">Auto-generate excerpt</dt>
                      <dd className="font-mono text-slate-900 text-right">
                        {effectiveSettings.autoGenerateExcerpt ? 'On' : 'Off'}
                      </dd>
                    </dl>
                  </div>

                  <div className="rounded-md border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-900">
                        Core 02 · Admin &amp; Governance
                      </p>
                      <button
                        type="button"
                        onClick={() => selectSection('admin-governance')}
                        className="text-xs font-medium text-slate-700 hover:text-slate-950 underline underline-offset-2"
                      >
                        Configure
                      </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
                      <dt className="text-slate-500">Revision notes</dt>
                      <dd className="font-mono text-slate-900 text-right">
                        {effectiveSettings.enforceRevisionNotes ? 'Required' : 'Optional'}
                      </dd>
                      <dt className="text-slate-500">Max revisions / entry</dt>
                      <dd className="font-mono tabular-nums text-slate-900 text-right">
                        {effectiveSettings.maxRevisionsPerEntry}
                      </dd>
                      <dt className="text-slate-500">Default status</dt>
                      <dd className="font-mono text-slate-900 text-right">
                        {effectiveSettings.defaultContentStatus}
                      </dd>
                      <dt className="text-slate-500">Conflict guard</dt>
                      <dd className="font-mono text-slate-900 text-right">
                        {effectiveSettings.conflictResolutionMode}
                      </dd>
                    </dl>
                  </div>
                </div>

                {/* Quick Utility Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={runCoreConflictVerification}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verify Core Conflicts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void runValdevraHealthProbe()}
                      disabled={healthRunning}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{healthRunning ? 'Probing Health...' : 'Run Health Probe'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={runCoreCompliance}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Run SDK Check</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCoreConfig}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export Config</span>
                    </button>
                  </div>

                  {canManage ? (
                    confirmResetAll ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-red-700 font-medium">
                          Reset all Core Pro settings?
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleResetAllDefaults()}
                          className="rounded-md bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
                        >
                          Confirm Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetAll(false)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(true)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset All Defaults</span>
                      </button>
                    )
                  ) : null}
                </div>

                {healthReport ? (
                  <ValdevraHealthInlineCard
                    report={healthReport}
                    onDismiss={() => setHealthReport(null)}
                  />
                ) : null}

                {coreConflictReport ? (
                  <CoreConflictAuditCard
                    report={coreConflictReport}
                    onDismiss={() => setCoreConflictReport(null)}
                  />
                ) : null}

                {complianceReport ? (
                  <ComplianceInlineCard
                    report={complianceReport}
                    onDismiss={() => setComplianceReport(null)}
                  />
                ) : null}
              </>
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 2: CONTENT & BLOCKS (CORE MODULE 01)                    */}
            {/* =============================================================== */}
            {activeSection === 'content-engine' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                    Strict SDK Core settings from{' '}
                    <code className="font-mono text-[11px] text-slate-900">
                      valdevra-core-content
                    </code>{' '}
                    for slug trimming, excerpt defaults, code line numbers, and default blocks.
                    Extended reading-time rules and slug governance live in Core Catalog modules.
                  </p>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() =>
                        void savePartialSettings(
                          CORE_CONTENT_PRO_DEFAULTS,
                          'Content & Blocks defaults'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset Section</span>
                    </button>
                  ) : null}
                </div>

                <SchemaForm
                  key={`core-content-${formEpoch}`}
                  schema={coreContentProSchema}
                  values={contentValues}
                  submitLabel="Save Content & Blocks Settings"
                  disabled={!canManage}
                  onSubmit={(next) => savePartialSettings(next, 'Content & Blocks settings')}
                />

                {/* Active Content Types & 7 Core Blocks */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 border-t border-slate-200 pt-5">
                  <div className="rounded-md border border-slate-200 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        Content Types ({snapshot.contentTypes.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateAdminScoped('/admin/content')}
                        className="font-medium text-slate-700 hover:text-slate-950"
                      >
                        Open Content →
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {snapshot.contentTypes.map((ct) => (
                        <div key={ct.id} className="flex items-center justify-between px-4 py-2.5">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">{ct.name}</p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {ct.id} · prefix {ct.slugPrefix}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-slate-600 shrink-0">
                            {snapshot.entries.filter((e) => e.typeId === ct.id).length} entries
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-md border border-slate-200 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        Core Blocks ({CORE_PRO_REGISTERED_BLOCKS.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateAdminScoped('/admin/media')}
                        className="font-medium text-slate-700 hover:text-slate-950"
                      >
                        Media Library →
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {CORE_PRO_REGISTERED_BLOCKS.map((blk) => (
                        <div key={blk.type} className="flex items-center justify-between gap-2 px-4 py-2">
                          <span className="font-medium text-slate-900">{blk.label}</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {blk.type} · {blk.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 3: ADMIN & GOVERNANCE (CORE MODULE 02)                  */}
            {/* =============================================================== */}
            {activeSection === 'admin-governance' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                    Strict SDK Core workflow defaults from{' '}
                    <code className="font-mono text-[11px] text-slate-900">
                      valdevra-core-admin
                    </code>{' '}
                    controlling revision notes, revision bounds, and default publish state.
                    Extended retention, snapshots, and staging gates live in Core Catalog modules.
                  </p>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() =>
                        void savePartialSettings(
                          CORE_ADMIN_PRO_DEFAULTS,
                          'Admin & Governance defaults'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset Section</span>
                    </button>
                  ) : null}
                </div>

                <SchemaForm
                  key={`core-admin-${formEpoch}`}
                  schema={coreAdminProSchema}
                  values={adminValues}
                  submitLabel="Save Admin & Governance Settings"
                  disabled={!canManage}
                  onSubmit={(next) => savePartialSettings(next, 'Admin & Governance settings')}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-md border border-slate-200 text-xs">
                  <div className="px-4 py-3 space-y-1">
                    <p className="font-mono text-base font-bold tabular-nums text-slate-900">
                      {snapshot.roles.length} / {snapshot.users.length}
                    </p>
                    <p className="text-slate-600">RBAC roles · Users</p>
                    <button
                      type="button"
                      onClick={() => navigateAdminScoped('/admin/users')}
                      className="text-[11px] font-medium text-slate-900 underline underline-offset-2"
                    >
                      Manage Users &amp; RBAC
                    </button>
                  </div>
                  <div className="px-4 py-3 space-y-1">
                    <p className="font-mono text-base font-bold tabular-nums text-slate-900">
                      {snapshot.diagnostics.length}
                    </p>
                    <p className="text-slate-600">Recorded audit events</p>
                    <button
                      type="button"
                      onClick={() => navigateAdminScoped('/admin/health')}
                      className="text-[11px] font-medium text-slate-900 underline underline-offset-2"
                    >
                      Inspect System Health
                    </button>
                  </div>
                  <div className="px-4 py-3 space-y-1">
                    <p className="font-mono text-base font-bold text-slate-900">
                      ?safeMode=true
                    </p>
                    <p className="text-slate-600">Emergency recovery URL</p>
                    <button
                      type="button"
                      onClick={() => navigateAdminScoped('/admin/settings')}
                      className="text-[11px] font-medium text-slate-900 underline underline-offset-2"
                    >
                      Open Settings &amp; Backup
                    </button>
                  </div>
                </div>
              </>
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 3B: MULTI-PLUGIN MESH & THEME HARMONY                   */}
            {/* =============================================================== */}
            {activeSection === 'plugin-mesh' ? (
              <>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 rounded-md border border-slate-200">
                  <div className="px-4 py-3">
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {meshReport.activePluginCount} / {meshReport.maxConcurrentActivePlugins}
                    </p>
                    <p className="text-xs text-slate-600">
                      Active plugins ·{' '}
                      <span className="font-mono tabular-nums">{meshReport.capacityPercent}%</span> cap
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p
                      className={`font-mono text-lg font-bold tabular-nums ${
                        meshReport.themeCompatibility.status === 'optimal'
                          ? 'text-emerald-700'
                          : meshReport.themeCompatibility.status === 'warning'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {meshReport.themeCompatibility.score}%
                    </p>
                    <p className="text-xs text-slate-600">
                      Theme harmony ({meshReport.themeCompatibility.mandatorySupported}/
                      {meshReport.themeCompatibility.mandatoryTotal} slots)
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {meshReport.totalCollisions}
                    </p>
                    <p className="text-xs text-slate-600">
                      Resolved collisions ({meshReport.registryCollisions.length} reg ·{' '}
                      {meshReport.routeCollisionCount} route)
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p
                      className={`font-mono text-lg font-bold tabular-nums ${
                        meshReport.quarantinedPlugins.length > 0
                          ? 'text-amber-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {meshReport.quarantinedPlugins.length}
                    </p>
                    <p className="text-xs text-slate-600">Quarantined plugins</p>
                  </div>
                </div>

                {/* Batch Orchestration Bar */}
                <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-slate-50/70 px-4 py-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5 text-xs min-w-0">
                      <p className="font-semibold text-slate-900">
                        Coalesced Multi-Plugin Orchestrator &amp; Smart Conflict Guard
                      </p>
                      <p className="text-slate-600">
                        {lastBatchSummary ??
                          'Detects similar functionality, route clashes, shortcut overlaps, and runtime faults before modifying live state.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!canManage || meshBusy || inactiveAvailableCount === 0}
                        onClick={() => void handleBatchActivateAll()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Activate All ({inactiveAvailableCount})
                        </span>
                      </button>
                      {canManage && activeNonCoreCount > 0 ? (
                        confirmDeactivateNonCore ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={meshBusy}
                              onClick={() => void handleBatchDeactivateNonCore()}
                              className="rounded-md bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap shrink-0"
                            >
                              Confirm Pause ({activeNonCoreCount})
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeactivateNonCore(false)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={meshBusy}
                            onClick={() => setConfirmDeactivateNonCore(true)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <PowerOff className="h-3 w-3" aria-hidden="true" />
                            <span>Pause Non-Core</span>
                          </button>
                        )
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          kernel.resetPluginFaultCounters();
                          setMeshRefreshEpoch((prev) => prev + 1);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Refresh Audit</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 pt-2.5 text-xs">
                    <span className="text-slate-600">
                      Conflict policy:{' '}
                      <span className="font-mono text-[11px] font-medium text-slate-900">
                        {effectiveSettings.conflictResolutionMode === 'smart'
                          ? 'Auto-manage safe overlaps · Pop-up on competing plugins & errors'
                          : effectiveSettings.conflictResolutionMode === 'strict-block'
                            ? 'Halt and show pop-up on any overlap or collision'
                            : 'Auto-namespace keys & routes so all plugins coexist'}
                      </span>
                    </span>
                    <div
                      role="group"
                      aria-label="Conflict resolution policy"
                      className="inline-flex rounded border border-slate-300 bg-white overflow-hidden text-[11px] shrink-0 self-start sm:self-auto"
                    >
                      {(
                        [
                          { id: 'smart', label: 'Smart' },
                          { id: 'strict-block', label: 'Strict' },
                          { id: 'coexist-all', label: 'Coexist All' },
                        ] as const
                      ).map((opt) => {
                        const active = effectiveSettings.conflictResolutionMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!canManage}
                            aria-pressed={active}
                            onClick={() => {
                              if (active) return;
                              void savePartialSettings(
                                { conflictResolutionMode: opt.id },
                                'Conflict policy'
                              );
                            }}
                            className={`px-2.5 py-1 font-medium whitespace-nowrap disabled:opacity-40 ${
                              active
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Quarantined Plugins Alert Strip (only shown if any exist) */}
                {meshReport.quarantinedPlugins.length > 0 ? (
                  <div className="rounded-md border border-amber-300 bg-amber-50 overflow-hidden text-xs">
                    <div className="flex items-center justify-between border-b border-amber-200 px-4 py-2.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                        <span>
                          Circuit-Breaker Quarantined Plugins ({meshReport.quarantinedPlugins.length})
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-amber-800">
                        Isolated · Other plugins unaffected
                      </span>
                    </div>
                    <div className="divide-y divide-amber-200">
                      {meshReport.quarantinedPlugins.map((qp) => (
                        <div
                          key={qp.pluginId}
                          className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-amber-950">{qp.pluginId}</p>
                            <p className="text-amber-900 truncate">{qp.reason}</p>
                          </div>
                          {canManage ? (
                            <button
                              type="button"
                              onClick={() => {
                                void kernel.restoreQuarantinedPlugin(qp.pluginId, true);
                                setMeshRefreshEpoch((prev) => prev + 1);
                              }}
                              className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              Restore &amp; Activate
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Active Theme × Slot Harmony Matrix */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">
                        Active Theme × Slot Harmony Matrix
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">
                        {meshReport.themeCompatibility.themeName} ({meshReport.themeCompatibility.themeId})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-600 tabular-nums">
                      <span>
                        {meshReport.themeCompatibility.tokenCount}/
                        {meshReport.themeCompatibility.expectedTokenCount} tokens
                      </span>
                      <span>
                        {meshReport.themeCompatibility.activeFrontendWidgets} frontend widgets
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateAdminScoped('/admin/themes')}
                        className="font-sans font-medium text-slate-900 underline underline-offset-2 whitespace-nowrap"
                      >
                        Switch Theme
                      </button>
                    </div>
                  </div>
                  <div className="valdevra-table-scroll">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="px-4 py-2 font-semibold">Slot</th>
                          <th className="px-4 py-2 font-semibold">Surface</th>
                          <th className="px-4 py-2 font-semibold">Theme Support</th>
                          <th className="px-4 py-2 font-semibold">Mounted Plugins (Priority Order)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {meshReport.slotMatrix.map((row) => (
                          <tr key={row.slotName}>
                            <td className="px-4 py-2 font-mono text-[11px] text-slate-900 whitespace-nowrap">
                              {row.slotName}
                            </td>
                            <td className="px-4 py-2 text-slate-600 capitalize whitespace-nowrap">
                              {row.surface}
                              {row.mandatory ? ' · req' : ''}
                            </td>
                            <td
                              className={`px-4 py-2 font-mono text-[11px] whitespace-nowrap ${
                                row.supportedByTheme ? 'text-emerald-700' : 'text-red-700 font-semibold'
                              }`}
                            >
                              {row.surface === 'frontend'
                                ? row.supportedByTheme
                                  ? 'Supported'
                                  : 'Missing in theme'
                                : 'Core Admin'}
                            </td>
                            <td className="px-4 py-2 font-mono text-[11px] text-slate-700">
                              {row.mounted.length === 0 ? (
                                <span className="text-slate-400">Empty</span>
                              ) : (
                                row.mounted
                                  .map((m) => `${m.pluginId} (${m.priority})`)
                                  .join(' → ')
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Live Plugin Topology & Health Table */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                    <span className="font-semibold text-slate-900">
                      Plugin Topology &amp; Runtime Health ({filteredMeshNodes.length}/
                      {meshReport.nodes.length})
                    </span>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <input
                        type="search"
                        value={meshQuery}
                        onChange={(e) => setMeshQuery(e.target.value)}
                        placeholder="Filter plugin ID or name..."
                        aria-label="Filter plugin topology"
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5 sm:py-1 text-xs text-slate-900 placeholder:text-slate-400 w-full sm:w-48 focus:outline-none focus:border-slate-900"
                      />
                      <div className="inline-flex rounded border border-slate-300 bg-white overflow-hidden text-[11px]">
                        {(['all', 'active', 'quarantined'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setMeshFilter(mode)}
                            className={`px-2.5 sm:px-2 py-1.5 sm:py-1 capitalize font-medium whitespace-nowrap ${
                              meshFilter === mode
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="valdevra-table-scroll">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="px-4 py-2 font-semibold">Plugin</th>
                          <th className="px-4 py-2 font-semibold">Status</th>
                          <th className="px-4 py-2 font-semibold text-right">Boot</th>
                          <th className="px-4 py-2 font-semibold text-right">Slots</th>
                          <th className="px-4 py-2 font-semibold text-right">Hooks</th>
                          <th className="px-4 py-2 font-semibold text-right">Svcs</th>
                          <th className="px-4 py-2 font-semibold text-right">Faults</th>
                          <th className="px-4 py-2 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredMeshNodes.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                              No loaded plugins match the current filter.
                            </td>
                          </tr>
                        ) : (
                          filteredMeshNodes.map((node) => (
                            <tr key={node.pluginId}>
                              <td className="px-4 py-2 min-w-[180px]">
                                <p className="font-medium text-slate-900 truncate">{node.name}</p>
                                <p className="font-mono text-[10px] text-slate-500 truncate">
                                  {node.pluginId} · v{node.version}
                                  {node.capabilities.length > 0
                                    ? ` · ${node.capabilities[0]?.label}`
                                    : ''}
                                  {node.dependencies.length > 0
                                    ? ` · deps: ${node.dependencies.join(', ')}`
                                    : ''}
                                </p>
                              </td>
                              <td
                                className={`px-4 py-2 font-mono text-[11px] whitespace-nowrap ${
                                  node.health === 'quarantined'
                                    ? 'text-red-700 font-semibold'
                                    : node.health === 'warning'
                                      ? 'text-amber-700 font-semibold'
                                      : node.health === 'healthy'
                                        ? 'text-emerald-700'
                                        : 'text-slate-400'
                                }`}
                              >
                                {node.isCore
                                  ? 'Core · Locked'
                                  : node.quarantined
                                    ? 'Quarantined'
                                    : node.active
                                      ? node.errorCount > 0
                                        ? 'Active · Warn'
                                        : 'Active'
                                      : 'Inactive'}
                              </td>
                              <td className="px-4 py-2 font-mono text-[11px] tabular-nums text-right text-slate-700 whitespace-nowrap">
                                {node.active ? `${node.activationMs.toFixed(1)}ms` : '—'}
                              </td>
                              <td className="px-4 py-2 font-mono text-[11px] tabular-nums text-right text-slate-700">
                                {node.slotCount}
                              </td>
                              <td className="px-4 py-2 font-mono text-[11px] tabular-nums text-right text-slate-700">
                                {node.hookCount}
                              </td>
                              <td className="px-4 py-2 font-mono text-[11px] tabular-nums text-right text-slate-700">
                                {node.serviceCount}
                              </td>
                              <td
                                className={`px-4 py-2 font-mono text-[11px] tabular-nums text-right ${
                                  node.errorCount > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                {node.errorCount}
                              </td>
                              <td className="px-4 py-2 text-right whitespace-nowrap">
                                {node.isCore ? (
                                  <span className="font-mono text-[10px] text-slate-400">Protected</span>
                                ) : node.quarantined ? (
                                  <button
                                    type="button"
                                    disabled={!canManage}
                                    onClick={() => {
                                      void kernel.restoreQuarantinedPlugin(node.pluginId, true);
                                      setMeshRefreshEpoch((prev) => prev + 1);
                                    }}
                                    className="font-medium text-slate-900 underline underline-offset-2 disabled:opacity-40"
                                  >
                                    Restore
                                  </button>
                                ) : node.active ? (
                                  <div className="inline-flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      disabled={!canManage}
                                      onClick={() => {
                                        void kernel.deactivatePlugin(node.pluginId);
                                        setMeshRefreshEpoch((prev) => prev + 1);
                                      }}
                                      className="text-slate-600 hover:text-slate-950 disabled:opacity-40"
                                    >
                                      Disable
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canManage}
                                      onClick={() => {
                                        void kernel.quarantinePlugin(node.pluginId);
                                        setMeshRefreshEpoch((prev) => prev + 1);
                                      }}
                                      className="text-amber-700 hover:text-amber-950 font-medium disabled:opacity-40"
                                    >
                                      Isolate
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void kernel.previewPluginActivation(node.pluginId);
                                      }}
                                      className="text-slate-600 hover:text-slate-950"
                                    >
                                      Check
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canManage}
                                      onClick={() => {
                                        void kernel.activatePlugin(node.pluginId);
                                        setMeshRefreshEpoch((prev) => prev + 1);
                                      }}
                                      className="font-medium text-slate-900 underline underline-offset-2 disabled:opacity-40"
                                    >
                                      Activate
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Shared Services + Chained Hooks */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div className="rounded-md border border-slate-200 overflow-hidden text-xs">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
                      <span className="font-semibold text-slate-900">
                        Shared Plugin Services ({meshReport.services.length})
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">api.services</span>
                    </div>
                    {meshReport.services.length === 0 ? (
                      <p className="px-4 py-4 text-slate-500">
                        No inter-plugin services registered yet. Plugins collaborate via{' '}
                        <code className="font-mono text-[11px]">api.services.register()</code> and{' '}
                        <code className="font-mono text-[11px]">api.services.get()</code>.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                        {meshReport.services.map((svc) => (
                          <div
                            key={svc.key}
                            className="flex items-center justify-between gap-2 px-4 py-2 font-mono text-[11px]"
                          >
                            <span className="text-slate-900 truncate">{svc.key}</span>
                            <span className="text-slate-500 shrink-0">{svc.pluginId}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-md border border-slate-200 overflow-hidden text-xs">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
                      <span className="font-semibold text-slate-900">
                        Chained Hooks ({meshReport.hookChains.actions.length} actions ·{' '}
                        {meshReport.hookChains.filters.length} filters)
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">Priority order</span>
                    </div>
                    {meshReport.hookChains.actions.length === 0 &&
                    meshReport.hookChains.filters.length === 0 ? (
                      <p className="px-4 py-4 text-slate-500">No active hook handlers registered.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                        {[
                          ...meshReport.hookChains.filters.map((c) => ({ ...c, kind: 'filter' })),
                          ...meshReport.hookChains.actions.map((c) => ({ ...c, kind: 'action' })),
                        ].map((ch) => (
                          <div key={`${ch.kind}:${ch.name}`} className="px-4 py-2 space-y-0.5">
                            <p className="font-mono text-[11px] font-medium text-slate-900">
                              <span className="text-slate-400 uppercase text-[10px] mr-1.5">
                                {ch.kind}
                              </span>
                              {ch.name}
                            </p>
                            <p className="font-mono text-[10px] text-slate-500 break-words">
                              {ch.handlers
                                .map((h) => `${h.pluginId}(${h.priority})`)
                                .join(' → ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Collision Guard Log */}
                <div className="rounded-md border border-slate-200 overflow-hidden text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
                    <span className="font-semibold text-slate-900">
                      Collision Isolation Log ({meshReport.totalCollisions})
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {effectiveSettings.autoNamespaceCollisions
                        ? 'Auto-namespace active'
                        : 'Strict block active'}
                    </span>
                  </div>
                  {meshReport.registryCollisions.length === 0 &&
                  meshReport.routeCollisions.length === 0 ? (
                    <p className="px-4 py-3 text-slate-500">
                      Zero registry or route collisions detected. All active plugins and Core Pro
                      have clean, non-overlapping keys.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto font-mono text-[11px]">
                      {meshReport.registryCollisions.map((col) => (
                        <div
                          key={col.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
                        >
                          <span className="text-slate-900">
                            [{col.kind}] {col.incomingPluginId}: {col.requestedKey} →{' '}
                            {col.resolvedKey}
                          </span>
                          <span className="text-slate-500">
                            kept {col.existingOwner} · {col.resolution}
                          </span>
                        </div>
                      ))}
                      {meshReport.routeCollisions.map((rc) => (
                        <div
                          key={`${rc.surface}:${rc.path}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
                        >
                          <span className="text-slate-900">
                            [route:{rc.surface}] {rc.path} → winner {rc.winnerPlugin}
                          </span>
                          <span className="text-slate-500">
                            shadowed: {rc.shadowedIds.map((s) => s.pluginId).join(', ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Multi-Plugin Mesh Policy Form */}
                <div className="border-t border-slate-200 pt-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      Multi-Plugin Mesh Policy Settings
                    </p>
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() =>
                          void savePartialSettings(
                            CORE_MESH_PRO_DEFAULTS,
                            'Plugin Mesh defaults'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset Section</span>
                      </button>
                    ) : null}
                  </div>
                  <SchemaForm
                    key={`core-mesh-${formEpoch}`}
                    schema={coreMeshProSchema}
                    values={meshValues}
                    submitLabel="Save Plugin Mesh Settings"
                    disabled={!canManage}
                    onSubmit={(next) => savePartialSettings(next, 'Plugin Mesh settings')}
                  />
                </div>
              </>
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 3B: VERIFIED LOCAL NPM LIBRARIES                        */}
            {/* =============================================================== */}
            {activeSection === 'npm-libraries' ? (
              <CoreProNpmLibrariesSection
                kernel={kernel}
                snapshotRevision={snapshot.revision}
                canManage={canManage}
                effectiveSettings={effectiveSettings}
                formEpoch={formEpoch}
                onSavePartialSettings={savePartialSettings}
              />
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 3C: CORE RUNTIME & OBSERVABILITY                        */}
            {/* =============================================================== */}
            {activeSection === 'observability' ? (
              <CoreObservabilityPanel
                summary={valdevraSummary}
                healthReport={healthReport}
                healthRunning={healthRunning}
                recentLogsCount={snapshot.diagnostics.length}
                onRunHealthProbe={runValdevraHealthProbe}
                onDismissHealthProbe={() => setHealthReport(null)}
                onInvalidateQueryCache={() => {
                  const removed = kernel.invalidateQueryCache();
                  setMeshRefreshEpoch((prev) => prev + 1);
                  kernel.notify({
                    title: 'Core query cache cleared',
                    description: `Invalidated ${removed} cached query entr${removed === 1 ? 'y' : 'ies'}.`,
                    variant: 'default',
                  });
                }}
                onRefresh={() => setMeshRefreshEpoch((prev) => prev + 1)}
              />
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 4: SECURITY & LOCAL ISOLATION                           */}
            {/* =============================================================== */}
            {activeSection === 'security-policy' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                    Configure local pre-install verification, automatic transactional rollback on
                    live activation errors, plugin storage quota caps, and maximum external upload
                    size. Content sanitization and throttling live in Core Catalog modules.
                  </p>
                  {canManage ? (
                    <button
                      type="button"
                      onClick={() =>
                        void savePartialSettings(
                          CORE_SECURITY_PRO_DEFAULTS,
                          'Security & Isolation defaults'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Reset Section</span>
                    </button>
                  ) : null}
                </div>

                <SchemaForm
                  key={`core-security-${formEpoch}`}
                  schema={coreSecurityProSchema}
                  values={securityValues}
                  submitLabel="Save Security & Isolation Settings"
                  disabled={!canManage}
                  onSubmit={(next) => savePartialSettings(next, 'Security & Isolation settings')}
                />

                <div className="rounded-md border border-slate-200 divide-y divide-slate-100 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">External Backend HTTP APIs</p>
                      <p className="text-slate-500">
                        Zero server API routes exist; plugins cannot run raw fetch() or WebSocket calls.
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-emerald-700">0 routes · Local Only</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">Visual External API Allowlist</p>
                      <p className="text-slate-500">
                        Public HTTPS endpoints approved visually by administrators (no secrets stored).
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-slate-800">
                        {enabledExternalApisCount} enabled / {externalApis.length} total
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateAdminScoped('/admin/settings')}
                        className="font-medium text-slate-900 underline underline-offset-2 whitespace-nowrap"
                      >
                        Manage in Settings
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">Protected Core Extension IDs</p>
                      <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {CORE_PRO_PLUGIN_ID} · {LEGACY_CORE_PLUGIN_IDS.join(' · ')} · valdevra-core-theme
                      </p>
                    </div>
                    <span className="font-mono text-slate-700">Overwrite Locked</span>
                  </div>
                </div>
              </>
            ) : null}

            {/* =============================================================== */}
            {/* SECTION 5: COMPATIBILITY, CONFLICT GUARD & BRIDGE               */}
            {/* =============================================================== */}
            {activeSection === 'compatibility' ? (
              <>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Existing plugins, themes, browser storage states, and JSON backups from earlier
                  releases stay bidirectionally synced with{' '}
                  <code className="font-mono text-[11px] text-slate-900">{CORE_PRO_PLUGIN_ID}</code>.
                  Run SDK &amp; Conflict Verification below to ensure every Core Catalog module extends
                  Core SDK Pro without conflicts.
                </p>

                {/* Core SDK & Conflict Guard Verification Strip */}
                <div className="rounded-md border border-slate-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 text-xs">
                    <p className="font-semibold text-slate-900">
                      Core SDK Compliance &amp; Conflict Guard
                    </p>
                    <p className="text-slate-500">
                      Active Core modules:{' '}
                      <span className="font-mono tabular-nums text-slate-900">
                        {(snapshot.enabledCorePlugins ?? []).length}
                      </span>{' '}
                      · Active plugins:{' '}
                      <span className="font-mono tabular-nums text-slate-900">
                        {snapshot.enabledPlugins.length}
                      </span>{' '}
                      · Core disposals:{' '}
                      <span className="font-mono tabular-nums text-slate-900">
                        {trackedDisposals}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={runCoreConflictVerification}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verify Core Conflicts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void runValdevraHealthProbe()}
                      disabled={healthRunning}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{healthRunning ? 'Probing Health...' : 'Run Health Probe'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={runCoreCompliance}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Run SDK Audit</span>
                    </button>
                  </div>
                </div>

                {healthReport ? (
                  <ValdevraHealthInlineCard
                    report={healthReport}
                    onDismiss={() => setHealthReport(null)}
                  />
                ) : null}

                {coreConflictReport ? (
                  <CoreConflictAuditCard
                    report={coreConflictReport}
                    onDismiss={() => setCoreConflictReport(null)}
                  />
                ) : null}

                {complianceReport ? (
                  <ComplianceInlineCard
                    report={complianceReport}
                    onDismiss={() => setComplianceReport(null)}
                  />
                ) : null}

                {/* Legacy Core Compatibility Bridge Table */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-900">
                    Legacy Core Compatibility Bridge
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="px-4 py-2 font-semibold">Legacy Core ID</th>
                          <th className="px-4 py-2 font-semibold">Mapped Section</th>
                          <th className="px-4 py-2 font-semibold">Bridge Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-900">
                            valdevra-core-content
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            Core Pro → Content &amp; Blocks
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-emerald-700">
                            {coreLegacySynced.content ? 'Live Synced' : 'Auto-Bridge Active'}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-900">
                            valdevra-core-admin
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            Core Pro → Admin &amp; Governance
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-emerald-700">
                            {coreLegacySynced.admin ? 'Live Synced' : 'Auto-Bridge Active'}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-900">
                            vyeron-core-content / vyeron-core-admin
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            Auto-migrated on load &amp; backup import
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-emerald-700">
                            Remap Ready
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Local Core Pro Config Backup / Restore */}
                <div className="rounded-md border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5 text-xs">
                      <p className="font-semibold text-slate-900">
                        Portable Core Pro Configuration (.json)
                      </p>
                      <p className="text-slate-500">
                        Export or restore only your Core Pro subsystem preferences locally.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleExportCoreConfig}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Export JSON</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        onChange={(e) => void handleImportCoreConfigFile(e)}
                        className="sr-only"
                        aria-label="Import Core Pro configuration JSON"
                      />
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Import JSON</span>
                      </button>
                    </div>
                  </div>
                  {importError ? (
                    <p className="text-xs text-red-700 font-medium">{importError}</p>
                  ) : null}
                </div>

                {/* Core SDK Pro Extension Matrix (All 16 Exclusive Core Modules) */}
                <div className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      Core SDK Pro Compatibility &amp; Extension Modules ({snapshot.enabledCorePlugins.length}/{snapshot.corePluginCatalogIds.length} Active)
                    </span>
                    <button
                      type="button"
                      onClick={() => selectSection('core-catalog')}
                      className="inline-flex items-center gap-1 font-medium text-slate-800 hover:text-slate-950 underline underline-offset-2 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>Manage Core Modules ({snapshot.corePluginCatalogIds.length})</span>
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {kernel.getCorePluginCatalog().map((entry) => {
                      const isActiveSlot = (snapshot.enabledCorePlugins ?? []).includes(entry.id);
                      const isDocked = (snapshot.coreLinkedModules ?? []).includes(entry.id);
                      return (
                        <div
                          key={entry.id}
                          className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{entry.plugin.manifest.name}</p>
                            <p className="text-slate-600 mt-0.5">{entry.plugin.manifest.description}</p>
                          </div>
                          <div className="text-left sm:text-right shrink-0 font-mono text-[11px] text-slate-500">
                            <p>{entry.coreSubsystem ?? entry.category}</p>
                            <p
                              className={
                                isDocked
                                  ? 'text-[10px] font-semibold text-emerald-700'
                                  : isActiveSlot
                                    ? 'text-[10px] font-semibold text-amber-700'
                                    : 'text-[10px] text-slate-400'
                              }
                            >
                              {isDocked
                                ? 'Active · Docked in Core Pro'
                                : isActiveSlot
                                  ? 'Active · Global Core SDK'
                                  : 'Exclusive to Core SDK Pro'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function CoreConflictAuditCard({
  report,
  onDismiss,
}: {
  report: CoreConflictAuditReport;
  onDismiss: () => void;
}) {
  return (
    <div className="rounded-md border border-slate-200 overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {report.valid ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
          )}
          <span className="font-semibold text-slate-900">
            Core Conflict Verification: {report.valid ? 'Conflict-Free' : 'Conflicts Detected'} ·{' '}
            {report.activeCoreModuleCount} Active Core Modules
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
        >
          Dismiss
        </button>
      </div>
      <div className="px-4 py-2.5 text-slate-700 border-b border-slate-100 bg-white">
        {report.summary}
      </div>
      {report.blockingConflicts.length === 0 && report.warnings.length === 0 ? (
        <div className="px-4 py-3 text-emerald-800 bg-emerald-50/40">
          Core SDK Pro and all active Core Catalog modules operate in mutually compatible domains
          with zero policy, dependency, route, or exclusive-driver collisions.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 bg-white">
          {[...report.blockingConflicts, ...report.warnings].map((entry) => (
            <div key={entry.id} className="px-4 py-2.5 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{entry.title}</span>
                <span
                  className={`font-mono text-[10px] font-semibold uppercase ${
                    entry.severity === 'block' ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  {entry.scope} · {entry.severity}
                </span>
              </div>
              <p className="text-slate-600">{entry.reason}</p>
              <p className="text-[11px] text-slate-500">
                Recommendation: {entry.recommendation}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ComplianceInlineCard({
  report,
  onDismiss,
}: {
  report: ValdevraComplianceReport;
  onDismiss: () => void;
}) {
  const passCount = report.items.filter((c) => c.status === 'pass').length;
  return (
    <div className="rounded-md border border-slate-200 overflow-hidden text-xs">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          {report.valid ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          ) : (
            <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
          )}
          <span className="font-semibold text-slate-900">
            SDK Compliance: {report.valid ? 'Passed' : 'Attention Needed'} ({passCount}/{report.items.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-slate-500 hover:text-slate-900 font-medium"
        >
          Dismiss
        </button>
      </div>
      <div className="divide-y divide-slate-100">
        {report.items.map((chk) => (
          <div key={chk.id} className="flex items-start justify-between gap-3 px-4 py-2">
            <div>
              <p className="font-medium text-slate-900">{chk.label}</p>
              <p className="text-slate-500">{chk.detail}</p>
            </div>
            <span
              className={`font-mono text-[11px] font-semibold shrink-0 uppercase ${
                chk.status === 'pass'
                  ? 'text-emerald-700'
                  : chk.status === 'warn'
                    ? 'text-amber-700'
                    : 'text-red-700'
              }`}
            >
              {chk.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ValdevraHealthInlineCard({
  report,
  onDismiss,
}: {
  report: VwfHealthReport;
  onDismiss: () => void;
}) {
  const entries = Object.entries(report.checks);
  const passing = entries.filter(([, result]) => result.ok).length;
  return (
    <div className="rounded-md border border-slate-200 overflow-hidden text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {report.healthy ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
          )}
          <span className="font-semibold text-slate-900">
            Valdevra.js Core Health Probe: {report.status.toUpperCase()} ({passing}/{entries.length})
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            phase={report.phase}
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
        >
          Dismiss
        </button>
      </div>
      <div className="divide-y divide-slate-100 bg-white">
        {entries.map(([name, check]) => (
          <div key={name} className="flex items-start justify-between gap-3 px-4 py-2">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-semibold text-slate-900">
                {name}
                {check.critical ? (
                  <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                    critical
                  </span>
                ) : null}
              </p>
              {check.detail ? (
                <p className="text-slate-500 truncate">{check.detail}</p>
              ) : null}
            </div>
            <div className="text-right shrink-0 font-mono text-[11px]">
              <span
                className={`font-semibold uppercase ${
                  check.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {check.ok ? 'pass' : 'fail'}
              </span>
              <span className="ml-2 text-slate-400 tabular-nums">
                {check.latencyMs.toFixed(1)}ms
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
