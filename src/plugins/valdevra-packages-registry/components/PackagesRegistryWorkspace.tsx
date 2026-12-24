import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Package,
  Plus,
  Power,
  PowerOff,
  Search,
  ShieldCheck,
} from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import { REGISTRY_INTERNAL_MODULES } from '../catalog/internalModules';
import { PACKAGE_CATEGORIES } from '../catalog/packages150';
import {
  calculateOverallProgress,
  evaluateCompatibility,
  filterAndSortPackages,
} from '../core/engines';
import type { PackagesRegistryController } from '../core/registryController';
import type { CompatibilityStatus, PackageCategoryId } from '../core/types';
import { PackageDetailModal } from './PackageDetailModal';
import { PackageFactoryPanel } from './PackageFactoryPanel';
import {
  DependenciesView,
  DevelopmentTrackerView,
  HealthAndSecurityView,
  HistoryAndAuditView,
  SettingsAndBackupView,
  UpdatesAndRollbackView,
} from './RegistrySubViews';

type RegistryTab =
  | 'overview'
  | 'catalog'
  | 'installed'
  | 'active'
  | 'inactive'
  | 'dependencies'
  | 'updates'
  | 'health'
  | 'factory'
  | 'tracker'
  | 'audit'
  | 'settings';

const NAV_TABS: readonly { id: RegistryTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'installed', label: 'Installed' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
  { id: 'dependencies', label: 'Dependencies' },
  { id: 'updates', label: 'Updates' },
  { id: 'health', label: 'Health & Security' },
  { id: 'factory', label: 'Factory & AI' },
  { id: 'tracker', label: 'Tracker (150)' },
  { id: 'audit', label: 'History & Audit' },
  { id: 'settings', label: 'Settings & Backup' },
];

export function PackagesRegistryDashboardWidget({
  controller,
}: {
  controller: PackagesRegistryController;
}) {
  const snap = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot
  );
  const env = snap.projects[snap.activeProjectId];
  const installedCount = env ? Object.values(env.packages).filter((p) => p.installed).length : 0;
  const activeCount = env ? Object.values(env.packages).filter((p) => p.active).length : 0;
  const catalogCount = controller.getCatalog().length;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            First-party ecosystem · {snap.activeProjectId}
          </p>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Valdevra Packages Registry
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            const match =
              typeof window !== 'undefined'
                ? window.location.pathname.match(/^\/admin\/projects\/([^/]+)/)
                : null;
            const target =
              match && match[1] !== 'new'
                ? `/admin/projects/${match[1]}/ext/valdevra-packages-registry/packages-registry-workspace`
                : '/admin/packages-registry';
            navigateValdevra(target);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Catalog</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{catalogCount}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Installed</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{installedCount}</p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400 font-sans">Active</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{activeCount}</p>
        </div>
      </div>
    </div>
  );
}

