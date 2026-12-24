import React, { useState } from 'react';
import {
  Activity,
  Download,
  GitBranch,
  History,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Upload,
} from '@/src/valdevra/iconsReact';
import { REGISTRY_INTERNAL_MODULES } from '../catalog/internalModules';
import { PACKAGE_CATEGORIES } from '../catalog/packages150';
import {
  calculateOverallProgress,
  calculatePackageProgress,
  evaluateCompatibility,
  resolveDependencies,
  scanPackageSecurity,
} from '../core/engines';
import type { PackagesRegistryController } from '../core/registryController';
import type {
  ProjectPackageEnvironment,
  RegistryPackageSpec,
  RegistrySnapshot,
} from '../core/types';

export function DependenciesView({
  catalog,
  env,
  controller,
}: {
  catalog: readonly RegistryPackageSpec[];
  env: ProjectPackageEnvironment;
  controller: PackagesRegistryController;
}) {
  const [selectedId, setSelectedId] = useState<string>('order-management');
  const map = controller.getCatalogMap();
  const resolution = resolveDependencies([selectedId], map);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-indigo-500" aria-hidden="true" />
              DAG Dependency Graph Resolver
            </h2>
            <p className="text-xs text-slate-500">
              Topological ordering, missing dependency checks, cycle detection, and optional separation.
            </p>
          </div>
          <label className="text-xs flex items-center gap-2">
            <span className="text-slate-500">Inspect:</span>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
            >
              {catalog.map((p) => (
                <option key={p.id} value={p.id}>
                  #{String(p.ordinal).padStart(3, '0')} {p.id}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3 text-xs">
          <p className="font-semibold">
            Resolution Status:{' '}
            <span className={resolution.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}>
              {resolution.ok ? 'Valid DAG (0 cycles, 0 missing)' : 'Blocked'}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2 font-mono">
            {resolution.activationOrder.map((id, i) => (
              <React.Fragment key={id}>
                {i > 0 && <span className="text-slate-400">→</span>}
                <span
                  className={`rounded border px-2.5 py-1 ${
                    env.packages[id]?.active
                      ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : env.packages[id]?.installed
                        ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  {id}
                </span>
              </React.Fragment>
            ))}
          </div>
          {resolution.optionalSuggested.length > 0 && (
            <p className="text-slate-500">
              Optional (never auto-installed): <span className="font-mono">{resolution.optionalSuggested.join(', ')}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function UpdatesAndRollbackView({
  env,
  controller,
  onNotice,
}: {
  env: ProjectPackageEnvironment;
  controller: PackagesRegistryController;
  onNotice: (message: string, tone?: 'ok' | 'err') => void;
}) {
  const installed = Object.values(env.packages).filter((r) => r.installed);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <RefreshCw className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          Updates &amp; Rollback Recovery ({env.projectId})
        </h2>
        <p className="text-xs text-slate-500">
          Every update stores a pre-update config and version snapshot for instant rollback.
        </p>
      </div>
      {installed.length === 0 ? (
        <p className="text-xs text-slate-500">
          No packages are installed in project &quot;{env.projectId}&quot; yet. Install a package from the Catalog first.
        </p>
      ) : (
        <div className="space-y-2">
          {installed.map((rec) => {
            const spec = controller.getPackage(rec.packageId);
            return (
              <div
                key={rec.packageId}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    {spec?.name ?? rec.packageId}{' '}
                    <span className="font-mono font-normal text-slate-500">
                      v{rec.installedVersion}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    Snapshots saved: {rec.rollbackSnapshots.length} · State: {rec.state}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = controller.updatePackage(rec.packageId, undefined, {
                        projectId: env.projectId,
                      });
                      onNotice(res.ok ? res.detail ?? 'Updated.' : res.error ?? 'Failed.', res.ok ? 'ok' : 'err');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-medium cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Bump Minor</span>
                  </button>
                  <button
                    type="button"
                    disabled={rec.rollbackSnapshots.length === 0}
                    onClick={() => {
                      const res = controller.rollbackPackage(rec.packageId, {
                        projectId: env.projectId,
                      });
                      onNotice(res.ok ? res.detail ?? 'Rolled back.' : res.error ?? 'Failed.', res.ok ? 'ok' : 'err');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Rollback</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function HealthAndSecurityView({
  catalog,
  env,
  controller,
}: {
  catalog: readonly RegistryPackageSpec[];
  env: ProjectPackageEnvironment;
  controller: PackagesRegistryController;
}) {
  const settings = controller.getSettings();
  const diag = controller.getDiagnosticsReport(env.projectId);
  const scanSummary = catalog.reduce(
    (acc, pkg) => {
      const s = scanPackageSecurity(pkg, undefined, {
        enforceSignatureCheck: settings.enforceSignatureCheck,
      });
      if (s.passed) acc.passed += 1;
      else acc.blocked += 1;
      if (s.signatureStatus === 'verified') acc.verified += 1;
      else if (s.signatureStatus === 'integrity-only') acc.integrityOnly += 1;
      const c = evaluateCompatibility(pkg, settings.compatibilityTargetVersion);
      if (c.status === 'compatible') acc.compatExact += 1;
      return acc;
    },
    { passed: 0, blocked: 0, verified: 0, integrityOnly: 0, compatExact: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500">Integrity Passed</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums">
            {scanSummary.passed}/{catalog.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500">Signature Verified</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums">
            {scanSummary.verified} ({scanSummary.integrityOnly} integrity-only)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500">Mounted Runtimes</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums">
            {diag.mountedRuntimes.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-slate-500">Open Breakers</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums">
            {diag.openCircuitBreakers.length}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          34 Internal Registry Modules Inventory
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Module</th>
                <th className="py-2 pr-3 font-medium">Contract</th>
                <th className="py-2 pr-3 font-medium">Responsibility</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {REGISTRY_INTERNAL_MODULES.map((m) => (
                <tr key={m.id} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-2 pr-3 font-mono text-slate-500">{String(m.order).padStart(2, '0')}</td>
                  <td className="py-2 pr-3 font-medium whitespace-nowrap">{m.name}</td>
                  <td className="py-2 pr-3 font-mono text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                    {m.contract}
                  </td>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{m.responsibility}</td>
                  <td className="py-2 font-mono text-emerald-600 dark:text-emerald-400">{m.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function DevelopmentTrackerView({
  catalog,
  taskOverrides,
  controller,
}: {
  catalog: readonly RegistryPackageSpec[];
  taskOverrides: Readonly<Record<string, Record<string, boolean>>>;
  controller: PackagesRegistryController;
}) {
  const [catFilter, setCatFilter] = useState<string>('all');
  const overall = calculateOverallProgress(catalog, taskOverrides);

  const visible =
    catFilter === 'all' ? catalog : catalog.filter((p) => p.category === catFilter);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-indigo-500" aria-hidden="true" />
              Honest 150-Package Development Tracker
            </h2>
            <p className="text-xs text-slate-500">
              Only {overall.executableCount} reference packages have executable runtimes today. The remaining {overall.totalPackages - overall.executableCount} entries are tracked specifications audited against ValdevraCMS.
            </p>
          </div>
          <div className="text-right font-mono tabular-nums text-xs">
            <p className="text-lg font-semibold">{overall.percent}%</p>
            <p className="text-slate-500">
              {overall.tasksDone}/{overall.tasksTotal} verification tasks
            </p>
          </div>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all"
            style={{ width: `${overall.percent}%` }}
          />
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
              catFilter === 'all'
                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            All ({catalog.length})
          </button>
          {PACKAGE_CATEGORIES.map((c) => {
            const count = catalog.filter((p) => p.category === c.id).length;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCatFilter(c.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                  catFilter === c.id
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {c.code}: {c.name} ({count})
              </button>
            );
          })}
        </div>
      </section>

      <div className="space-y-2">
        {visible.map((pkg) => {
          const ov = taskOverrides[pkg.id];
          const prog = calculatePackageProgress(pkg, ov);
          return (
            <details
              key={pkg.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs"
            >
              <summary className="flex flex-wrap items-center justify-between gap-2 cursor-pointer list-none">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-slate-400">#{String(pkg.ordinal).padStart(3, '0')}</span>
                  <span className="font-semibold truncate">{pkg.name}</span>
                  <span className="font-mono text-slate-500">{pkg.devStatus}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {prog.done}/{prog.total} ({prog.percent}%)
                </span>
              </summary>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pkg.tasks.map((task) => {
                  const checked = ov && task.id in ov ? Boolean(ov[task.id]) : task.done;
                  return (
                    <label key={task.id} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          controller.toggleTaskOverride(pkg.id, task.id, e.target.checked)
                        }
                      />
                      <span className={checked ? 'line-through text-slate-400' : ''}>
                        {task.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

export function HistoryAndAuditView({ snapshot }: { snapshot: RegistrySnapshot }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          Lifecycle History ({snapshot.history.length})
        </h2>
        <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
          {snapshot.history.length === 0 ? (
            <p className="text-slate-500">No install/activate/update events yet.</p>
          ) : (
            snapshot.history.map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-0.5"
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold">
                    {h.projectId} · {h.action} · {h.packageId}
                  </span>
                  <span className="text-slate-500">{h.status}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{h.detail}</p>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Activity className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          Security &amp; Governance Audit ({snapshot.audit.length})
        </h2>
        <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
          {snapshot.audit.length === 0 ? (
            <p className="text-slate-500">No audit entries recorded yet.</p>
          ) : (
            snapshot.audit.map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-0.5"
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold">
                    {a.actor} · {a.action}
                  </span>
                  <span
                    className={
                      a.outcome === 'allowed'
                        ? 'text-emerald-600'
                        : a.outcome === 'denied'
                          ? 'text-amber-600'
                          : 'text-rose-600'
                    }
                  >
                    {a.outcome}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  [{a.projectId}] {a.target} — {a.detail}
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export function SettingsAndBackupView({
  controller,
  onNotice,
}: {
  controller: PackagesRegistryController;
  onNotice: (message: string, tone?: 'ok' | 'err') => void;
}) {
  const settings = controller.getSettings();
  const [backupText, setBackupText] = useState('');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Settings className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          Active Governance Settings
        </h2>
        <p className="text-slate-500">
          Configured via ValdevraCMS Plugin Settings for <code>valdevra-packages-registry</code>:
        </p>
        <dl className="grid grid-cols-2 gap-2 pt-1">
          <dt className="text-slate-500">Default Project</dt>
          <dd className="font-mono">{settings.defaultProjectId}</dd>
          <dt className="text-slate-500">Framework Target</dt>
          <dd className="font-mono">{settings.compatibilityTargetVersion}</dd>
          <dt className="text-slate-500">Signature Check</dt>
          <dd className="font-mono">{settings.enforceSignatureCheck ? 'Required' : 'Advisory'}</dd>
          <dt className="text-slate-500">Project Isolation</dt>
          <dd className="font-mono">{settings.strictProjectIsolation ? 'Strict' : 'Shared'}</dd>
          <dt className="text-slate-500">Optional Auto-Install</dt>
          <dd className="font-mono">{settings.allowOptionalAutoInstall ? 'Enabled' : 'Disabled'}</dd>
          <dt className="text-slate-500">Max Audit Entries</dt>
          <dd className="font-mono">{settings.maxAuditEntries}</dd>
        </dl>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <h2 className="text-sm font-semibold">Registry Backup &amp; Recovery (JSON)</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const json = controller.exportBackup();
              setBackupText(json);
              onNotice('Exported Registry backup JSON below.', 'ok');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 font-medium text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Backup</span>
          </button>
          <button
            type="button"
            disabled={!backupText.trim()}
            onClick={() => {
              const res = controller.restoreBackup(backupText);
              onNotice(res.ok ? res.detail ?? 'Restored.' : res.error ?? 'Restore failed.', res.ok ? 'ok' : 'err');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Validate &amp; Restore</span>
          </button>
        </div>
        <label htmlFor="registry-backup-json" className="sr-only">
          Registry backup JSON
        </label>
        <textarea
          id="registry-backup-json"
          rows={8}
          value={backupText}
          onChange={(e) => setBackupText(e.target.value)}
          placeholder="Click Export Backup or paste a validated schemaVersion 1 Registry backup JSON..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-[11px]"
        />
      </section>
    </div>
  );
}
