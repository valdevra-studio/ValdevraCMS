import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  History,
  Info,
  Lock,
  Play,
  Power,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import type { PackagesRegistryController } from '../core/registryController';
import {
  calculatePackageProgress,
  evaluateCompatibility,
  resolveDependencies,
  scanPackageSecurity,
} from '../core/engines';
import type {
  PackageHealthReport,
  ProjectPackageEnvironment,
  RegistryHistoryEntry,
  RegistryPackageSpec,
} from '../core/types';

type DetailTab =
  | 'overview'
  | 'docs'
  | 'dependencies'
  | 'config'
  | 'runtime'
  | 'security'
  | 'changelog'
  | 'tests'
  | 'history';

const TABS: readonly { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'docs', label: 'Docs' },
  { id: 'dependencies', label: 'Dependencies' },
  { id: 'config', label: 'Config' },
  { id: 'runtime', label: 'Runtime' },
  { id: 'security', label: 'Security' },
  { id: 'changelog', label: 'Changelog' },
  { id: 'tests', label: 'Tests' },
  { id: 'history', label: 'History' },
];

export function PackageDetailModal({
  pkg,
  env,
  history,
  taskOverrides,
  controller,
  onClose,
  onNotice,
}: {
  pkg: RegistryPackageSpec;
  env: ProjectPackageEnvironment;
  history: readonly RegistryHistoryEntry[];
  taskOverrides?: Readonly<Record<string, boolean>>;
  controller: PackagesRegistryController;
  onClose: () => void;
  onNotice: (message: string, tone?: 'ok' | 'err') => void;
}) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [sensitiveApproved, setSensitiveApproved] = useState(false);
  const [confirmUninstall, setConfirmUninstall] = useState(false);
  const [lastTestReport, setLastTestReport] = useState<PackageHealthReport | null>(null);
  const [selectedActionId, setSelectedActionId] = useState<string>('');
  const [payloadText, setPayloadText] = useState<string>('{}');
  const [runtimeResult, setRuntimeResult] = useState<string | null>(null);

  const rec = env.packages[pkg.id];
  const isInstalled = Boolean(rec?.installed);
  const isActive = Boolean(rec?.active);
  const isPolicyDisabled = env.disabledByPolicyIds.includes(pkg.id);

  const [configDraft, setConfigDraft] = useState<Record<string, string | boolean | number>>(() => {
    const base: Record<string, string | boolean | number> = {};
    for (const f of pkg.configFields) {
      base[f.key] = rec?.config?.[f.key] ?? f.defaultValue;
    }
    return base;
  });

  const settings = controller.getSettings();
  const compat = evaluateCompatibility(pkg, settings.compatibilityTargetVersion);
  const security = scanPackageSecurity(pkg, undefined, {
    enforceSignatureCheck: settings.enforceSignatureCheck,
  });
  const deps = resolveDependencies([pkg.id], controller.getCatalogMap());
  const progress = calculatePackageProgress(pkg, taskOverrides);
  const pkgHistory = history.filter((h) => h.packageId === pkg.id && h.projectId === env.projectId);

  const handleAction = (fn: () => { ok: boolean; detail?: string; error?: string }) => {
    const res = fn();
    if (res.ok) {
      onNotice(res.detail ?? 'Action completed.', 'ok');
    } else {
      onNotice(res.error ?? 'Action could not be completed.', 'err');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pkg-detail-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>#{String(pkg.ordinal).padStart(3, '0')}</span>
              <span>·</span>
              <span>{pkg.id}</span>
              <span>·</span>
              <span>v{rec?.installedVersion ?? pkg.version}</span>
              <span>·</span>
              <span>{env.projectId}</span>
            </div>
            <h2
              id="pkg-detail-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100 truncate"
            >
              {pkg.name}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">{pkg.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${pkg.name} details`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-5 py-3">
          {pkg.requiresApprovalOnInstall && (
            <label className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 mr-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sensitiveApproved}
                onChange={(e) => setSensitiveApproved(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Approve sensitive access</span>
            </label>
          )}

          {!isInstalled ? (
            <button
              type="button"
              disabled={isPolicyDisabled}
              onClick={() =>
                handleAction(() =>
                  controller.installPackage(pkg.id, {
                    projectId: env.projectId,
                    approved: sensitiveApproved,
                  })
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Install (Inactive)</span>
            </button>
          ) : (
            <>
              {!isActive ? (
                <button
                  type="button"
                  disabled={isPolicyDisabled || Boolean(rec?.circuitBreakerOpen)}
                  onClick={() =>
                    handleAction(() =>
                      controller.activatePackage(pkg.id, {
                        projectId: env.projectId,
                        approved: sensitiveApproved,
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Activate</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    handleAction(() =>
                      controller.deactivatePackage(pkg.id, { projectId: env.projectId })
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Deactivate</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  handleAction(() =>
                    controller.updatePackage(pkg.id, undefined, { projectId: env.projectId })
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Update</span>
              </button>

              {rec && rec.rollbackSnapshots.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    handleAction(() =>
                      controller.rollbackPackage(pkg.id, { projectId: env.projectId })
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Rollback ({rec.rollbackSnapshots[0].version})</span>
                </button>
              )}

              {rec?.circuitBreakerOpen && (
                <button
                  type="button"
                  onClick={() =>
                    handleAction(() => controller.resetCircuitBreaker(pkg.id, env.projectId))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset Circuit Breaker</span>
                </button>
              )}

              {!confirmUninstall ? (
                <button
                  type="button"
                  onClick={() => setConfirmUninstall(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Uninstall</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleAction(() =>
                        controller.uninstallPackage(pkg.id, {
                          projectId: env.projectId,
                          preserveConfig: true,
                        })
                      );
                      setConfirmUninstall(false);
                    }}
                    className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Uninstall (Keep Config)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAction(() =>
                        controller.uninstallPackage(pkg.id, {
                          projectId: env.projectId,
                          confirmDataLoss: true,
                        })
                      );
                      setConfirmUninstall(false);
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Delete All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUninstall(false)}
                    className="text-xs text-slate-500 px-1.5 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() =>
              handleAction(() =>
                controller.setPolicyDisabled(pkg.id, !isPolicyDisabled, env.projectId)
              )
            }
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPolicyDisabled ? 'Clear Policy Block' : 'Disable by Policy'}</span>
          </button>
        </div>

        {/* Tab Bar */}
        <div
          className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 px-5 pt-2"
          role="tablist"
          aria-label="Package detail sections"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {tab === 'overview' && (
            <div className="space-y-4">
              {rec?.lastError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-200">
                  <strong>Last Runtime Fault:</strong> {rec.lastError}
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500 dark:text-slate-400">Runtime Mode</p>
                  <p className="mt-1 font-semibold">
                    {pkg.hasExecutableRuntime ? 'Executable Module' : 'Tracked Specification'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500 dark:text-slate-400">Dev Status</p>
                  <p className="mt-1 font-semibold font-mono">{pkg.devStatus}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500 dark:text-slate-400">Compatibility</p>
                  <p className="mt-1 font-semibold">{compat.status}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500 dark:text-slate-400">Progress</p>
                  <p className="mt-1 font-semibold font-mono tabular-nums">
                    {progress.done}/{progress.total} ({progress.percent}%)
                  </p>
                </div>
              </div>

              {pkg.existingOverlapNote && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3 text-xs flex gap-2">
                  <Info className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Architecture Reuse Note:</strong> {pkg.existingOverlapNote} (audit classification:{' '}
                    <code>{pkg.auditClassification}</code>)
                  </span>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                  Key Capabilities
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {pkg.features.map((feat) => (
                    <li
                      key={feat}
                      className="rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                    >
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === 'docs' && (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                <span>Specification &amp; Integration Guide</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{pkg.documentationSummary}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold">Registered Service Contracts</p>
                  <p className="font-mono text-slate-500">{pkg.services.join(', ') || 'None'}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold">Domain Events</p>
                  <p className="font-mono text-slate-500">{pkg.events.join(', ') || 'None'}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold">Framework Range</p>
                  <p className="font-mono text-slate-500">
                    @valdevra/* {pkg.frameworkRange} · SDK {pkg.sdkApiVersion}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold">Publisher &amp; License</p>
                  <p className="text-slate-500">
                    {pkg.publisher} · {pkg.license}
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'dependencies' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <GitBranch className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                <span>DAG Activation Order</span>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-slate-500 mb-2">Topological order (dependencies activated first):</p>
                <div className="flex flex-wrap items-center gap-2 font-mono">
                  {deps.activationOrder.map((id, idx) => (
                    <React.Fragment key={id}>
                      {idx > 0 && <span className="text-slate-400">→</span>}
                      <span
                        className={`rounded border px-2 py-1 ${
                          env.packages[id]?.active
                            ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {id}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="font-semibold mb-1">Required Dependencies ({pkg.requiredDeps.length})</p>
                  {pkg.requiredDeps.length === 0 ? (
                    <p className="text-slate-500">No required dependencies.</p>
                  ) : (
                    <ul className="space-y-1 font-mono">
                      {pkg.requiredDeps.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="font-semibold mb-1">
                    Optional Dependencies ({pkg.optionalDeps.length}) — never auto-activated
                  </p>
                  {pkg.optionalDeps.length === 0 ? (
                    <p className="text-slate-500">No optional dependencies.</p>
                  ) : (
                    <ul className="space-y-1 font-mono">
                      {pkg.optionalDeps.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'config' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Sliders className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                <span>Project-Scoped Configuration ({env.projectId})</span>
              </div>
              {!isInstalled && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Install this package in project &quot;{env.projectId}&quot; to persist configuration changes.
                </p>
              )}
              <div className="space-y-3">
                {pkg.configFields.map((field) => {
                  const inputId = `cfg-${pkg.id}-${field.key}`;
                  const val = configDraft[field.key];
                  return (
                    <div
                      key={field.key}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                    >
                      <label htmlFor={inputId} className="block text-xs font-semibold">
                        {field.label}
                      </label>
                      <p className="text-xs text-slate-500">{field.description}</p>
                      {field.type === 'boolean' ? (
                        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            id={inputId}
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) =>
                              setConfigDraft((prev) => ({ ...prev, [field.key]: e.target.checked }))
                            }
                          />
                          <span>{val ? 'Enabled' : 'Disabled'}</span>
                        </label>
                      ) : field.type === 'select' && field.options ? (
                        <select
                          id={inputId}
                          value={String(val)}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                        >
                          {field.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'number' ? (
                        <input
                          id={inputId}
                          type="number"
                          value={Number(val)}
                          onChange={(e) =>
                            setConfigDraft((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                        />
                      ) : (
                        <input
                          id={inputId}
                          type={field.type === 'secret' ? 'password' : 'text'}
                          value={String(val ?? '')}
                          placeholder={field.type === 'secret' ? 'ENV_VAR_NAME (masked)' : ''}
                          autoComplete="off"
                          onChange={(e) =>
                            setConfigDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!isInstalled}
                onClick={() =>
                  handleAction(() =>
                    controller.configurePackage(pkg.id, configDraft, { projectId: env.projectId })
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Scoped Config</span>
              </button>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {security.passed ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-rose-500" aria-hidden="true" />
                )}
                <span>Integrity &amp; Least-Privilege Security Scan</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">Integrity Digest</p>
                  <p className="mt-1 font-mono break-all">{pkg.checksum}</p>
                  <p className="mt-1 text-slate-500">
                    {security.checksumValid ? 'Digest valid' : 'Digest mismatch'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">Signature Status</p>
                  <p className="mt-1 font-semibold">{security.signatureStatus}</p>
                  <p className="mt-1 text-slate-500">
                    {security.signatureStatus === 'verified'
                      ? 'Reference module verified.'
                      : 'Integrity checksum only; no external publisher cert.'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-slate-500">Permission Tier</p>
                  <p className="mt-1 font-semibold">{security.permissionsTier}</p>
                  <p className="mt-1 font-mono text-slate-500">{pkg.permissions.join(', ')}</p>
                </div>
              </div>
              <div className="space-y-2">
                {security.findings.length === 0 ? (
                  <p className="text-emerald-600 dark:text-emerald-400">
                    No blocking static security findings detected.
                  </p>
                ) : (
                  security.findings.map((f, i) => (
                    <div
                      key={`${f.code}-${i}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5"
                    >
                      <span className="font-mono font-semibold mr-2">[{f.severity.toUpperCase()}] {f.code}</span>
                      <span>{f.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'changelog' && (
            <div className="space-y-3 text-xs">
              {pkg.changelog.map((c) => (
                <div
                  key={`${c.version}-${c.date}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between font-mono">
                    <strong>v{c.version}</strong>
                    <span className="text-slate-500">{c.date}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{c.summary}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'tests' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLastTestReport(controller.runPackageSelfTest(pkg.id, env.projectId))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 font-medium text-white cursor-pointer"
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run Self-Test &amp; Validation</span>
                </button>
                {isInstalled && (
                  <button
                    type="button"
                    onClick={() =>
                      handleAction(() =>
                        controller.recordRuntimeFailure(
                          pkg.id,
                          'Simulated fault isolation probe.',
                          env.projectId
                        )
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 px-3 py-1.5 font-medium text-amber-700 dark:text-amber-300 cursor-pointer"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Test Fault Isolation</span>
                  </button>
                )}
              </div>
              {(lastTestReport ?? rec?.lastHealth) && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <p className="font-semibold">
                    Status: {(lastTestReport ?? rec?.lastHealth)?.status} —{' '}
                    {(lastTestReport ?? rec?.lastHealth)?.message}
                  </p>
                  <ul className="space-y-1">
                    {(lastTestReport ?? rec?.lastHealth)?.checks.map((ch) => (
                      <li key={ch.name} className="flex items-start justify-between gap-3">
                        <span className="font-medium">{ch.name}</span>
                        <span className={ch.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}>
                          {ch.ok ? 'PASS' : 'FAIL'} · {ch.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {tab === 'runtime' && (() => {
            const actions = controller.getRuntimeActions(pkg.id, env.projectId);
            const activeAction = actions.find((a) => a.id === selectedActionId) ?? actions[0] ?? null;
            const liveHealth = controller.getRuntimeHealth(pkg.id, env.projectId);
            const effectivePayloadText =
              selectedActionId === '' && activeAction
                ? JSON.stringify(activeAction.samplePayload, null, 2)
                : payloadText;
            return (
              <div className="space-y-4 text-xs">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Terminal className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  <span>Live Runtime Console ({env.projectId})</span>
                </div>
                {!isActive ? (
                  <p className="text-amber-600 dark:text-amber-400">
                    Activate &quot;{pkg.name}&quot; in project &quot;{env.projectId}&quot; to mount and invoke its live runtime API.
                  </p>
                ) : actions.length === 0 ? (
                  <p className="text-slate-500">
                    {liveHealth?.detail ?? 'This package is a tracked specification with no callable runtime actions yet.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {liveHealth && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                        <strong className={liveHealth.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}>
                          {liveHealth.ok ? 'Healthy' : 'Degraded'}:
                        </strong>{' '}
                        {liveHealth.detail}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {actions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => {
                            setSelectedActionId(act.id);
                            setPayloadText(JSON.stringify(act.samplePayload, null, 2));
                            setRuntimeResult(null);
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer ${
                            activeAction?.id === act.id
                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                    {activeAction && (
                      <div className="space-y-2">
                        <p className="text-slate-500">{activeAction.description}</p>
                        <label htmlFor="runtime-payload-json" className="block font-medium">
                          Action Payload (JSON)
                        </label>
                        <textarea
                          id="runtime-payload-json"
                          rows={5}
                          value={effectivePayloadText}
                          onChange={(e) => {
                            if (selectedActionId === '' && activeAction) {
                              setSelectedActionId(activeAction.id);
                            }
                            setPayloadText(e.target.value);
                          }}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-slate-100 p-3 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const parsed = effectivePayloadText.trim()
                                ? (JSON.parse(effectivePayloadText) as Record<string, unknown>)
                                : {};
                              const res = controller.invokeRuntimeAction(
                                pkg.id,
                                activeAction.id,
                                parsed,
                                env.projectId
                              );
                              setRuntimeResult(JSON.stringify(res, null, 2));
                            } catch (err) {
                              setRuntimeResult(
                                JSON.stringify(
                                  { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON payload.' },
                                  null,
                                  2
                                )
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 font-medium text-white cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Invoke {activeAction.id}</span>
                        </button>
                      </div>
                    )}
                    {runtimeResult && (
                      <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-emerald-300 p-3 font-mono text-[11px] leading-relaxed">
                        {runtimeResult}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'history' && (
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-sm font-semibold mb-2">
                <History className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                <span>Project Installation History ({env.projectId})</span>
              </div>
              {pkgHistory.length === 0 ? (
                <p className="text-slate-500">No lifecycle actions recorded for this package in project &quot;{env.projectId}&quot;.</p>
              ) : (
                pkgHistory.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                  >
                    <div>
                      <span className="font-mono font-semibold mr-2">{h.action}</span>
                      <span>{h.detail}</span>
                    </div>
                    <span className="font-mono text-slate-500 shrink-0">{h.status}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