export function PackagesRegistryWorkspace({
  controller,
}: {
  controller: PackagesRegistryController;
}) {
  const snap = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot
  );

  const [tab, setTab] = useState<RegistryTab>('overview');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<PackageCategoryId | 'all'>('all');
  const [compatFilter, setCompatFilter] = useState<CompatibilityStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<'ordinal' | 'name' | 'category' | 'version' | 'updatedAt'>('ordinal');
  const [modeFilter, setModeFilter] = useState<'all' | 'executable' | 'spec-only'>('all');
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [newProjectInput, setNewProjectInput] = useState('');
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const pushNotice = (text: string, tone: 'ok' | 'err' = 'ok') => setNotice({ text, tone });

  const catalog = controller.getCatalog();
  const env = snap.projects[snap.activeProjectId] ?? controller.getProjectEnvironment(snap.activeProjectId);
  const settings = controller.getSettings();
  const overall = useMemo(
    () => calculateOverallProgress(catalog, snap.taskOverrides),
    [catalog, snap.taskOverrides]
  );

  const envStats = useMemo(() => {
    const records = Object.values(env.packages);
    return {
      installed: records.filter((r) => r.installed).length,
      active: records.filter((r) => r.active).length,
      inactive: records.filter((r) => r.installed && !r.active).length,
      failed: records.filter((r) => r.state === 'failed' || r.circuitBreakerOpen).length,
    };
  }, [env.packages]);

  const effectiveStatusFilter =
    tab === 'installed'
      ? 'installed'
      : tab === 'active'
        ? 'active'
        : tab === 'inactive'
          ? 'inactive'
          : modeFilter;

  const filteredPackages = useMemo(
    () =>
      filterAndSortPackages(
        catalog,
        {
          search,
          category: categoryFilter,
          compatibilityFilter: compatFilter,
          statusFilter: effectiveStatusFilter,
          sortBy,
          targetFramework: settings.compatibilityTargetVersion,
        },
        env
      ),
    [catalog, search, categoryFilter, compatFilter, effectiveStatusFilter, sortBy, settings.compatibilityTargetVersion, env]
  );

  const selectedPkg = selectedPkgId ? controller.getPackage(selectedPkgId) ?? null : null;
  const projectIds = Object.keys(snap.projects);

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectInput.trim()) return;
    const res = controller.switchProject(newProjectInput, newProjectInput.trim());
    if (res.ok) {
      setNewProjectInput('');
      pushNotice(res.detail ?? 'Switched project scope.', 'ok');
    } else {
      pushNotice(res.error ?? 'Could not switch project.', 'err');
    }
  };

  const renderCatalogSection = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="relative lg:col-span-2">
          <Search
            className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="registry-search" className="sr-only">
            Search packages by name or ID
          </label>
          <input
            id="registry-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search 150 packages by name, ID, capability..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-2"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as PackageCategoryId | 'all')}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
        >
          <option value="all">All 14 categories</option>
          {PACKAGE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by compatibility"
          value={compatFilter}
          onChange={(e) => setCompatFilter(e.target.value as CompatibilityStatus | 'all')}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
        >
          <option value="all">All compatibility</option>
          <option value="compatible">Compatible</option>
          <option value="compatible-with-warnings">Spec target (warnings)</option>
          <option value="requires-update">Requires update</option>
          <option value="incompatible">Incompatible</option>
        </select>
        <div className="flex gap-2">
          {tab === 'catalog' && (
            <select
              aria-label="Filter by implementation mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'all' | 'executable' | 'spec-only')}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2"
            >
              <option value="all">All modes</option>
              <option value="executable">Executable ({overall.executableCount})</option>
              <option value="spec-only">Tracked specs</option>
            </select>
          )}
          <select
            aria-label="Sort packages"
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as 'ordinal' | 'name' | 'category' | 'version' | 'updatedAt'
              )
            }
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2"
          >
            <option value="ordinal">Sort: Order</option>
            <option value="name">Sort: Name</option>
            <option value="category">Sort: Category</option>
            <option value="version">Sort: Version</option>
            <option value="updatedAt">Sort: Updated</option>
          </select>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Showing <strong className="font-mono">{filteredPackages.length}</strong> package(s) in project{' '}
        <strong className="font-mono">{env.projectId}</strong>. All packages are inactive by default until explicitly installed and activated.
      </p>

      {filteredPackages.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
          No packages match the current filter in project &quot;{env.projectId}&quot;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredPackages.map((pkg) => {
            const rec = env.packages[pkg.id];
            const isInstalled = Boolean(rec?.installed);
            const isActive = Boolean(rec?.active);
            const compat = evaluateCompatibility(pkg, settings.compatibilityTargetVersion);
            return (
              <article
                key={pkg.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono text-slate-400">
                      #{String(pkg.ordinal).padStart(3, '0')} · {pkg.category} · v{rec?.installedVersion ?? pkg.version}
                    </p>
                    <h3 className="text-sm font-semibold truncate">{pkg.name}</h3>
                    <p className="text-[11px] font-mono text-slate-500 truncate">{pkg.id}</p>
                  </div>
                  <span
                    className={`text-[11px] font-mono shrink-0 ${
                      isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : isInstalled
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {isActive ? 'active' : isInstalled ? 'installed' : 'available'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {pkg.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span>{pkg.hasExecutableRuntime ? 'Executable runtime' : 'Tracked spec'}</span>
                  <span>·</span>
                  <span>{compat.status}</span>
                  <span>·</span>
                  <span>{pkg.requiredDeps.length} deps</span>
                </div>

                <div className="mt-auto pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  {!isInstalled ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = controller.installPackage(pkg.id, { projectId: env.projectId });
                        pushNotice(res.ok ? res.detail ?? 'Installed.' : res.error ?? 'Blocked.', res.ok ? 'ok' : 'err');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>Install</span>
                    </button>
                  ) : !isActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = controller.activatePackage(pkg.id, { projectId: env.projectId });
                        pushNotice(res.ok ? res.detail ?? 'Activated.' : res.error ?? 'Blocked.', res.ok ? 'ok' : 'err');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      <Power className="h-3 w-3" aria-hidden="true" />
                      <span>Activate</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const res = controller.deactivatePackage(pkg.id, { projectId: env.projectId });
                        pushNotice(res.ok ? res.detail ?? 'Deactivated.' : res.error ?? 'Blocked.', res.ok ? 'ok' : 'err');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      <PowerOff className="h-3 w-3" aria-hidden="true" />
                      <span>Deactivate</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedPkgId(pkg.id)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Details
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Service packages-registry:core · Target @valdevra/* {settings.compatibilityTargetVersion} · AI Platform{' '}
            {snap.aiPlatformConnected ? 'connected' : 'standby'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
            <Package className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>Valdevra Packages Registry</span>
          </h1>
          <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            First-party application-feature package ecosystem managing {catalog.length} independent Valdevra.js packages across 14 categories and {REGISTRY_INTERNAL_MODULES.length} internal Registry modules with strict project isolation.
          </p>
        </div>

        {/* Project Scope Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
          <label className="text-xs flex items-center gap-2">
            <span className="text-slate-500 whitespace-nowrap">Project scope:</span>
            <select
              aria-label="Active project scope"
              value={snap.activeProjectId}
              onChange={(e) => {
                const res = controller.switchProject(e.target.value);
                if (res.ok) pushNotice(res.detail ?? 'Switched project.', 'ok');
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
            >
              {projectIds.map((pid) => (
                <option key={pid} value={pid}>
                  {pid}
                </option>
              ))}
            </select>
          </label>
          <form onSubmit={handleAddProject} className="flex items-center gap-1.5">
            <label htmlFor="new-project-id" className="sr-only">
              Create or switch project workspace
            </label>
            <input
              id="new-project-id"
              type="text"
              value={newProjectInput}
              onChange={(e) => setNewProjectInput(e.target.value)}
              placeholder="New project ID..."
              className="w-40 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              aria-label="Add project scope"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scope</span>
            </button>
          </form>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            notice.tone === 'err'
              ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
              : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav
        className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-px"
        aria-label="Valdevra Packages Registry sections"
      >
        {NAV_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-500">Catalog Total</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{catalog.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-500">Executable Modules</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{overall.executableCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-500">Installed ({env.projectId})</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{envStats.installed}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-500">Active ({env.projectId})</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{envStats.active}</p>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-500">Internal Modules</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums">{REGISTRY_INTERNAL_MODULES.length}</p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                14 Application Package Categories (A–N)
              </h2>
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Browse full catalog →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {PACKAGE_CATEGORIES.map((cat) => {
                const count = catalog.filter((p) => p.category === cat.id).length;
                const execCount = catalog.filter((p) => p.category === cat.id && p.hasExecutableRuntime).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat.id);
                      setTab('catalog');
                    }}
                    className="text-left rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:border-indigo-400 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {cat.code}. {cat.name}
                      </span>
                      <span className="font-mono text-slate-500">{count}</span>
                    </div>
                    <p className="text-slate-500 line-clamp-2">{cat.description}</p>
                    {execCount > 0 && (
                      <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        {execCount} executable reference module(s)
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {(tab === 'catalog' || tab === 'installed' || tab === 'active' || tab === 'inactive') &&
        renderCatalogSection()}

      {tab === 'dependencies' && (
        <DependenciesView catalog={catalog} env={env} controller={controller} />
      )}

      {tab === 'updates' && (
        <UpdatesAndRollbackView env={env} controller={controller} onNotice={pushNotice} />
      )}

      {tab === 'health' && (
        <HealthAndSecurityView catalog={catalog} env={env} controller={controller} />
      )}

      {tab === 'factory' && (
        <PackageFactoryPanel
          drafts={snap.factoryDrafts}
          projectId={env.projectId}
          controller={controller}
          onNotice={pushNotice}
        />
      )}

      {tab === 'tracker' && (
        <DevelopmentTrackerView
          catalog={catalog}
          taskOverrides={snap.taskOverrides}
          controller={controller}
        />
      )}

      {tab === 'audit' && <HistoryAndAuditView snapshot={snap} />}

      {tab === 'settings' && (
        <SettingsAndBackupView controller={controller} onNotice={pushNotice} />
      )}

      {selectedPkg && (
        <PackageDetailModal
          pkg={selectedPkg}
          env={env}
          history={snap.history}
          taskOverrides={snap.taskOverrides[selectedPkg.id]}
          controller={controller}
          onClose={() => setSelectedPkgId(null)}
          onNotice={pushNotice}
        />
      )}
    </div>
  );
}
