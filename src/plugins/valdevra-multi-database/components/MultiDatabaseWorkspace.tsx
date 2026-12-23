import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Database,
  GitBranch,
  Lock,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
} from '@/src/valdevra/iconsReact';
import type {
  DatabaseConnectionRole,
  DatabaseEnvironmentName,
  DatabaseExplorerSchema,
  DatabaseQueryResult,
} from '@/src/valdevra/database';
import type {
  DataOwnershipRecord,
  ModuleRoutingRule,
  PortabilityAnalysisResult,
  ProjectDatabaseConnectionRecord,
  ProjectMultiDatabaseOverview,
} from '../core/contracts';
import { multiDatabaseApi } from '../core/orchestrator';

type WorkspaceTab =
  | 'overview'
  | 'providers'
  | 'connections'
  | 'routing'
  | 'explorer'
  | 'query'
  | 'migrations'
  | 'backups'
  | 'portability'
  | 'audit';

interface MultiDatabaseWorkspaceProps {
  projectId: string;
}

const TABS: ReadonlyArray<{ id: WorkspaceTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'providers', label: 'Providers' },
  { id: 'connections', label: 'Connections' },
  { id: 'routing', label: 'Routing & Ownership' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'query', label: 'Query' },
  { id: 'migrations', label: 'Migrations' },
  { id: 'backups', label: 'Backups & Restore' },
  { id: 'portability', label: 'Portability' },
  { id: 'audit', label: 'Security & Logs' },
];

