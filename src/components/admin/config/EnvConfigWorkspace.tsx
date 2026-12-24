import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  KeyRound,
  Layers,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from '@/src/valdevra/iconsReact';
import type { ConfigImportPreviewResult } from '@valdevra-cms/config';
import {
  getStudioAuthState,
  refreshStudioAuthSession,
  subscribeStudioAuth,
  type StudioAuthSessionState,
} from '@/src/core/studioAuthClient';
import {
  saveProjectEnvConfig,
  saveStudioEnvConfig,
  type EnvVarInventoryItem,
  type EnvVarScope,
} from '@/src/core/studioEnvClient';
import {
  commitConfigImport,
  exportSafeConfig,
  fetchConfigSnapshot,
  previewConfigImport,
  registerExtensionContract,
  rollbackConfigHistory,
  testAiProviderConnection,
  type ConfigPlatformSnapshot,
} from '@/src/core/studioConfigClient';
import { StudioAuthPanel } from '../StudioAuthPanel';
import { EnvProfilesTab, EnvVariablesTab } from './EnvVariablesAndProfilesTabs';

type WorkspaceTab =
  | 'overview'
  | 'variables'
  | 'secrets'
  | 'profiles'
  | 'integrations'
  | 'history'
  | 'import-export';

interface EnvConfigWorkspaceProps {
  scope: EnvVarScope;
  projectId?: string;
}

const TAB_ITEMS: ReadonlyArray<{ id: WorkspaceTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'variables', label: 'Variables' },
  { id: 'secrets', label: 'Secrets Status' },
  { id: 'profiles', label: 'Profiles' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'history', label: 'History & Validation' },
  { id: 'import-export', label: 'Import / Export' },
];

