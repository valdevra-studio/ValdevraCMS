import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  GitBranch,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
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
  DatabaseAuditEntry,
  ModuleRoutingRule,
  PortabilityAnalysisResult,
  ProjectDatabaseConnectionRecord,
  ProjectDatabaseSettings,
  ProjectMultiDatabaseOverview,
} from '../core/contracts';
import {
  multiDatabaseApi,
  type CmsModuleReadResponse,
  type CmsReadMode,
  type CmsStatusResponse,
  type CmsSyncReportResponse,
} from '../core/orchestrator';
import { StudioAuthPanel } from '@/src/components/admin/StudioAuthPanel';
import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';
import { ValdevraDatabaseError } from '@/src/valdevra/database';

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
  | 'settings'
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
  { id: 'settings', label: 'Settings' },
  { id: 'audit', label: 'Security & Logs' },
];

function defaultOptionsForProvider(
  providerId: string
): Record<string, string | number | boolean> {
  if (providerId === 'valdevra-db-firestore') {
    return {
      gcpProjectId: '',
      databaseId: '(default)',
      emulatorHost: '',
      useEmulator: false,
    };
  }
  return {
    host: '',
    port: 5432,
    database: '',
    user: '',
    sslMode: 'require',
    poolMax: 10,
  };
}

function formatConnectionTarget(conn: ProjectDatabaseConnectionRecord): string | null {
  if (conn.providerId === 'valdevra-db-firestore') {
    const project = String(conn.options.gcpProjectId ?? '').trim();
    const db = String(conn.options.databaseId ?? '(default)').trim();
    const emu = conn.options.useEmulator ? String(conn.options.emulatorHost ?? '').trim() : '';
    if (emu) return `emulator ${emu} (${project || 'project'}/${db})`;
    if (project) return `${project}/${db}`;
    return null;
  }
  const host = String(conn.options.host ?? '').trim();
  const db = String(conn.options.database ?? '').trim();
  const port = conn.options.port ? `:${conn.options.port}` : '';
  if (host && db) return `${host}${port}/${db}`;
  if (host) return `${host}${port}`;
  if (db) return db;
  return null;
}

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
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStudioAuthHeaders().Authorization));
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
  const [connOptions, setConnOptions] = useState<Record<string, string | number | boolean>>(() =>
    defaultOptionsForProvider('valdevra-db-postgres')
  );
  const [confirmUninstallId, setConfirmUninstallId] = useState<string | null>(null);
  const [confirmDeleteConnId, setConfirmDeleteConnId] = useState<string | null>(null);
  const [providerFilter, setProviderFilter] = useState<'all' | 'ready' | 'installed'>('all');
  const [auditStatusFilter, setAuditStatusFilter] = useState<'all' | DatabaseAuditEntry['status']>('all');
  const [auditTargetFilter, setAuditTargetFilter] = useState<'all' | DatabaseAuditEntry['targetType']>('all');
  const [settingsDraft, setSettingsDraft] = useState<ProjectDatabaseSettings | null>(null);
  const [editConnId, setEditConnId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    environment: DatabaseEnvironmentName;
    role: DatabaseConnectionRole;
    options: Record<string, string | number | boolean>;
  } | null>(null);

  // Routing / ownership drafts
  const [routingDraft, setRoutingDraft] = useState<ModuleRoutingRule[] | null>(null);
  const [ownershipDraft, setOwnershipDraft] = useState<DataOwnershipRecord[] | null>(null);

  // Explorer & query state
  const [selectedConnId, setSelectedConnId] = useState<string>('');
  const [explorerData, setExplorerData] = useState<DatabaseExplorerSchema | null>(null);
  const [queryText, setQueryText] = useState<string>('SELECT version()');
  const [queryResult, setQueryResult] = useState<DatabaseQueryResult | null>(null);
  const [queryViewMode, setQueryViewMode] = useState<'table' | 'json'>('table');

  // Migrations state
  const [migVersion, setMigVersion] = useState('001');
  const [migName, setMigName] = useState('initial_project_schema');
  const [migStatement, setMigStatement] = useState('-- Provide SQL or document transform descriptor');
  const [migDryRun, setMigDryRun] = useState(true);

  // Backups & restore state
  const [backupLabel, setBackupLabel] = useState('');
  const [backupScope, setBackupScope] = useState<'schema' | 'full' | 'content' | 'collections'>('schema');
  const [confirmTokens, setConfirmTokens] = useState<Record<string, string>>({});
  const [restoreTargets, setRestoreTargets] = useState<Record<string, string>>({});
  const [confirmDeleteBackupId, setConfirmDeleteBackupId] = useState<string | null>(null);

  // Route resolution diagnostic state
  const [testRouteModule, setTestRouteModule] = useState<ModuleRoutingRule['moduleId']>('cms:content');
  const [testRouteOp, setTestRouteOp] = useState<'read' | 'write'>('read');
  const [routeProbeResult, setRouteProbeResult] = useState<{
    ok: boolean;
    message: string;
    resolvedVia?: string;
    connectionName?: string;
    providerId?: string;
  } | null>(null);

  // Portability state
  const [portSource, setPortSource] = useState('valdevra-db-postgres');
  const [portTarget, setPortTarget] = useState('valdevra-db-firestore');
  const [portResult, setPortResult] = useState<PortabilityAnalysisResult | null>(null);

  // SecretRef rotation state
  const [rotateConnId, setRotateConnId] = useState<string | null>(null);
  const [rotateRefInput, setRotateRefInput] = useState('');

  const [authRequired, setAuthRequired] = useState<boolean>(() => !getStudioAuthHeaders().Authorization);
  const [cmsStatus, setCmsStatus] = useState<CmsStatusResponse | null>(null);
  const [cmsSyncReport, setCmsSyncReport] = useState<CmsSyncReportResponse | null>(null);
  const [cmsApplyConfirmed, setCmsApplyConfirmed] = useState(false);
  const [pendingCutoverModule, setPendingCutoverModule] = useState<string | null>(null);
  const [cmsReadPreview, setCmsReadPreview] = useState<CmsModuleReadResponse | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await multiDatabaseApi.getOverview(projectId);
      setOverview(data);
      setAuthRequired(false);
      setBanner((prev) => (prev?.kind === 'error' ? null : prev));
      setLoading(false);
    } catch (err) {
      if (err instanceof ValdevraDatabaseError && err.status === 401) {
        setAuthRequired(true);
        setLoading(false);
        return;
      }
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to load project database overview.',
      });
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!getStudioAuthHeaders().Authorization) {
      return;
    }
    let active = true;
    multiDatabaseApi
      .getOverview(projectId)
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setAuthRequired(false);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ValdevraDatabaseError && err.status === 401) {
          setAuthRequired(true);
          setLoading(false);
          return;
        }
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
  const effectiveSettings = settingsDraft ?? overview?.settings ?? null;
  const defaultOperationalSettings = {
    backupRetentionDays: 30,
    rpoTargetMinutes: 60,
    rtoTargetMinutes: 30,
    maxQueryRows: 200,
    queryTimeoutMs: 10_000,
  };
  const hasUnsavedSettings = Boolean(
    settingsDraft &&
      overview?.settings &&
      (settingsDraft.backupRetentionDays !== overview.settings.backupRetentionDays ||
        settingsDraft.rpoTargetMinutes !== overview.settings.rpoTargetMinutes ||
        settingsDraft.rtoTargetMinutes !== overview.settings.rtoTargetMinutes ||
        settingsDraft.maxQueryRows !== overview.settings.maxQueryRows ||
        settingsDraft.queryTimeoutMs !== overview.settings.queryTimeoutMs)
  );
  const isDefaultSettings = Boolean(
    effectiveSettings &&
      effectiveSettings.backupRetentionDays === defaultOperationalSettings.backupRetentionDays &&
      effectiveSettings.rpoTargetMinutes === defaultOperationalSettings.rpoTargetMinutes &&
      effectiveSettings.rtoTargetMinutes === defaultOperationalSettings.rtoTargetMinutes &&
      effectiveSettings.maxQueryRows === defaultOperationalSettings.maxQueryRows &&
      effectiveSettings.queryTimeoutMs === defaultOperationalSettings.queryTimeoutMs
  );
  const filteredProviders = useMemo(() => {
    const catalog = overview?.providerCatalog ?? [];
    return catalog.filter((manifest) => {
      const inst = installedMap.get(manifest.id);
      if (providerFilter === 'ready') return manifest.releaseStatus !== 'planned';
      if (providerFilter === 'installed') return Boolean(inst?.installed);
      return true;
    });
  }, [overview, installedMap, providerFilter]);

  const filteredAuditLog = useMemo(() => {
    const log = overview?.auditLog ?? [];
    return log.filter((entry) => {
      if (auditStatusFilter !== 'all' && entry.status !== auditStatusFilter) return false;
      if (auditTargetFilter !== 'all' && entry.targetType !== auditTargetFilter) return false;
      return true;
    });
  }, [overview, auditStatusFilter, auditTargetFilter]);

  const downloadJson = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportAuditJson = () => {
    downloadJson(`valdevra-db-audit-${projectId}-${auditStatusFilter}-${auditTargetFilter}.json`, filteredAuditLog);
  };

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
          Multi-Database cannot be installed or configured in the global Studio context. Open an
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
                Multi-Database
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
          <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Project-Only Scope
          </span>
          {overview && (
            <button
              type="button"
              onClick={() => downloadJson(`valdevra-db-summary-${projectId}.json`, overview)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export Summary
            </button>
          )}
          {!authRequired && (
            <button
              type="button"
              onClick={() => void runAction('refresh', loadOverview)}
              disabled={busyKey === 'refresh'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyKey === 'refresh' ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* Studio Server Authentication */}
      {authRequired ? (
        <StudioAuthPanel
          title="Sign in to manage project databases"
          onAuthenticated={() => {
            setAuthRequired(false);
            setLoading(true);
            void loadOverview();
          }}
        />
      ) : null}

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

      {/* Navigation Tabs & Workspace */}
      {!authRequired && (
        <>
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
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              Project database state could not be loaded.
            </div>
          ) : null}
        </>
      )}

      {!authRequired && !loading && overview && (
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
                    {overview.providerCatalog.filter((p) => p.releaseStatus === 'official-ready').length} official provider(s) available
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
                    {overview.metrics.failedQueries > 0
                      ? ` · ${overview.metrics.failedQueries} failed`
                      : ''}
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

              {(overview.installedProviders.some((p) => !p.enabled) ||
                activeConnections.some((c) => c.circuitState !== 'closed')) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {overview.installedProviders.filter((p) => !p.enabled).length > 0 &&
                        `${overview.installedProviders.filter((p) => !p.enabled).length} provider(s) disabled. `}
                      {activeConnections.filter((c) => c.circuitState !== 'closed').length > 0 &&
                        `${activeConnections.filter((c) => c.circuitState !== 'closed').length} connection circuit(s) open or half-open.`}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {overview.installedProviders.some((p) => !p.enabled) && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('providers')}
                        className="font-semibold underline"
                      >
                        Review Providers
                      </button>
                    )}
                    {activeConnections.some((c) => c.circuitState !== 'closed') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('connections')}
                        className="font-semibold underline"
                      >
                        Review Connections
                      </button>
                    )}
                  </div>
                </div>
              )}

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

              {activeConnections.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Connection Health & Circuit Summary
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('connections')}
                      className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Manage Connections
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                        <tr>
                          <th className="py-2 pr-3">Connection</th>
                          <th className="py-2 pr-3">Provider</th>
                          <th className="py-2 pr-3">Environment / Role</th>
                          <th className="py-2 pr-3">Health</th>
                          <th className="py-2 pr-3">Latency</th>
                          <th className="py-2">Circuit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeConnections.map((c) => (
                          <tr key={c.id}>
                            <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">
                              {c.name}
                              {c.isPrimary ? ' (primary)' : ''}
                            </td>
                            <td className="py-2 pr-3 text-slate-500">{c.providerId}</td>
                            <td className="py-2 pr-3 text-slate-500">
                              {c.environment} · {c.role}
                            </td>
                            <td className="py-2 pr-3">
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${healthBadgeClass(c.health.status)}`}
                              >
                                {c.health.status}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-slate-500">
                              {c.health.latencyMs !== null ? `${c.health.latencyMs} ms` : '—'}
                            </td>
                            <td className="py-2 text-slate-500">{c.circuitState}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PROVIDERS CATALOG TAB */}
          {activeTab === 'providers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Showing {filteredProviders.length} of {overview.providerCatalog.length} provider(s).
                </p>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                  {(['all', 'ready', 'installed'] as const).map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setProviderFilter(filter)}
                      className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                        providerFilter === filter
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              </div>
              {filteredProviders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                  No providers match the selected filter.
                </div>
              ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredProviders.map((manifest) => {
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
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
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
                        {manifest.capabilities.readReplicas && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Read Replicas
                          </span>
                        )}
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          Pagination: {manifest.capabilities.pagination}
                        </span>
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          Migrations: {manifest.capabilities.migrationMode}
                        </span>
                        {!manifest.capabilities.parameterizedSql && (
                          <span className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                            No SQL
                          </span>
                        )}
                        {!manifest.capabilities.realtimeSubscriptions && (
                          <span className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                            No Realtime
                          </span>
                        )}
                        {!manifest.capabilities.restore && (
                          <span className="rounded border border-amber-200 px-2 py-0.5 text-[11px] text-amber-700 dark:border-amber-800 dark:text-amber-300">
                            External Restore Only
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
                          {confirmUninstallId === manifest.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyKey === `uninst-${manifest.id}`}
                                onClick={() =>
                                  void runAction(`uninst-${manifest.id}`, async () => {
                                    const next = await multiDatabaseApi.uninstallProvider(projectId, manifest.id);
                                    setOverview(next);
                                    setConfirmUninstallId(null);
                                    setBanner({
                                      kind: 'ok',
                                      text: `Uninstalled ${manifest.name}. External database data was preserved.`,
                                    });
                                  })
                                }
                                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:bg-slate-300"
                              >
                                Confirm Uninstall
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUninstallId(null)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmUninstallId(manifest.id)}
                              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                            >
                              Uninstall
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
              )}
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
                <div className="flex flex-wrap items-center gap-2">
                  {activeConnections.length > 0 && (
                    <button
                      type="button"
                      disabled={busyKey === 'test-all'}
                      onClick={() =>
                        void runAction('test-all', async () => {
                          const res = await multiDatabaseApi.testAllConnections(projectId);
                          setOverview(res.overview);
                          const healthyCount = res.results.filter((r) => r.health.status === 'healthy').length;
                          setBanner({
                            kind: healthyCount === res.results.length ? 'ok' : 'warn',
                            text: `Tested ${res.results.length} connection(s): ${healthyCount} healthy.`,
                          });
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      {busyKey === 'test-all' ? 'Testing All...' : 'Test All'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={enabledProviders.length === 0}
                    onClick={() => {
                      if (!wizardOpen && enabledProviders.length > 0) {
                        const firstId = enabledProviders[0].id;
                        setConnProviderId(firstId);
                        setConnOptions(defaultOptionsForProvider(firstId));
                      }
                      setWizardOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Connection
                  </button>
                </div>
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
                      const warningText = res.warnings?.length ? ` Warnings: ${res.warnings.join(' ')}` : '';
                      setBanner({
                        kind: res.warnings?.length ? 'warn' : 'ok',
                        text: `Connection "${res.connection.name}" created. Run Test Connection before promoting to primary.${warningText}`,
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
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setConnProviderId(nextId);
                          setConnOptions(defaultOptionsForProvider(nextId));
                          setConnSecretRef('');
                        }}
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
                    <div className="space-y-3">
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
                          <span className="font-medium text-slate-700 dark:text-slate-300">Port</span>
                          <input
                            type="number"
                            min={1}
                            max={65535}
                            value={Number(connOptions.port ?? 5432)}
                            onChange={(e) =>
                              setConnOptions({ ...connOptions, port: Number(e.target.value) || 5432 })
                            }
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
                          <span className="font-medium text-slate-700 dark:text-slate-300">User</span>
                          <input
                            value={String(connOptions.user ?? '')}
                            onChange={(e) => setConnOptions({ ...connOptions, user: e.target.value })}
                            placeholder="app_user"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                          />
                        </label>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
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
                          <span className="font-medium text-slate-700 dark:text-slate-300">Max Pool Size</span>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={Number(connOptions.poolMax ?? 10)}
                            onChange={(e) =>
                              setConnOptions({ ...connOptions, poolMax: Number(e.target.value) || 10 })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                          />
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

                  {/* Inline Pre-Save Validation Hints */}
                  {(() => {
                    const hints: string[] = [];
                    const trimmedSecretRef = connSecretRef.trim();
                    const secretRefPattern = /^(VALDEVRA_|DATABASE_|POSTGRES_|PG|FIRESTORE_|GCP_)[A-Z0-9_]{1,120}$/;
                    if (connProviderId === 'valdevra-db-postgres') {
                      if (String(connOptions.sslMode ?? 'require') === 'disable' && connEnv === 'production') {
                        hints.push('Warning: SSL is disabled on a production PostgreSQL connection.');
                      }
                      if (!trimmedSecretRef) {
                        hints.push('Tip: Supply a server env-var name (e.g., VALDEVRA_DB_POSTGRES_URL) instead of storing credentials in forms.');
                      } else if (!secretRefPattern.test(trimmedSecretRef)) {
                        hints.push('Env var name should start with VALDEVRA_, DATABASE_, POSTGRES_, or PG (uppercase).');
                      }
                    } else if (connProviderId === 'valdevra-db-firestore') {
                      const emuHost = String(connOptions.emulatorHost ?? '').trim();
                      const loopbackPattern = /^(127\.0\.0\.1|localhost|\[::1\]):(\d{2,5})$/;
                      if (emuHost && !loopbackPattern.test(emuHost)) {
                        hints.push('Emulator host must use a loopback address with port (e.g., 127.0.0.1:8080).');
                      } else if (emuHost && connEnv === 'production') {
                        hints.push('Warning: Firestore emulator is enabled on a production connection.');
                      } else if (!emuHost && !trimmedSecretRef) {
                        hints.push('Tip: Live Firestore REST calls require a token env-var name (e.g., VALDEVRA_FIRESTORE_ACCESS_TOKEN).');
                      }
                    }
                    if (hints.length === 0) return null;
                    return (
                      <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                        {hints.map((hint) => (
                          <div key={hint} className="flex items-start gap-1.5">
                            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>{hint}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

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
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${healthBadgeClass(conn.health.status)}`}>
                            {conn.health.status}
                          </span>
                          {conn.isPrimary && (
                            <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white">
                              Primary
                            </span>
                          )}
                          {conn.readOnly && (
                            <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Read-Only
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {conn.providerId} · {conn.environment} · {conn.role}
                          {formatConnectionTarget(conn) ? ` · ${formatConnectionTarget(conn)}` : ''} · secretRef:{' '}
                          {conn.secretRef ? (
                            <span className={conn.hasSecretConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                              {conn.secretRef} ({conn.hasSecretConfigured ? 'env set' : 'env missing'})
                            </span>
                          ) : (
                            'none'
                          )}{' '}
                          · circuit: {conn.circuitState}
                        </div>
                        {(conn.health.message || conn.health.serverVersion || conn.lastTestedAt) && (
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            {conn.health.message}
                            {conn.health.latencyMs !== null ? ` (${conn.health.latencyMs} ms)` : ''}
                            {conn.health.serverVersion ? ` · ${conn.health.serverVersion}` : ''}
                            {conn.lastTestedAt ? ` · tested ${conn.lastTestedAt}` : ''}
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
                        {conn.circuitState !== 'closed' && (
                          <button
                            type="button"
                            disabled={busyKey === `rst-cb-${conn.id}`}
                            onClick={() =>
                              void runAction(`rst-cb-${conn.id}`, async () => {
                                const res = await multiDatabaseApi.resetCircuitBreaker(projectId, conn.id);
                                setOverview(res.overview);
                                setBanner({
                                  kind: 'ok',
                                  text: `Circuit breaker for "${conn.name}" reset to closed.`,
                                });
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset Circuit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (editConnId === conn.id) {
                              setEditConnId(null);
                              setEditDraft(null);
                            } else {
                              setRotateConnId(null);
                              setEditConnId(conn.id);
                              setEditDraft({
                                name: conn.name,
                                environment: conn.environment,
                                role: conn.role,
                                options: { ...conn.options },
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (rotateConnId === conn.id) {
                              setRotateConnId(null);
                              setRotateRefInput('');
                            } else {
                              setEditConnId(null);
                              setEditDraft(null);
                              setRotateConnId(conn.id);
                              setRotateRefInput(conn.secretRef ?? '');
                            }
                          }}
                          className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                        >
                          Rotate Secret
                        </button>
                        {confirmDeleteConnId === conn.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyKey === `del-${conn.id}`}
                              onClick={() =>
                                void runAction(`del-${conn.id}`, async () => {
                                  const next = await multiDatabaseApi.deleteConnection(projectId, conn.id);
                                  setOverview(next);
                                  setConfirmDeleteConnId(null);
                                  if (selectedConnId === conn.id) {
                                    setSelectedConnId('');
                                    setExplorerData(null);
                                    setQueryResult(null);
                                  }
                                  if (editConnId === conn.id) {
                                    setEditConnId(null);
                                    setEditDraft(null);
                                  }
                                  if (rotateConnId === conn.id) {
                                    setRotateConnId(null);
                                    setRotateRefInput('');
                                  }
                                  setRoutingDraft(null);
                                  setOwnershipDraft(null);
                                  setRestoreTargets((prev) => {
                                    const nextTargets: Record<string, string> = {};
                                    for (const [bkpId, targetId] of Object.entries(prev)) {
                                      if (targetId !== conn.id) nextTargets[bkpId] = targetId;
                                    }
                                    return nextTargets;
                                  });
                                  setBanner({
                                    kind: 'ok',
                                    text: `Removed connection "${conn.name}". External database was left untouched.`,
                                  });
                                })
                              }
                              className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:bg-slate-300"
                            >
                              Confirm Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteConnId(null)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteConnId(conn.id)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
                            aria-label={`Remove ${conn.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {editConnId === conn.id && editDraft && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void runAction(`edit-${conn.id}`, async () => {
                              const res = await multiDatabaseApi.updateConnection(projectId, conn.id, {
                                name: editDraft.name.trim(),
                                environment: editDraft.environment,
                                role: editDraft.role,
                                options: editDraft.options,
                              });
                              setOverview(res.overview);
                              setEditConnId(null);
                              setEditDraft(null);
                              const warningText = res.warnings?.length ? ` Warnings: ${res.warnings.join(' ')}` : '';
                              setBanner({
                                kind: res.warnings?.length ? 'warn' : 'ok',
                                text: `Updated "${res.connection.name}". Re-test connection if host or configuration changed.${warningText}`,
                              });
                            });
                          }}
                          className="mt-2 w-full space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800"
                        >
                          <div className="grid gap-2.5 sm:grid-cols-3">
                            <label className="block text-xs">
                              <span className="font-medium text-slate-600 dark:text-slate-300">Name</span>
                              <input
                                required
                                value={editDraft.name}
                                onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                              />
                            </label>
                            <label className="block text-xs">
                              <span className="font-medium text-slate-600 dark:text-slate-300">Environment</span>
                              <select
                                value={editDraft.environment}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    environment: e.target.value as DatabaseEnvironmentName,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                              >
                                <option value="development">development</option>
                                <option value="testing">testing</option>
                                <option value="staging">staging</option>
                                <option value="production">production</option>
                              </select>
                            </label>
                            <label className="block text-xs">
                              <span className="font-medium text-slate-600 dark:text-slate-300">Role</span>
                              <select
                                value={editDraft.role}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    role: e.target.value as DatabaseConnectionRole,
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                              >
                                <option value="primary">primary</option>
                                <option value="read-replica" disabled={conn.isPrimary}>
                                  read-replica
                                </option>
                                <option value="analytics">analytics</option>
                                <option value="realtime">realtime</option>
                                <option value="secondary">secondary</option>
                              </select>
                            </label>
                          </div>
                          {conn.providerId === 'valdevra-db-postgres' && (
                            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">Host</span>
                                <input
                                  value={String(editDraft.options.host ?? '')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, host: e.target.value },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">Port</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={65535}
                                  value={Number(editDraft.options.port ?? 5432)}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, port: Number(e.target.value) || 5432 },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">Database</span>
                                <input
                                  value={String(editDraft.options.database ?? '')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, database: e.target.value },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">User</span>
                                <input
                                  value={String(editDraft.options.user ?? '')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, user: e.target.value },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">SSL Mode</span>
                                <select
                                  value={String(editDraft.options.sslMode ?? 'require')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, sslMode: e.target.value },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                >
                                  <option value="require">require</option>
                                  <option value="verify-full">verify-full</option>
                                  <option value="disable">disable</option>
                                </select>
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">Max Pool</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={30}
                                  value={Number(editDraft.options.poolMax ?? 10)}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, poolMax: Number(e.target.value) || 10 },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                            </div>
                          )}
                          {conn.providerId === 'valdevra-db-firestore' && (
                            <div className="grid gap-2.5 sm:grid-cols-3">
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">GCP Project ID</span>
                                <input
                                  value={String(editDraft.options.gcpProjectId ?? '')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, gcpProjectId: e.target.value },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">Database ID</span>
                                <input
                                  value={String(editDraft.options.databaseId ?? '(default)')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: { ...editDraft.options, databaseId: e.target.value },
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                              <label className="block text-xs">
                                <span className="font-medium text-slate-600 dark:text-slate-300">Emulator Host</span>
                                <input
                                  value={String(editDraft.options.emulatorHost ?? '')}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      options: {
                                        ...editDraft.options,
                                        emulatorHost: e.target.value,
                                        useEmulator: Boolean(e.target.value.trim()),
                                      },
                                    })
                                  }
                                  placeholder="127.0.0.1:8080"
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                                />
                              </label>
                            </div>
                          )}
                          {/* Inline Edit Validation Hints */}
                          {(() => {
                            const hints: string[] = [];
                            if (conn.providerId === 'valdevra-db-postgres') {
                              if (String(editDraft.options.sslMode ?? 'require') === 'disable' && editDraft.environment === 'production') {
                                hints.push('Warning: SSL is disabled on a production PostgreSQL connection.');
                              }
                            } else if (conn.providerId === 'valdevra-db-firestore') {
                              const emuHost = String(editDraft.options.emulatorHost ?? '').trim();
                              const loopbackPattern = /^(127\.0\.0\.1|localhost|\[::1\]):(\d{2,5})$/;
                              if (emuHost && !loopbackPattern.test(emuHost)) {
                                hints.push('Emulator host must use a loopback address with port (e.g., 127.0.0.1:8080).');
                              } else if (emuHost && editDraft.environment === 'production') {
                                hints.push('Warning: Firestore emulator is enabled on a production connection.');
                              }
                            }
                            if (hints.length === 0) return null;
                            return (
                              <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                                {hints.map((hint) => (
                                  <div key={hint} className="flex items-start gap-1.5">
                                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                    <span>{hint}</span>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-amber-700 dark:text-amber-300">
                              Changing connection options resets health status to unknown until re-tested.
                            </span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditConnId(null);
                                  setEditDraft(null);
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={busyKey === `edit-${conn.id}`}
                                className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
                              >
                                Save Changes
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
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
                                const warningText = res.warnings?.length ? ` Warnings: ${res.warnings.join(' ')}` : '';
                                setBanner({
                                  kind: res.warnings?.length ? 'warn' : 'ok',
                                  text: `Rotated secretRef for "${conn.name}". Re-test connection to verify health.${warningText}`,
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
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    <GitBranch className="h-4 w-4 text-indigo-600" />
                    Deterministic Module Routing
                    {routingDraft && (
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        Unsaved changes
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {routingDraft && (
                      <button
                        type="button"
                        onClick={() => setRoutingDraft(null)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        Discard
                      </button>
                    )}
                    {routingRules.some((r) => r.connectionId || r.readReplicaConnectionId) && (
                      <button
                        type="button"
                        onClick={() =>
                          setRoutingDraft(
                            routingRules.map((r) => ({
                              ...r,
                              connectionId: null,
                              readReplicaConnectionId: null,
                            }))
                          )
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        Clear All
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyKey === 'save-routing'}
                      onClick={() =>
                        void runAction('save-routing', async () => {
                          const next = await multiDatabaseApi.updateRouting(projectId, routingRules);
                          setOverview(next);
                          setRoutingDraft(null);
                          if (next.warnings && next.warnings.length > 0) {
                            setBanner({
                              kind: 'warn',
                              text: `Saved module routing rules with warnings: ${next.warnings.join(' ')}`,
                            });
                          } else {
                            setBanner({ kind: 'ok', text: 'Saved module routing rules.' });
                          }
                        })
                      }
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Save Routing
                    </button>
                  </div>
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
                            <div className="text-[11px] text-slate-500">
                              {rule.moduleId}
                              {rule.requiredCapabilities.length > 0
                                ? ` · requires: ${rule.requiredCapabilities.join(', ')}`
                                : ''}
                            </div>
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
                                const nextPolicy: ModuleRoutingRule['fallbackPolicy'] =
                                  e.target.value === 'fail-closed' ? 'fail-closed' : 'use-primary';
                                const copy: ModuleRoutingRule[] = routingRules.map((r, i) =>
                                  i === idx ? { ...r, fallbackPolicy: nextPolicy } : r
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
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Test Route Resolution:
                  </span>
                  <select
                    aria-label="Module to test route resolution"
                    value={testRouteModule}
                    onChange={(e) => {
                      setTestRouteModule(e.target.value as ModuleRoutingRule['moduleId']);
                      setRouteProbeResult(null);
                    }}
                    className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {routingRules.map((r) => (
                      <option key={r.moduleId} value={r.moduleId}>
                        {r.moduleId}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Operation type for route resolution"
                    value={testRouteOp}
                    onChange={(e) => {
                      setTestRouteOp(e.target.value === 'write' ? 'write' : 'read');
                      setRouteProbeResult(null);
                    }}
                    className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="read">read</option>
                    <option value="write">write</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyKey === 'probe-route'}
                    onClick={async () => {
                      setBusyKey('probe-route');
                      setRouteProbeResult(null);
                      try {
                        const res = await multiDatabaseApi.resolveRoute(
                          projectId,
                          testRouteModule,
                          testRouteOp
                        );
                        setRouteProbeResult({
                          ok: true,
                          connectionName: res.connection.name,
                          providerId: res.connection.providerId,
                          resolvedVia: res.resolvedVia,
                          message: `Resolved ${res.moduleId} (${res.operation}) -> "${res.connection.name}" (${res.connection.providerId}) via ${res.resolvedVia}.`,
                        });
                      } catch (err) {
                        setRouteProbeResult({
                          ok: false,
                          message: err instanceof Error ? err.message : 'Route resolution failed.',
                        });
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="rounded-lg border border-indigo-200 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-800 dark:text-indigo-300"
                  >
                    {busyKey === 'probe-route' ? 'Testing...' : 'Test Route'}
                  </button>
                  {routeProbeResult && (
                    <span
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                        routeProbeResult.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                      }`}
                    >
                      {routeProbeResult.message}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Data Ownership Matrix (Source of Truth)
                    {ownershipDraft && (
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        Unsaved changes
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {ownershipDraft && (
                      <button
                        type="button"
                        onClick={() => setOwnershipDraft(null)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        Discard
                      </button>
                    )}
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

              {/* Phase 6 CMS Persistence Sync */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        CMS Repository Sync (Dry-Run & Verified Apply)
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                        Studio Persistence Independent
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Preview differences between this project&apos;s Studio JSON store and its routed PostgreSQL or Firestore repository before applying writes.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyKey === 'cms-status'}
                      onClick={() =>
                        void runAction('cms-status', async () => {
                          const res = await multiDatabaseApi.getCmsStatus(projectId);
                          setCmsStatus(res);
                          setBanner({ kind: 'ok', text: 'Refreshed CMS repository routing status.' });
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {busyKey === 'cms-status' ? 'Checking…' : 'Check Status'}
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === 'cms-dry-run'}
                      onClick={() =>
                        void runAction('cms-dry-run', async () => {
                          const report = await multiDatabaseApi.runCmsSync(projectId, { mode: 'dry-run' });
                          setCmsSyncReport(report);
                          setCmsApplyConfirmed(false);
                          setBanner({
                            kind: report.overallStatus === 'blocked' ? 'warn' : 'ok',
                            text: `Dry-run completed (${report.overallStatus}). Zero records were written.`,
                          });
                        })
                      }
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                    >
                      {busyKey === 'cms-dry-run' ? 'Running…' : 'Run Dry-Run Diff'}
                    </button>
                  </div>
                </div>

                {cmsStatus && (
                  <div className="mt-4 space-y-3">
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {cmsStatus.modules.map((mod) => (
                        <div
                          key={mod.moduleId}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/50 space-y-2"
                        >
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {mod.moduleId}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                mod.persistence === 'routed-database'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {mod.persistence === 'routed-database' ? mod.connectionName ?? mod.providerId : 'Legacy JSON'}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                mod.readMode === 'database'
                                  ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                                  : mod.readMode === 'dual-read'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {mod.readMode}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">{mod.note}</p>
                          <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-700">
                            <label className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                              Read Mode
                              <select
                                value={mod.readMode}
                                disabled={busyKey === `cms-mode-${mod.moduleId}`}
                                onChange={(e) => {
                                  const next = e.target.value as CmsReadMode;
                                  if (next === 'database') {
                                    setPendingCutoverModule(mod.moduleId);
                                    return;
                                  }
                                  void runAction(`cms-mode-${mod.moduleId}`, async () => {
                                    await multiDatabaseApi.setCmsReadMode(projectId, {
                                      moduleId: mod.moduleId,
                                      readMode: next,
                                    });
                                    const refreshed = await multiDatabaseApi.getCmsStatus(projectId);
                                    setCmsStatus(refreshed);
                                    setPendingCutoverModule(null);
                                    setBanner({
                                      kind: 'ok',
                                      text: `Set read mode for ${mod.moduleId} to "${next}".`,
                                    });
                                  });
                                }}
                                className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                              >
                                <option value="studio-store">Studio Store (Default)</option>
                                <option value="dual-read">Dual-Read (Verify Parity)</option>
                                <option value="database">Database Cutover</option>
                              </select>
                            </label>
                            {pendingCutoverModule === mod.moduleId && (
                              <div className="rounded border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200 space-y-1.5">
                                <p>
                                  Cut over live reads for <span className="font-mono font-semibold">{mod.moduleId}</span> to its routed database? Server will verify a live read first.
                                </p>
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setPendingCutoverModule(null)}
                                    className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-slate-900 dark:text-amber-200"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyKey === `cms-mode-${mod.moduleId}`}
                                    onClick={() =>
                                      void runAction(`cms-mode-${mod.moduleId}`, async () => {
                                        await multiDatabaseApi.setCmsReadMode(projectId, {
                                          moduleId: mod.moduleId,
                                          readMode: 'database',
                                          confirmCutover: true,
                                        });
                                        const refreshed = await multiDatabaseApi.getCmsStatus(projectId);
                                        setCmsStatus(refreshed);
                                        setPendingCutoverModule(null);
                                        setBanner({
                                          kind: 'ok',
                                          text: `Cut over ${mod.moduleId} reads to its routed database after live read verification.`,
                                        });
                                      })
                                    }
                                    className="rounded bg-amber-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-amber-800"
                                  >
                                    Confirm Cutover
                                  </button>
                                </div>
                              </div>
                            )}
                            <button
                              type="button"
                              disabled={busyKey === `cms-read-${mod.moduleId}`}
                              onClick={() =>
                                void runAction(`cms-read-${mod.moduleId}`, async () => {
                                  const result = await multiDatabaseApi.readCmsModuleRecords(projectId, mod.moduleId);
                                  setCmsReadPreview(result);
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {busyKey === `cms-read-${mod.moduleId}` ? 'Reading…' : 'Test Read Path'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {cmsReadPreview && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                            <span className="font-mono">{cmsReadPreview.moduleId}</span>
                            <span>·</span>
                            <span>Configured: {cmsReadPreview.configuredMode}</span>
                            <span>·</span>
                            <span>Served from: {cmsReadPreview.servedFrom}</span>
                            <span>·</span>
                            <span>Records: {cmsReadPreview.records.length}</span>
                            {cmsReadPreview.configuredMode === 'dual-read' && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  cmsReadPreview.parity
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                              >
                                {cmsReadPreview.parity
                                  ? 'Parity Match'
                                  : `Drift: ${cmsReadPreview.driftCount ?? 'unknown'}`}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setCmsReadPreview(null)}
                            className="text-[11px] text-slate-500 hover:underline"
                          >
                            Dismiss
                          </button>
                        </div>
                        {cmsReadPreview.fallbackReason && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            Fallback reason: {cmsReadPreview.fallbackReason}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {cmsSyncReport && (
                  <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                        <span>Mode: {cmsSyncReport.mode}</span>
                        <span>·</span>
                        <span>Status: {cmsSyncReport.overallStatus}</span>
                        {cmsSyncReport.mode === 'apply' && (
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              cmsSyncReport.dualReadVerified
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {cmsSyncReport.dualReadVerified ? 'Dual-Read Verified' : 'Verification Incomplete'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">{cmsSyncReport.executedAt}</span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-700">
                          <tr>
                            <th className="py-1.5 pr-3">Module</th>
                            <th className="py-1.5 pr-3">Target</th>
                            <th className="py-1.5 pr-3">Status</th>
                            <th className="py-1.5 pr-3">Source</th>
                            <th className="py-1.5 pr-3">Create / Update / Same</th>
                            <th className="py-1.5">Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                          {cmsSyncReport.modules.map((m) => (
                            <tr key={m.moduleId}>
                              <td className="py-2 pr-3 font-mono font-medium">{m.moduleId}</td>
                              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                                {m.connectionName ?? '—'}
                              </td>
                              <td className="py-2 pr-3">{m.status}</td>
                              <td className="py-2 pr-3">{m.sourceCount}</td>
                              <td className="py-2 pr-3 font-mono">
                                {m.toCreate} / {m.toUpdate} / {m.unchanged}
                              </td>
                              <td className="py-2 text-[11px] text-slate-500">{m.message}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {cmsSyncReport.mode === 'dry-run' && cmsSyncReport.overallStatus === 'ready' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={cmsApplyConfirmed}
                            onChange={(e) => setCmsApplyConfirmed(e.target.checked)}
                          />
                          I confirm writing these project CMS records to the routed database(s)
                        </label>
                        <button
                          type="button"
                          disabled={!cmsApplyConfirmed || busyKey === 'cms-apply'}
                          onClick={() =>
                            void runAction('cms-apply', async () => {
                              const applied = await multiDatabaseApi.runCmsSync(projectId, {
                                mode: 'apply',
                                confirmApply: true,
                              });
                              setCmsSyncReport(applied);
                              setCmsApplyConfirmed(false);
                              setBanner({
                                kind: applied.dualReadVerified ? 'ok' : 'warn',
                                text: applied.dualReadVerified
                                  ? 'CMS sync applied and dual-read verified.'
                                  : `CMS sync finished with status "${applied.overallStatus}". Review module details.`,
                              });
                            })
                          }
                          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {busyKey === 'cms-apply' ? 'Applying…' : 'Apply Sync'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* EXPLORER TAB */}
          {activeTab === 'explorer' && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={effectiveConnId}
                  onChange={(e) => {
                    setSelectedConnId(e.target.value);
                    setExplorerData(null);
                  }}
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
              {activeConnections.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-4 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                  No connections configured yet. Add a PostgreSQL or Firestore connection in the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('connections')}
                    className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                  >
                    Connections tab
                  </button>{' '}
                  to inspect tables or collections.
                </div>
              )}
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
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-medium text-slate-900 dark:text-slate-100">{t.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {t.columns.length} column(s)
                                {t.indexes.length > 0 ? ` · ${t.indexes.length} index(es)` : ''}
                                {t.rowEstimate !== null ? ` · ~${t.rowEstimate} rows` : ''}
                              </div>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {t.columns.map((col) => (
                                <span
                                  key={col.name}
                                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                  {col.isPrimaryKey ? 'PK ' : ''}
                                  {col.name}: {col.dataType}
                                  {col.nullable ? '?' : ''}
                                </span>
                              ))}
                            </div>
                            {t.indexes.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                                {t.indexes.map((idx) => (
                                  <span
                                    key={idx.name}
                                    className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                                  >
                                    {idx.unique ? 'UNIQUE ' : 'INDEX '}
                                    {idx.name} ({idx.columns.join(', ')})
                                  </span>
                                ))}
                              </div>
                            )}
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
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{c.name}</span>
                          {c.sampleFields.length > 0 && (
                            <span className="text-[11px] text-slate-500">
                              {c.sampleFields.length} sampled field(s)
                            </span>
                          )}
                        </div>
                        {c.sampleFields.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {c.sampleFields.map((field) => (
                              <span
                                key={field}
                                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {field}
                              </span>
                            ))}
                          </div>
                        )}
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
                    setQueryResult(null);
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
              {activeConnections.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                  Add a connection in the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('connections')}
                    className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                  >
                    Connections tab
                  </button>{' '}
                  before running bounded queries.
                </div>
              )}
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
              <div className="flex flex-wrap items-center gap-2">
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
                {queryResult?.nextCursor && (
                  <button
                    type="button"
                    disabled={!effectiveConnId || busyKey === 'query-next'}
                    onClick={() =>
                      void runAction('query-next', async () => {
                        const res = await multiDatabaseApi.executeQuery(projectId, effectiveConnId, {
                          query: queryText,
                          maxRows: overview.settings.maxQueryRows,
                          cursor: queryResult.nextCursor ?? undefined,
                        });
                        setQueryResult(res);
                        await loadOverview();
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Next Page
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {queryResult && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {queryResult.rowCount} row(s) · {queryResult.durationMs} ms
                      {queryResult.truncated ? ' (truncated — more available)' : ''}
                    </span>
                    {queryResult.rows.length > 0 && (
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[11px] dark:border-slate-700">
                        {(['table', 'json'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setQueryViewMode(mode)}
                            className={`rounded-md px-2.5 py-0.5 font-medium uppercase transition ${
                              queryViewMode === mode
                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {queryViewMode === 'table' && queryResult.rows.length > 0 ? (
                    (() => {
                      const cols =
                        queryResult.columns && queryResult.columns.length > 0
                          ? queryResult.columns
                          : Array.from(
                              new Set(
                                queryResult.rows.flatMap((r) =>
                                  r && typeof r === 'object' ? Object.keys(r as Record<string, unknown>) : []
                                )
                              )
                            );
                      return (
                        <div className="max-h-72 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
                          <table className="w-full text-left text-xs">
                            <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              <tr>
                                {cols.map((col) => (
                                  <th key={col} className="whitespace-nowrap px-3 py-2 font-semibold">
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {queryResult.rows.map((row, rIdx) => {
                                const rec =
                                  row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
                                return (
                                  <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                    {cols.map((col) => {
                                      const val = rec[col];
                                      const display =
                                        val === null || val === undefined
                                          ? '—'
                                          : typeof val === 'object'
                                            ? JSON.stringify(val)
                                            : String(val);
                                      return (
                                        <td
                                          key={col}
                                          title={display}
                                          className="max-w-xs truncate px-3 py-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-200"
                                        >
                                          {display}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()
                  ) : (
                    <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                      {JSON.stringify(queryResult.rows, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MIGRATIONS TAB */}
          {activeTab === 'migrations' && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">Run Migration (with Lock Guard & Dry-Run)</div>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedConn?.providerId === 'valdevra-db-firestore') {
                        setMigStatement(
                          JSON.stringify(
                            {
                              collection: 'posts',
                              operation: 'backfill-field',
                              defaults: { schemaVersion: 2 },
                            },
                            null,
                            2
                          )
                        );
                      } else {
                        setMigStatement(
                          'CREATE TABLE IF NOT EXISTS project_notes (\n  id BIGSERIAL PRIMARY KEY,\n  title TEXT NOT NULL,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()\n);'
                        );
                      }
                    }}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Load {selectedConn?.providerId === 'valdevra-db-firestore' ? 'Document' : 'SQL'} Template
                  </button>
                </div>
                {selectedConn && (
                  <p className="text-xs text-slate-500">
                    Mode:{' '}
                    {selectedConn.providerId === 'valdevra-db-firestore'
                      ? 'Document-transform descriptor (SQL DDL does not apply on Firestore).'
                      : 'Transactional SQL migration (executed inside BEGIN / COMMIT / ROLLBACK).'}
                  </p>
                )}
                {activeConnections.length === 0 && (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                    Add a connection in the{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('connections')}
                      className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                    >
                      Connections tab
                    </button>{' '}
                    before running migrations.
                  </div>
                )}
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
                  rows={6}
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
                        const isDescriptorOnly = !migDryRun && res.applied === false;
                        setBanner({
                          kind: isDescriptorOnly ? 'warn' : 'ok',
                          text: res.note ?? 'Migration processed.',
                        });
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
                          <div>
                            <span className="font-semibold">{m.version}</span> · {m.name} ({m.mode})
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {m.environment} · checksum: {m.checksum}
                            {m.durationMs !== undefined ? ` · ${m.durationMs} ms` : ''}
                            {m.appliedAt ? ` · applied ${m.appliedAt}` : ''}
                          </div>
                          {m.error && <div className="mt-1 text-rose-600">{m.error}</div>}
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 font-medium ${
                            m.status === 'applied'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : m.status === 'failed'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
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
                {activeConnections.length === 0 && (
                  <div className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                    Add a connection in the{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('connections')}
                      className="font-semibold text-indigo-600 underline dark:text-indigo-400"
                    >
                      Connections tab
                    </button>{' '}
                    before capturing verified backup snapshots.
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-sm font-semibold">Backup Catalog</div>
                {overview.backups.length === 0 ? (
                  <p className="text-xs text-slate-500">No backups captured yet.</p>
                ) : (
                  overview.backups.map((b) => {
                    const compatibleFallback =
                      activeConnections.find((c) => c.id === b.connectionId)?.id ??
                      activeConnections.find((c) => c.providerId === b.providerId)?.id ??
                      '';
                    const rawTargetId = restoreTargets[b.id];
                    const targetId =
                      rawTargetId && activeConnections.some((c) => c.id === rawTargetId)
                        ? rawTargetId
                        : compatibleFallback;
                    const targetConn = activeConnections.find((c) => c.id === targetId);
                    const needsProdToken = targetConn
                      ? targetConn.environment === 'production'
                      : b.environment === 'production';
                    return (
                      <div
                        key={b.id}
                        className="flex flex-col gap-2 rounded-lg border border-slate-100 p-3 text-xs dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <div className="font-semibold">
                            {b.label} · {b.environment} ({b.scope})
                          </div>
                          <div className="text-slate-500">
                            {b.providerId} · {b.verified ? 'Verified' : 'Unverified'} · hash:{' '}
                            {b.integrityHash?.slice(0, 16) ?? 'none'} · retention {b.retentionDays}d
                          </div>
                          {b.note && <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{b.note}</div>}
                          {b.error && <div className="mt-0.5 text-rose-600">{b.error}</div>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Target connection for ${b.label}`}
                            value={targetId}
                            onChange={(e) =>
                              setRestoreTargets({ ...restoreTargets, [b.id]: e.target.value })
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                          >
                            {!targetId && <option value="">No compatible target</option>}
                            {activeConnections.map((c) => (
                              <option key={c.id} value={c.id}>
                                Target: {c.name} ({c.environment})
                              </option>
                            ))}
                          </select>
                          {needsProdToken && (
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
                            disabled={!targetId || !b.verified || busyKey === `rst-${b.id}`}
                            onClick={() =>
                              void runAction(`rst-${b.id}`, async () => {
                                const res = await multiDatabaseApi.restoreBackup(projectId, b.id, {
                                  targetConnectionId: targetId,
                                  confirmProductionOverwrite: confirmTokens[b.id],
                                });
                                setOverview(res.overview);
                                setBanner({
                                  kind: res.restored ? 'ok' : 'warn',
                                  text: res.message,
                                });
                              })
                            }
                            className="rounded border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700"
                          >
                            Verify Restore Preflight
                          </button>
                          {confirmDeleteBackupId === b.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyKey === `del-bkp-${b.id}`}
                                onClick={() =>
                                  void runAction(`del-bkp-${b.id}`, async () => {
                                    const next = await multiDatabaseApi.deleteBackup(projectId, b.id);
                                    setOverview(next);
                                    setConfirmDeleteBackupId(null);
                                    setBanner({
                                      kind: 'ok',
                                      text: `Removed backup metadata "${b.label}". External database data untouched.`,
                                    });
                                  })
                                }
                                className="rounded bg-rose-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBackupId(null)}
                                className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBackupId(b.id)}
                              aria-label={`Delete backup ${b.label}`}
                              className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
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
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-lg font-semibold">
                        Compatibility Score: {portResult.compatibilityScore}/100
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800">
                        {portResult.mode}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadJson(
                          `valdevra-portability-${portResult.sourceProviderId}-to-${portResult.targetProviderId}.json`,
                          portResult
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export Report JSON
                    </button>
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

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && effectiveSettings && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction('save-settings', async () => {
                  const next = await multiDatabaseApi.updateSettings(projectId, effectiveSettings);
                  setOverview(next);
                  setSettingsDraft(null);
                  setBanner({ kind: 'ok', text: 'Saved project database operational settings.' });
                });
              }}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Settings className="h-4 w-4 text-indigo-600" />
                Project Database Operational Limits & Targets
                {hasUnsavedSettings && (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Settings are strictly scoped to <strong>{overview.projectName}</strong> and validated
                on the server before persisting.
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Backup Retention (days, 1–3650)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    required
                    value={effectiveSettings.backupRetentionDays}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...effectiveSettings,
                        backupRetentionDays: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    RPO Target (minutes, 1–10080)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    required
                    value={effectiveSettings.rpoTargetMinutes}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...effectiveSettings,
                        rpoTargetMinutes: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    RTO Target (minutes, 1–10080)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    required
                    value={effectiveSettings.rtoTargetMinutes}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...effectiveSettings,
                        rtoTargetMinutes: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Max Query Rows (1–1000)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={effectiveSettings.maxQueryRows}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...effectiveSettings,
                        maxQueryRows: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Query Timeout (ms, 500–60000)
                  </span>
                  <input
                    type="number"
                    min={500}
                    max={60000}
                    required
                    value={effectiveSettings.queryTimeoutMs}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...effectiveSettings,
                        queryTimeoutMs: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busyKey === 'save-settings'}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
                >
                  {busyKey === 'save-settings' ? 'Saving...' : 'Save Settings'}
                </button>
                <button
                  type="button"
                  disabled={isDefaultSettings}
                  onClick={() => {
                    const s = overview.settings;
                    const matchesSaved =
                      s.backupRetentionDays === defaultOperationalSettings.backupRetentionDays &&
                      s.rpoTargetMinutes === defaultOperationalSettings.rpoTargetMinutes &&
                      s.rtoTargetMinutes === defaultOperationalSettings.rtoTargetMinutes &&
                      s.maxQueryRows === defaultOperationalSettings.maxQueryRows &&
                      s.queryTimeoutMs === defaultOperationalSettings.queryTimeoutMs;
                    setSettingsDraft(matchesSaved ? null : { ...defaultOperationalSettings });
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Restore Defaults
                </button>
                {hasUnsavedSettings && (
                  <button
                    type="button"
                    onClick={() => setSettingsDraft(null)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    Reset Changes
                  </button>
                )}
              </div>
            </form>
          )}

          {/* SECURITY & AUDIT LOGS TAB */}
          {activeTab === 'audit' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Project Database Audit Trail (Secrets Redacted)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter audit events by target type"
                    value={auditTargetFilter}
                    onChange={(e) =>
                      setAuditTargetFilter(e.target.value as 'all' | DatabaseAuditEntry['targetType'])
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="all">All targets</option>
                    <option value="provider">provider</option>
                    <option value="connection">connection</option>
                    <option value="routing">routing</option>
                    <option value="ownership">ownership</option>
                    <option value="query">query</option>
                    <option value="migration">migration</option>
                    <option value="backup">backup</option>
                    <option value="portability">portability</option>
                    <option value="settings">settings</option>
                  </select>
                  <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[11px] dark:border-slate-700">
                    {(['all', 'ok', 'blocked', 'error'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setAuditStatusFilter(status)}
                        className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                          auditStatusFilter === status
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={filteredAuditLog.length === 0}
                    onClick={exportAuditJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export JSON
                  </button>
                </div>
              </div>
              {filteredAuditLog.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {overview.auditLog.length === 0
                    ? 'No audit events recorded yet.'
                    : 'No audit events match the active filters.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {filteredAuditLog.map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-semibold">{entry.action}</span> · {entry.detail}
                        <div className="text-[11px] text-slate-500">
                          {entry.targetType}:{entry.targetId} · {entry.timestamp}
                        </div>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 font-medium ${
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