function healthBadgeClass(status: string): string {
  switch (status) {
    case 'healthy':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'degraded':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'unhealthy':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function MultiDatabaseWorkspace({ projectId }: MultiDatabaseWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [overview, setOverview] = useState<ProjectMultiDatabaseOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error' | 'warn'; text: string } | null>(null);

  // Connection wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [connName, setConnName] = useState('');
  const [connProviderId, setConnProviderId] = useState('valdevra-db-postgres');
  const [connEnv, setConnEnv] = useState<DatabaseEnvironmentName>('development');
  const [connRole, setConnRole] = useState<DatabaseConnectionRole>('primary');
  const [connReadOnly, setConnReadOnly] = useState(false);
  const [connSecretRef, setConnSecretRef] = useState('');
  const [connOptions, setConnOptions] = useState<Record<string, string | number | boolean>>({
    sslMode: 'require',
    port: 5432,
    poolMax: 10,
    databaseId: '(default)',
  });

  // Routing / ownership drafts
  const [routingDraft, setRoutingDraft] = useState<ModuleRoutingRule[] | null>(null);
  const [ownershipDraft, setOwnershipDraft] = useState<DataOwnershipRecord[] | null>(null);

  // Explorer & query state
  const [selectedConnId, setSelectedConnId] = useState<string>('');
  const [explorerData, setExplorerData] = useState<DatabaseExplorerSchema | null>(null);
  const [queryText, setQueryText] = useState<string>('SELECT version()');
  const [queryResult, setQueryResult] = useState<DatabaseQueryResult | null>(null);

  // Migrations state
  const [migVersion, setMigVersion] = useState('001');
  const [migName, setMigName] = useState('initial_project_schema');
  const [migStatement, setMigStatement] = useState('-- Provide SQL or document transform descriptor');
  const [migDryRun, setMigDryRun] = useState(true);

  // Backups & restore state
  const [backupLabel, setBackupLabel] = useState('');
  const [backupScope, setBackupScope] = useState<'schema' | 'full' | 'content' | 'collections'>('schema');
  const [confirmTokens, setConfirmTokens] = useState<Record<string, string>>({});

  // Portability state
  const [portSource, setPortSource] = useState('valdevra-db-postgres');
  const [portTarget, setPortTarget] = useState('valdevra-db-firestore');
  const [portResult, setPortResult] = useState<PortabilityAnalysisResult | null>(null);

  // SecretRef rotation state
  const [rotateConnId, setRotateConnId] = useState<string | null>(null);
  const [rotateRefInput, setRotateRefInput] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const data = await multiDatabaseApi.getOverview(projectId);
      setOverview(data);
      setLoading(false);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to load project database overview.',
      });
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    let active = true;
    multiDatabaseApi
      .getOverview(projectId)
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setBanner({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to load project database overview.',
        });
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  const installedMap = useMemo(() => {
    const map = new Map<string, ProjectMultiDatabaseOverview['installedProviders'][number]>();
    for (const p of overview?.installedProviders ?? []) {
      map.set(p.providerId, p);
    }
    return map;
  }, [overview]);

  const enabledProviders = useMemo(
    () =>
      (overview?.providerCatalog ?? []).filter((m) => {
        const inst = installedMap.get(m.id);
        return Boolean(inst?.installed && inst.enabled);
      }),
    [overview, installedMap]
  );

  const activeConnections = useMemo(() => overview?.connections ?? [], [overview]);
  const effectiveConnId = selectedConnId || activeConnections[0]?.id || '';
  const selectedConn: ProjectDatabaseConnectionRecord | undefined = activeConnections.find(
    (c) => c.id === effectiveConnId
  );

  const primaryConn = activeConnections.find((c) => c.isPrimary) ?? null;
  const routingRules = routingDraft ?? overview?.routingRules ?? [];
  const ownershipRecords = ownershipDraft ?? overview?.ownership ?? [];

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    setBanner(null);
    try {
      await fn();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!projectId) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-5 w-5" />
          STUDIO_SCOPE_FORBIDDEN — Project Context Required
        </div>
        <p className="mt-2 text-sm">
          MULTI-DATABASE cannot be installed or configured in the global Studio context. Open an
          individual project (including Default Project) to manage databases.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                MULTI-DATABASE
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Project-scoped orchestration ·{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {overview?.projectName ?? projectId}
                </span>{' '}
                · Contract v{overview?.contractVersion ?? '1.0.0'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Project-Only Scope
          </span>
          <button
            type="button"
            onClick={() => void runAction('refresh', loadOverview)}
            disabled={busyKey === 'refresh'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyKey === 'refresh' ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
            banner.kind === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
              : banner.kind === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
          }`}
        >
          {banner.kind === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900/60">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.id
                ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-800 dark:text-indigo-300'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading project database registry...
        </div>
      ) : !overview ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          Project database state could not be loaded.
        </div>
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs font-medium text-slate-500">Installed Providers</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    {overview.installedProviders.length}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {overview.providerCatalog.filter((p) => p.releaseStatus === 'official-ready').length} official ready ·{' '}
                    {overview.providerCatalog.filter((p) => p.releaseStatus === 'planned').length} planned
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs font-medium text-slate-500">Connections</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    {activeConnections.length}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Primary: {primaryConn ? primaryConn.name : 'Not assigned'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs font-medium text-slate-500">Recorded Queries</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    {overview.metrics.recordedQueries}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Avg latency:{' '}
                    {overview.metrics.avgQueryLatencyMs !== null
                      ? `${overview.metrics.avgQueryLatencyMs} ms`
                      : 'No queries yet'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs font-medium text-slate-500">Migrations & Backups</div>
                  <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    {overview.metrics.migrationsApplied} / {overview.metrics.backupsVerified}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    RPO {overview.settings.rpoTargetMinutes}m · RTO {overview.settings.rtoTargetMinutes}m
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Live Architecture & Honest Status
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {overview.metrics.note} Secrets are referenced strictly by server environment
                  variable names and are never stored in browser state or returned in API responses.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('providers')}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-left hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700"
                  >
                    <div>
                      <div className="text-sm font-medium">1. Install Provider</div>
                      <div className="text-xs text-slate-500">PostgreSQL or Firestore</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('connections')}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-left hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700"
                  >
                    <div>
                      <div className="text-sm font-medium">2. Configure & Test</div>
                      <div className="text-xs text-slate-500">SecretRef + live health check</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('routing')}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-left hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700"
                  >
                    <div>
                      <div className="text-sm font-medium">3. Route Modules</div>
                      <div className="text-xs text-slate-500">Deterministic ownership rules</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PROVIDERS CATALOG TAB */}
          {activeTab === 'providers' && (
            <div className="grid gap-4 md:grid-cols-2">
              {overview.providerCatalog.map((manifest) => {
                const inst = installedMap.get(manifest.id);
                const isPlanned = manifest.releaseStatus === 'planned';
                return (
                  <div
                    key={manifest.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {manifest.name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {manifest.engineKind} · v{manifest.version} · contract v{manifest.contractVersion}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            isPlanned
                              ? 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : inst?.installed
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                          }`}
                        >
                          {isPlanned ? 'Planned' : inst?.installed ? (inst.enabled ? 'Installed' : 'Disabled') : 'Ready'}
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300">
                        {manifest.description}
                      </p>
                      {manifest.positioningNote && (
                        <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                          {manifest.positioningNote}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {manifest.capabilities.parameterizedSql && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            SQL
                          </span>
                        )}
                        {manifest.capabilities.joins && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Joins
                          </span>
                        )}
                        {manifest.capabilities.collectionManagement && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Collections
                          </span>
                        )}
                        {manifest.capabilities.realtimeSubscriptions && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Realtime
                          </span>
                        )}
                        {manifest.capabilities.transactions && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Transactions
                          </span>
                        )}
                        {manifest.capabilities.connectionPooling && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Pooling
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {!inst?.installed ? (
                        <button
                          type="button"
                          disabled={isPlanned || busyKey === `inst-${manifest.id}`}
                          onClick={() =>
                            void runAction(`inst-${manifest.id}`, async () => {
                              const next = await multiDatabaseApi.installProvider(projectId, manifest.id);
                              setOverview(next);
                              setBanner({ kind: 'ok', text: `Installed ${manifest.name} in this project.` });
                            })
                          }
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
                        >
                          {isPlanned ? 'Roadmap (Unavailable)' : 'Install Provider'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(`tog-${manifest.id}`, async () => {
                                const next = await multiDatabaseApi.toggleProvider(
                                  projectId,
                                  manifest.id,
                                  !inst.enabled
                                );
                                setOverview(next);
                              })
                            }
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                          >
                            {inst.enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(`uninst-${manifest.id}`, async () => {
                                const next = await multiDatabaseApi.uninstallProvider(projectId, manifest.id);
                                setOverview(next);
                                setBanner({
                                  kind: 'ok',
                                  text: `Uninstalled ${manifest.name}. External database data was preserved.`,
                                });
                              })
                            }
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                          >
                            Uninstall
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* CONNECTIONS & SETUP WIZARD TAB */}
          {activeTab === 'connections' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Create multiple isolated connections per environment and role. Only tested, healthy
                  connections can be promoted to primary.
                </p>
                <button
                  type="button"
                  disabled={enabledProviders.length === 0}
                  onClick={() => {
                    if (enabledProviders.length > 0) {
                      setConnProviderId(enabledProviders[0].id);
                    }
                    setWizardOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Connection
                </button>
              </div>

              {enabledProviders.length === 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  Install and enable at least one provider (PostgreSQL or Firestore) in the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('providers')}
                    className="font-semibold underline"
                  >
                    Providers tab
                  </button>{' '}
                  before adding a connection.
                </div>
              )}

              {wizardOpen && enabledProviders.length > 0 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction('create-conn', async () => {
                      const res = await multiDatabaseApi.createConnection(projectId, {
                        name: connName.trim(),
                        providerId: connProviderId,
                        environment: connEnv,
                        role: connRole,
                        readOnly: connReadOnly,
                        secretRef: connSecretRef.trim() || undefined,
                        options: connOptions,
                      });
                      setOverview(res.overview);
                      setConnName('');
                      setConnSecretRef('');
                      setWizardOpen(false);
                      setBanner({
                        kind: 'ok',
                        text: `Connection "${res.connection.name}" created. Run Test Connection before promoting to primary.`,
                      });
                    });
                  }}
                  className="space-y-4 rounded-xl border border-indigo-200 bg-white p-5 dark:border-indigo-900 dark:bg-slate-900"
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Guided Connection Setup
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="block text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Connection Name</span>
                      <input
                        required
                        value={connName}
                        onChange={(e) => setConnName(e.target.value)}
                        placeholder="e.g. prod-postgres-primary"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Provider</span>
                      <select
                        value={connProviderId}
                        onChange={(e) => setConnProviderId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                      >
                        {enabledProviders.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Environment</span>
                      <select
                        value={connEnv}
                        onChange={(e) => setConnEnv(e.target.value as DatabaseEnvironmentName)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="development">development</option>
                        <option value="testing">testing</option>
                        <option value="staging">staging</option>
                        <option value="production">production</option>
                      </select>
                    </label>
                    <label className="block text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Role</span>
                      <select
                        value={connRole}
                        onChange={(e) => {
                          const next = e.target.value as DatabaseConnectionRole;
                          setConnRole(next);
                          if (next === 'read-replica') setConnReadOnly(true);
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="primary">primary</option>
                        <option value="read-replica">read-replica</option>
                        <option value="analytics">analytics</option>
                        <option value="realtime">realtime</option>
                        <option value="secondary">secondary</option>
                      </select>
                    </label>
                  </div>

                  {connProviderId === 'valdevra-db-postgres' ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Host</span>
                        <input
                          value={String(connOptions.host ?? '')}
                          onChange={(e) => setConnOptions({ ...connOptions, host: e.target.value })}
                          placeholder="db.internal.example.com"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Database</span>
                        <input
                          value={String(connOptions.database ?? '')}
                          onChange={(e) => setConnOptions({ ...connOptions, database: e.target.value })}
                          placeholder="valdevra_project"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">SSL Mode</span>
                        <select
                          value={String(connOptions.sslMode ?? 'require')}
                          onChange={(e) => setConnOptions({ ...connOptions, sslMode: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="require">require</option>
                          <option value="verify-full">verify-full</option>
                          <option value="disable">disable (local)</option>
                        </select>
                      </label>
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Secret Env Var Name</span>
                        <input
                          value={connSecretRef}
                          onChange={(e) => setConnSecretRef(e.target.value)}
                          placeholder="VALDEVRA_DB_POSTGRES_URL"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">GCP Project ID</span>
                        <input
                          required
                          value={String(connOptions.gcpProjectId ?? '')}
                          onChange={(e) => setConnOptions({ ...connOptions, gcpProjectId: e.target.value })}
                          placeholder="my-valdevra-project"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Database ID</span>
                        <input
                          value={String(connOptions.databaseId ?? '(default)')}
                          onChange={(e) => setConnOptions({ ...connOptions, databaseId: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Emulator Host (optional)</span>
                        <input
                          value={String(connOptions.emulatorHost ?? '')}
                          onChange={(e) =>
                            setConnOptions({
                              ...connOptions,
                              emulatorHost: e.target.value,
                              useEmulator: Boolean(e.target.value.trim()),
                            })
                          }
                          placeholder="127.0.0.1:8080"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">Token Env Var Name</span>
                        <input
                          value={connSecretRef}
                          onChange={(e) => setConnSecretRef(e.target.value)}
                          placeholder="VALDEVRA_FIRESTORE_ACCESS_TOKEN"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                        />
                      </label>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={connReadOnly}
                        onChange={(e) => setConnReadOnly(e.target.checked)}
                      />
                      Enforce read-only mode
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setWizardOpen(false)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyKey === 'create-conn'}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        Save Connection
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {activeConnections.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                    No database connections configured for this project yet.
                  </div>
                ) : (
                  activeConnections.map((conn) => (
                    <div
                      key={conn.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {conn.name}
                          </span>
                          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${healthBadgeClass(conn.health.status)}`}>
                            {conn.health.status}
                          </span>
                          {conn.isPrimary && (
                            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white">
                              Primary
                            </span>
                          )}
                          {conn.readOnly && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Read-Only
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {conn.providerId} · {conn.environment} · {conn.role} · secretRef:{' '}
                          {conn.secretRef ? (
                            <span className={conn.hasSecretConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                              {conn.secretRef} ({conn.hasSecretConfigured ? 'env set' : 'env missing'})
                            </span>
                          ) : (
                            'none'
                          )}{' '}
                          · circuit: {conn.circuitState}
                        </div>
                        {conn.health.message && (
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            {conn.health.message}
                            {conn.health.latencyMs !== null ? ` (${conn.health.latencyMs} ms)` : ''}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `test-${conn.id}`}
                          onClick={() =>
                            void runAction(`test-${conn.id}`, async () => {
                              const res = await multiDatabaseApi.testConnection(projectId, conn.id);
                              setOverview(res.overview);
                              setBanner({
                                kind: res.health.status === 'healthy' ? 'ok' : 'warn',
                                text: `Health check for "${conn.name}": ${res.health.status}${res.health.message ? ` — ${res.health.message}` : ''}`,
                              });
                            })
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                        >
                          {busyKey === `test-${conn.id}` ? 'Testing...' : 'Test Connection'}
                        </button>
                        {!conn.isPrimary && (
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(`prim-${conn.id}`, async () => {
                                const next = await multiDatabaseApi.setPrimaryConnection(projectId, conn.id);
                                setOverview(next);
                                setBanner({ kind: 'ok', text: `"${conn.name}" promoted to primary.` });
                              })
                            }
                            className="rounded-lg border border-indigo-200 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                          >
                            Set Primary
                          </button>
                        )}
                        {!conn.isPrimary && (
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(`ro-${conn.id}`, async () => {
                                const res = await multiDatabaseApi.updateConnection(projectId, conn.id, {
                                  readOnly: !conn.readOnly,
                                });
                                setOverview(res.overview);
                                setBanner({
                                  kind: 'ok',
                                  text: `"${conn.name}" switched to ${!conn.readOnly ? 'read-only' : 'read/write'} mode.`,
                                });
                              })
                            }
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                          >
                            {conn.readOnly ? 'Allow Writes' : 'Set Read-Only'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (rotateConnId === conn.id) {
                              setRotateConnId(null);
                              setRotateRefInput('');
                            } else {
                              setRotateConnId(conn.id);
                              setRotateRefInput(conn.secretRef ?? '');
                            }
                          }}
                          className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                        >
                          Rotate Secret
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(`del-${conn.id}`, async () => {
                              const next = await multiDatabaseApi.deleteConnection(projectId, conn.id);
                              setOverview(next);
                              setBanner({ kind: 'ok', text: `Removed connection "${conn.name}".` });
                            })
                          }
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
                          aria-label={`Remove ${conn.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {rotateConnId === conn.id && (
                        <div className="mt-2 flex w-full flex-wrap items-center gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                          <input
                            value={rotateRefInput}
                            onChange={(e) => setRotateRefInput(e.target.value)}
                            placeholder="VALDEVRA_DB_POSTGRES_URL_V2"
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                          />
                          <button
                            type="button"
                            disabled={!rotateRefInput.trim() || busyKey === `rot-${conn.id}`}
                            onClick={() =>
                              void runAction(`rot-${conn.id}`, async () => {
                                const res = await multiDatabaseApi.rotateSecretRef(
                                  projectId,
                                  conn.id,
                                  rotateRefInput.trim()
                                );
                                setOverview(res.overview);
                                setRotateConnId(null);
                                setRotateRefInput('');
                                setBanner({
                                  kind: 'ok',
                                  text: `Rotated secretRef for "${conn.name}". Re-test connection to verify health.`,
                                });
                              })
                            }
                            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
                          >
                            Apply Rotation
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ROUTING & DATA OWNERSHIP TAB */}
          {activeTab === 'routing' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    <GitBranch className="h-4 w-4 text-indigo-600" />
                    Deterministic Module Routing
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === 'save-routing'}
                    onClick={() =>
                      void runAction('save-routing', async () => {
                        const next = await multiDatabaseApi.updateRouting(projectId, routingRules);
                        setOverview(next);
                        setRoutingDraft(null);
                        setBanner({ kind: 'ok', text: 'Saved module routing rules.' });
                      })
                    }
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Save Routing
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                      <tr>
                        <th className="py-2 pr-3">Module</th>
                        <th className="py-2 pr-3">Target Connection</th>
                        <th className="py-2 pr-3">Read Replica</th>
                        <th className="py-2">Fallback</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {routingRules.map((rule, idx) => (
                        <tr key={rule.moduleId}>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100">{rule.label}</div>
                            <div className="text-[11px] text-slate-500">{rule.moduleId}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <select
                              value={rule.connectionId ?? ''}
                              onChange={(e) => {
                                const copy = routingRules.map((r, i) =>
                                  i === idx ? { ...r, connectionId: e.target.value || null } : r
                                );
                                setRoutingDraft(copy);
                              }}
                              className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <option value="">(Unassigned)</option>
                              {activeConnections.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.environment})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 pr-3">
                            <select
                              value={rule.readReplicaConnectionId ?? ''}
                              onChange={(e) => {
                                const copy = routingRules.map((r, i) =>
                                  i === idx ? { ...r, readReplicaConnectionId: e.target.value || null } : r
                                );
                                setRoutingDraft(copy);
                              }}
                              className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <option value="">None</option>
                              {activeConnections.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5">
                            <select
                              value={rule.fallbackPolicy}
                              onChange={(e) => {
                                const copy = routingRules.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        fallbackPolicy:
                                          e.target.value === 'fail-closed' ? 'fail-closed' : 'use-primary',
                                      }
                                    : r
                                );
                                setRoutingDraft(copy);
                              }}
                              className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <option value="use-primary">use-primary</option>
                              <option value="fail-closed">fail-closed</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Data Ownership Matrix (Source of Truth)
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === 'save-own'}
                    onClick={() =>
                      void runAction('save-own', async () => {
                        const next = await multiDatabaseApi.updateOwnership(projectId, ownershipRecords);
                        setOverview(next);
                        setOwnershipDraft(null);
                        setBanner({ kind: 'ok', text: 'Saved data ownership registry.' });
                      })
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                  >
                    Save Ownership
                  </button>
                </div>
                <div className="space-y-2">
                  {ownershipRecords.map((own, idx) => (
                    <div
                      key={own.moduleId}
                      className="grid gap-2 rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800 sm:grid-cols-4 sm:items-center"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{own.moduleId}</div>
                        <div className="text-slate-500">{own.entityGroup}</div>
                      </div>
                      <select
                        value={own.primaryOwnerConnectionId ?? ''}
                        onChange={(e) => {
                          const nextConn = e.target.value || null;
                          setOwnershipDraft(
                            ownershipRecords.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    primaryOwnerConnectionId: nextConn,
                                    sourceOfTruth: nextConn ? 'project-database' : 'unassigned',
                                  }
                                : item
                            )
                          );
                        }}
                        className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="">(Unassigned)</option>
                        {activeConnections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-600 dark:text-slate-300">{own.sourceOfTruth}</span>
                      <span className="text-slate-500">{own.notes}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* EXPLORER TAB */}
          {activeTab === 'explorer' && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={effectiveConnId}
                  onChange={(e) => setSelectedConnId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {activeConnections.length === 0 && <option value="">No connections</option>}
                  {activeConnections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.providerId})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!effectiveConnId || busyKey === 'explore'}
                  onClick={() =>
                    void runAction('explore', async () => {
                      const schema = await multiDatabaseApi.exploreConnection(projectId, effectiveConnId);
                      setExplorerData(schema);
                    })
                  }
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
                >
                  Inspect Structure
                </button>
              </div>
              {explorerData?.note && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  {explorerData.note}
                </div>
              )}
              {explorerData?.schemas && (
                <div className="space-y-3">
                  {explorerData.schemas.length === 0 ? (
                    <p className="text-sm text-slate-500">No user tables found.</p>
                  ) : (
                    explorerData.schemas.map((s) => (
                      <div key={s.name} className="space-y-2">
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Schema: {s.name}
                        </div>
                        {s.tables.map((t) => (
                          <div key={t.name} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                            <div className="font-medium text-slate-900 dark:text-slate-100">{t.name}</div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {t.columns.map((col) => (
                                <span
                                  key={col.name}
                                  className="rounded bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-slate-800"
                                >
                                  {col.name}: {col.dataType}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              )}
              {explorerData?.collections && (
                <div className="space-y-2">
                  {explorerData.collections.length === 0 ? (
                    <p className="text-sm text-slate-500">No collections discovered.</p>
                  ) : (
                    explorerData.collections.map((c) => (
                      <div key={c.name} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                        {c.name}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* QUERY TAB */}
          {activeTab === 'query' && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Terminal className="h-4 w-4 text-indigo-600" />
                  Query Explorer (Bounded & Audited)
                </div>
                <select
                  value={effectiveConnId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedConnId(nextId);
                    const target = activeConnections.find((c) => c.id === nextId);
                    if (target?.providerId === 'valdevra-db-firestore') {
                      setQueryText('posts');
                    } else {
                      setQueryText('SELECT version()');
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {activeConnections.length === 0 && <option value="">No connections</option>}
                  {activeConnections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.readOnly ? 'read-only' : 'rw'})
                    </option>
                  ))}
                </select>
              </div>
              {selectedConn?.providerId === 'valdevra-db-firestore' && (
                <p className="text-xs text-slate-500">
                  Firestore mode: enter a collection name (e.g., <code>posts</code>). SQL queries are not supported.
                </p>
              )}
              <textarea
                rows={4}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={!effectiveConnId || busyKey === 'query'}
                onClick={() =>
                  void runAction('query', async () => {
                    const res = await multiDatabaseApi.executeQuery(projectId, effectiveConnId, {
                      query: queryText,
                      maxRows: overview.settings.maxQueryRows,
                    });
                    setQueryResult(res);
                    await loadOverview();
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
              >
                <Play className="h-3.5 w-3.5" />
                Run Query
              </button>
              {queryResult && (
                <div className="space-y-2">
                  <div className="text-xs text-slate-500">
                    {queryResult.rowCount} row(s) · {queryResult.durationMs} ms
                    {queryResult.truncated ? ' (truncated)' : ''}
                  </div>
                  <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                    {JSON.stringify(queryResult.rows, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* MIGRATIONS TAB */}
          {activeTab === 'migrations' && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-sm font-semibold">Run Migration (with Lock Guard & Dry-Run)</div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    value={effectiveConnId}
                    onChange={(e) => setSelectedConnId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    {activeConnections.length === 0 && <option value="">No connections</option>}
                    {activeConnections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.environment})
                      </option>
                    ))}
                  </select>
                  <input
                    value={migVersion}
                    onChange={(e) => setMigVersion(e.target.value)}
                    placeholder="Version (e.g. 001)"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    value={migName}
                    onChange={(e) => setMigName(e.target.value)}
                    placeholder="Migration name"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <textarea
                  rows={3}
                  value={migStatement}
                  onChange={(e) => setMigStatement(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={migDryRun}
                      onChange={(e) => setMigDryRun(e.target.checked)}
                    />
                    Dry-run (validate without mutating data)
                  </label>
                  <button
                    type="button"
                    disabled={!effectiveConnId || busyKey === 'mig'}
                    onClick={() =>
                      void runAction('mig', async () => {
                        const res = await multiDatabaseApi.runMigration(projectId, {
                          connectionId: effectiveConnId,
                          dryRun: migDryRun,
                          step: {
                            version: migVersion,
                            name: migName,
                            scope: 'project',
                            upStatement: migStatement,
                            checksum: '',
                          },
                        });
                        setOverview(res.overview);
                        setBanner({ kind: 'ok', text: res.note ?? 'Migration processed.' });
                      })
                    }
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
                  >
                    {migDryRun ? 'Run Dry-Run' : 'Apply Migration'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 text-sm font-semibold">Migration History</div>
                {overview.migrations.length === 0 ? (
                  <p className="text-xs text-slate-500">No migrations recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.migrations.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800"
                      >
                        <div>
                          <span className="font-semibold">{m.version}</span> · {m.name} ({m.mode})
                          {m.error && <div className="mt-1 text-rose-600">{m.error}</div>}
                        </div>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium dark:bg-slate-800">
                          {m.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BACKUPS & RESTORE TAB */}
          {activeTab === 'backups' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <label className="text-xs">
                  <span className="block font-medium text-slate-600">Connection</span>
                  <select
                    value={effectiveConnId}
                    onChange={(e) => setSelectedConnId(e.target.value)}
                    className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    {activeConnections.length === 0 && <option value="">No connections</option>}
                    {activeConnections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.environment})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs">
                  <span className="block font-medium text-slate-600">Backup Label</span>
                  <input
                    value={backupLabel}
                    onChange={(e) => setBackupLabel(e.target.value)}
                    placeholder="pre-release-snapshot"
                    className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="text-xs">
                  <span className="block font-medium text-slate-600">Scope</span>
                  <select
                    value={backupScope}
                    onChange={(e) => setBackupScope(e.target.value as typeof backupScope)}
                    className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="schema">schema</option>
                    <option value="collections">collections</option>
                    <option value="full">full</option>
                    <option value="content">content</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!effectiveConnId || busyKey === 'bkp'}
                  onClick={() =>
                    void runAction('bkp', async () => {
                      const res = await multiDatabaseApi.createBackup(projectId, {
                        connectionId: effectiveConnId,
                        label: backupLabel.trim() || `snapshot-${Date.now()}`,
                        scope: backupScope,
                      });
                      setOverview(res.overview);
                      setBackupLabel('');
                      setBanner({ kind: 'ok', text: `Verified backup "${res.backup.label}" created.` });
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Create Backup
                </button>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-sm font-semibold">Backup Catalog</div>
                {overview.backups.length === 0 ? (
                  <p className="text-xs text-slate-500">No backups captured yet.</p>
                ) : (
                  overview.backups.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-col gap-2 rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="font-semibold">
                          {b.label} · {b.environment} ({b.scope})
                        </div>
                        <div className="text-slate-500">
                          {b.verified ? 'Verified' : 'Unverified'} · hash:{' '}
                          {b.integrityHash?.slice(0, 16) ?? 'none'} · retention {b.retentionDays}d
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {b.environment === 'production' && (
                          <input
                            placeholder={`Type CONFIRM_RESTORE:${projectId}`}
                            value={confirmTokens[b.id] ?? ''}
                            onChange={(e) =>
                              setConfirmTokens({ ...confirmTokens, [b.id]: e.target.value })
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(`rst-${b.id}`, async () => {
                              const res = await multiDatabaseApi.restoreBackup(projectId, b.id, {
                                targetConnectionId: b.connectionId,
                                confirmProductionOverwrite: confirmTokens[b.id],
                              });
                              setOverview(res.overview);
                              setBanner({ kind: 'ok', text: res.message });
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 dark:border-slate-700"
                        >
                          Verify Restore
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* PORTABILITY ASSISTANT TAB */}
          {activeTab === 'portability' && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-semibold">
                Portability & Cross-Engine Migration Assistant
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={portSource}
                  onChange={(e) => setPortSource(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {overview.providerCatalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      From: {p.name}
                    </option>
                  ))}
                </select>
                <ArrowRight className="h-4 w-4 text-slate-400" />
                <select
                  value={portTarget}
                  onChange={(e) => setPortTarget(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {overview.providerCatalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      To: {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busyKey === 'port'}
                  onClick={() =>
                    void runAction('port', async () => {
                      const res = await multiDatabaseApi.analyzePortability(projectId, {
                        sourceProviderId: portSource,
                        targetProviderId: portTarget,
                      });
                      setPortResult(res);
                      await loadOverview();
                    })
                  }
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Analyze Compatibility
                </button>
              </div>
              {portResult && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-lg font-semibold">
                      Compatibility Score: {portResult.compatibilityScore}/100
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800">
                      {portResult.mode}
                    </span>
                  </div>
                  {portResult.warnings.map((w, idx) => (
                    <div
                      key={`${w.area}-${idx}`}
                      className={`rounded-lg border p-3 text-xs ${
                        w.severity === 'breaking'
                          ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                          : w.severity === 'warning'
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                            : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="font-semibold">
                        [{w.severity.toUpperCase()}] {w.area}
                      </div>
                      <p className="mt-1">{w.message}</p>
                      <p className="mt-1 opacity-80">Remediation: {w.remediation}</p>
                    </div>
                  ))}
                  <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
                    <div className="font-semibold">Recommended Migration Steps</div>
                    <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
                      {portResult.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECURITY & AUDIT LOGS TAB */}
          {activeTab === 'audit' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Project Database Audit Trail (Secrets Redacted)
              </div>
              {overview.auditLog.length === 0 ? (
                <p className="text-xs text-slate-500">No audit events recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {overview.auditLog.map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-semibold">{entry.action}</span> · {entry.detail}
                        <div className="text-[11px] text-slate-500">
                          {entry.targetType}:{entry.targetId} · {entry.timestamp}
                        </div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 font-medium ${
                          entry.status === 'ok'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : entry.status === 'blocked'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default MultiDatabaseWorkspace;