export function EnvConfigWorkspace({ scope, projectId }: EnvConfigWorkspaceProps) {
  const [auth, setAuth] = useState<StudioAuthSessionState>(getStudioAuthState());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [snapshot, setSnapshot] = useState<ConfigPlatformSnapshot | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | undefined>(undefined);
  const [coreDrafts, setCoreDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [savingCore, setSavingCore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [testingId, setTestingId] = useState<string | null>(null);

  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<ConfigImportPreviewResult | null>(null);
  const [showExtForm, setShowExtForm] = useState(false);
  const [extId, setExtId] = useState('');
  const [extName, setExtName] = useState('');
  const [extScope, setExtScope] = useState<'plugin' | 'theme'>('plugin');
  const [extVarKey, setExtVarKey] = useState('');
  const [extVarType, setExtVarType] = useState<'string' | 'url' | 'boolean' | 'integer' | 'api-key'>('string');
  const [prodConfirm, setProdConfirm] = useState<{
    label: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribeStudioAuth(setAuth);
    void refreshStudioAuthSession();
    return unsub;
  }, []);

  const canAccess =
    scope === 'studio'
      ? Boolean(auth.authenticated && auth.user?.role === 'superadmin')
      : Boolean(auth.authenticated);

  const hydrateCoreDrafts = (items: EnvVarInventoryItem[]) => {
    const next: Record<string, string> = {};
    for (const item of items) {
      if (!item.sensitive && !item.readOnlyBoot) {
        next[item.name] = item.dashboardValue ?? '';
      }
    }
    setCoreDrafts(next);
  };

  const refresh = useCallback(
    async (profileOverride?: string) => {
      const targetProfile = profileOverride ?? selectedProfileId;
      setLoading(true);
      const res = await fetchConfigSnapshot(scope, projectId, targetProfile);
      setLoading(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSnapshot(res.data);
      setSelectedProfileId(res.data.selectedProfileId);
      hydrateCoreDrafts(res.data.coreVariables);
    },
    [scope, projectId, selectedProfileId]
  );

  useEffect(() => {
    if (!canAccess) return;
    let cancelled = false;
    void fetchConfigSnapshot(scope, projectId, selectedProfileId).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSnapshot(res.data);
      setSelectedProfileId(res.data.selectedProfileId);
      hydrateCoreDrafts(res.data.coreVariables);
    });
    return () => {
      cancelled = true;
    };
  }, [canAccess, scope, projectId, selectedProfileId]);

  const handleFeedback = (msg: { error?: string; notice?: string }) => {
    setError(msg.error ?? null);
    setNotice(msg.notice ?? null);
  };

  const requestProductionConfirm = (label: string, onConfirm: () => Promise<void>) => {
    setProdConfirm({ label, onConfirm });
  };

  const handleSaveCore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot) return;
    const editableCore = snapshot.coreVariables.filter((v) => !v.sensitive && !v.readOnlyBoot);
    const values: Record<string, string | null> = {};
    for (const item of editableCore) {
      values[item.name] = (coreDrafts[item.name] ?? '').trim() || null;
    }
    setSavingCore(true);
    setError(null);
    setNotice(null);
    const res =
      scope === 'studio'
        ? await saveStudioEnvConfig(values)
        : await saveProjectEnvConfig(projectId || '', values);
    setSavingCore(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await refresh(snapshot.selectedProfileId);
    setNotice(`Saved ${res.updatedKeys.length} core configuration setting(s).`);
  };

  const handleExport = async () => {
    if (!snapshot) return;
    setError(null);
    const res = await exportSafeConfig(scope, projectId, snapshot.selectedProfileId);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-${scope}-${snapshot.selectedProfileId}-config.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported safe JSON configuration (secrets stripped).');
  };

  const handlePreviewImport = async () => {
    if (!snapshot) return;
    setError(null);
    setNotice(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(importText);
    } catch {
      setError('Invalid JSON payload. Fix syntax errors before previewing.');
      return;
    }
    const res = await previewConfigImport(scope, projectId, parsed, snapshot.selectedProfileId);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setImportPreview(res.data);
  };

  const handleCommitImport = () => {
    if (!snapshot) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(importText);
    } catch {
      setError('Invalid JSON payload.');
      return;
    }
    const selectedProfile = snapshot.profiles.find((p) => p.id === snapshot.selectedProfileId);
    const exec = async (confirmProduction: boolean) => {
      const res = await commitConfigImport(
        scope,
        projectId,
        parsed,
        snapshot.selectedProfileId,
        confirmProduction
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setImportPreview(null);
      await refresh(snapshot.selectedProfileId);
      setNotice(
        `Imported ${res.data.created} created, ${res.data.updated} updated (${res.data.skippedSecrets.length} secret(s) skipped).`
      );
    };
    if (selectedProfile?.isProduction) {
      requestProductionConfirm(`import configuration into Production`, () => exec(true));
    } else {
      void exec(false);
    }
  };

  const selectedProfile =
    snapshot?.profiles.find((p) => p.id === snapshot.selectedProfileId) ??
    snapshot?.profiles[0] ??
    null;

  const editableCore = snapshot?.coreVariables.filter((v) => !v.sensitive && !v.readOnlyBoot) ?? [];
  const bootVars = snapshot?.coreVariables.filter((v) => v.readOnlyBoot) ?? [];
  const secretCountConfigured = snapshot?.secretMetadata.filter((s) => s.configured).length ?? 0;
  const readyIntegrations = snapshot?.integrations.filter((i) => i.configured).length ?? 0;

  return (
    <div className="space-y-5">
      {scope === 'studio' || !auth.authenticated ? <StudioAuthPanel /> : null}

      {scope === 'studio' && auth.authenticated && !canAccess ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Studio Superadmin Access Required</p>
              <p className="mt-0.5 opacity-85">
                Global Valdevra Studio environment settings can only be viewed or updated by a Studio
                superadmin. For per-project configuration, open your project&apos;s Settings tab.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {canAccess && snapshot && selectedProfile ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-100 pb-4">
            <div className="flex items-start gap-2.5">
              {scope === 'studio' ? (
                <Server className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
              ) : (
                <SlidersHorizontal
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-700"
                  aria-hidden="true"
                />
              )}
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {scope === 'studio'
                    ? 'Studio Configuration Platform'
                    : 'Project Configuration Platform'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Non-secret settings, environment profiles, validation, history, and safe
                  import/export ({snapshot.persistenceMode}).
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select environment profile"
                value={snapshot.selectedProfileId}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                {snapshot.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.isActive ? ' (Active)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={loading}
                onClick={() => void refresh(snapshot.selectedProfileId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          <nav
            aria-label="Configuration sections"
            className="valdevra-scroll-strip flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-100"
          >
            {TAB_ITEMS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
            >
              {error}
            </p>
          ) : null}
          {notice ? (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
            >
              {notice}
            </p>
          ) : null}

          {activeTab === 'overview' ? (
            <div className="space-y-5">
              <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="text-slate-500">Active Profile</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 truncate">
                    {snapshot.profiles.find((p) => p.isActive)?.name ?? snapshot.activeProfileId}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="text-slate-500">Configured Secrets</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {secretCountConfigured} / {snapshot.secretMetadata.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="text-slate-500">Integrations Ready</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {readyIntegrations} / {snapshot.integrations.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="text-slate-500">Validation Errors</p>
                  <p
                    className={`mt-1 text-sm font-bold ${
                      snapshot.validationReport.errorCount > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {snapshot.validationReport.errorCount}
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleSaveCore(e)} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Core Non-Secret Settings
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Server env vars take precedence when set
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {editableCore.map((item) => {
                    const inputId = `${scope}-core-${item.name}`;
                    return (
                      <div
                        key={item.name}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor={inputId} className="font-semibold text-slate-900">
                            {item.label}
                          </label>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              item.source === 'env'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.source === 'dashboard'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {item.source === 'env'
                              ? 'Server Env'
                              : item.source === 'dashboard'
                                ? 'Dashboard'
                                : 'Unset'}
                          </span>
                        </div>
                        <code className="block font-mono text-[10px] text-slate-500 break-all">
                          {item.name}
                        </code>
                        <p className="text-[11px] text-slate-600">{item.description}</p>
                        <input
                          id={inputId}
                          type="text"
                          value={coreDrafts[item.name] ?? ''}
                          onChange={(e) =>
                            setCoreDrafts((prev) => ({ ...prev, [item.name]: e.target.value }))
                          }
                          placeholder={item.placeholder}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                        />
                        {item.hasEnvOverride ? (
                          <p className="text-[10px] text-amber-800">
                            Overridden by server env var ({item.value}).
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  disabled={savingCore || editableCore.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingCore ? 'Saving...' : 'Save Core Settings'}
                </button>
              </form>

              {bootVars.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Process Boot Variables (Read-Only)
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {bootVars.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-0.5"
                      >
                        <p className="font-mono text-[10px] font-semibold text-slate-500">
                          {item.name}
                        </p>
                        <p className="font-mono text-xs font-bold text-slate-900 break-all">
                          {item.value ?? 'Default'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'variables' ? (
            <EnvVariablesTab
              scope={scope}
              projectId={projectId}
              profiles={snapshot.profiles}
              selectedProfile={selectedProfile}
              variables={snapshot.variables}
              requestProductionConfirm={requestProductionConfirm}
              onRefresh={refresh}
              onFeedback={handleFeedback}
            />
          ) : null}

          {activeTab === 'secrets' ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Server Secrets Vault Status (Read-Only)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Private API keys, tokens, passcodes, and database credentials stay strictly in
                      server environment variables (never entered, stored, exported, or echoed in
                      the browser).
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex self-start items-center gap-1 rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                    snapshot.vaultMasterKeyConfigured
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {snapshot.vaultMasterKeyConfigured
                    ? 'AES-256-GCM Master Key Ready'
                    : 'Master Key Unset'}
                </span>
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {snapshot.secretMetadata.map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-col gap-1.5 p-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <code className="font-mono text-[11px] font-semibold text-slate-900 break-all">
                          {item.key}
                        </code>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                          {item.category}
                        </span>
                      </div>
                      <p className="mt-0.5 pl-5 text-[11px] text-slate-500">{item.description}</p>
                    </div>
                    <span
                      className={`inline-flex self-start sm:self-center shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        item.configured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.configured ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Configured
                        </>
                      ) : (
                        'Missing'
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeTab === 'profiles' ? (
            <EnvProfilesTab
              scope={scope}
              projectId={projectId}
              profiles={snapshot.profiles}
              selectedProfile={selectedProfile}
              requestProductionConfirm={requestProductionConfirm}
              onRefresh={refresh}
              onFeedback={handleFeedback}
            />
          ) : null}

          {activeTab === 'integrations' ? (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Connected Repository Integrations
                </h3>
                <p className="text-xs text-slate-500">
                  Live readiness derived from actual server environment variables and saved
                  non-secret dashboard identifiers.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {snapshot.integrations.map((intg) => {
                  const testRes = testResults[intg.id];
                  return (
                    <div
                      key={intg.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{intg.name}</p>
                          <p className="text-[11px] text-slate-500">{intg.description}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            intg.configured
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {intg.configured ? 'Ready' : 'Incomplete'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {intg.requiredVars.map((rv) => (
                          <div key={rv.key} className="flex items-center justify-between gap-2">
                            <code className="font-mono text-[10px] text-slate-700 break-all">
                              {rv.key}
                            </code>
                            <span
                              className={`text-[10px] font-semibold ${
                                rv.configured ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {rv.configured ? rv.source : 'missing'}
                            </span>
                          </div>
                        ))}
                      </div>
                      {intg.testEndpoint &&
                      (intg.id === 'openai' ||
                        intg.id === 'gemini' ||
                        intg.id === 'anthropic' ||
                        intg.id === 'ollama') ? (
                        <div className="pt-1 space-y-1.5">
                          <button
                            type="button"
                            disabled={testingId === intg.id}
                            onClick={() => {
                              setTestingId(intg.id);
                              void testAiProviderConnection(
                                intg.id as 'openai' | 'gemini' | 'anthropic' | 'ollama'
                              ).then((res) => {
                                setTestingId(null);
                                setTestResults((prev) => ({ ...prev, [intg.id]: res }));
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                          >
                            <Play className="h-3 w-3" aria-hidden="true" />
                            {testingId === intg.id ? 'Testing...' : 'Test Connection'}
                          </button>
                          {testRes ? (
                            <p
                              className={`text-[11px] ${
                                testRes.ok ? 'text-emerald-800' : 'text-rose-800'
                              }`}
                            >
                              {testRes.message}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Layers className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                    <span>Registered Plugin &amp; Theme Contracts ({snapshot.extensions.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowExtForm((prev) => !prev)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {showExtForm ? 'Cancel' : 'Register Contract'}
                  </button>
                </div>
                {showExtForm ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setError(null);
                      setNotice(null);
                      const vars = extVarKey.trim()
                        ? [
                            {
                              key: extVarKey.trim().toUpperCase(),
                              type: extVarType,
                              required: false,
                            },
                          ]
                        : [];
                      void registerExtensionContract(scope, projectId, {
                        id: extId.trim(),
                        name: extName.trim(),
                        scope: extScope,
                        variables: vars,
                      }).then(async (res) => {
                        if (!res.ok) return setError(res.error);
                        setShowExtForm(false);
                        setExtId('');
                        setExtName('');
                        setExtVarKey('');
                        await refresh(snapshot.selectedProfileId);
                        setNotice(`Registered configuration contract "${res.data.name}".`);
                      });
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3 text-xs"
                  >
                    <p className="text-[11px] text-slate-600">
                      Declare configuration variables owned by a plugin or theme. Theme contracts
                      cannot declare sensitive credential types.
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={extId}
                        onChange={(e) => setExtId(e.target.value)}
                        placeholder="Extension ID (e.g., search-plugin)"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={extName}
                        onChange={(e) => setExtName(e.target.value)}
                        placeholder="Display name"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <select
                        aria-label="Extension scope"
                        value={extScope}
                        onChange={(e) => setExtScope(e.target.value as 'plugin' | 'theme')}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="plugin">Plugin</option>
                        <option value="theme">Theme (non-secret only)</option>
                      </select>
                      <input
                        type="text"
                        value={extVarKey}
                        onChange={(e) => setExtVarKey(e.target.value.toUpperCase())}
                        placeholder="Optional key (UPPER_SNAKE_CASE)"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs sm:col-span-2"
                      />
                      <select
                        aria-label="Declared variable type"
                        value={extVarType}
                        onChange={(e) =>
                          setExtVarType(
                            e.target.value as 'string' | 'url' | 'boolean' | 'integer' | 'api-key'
                          )
                        }
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="string">string</option>
                        <option value="url">url</option>
                        <option value="boolean">boolean</option>
                        <option value="integer">integer</option>
                        <option value="api-key">api-key (plugin metadata only)</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Save Contract
                    </button>
                  </form>
                ) : null}
                {snapshot.extensions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No plugin or theme configuration contracts registered yet.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {snapshot.extensions.map((ext) => (
                      <div
                        key={ext.id}
                        className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1"
                      >
                        <p className="font-semibold text-slate-900">{ext.name}</p>
                        <p className="text-[11px] text-slate-500">
                          Scope: {ext.scope} &middot; {ext.variables.length} declared variable(s)
                        </p>
                        {ext.variables.length > 0 ? (
                          <p className="font-mono text-[10px] text-slate-600 break-all">
                            {ext.variables.map((v) => `${v.key} (${v.type})`).join(', ')}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {activeTab === 'history' ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Activity className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                  <span>
                    Validation Report &mdash; {selectedProfile.name} (
                    {snapshot.validationReport.valid ? 'Valid' : `${snapshot.validationReport.errorCount} error(s)`}
                    )
                  </span>
                </div>
                {snapshot.validationReport.issues.length === 0 ? (
                  <p className="text-xs text-emerald-800">
                    All enabled variables pass validation checks.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {snapshot.validationReport.issues.map((issue, idx) => (
                      <li
                        key={`${issue.variableKey}-${idx}`}
                        className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 ${
                          issue.severity === 'error'
                            ? 'bg-rose-50 text-rose-900 border border-rose-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200'
                        }`}
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          <code className="font-mono font-semibold">{issue.variableKey}</code>:{' '}
                          {issue.message}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <History className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                  <span>Configuration History</span>
                </div>
                {snapshot.history.length === 0 ? (
                  <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
                    No configuration changes recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {snapshot.history.map((entry) => {
                      const entryProfile = snapshot.profiles.find((p) => p.id === entry.profileId);
                      return (
                        <div
                          key={entry.id}
                          className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{entry.summary}</p>
                            <p className="text-[11px] text-slate-500">
                              {entry.action} &middot; {entry.actorId} &middot;{' '}
                              {new Date(entry.timestamp).toLocaleString()}
                            </p>
                          </div>
                          {entry.rollbackSnapshot ? (
                            <button
                              type="button"
                              onClick={() => {
                                const run = async (confirmProduction: boolean) => {
                                  const res = await rollbackConfigHistory(
                                    scope,
                                    projectId,
                                    entry.id,
                                    confirmProduction
                                  );
                                  if (!res.ok) return setError(res.error);
                                  await refresh(entry.profileId);
                                  setNotice(`Rolled back ${res.data.restoredKey}.`);
                                };
                                if (entryProfile?.isProduction) {
                                  requestProductionConfirm(
                                    `roll back "${entry.variableKey}" in Production`,
                                    () => run(true)
                                  );
                                } else {
                                  void run(false);
                                }
                              }}
                              className="inline-flex self-start sm:self-center shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Rollback
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {activeTab === 'import-export' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Safe JSON Export</h3>
                  <p className="text-xs text-slate-500">
                    Downloads non-secret variables for <strong>{selectedProfile.name}</strong>.
                    Sensitive secrets are automatically stripped and listed as metadata references
                    only.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleExport()}
                  className="inline-flex self-start items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export JSON
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Upload className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <span>Import JSON into {selectedProfile.name}</span>
                </div>
                <p className="text-xs text-slate-500">
                  Upload a <code>.json</code> export file or paste a JSON payload below. Imports are
                  validated, duplicates are flagged, and any secret entries are skipped
                  automatically.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Load JSON File
                    <input
                      type="file"
                      accept="application/json,.json"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.size > 128 * 1024) {
                          setError('Import file exceeds the 128 KB limit.');
                          return;
                        }
                        void file.text().then((text) => {
                          setError(null);
                          setImportText(text);
                          setImportPreview(null);
                        });
                      }}
                    />
                  </label>
                </div>
                <textarea
                  rows={7}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setImportPreview(null);
                  }}
                  placeholder={`{"schemaVersion": 1, "scope": "${scope}", "profileId": "${selectedProfile.id}", "variables": []}`}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-900"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!importText.trim()}
                    onClick={() => void handlePreviewImport()}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Preview Import
                  </button>
                  {importPreview?.valid ? (
                    <button
                      type="button"
                      onClick={handleCommitImport}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Confirm Import
                    </button>
                  ) : null}
                </div>
                {importPreview ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                    <p className="font-semibold text-slate-900">
                      Preview: {importPreview.toCreate.length} create &middot;{' '}
                      {importPreview.toUpdate.length} update &middot;{' '}
                      {importPreview.unchanged.length} unchanged &middot;{' '}
                      {importPreview.skippedSecrets.length} secret(s) skipped
                    </p>
                    {importPreview.errors.map((err, i) => (
                      <p key={i} className="text-rose-800">
                        {err}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {prodConfirm ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-amber-200 bg-white p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Confirm Production Change</h3>
                <p className="mt-1 text-xs text-slate-600">
                  You are about to {prodConfirm.label}. Confirm that this change is intentional.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProdConfirm(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = prodConfirm.onConfirm;
                  setProdConfirm(null);
                  void fn();
                }}
                className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Confirm Production Change
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
