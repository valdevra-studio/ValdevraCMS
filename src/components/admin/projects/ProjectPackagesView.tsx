import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  History,
  Lock,
  Package,
  PackagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Trash2,
} from '@/src/valdevra/iconsReact';
import { getPackageLifecycleLabel, type PackageLifecycleStage } from '@/src/catalog/frameworkPackagesCatalog';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';
import { StudioAuthPanel } from '../StudioAuthPanel';

interface ProjectPackagesViewProps {
  projectId: string;
}

type ProjectPkgTab = 'installed' | 'available' | 'updates' | 'disabled' | 'repositories' | 'history';

interface ProjectRepo {
  id: string;
  name: string;
  registryUrl: string;
  scopes: string[];
  authMode: string;
  credentialConfigured: boolean;
  status: string;
  lastSyncedAt: string | null;
  discoveredCount: number;
}

interface ProjectPkgRecord {
  name: string;
  key: string;
  version: string;
  latestAvailableVersion?: string;
  updateAvailable?: boolean;
  integrity: string;
  state: PackageLifecycleStage;
  enabled: boolean;
  downloadedAt: string | null;
  installedAt: string | null;
  lifecycleScriptsDetected: string[];
  lifecycleScriptsExecuted: boolean;
  rollbackSnapshots: Array<{ version: string; savedAt: string }>;
}

interface HistoryEvent {
  id: string;
  packageName: string;
  action: string;
  fromVersion?: string | null;
  toVersion?: string | null;
  outcome: string;
  detail: string;
  timestamp: string;
}

function authFetch(url: string, init?: RequestInit) {
  return fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...getStudioAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });
}

export function ProjectPackagesView({ projectId }: ProjectPackagesViewProps) {
  const { snapshot } = useValdevraStore();
  const project = (snapshot?.projects ?? []).find((p) => p.id === projectId);
  const [tab, setTab] = useState<ProjectPkgTab>('installed');
  const [repositories, setRepositories] = useState<ProjectRepo[]>([]);
  const [packages, setPackages] = useState<ProjectPkgRecord[]>([]);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [storageNamespace, setStorageNamespace] = useState(`project/${projectId}/packages/`);
  const [internalRegistryUrl, setInternalRegistryUrl] = useState('');
  const [offlineMode, setOfflineMode] = useState(true);
  const [npmrcText, setNpmrcText] = useState('');
  const [busy, setBusy] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add repository form
  const [repoName, setRepoName] = useState('Valdevra Internal Registry');
  const [repoUrl, setRepoUrl] = useState('');
  const [repoScopes, setRepoScopes] = useState('@valdevra');

  const loadData = useCallback(async () => {
    const authHeaders = getStudioAuthHeaders();
    if (!authHeaders.Authorization && Object.keys(authHeaders).length === 0) {
      setAuthRequired(true);
      setFeedback(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const [pkgRes, rcRes] = await Promise.all([
        authFetch(`/api/studio/projects/${encodeURIComponent(projectId)}/packages`),
        authFetch(`/api/studio/projects/${encodeURIComponent(projectId)}/packages/npmrc`),
      ]);
      if (pkgRes.ok) {
        setAuthRequired(false);
        const d = await pkgRes.json();
        setRepositories(d.repositories ?? []);
        setPackages(d.packages ?? []);
        setHistory(d.history ?? []);
        if (d.storageNamespace) setStorageNamespace(d.storageNamespace);
        if (typeof d.offlineMode === 'boolean') setOfflineMode(d.offlineMode);
        if (d.internalRegistryUrl) {
          setInternalRegistryUrl(d.internalRegistryUrl);
          setRepoUrl((prev) => prev || d.internalRegistryUrl);
        }
      } else if (pkgRes.status === 401) {
        setAuthRequired(true);
        setFeedback(null);
      } else {
        const d = await pkgRes.json().catch(() => ({}));
        setFeedback({ type: 'err', text: d.error || 'Failed to load project package state.' });
      }
      if (rcRes.ok) {
        const d = await rcRes.json();
        setNpmrcText(d.npmrc || '');
      }
    } catch {
      setFeedback({ type: 'err', text: 'Failed to load project package state.' });
    } finally {
      setBusy(false);
    }
  }, [projectId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadData();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadData]);

  const handleAddRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/studio/projects/${encodeURIComponent(projectId)}/packages/repositories`, {
        method: 'POST',
        body: JSON.stringify({
          name: repoName.trim() || 'Valdevra Internal Registry',
          registryUrl: repoUrl.trim() || internalRegistryUrl,
          scopes: repoScopes
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          authMode: 'none',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Could not add repository.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: `Repository "${data.repository.name}" registered for this project only. Sync metadata to discover available packages.`,
      });
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while adding repository.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncRepo = async (repoId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(
        `/api/studio/projects/${encodeURIComponent(projectId)}/packages/repositories/${encodeURIComponent(repoId)}/sync`,
        { method: 'POST' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Sync failed.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: `Synced ${data.discovered} available package(s). Zero packages downloaded, installed, or enabled.`,
      });
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while syncing repository.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveRepo = async (repoId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(
        `/api/studio/projects/${encodeURIComponent(projectId)}/packages/repositories/${encodeURIComponent(repoId)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setFeedback({ type: 'ok', text: 'Repository removed from this project.' });
        await loadData();
      } else {
        const data = await res.json().catch(() => ({}));
        setFeedback({ type: 'err', text: data.error || 'Could not remove repository.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while removing repository.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePackageAction = async (
    action: 'download' | 'install' | 'enable' | 'disable' | 'rollback' | 'uninstall',
    pkg: ProjectPkgRecord,
    targetVersion?: string
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      let res: Response;
      if (action === 'download' || action === 'install') {
        res = await authFetch(`/api/studio/projects/${encodeURIComponent(projectId)}/packages/${action}`, {
          method: 'POST',
          body: JSON.stringify({ name: pkg.name, version: targetVersion || pkg.version }),
        });
      } else if (action === 'uninstall') {
        res = await authFetch(
          `/api/studio/projects/${encodeURIComponent(projectId)}/packages/${encodeURIComponent(pkg.key)}`,
          { method: 'DELETE' }
        );
      } else {
        res = await authFetch(
          `/api/studio/projects/${encodeURIComponent(projectId)}/packages/${encodeURIComponent(pkg.key)}/${action}`,
          { method: 'POST' }
        );
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || `Package ${action} failed.` });
        return;
      }
      setFeedback({
        type: 'ok',
        text:
          action === 'install'
            ? `Installed ${pkg.name}@${targetVersion || pkg.version} inside project storage (DISABLED by default).`
            : `Completed "${action}" for ${pkg.name}.`,
      });
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: `Network error during package ${action}.` });
    } finally {
      setBusy(false);
    }
  };

  const installedList = packages.filter((p) => p.installedAt);
  const availableList = packages.filter((p) => !p.installedAt);
  const updatesList = packages.filter((p) => p.updateAvailable);
  const disabledList = packages.filter((p) => p.installedAt && !p.enabled);

  const visibleList =
    tab === 'installed'
      ? installedList
      : tab === 'available'
        ? availableList
        : tab === 'updates'
          ? updatesList
          : tab === 'disabled'
            ? disabledList
            : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigateWithValdevra(cmsRoutes.project(projectId))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Project
            </button>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {project?.name ?? projectId} · Packages
            </h1>
            <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-sky-800 dark:border-sky-500/35 dark:bg-sky-950/60 dark:text-sky-200">
              {offlineMode ? 'Internal / Offline Mode' : 'Internal + Import'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Isolated project package environment:{' '}
            <code className="font-mono text-[11px]">{storageNamespace}</code>. Zero impact on Studio or other projects.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigateWithValdevra(cmsRoutes.projectCatalog(projectId, 'framework-packages'))}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Browse Packages Catalog
        </button>
      </div>

      {authRequired ? (
        <StudioAuthPanel
          title="Sign in to manage project packages"
          onAuthenticated={() => {
            setAuthRequired(false);
            void loadData();
          }}
        />
      ) : null}

      {!authRequired ? (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 uppercase">Repositories</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{repositories.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 uppercase">Installed</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{installedList.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 uppercase">Disabled (Default)</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-300">{disabledList.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 uppercase">Updates Available</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700 dark:text-sky-300">{updatesList.length}</p>
            </div>
          </div>

      {feedback ? (
        <div
          role="status"
          className={`flex items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-[11px] font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'installed', label: `Installed (${installedList.length})` },
            { id: 'available', label: `Available (${availableList.length})` },
            { id: 'updates', label: `Updates (${updatesList.length})` },
            { id: 'disabled', label: `Disabled (${disabledList.length})` },
            { id: 'repositories', label: `Repositories (${repositories.length})` },
            { id: 'history', label: `History (${history.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* REPOSITORIES TAB */}
      {tab === 'repositories' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddRepo} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">Register Project-Scoped Package Repository</h2>
            </div>
            <p className="text-xs text-slate-500">
              Adding a repository only binds this project. It never installs or enables packages and never modifies other projects or Studio.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                aria-label="Repository name"
                placeholder="Repository name"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
              <input
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                aria-label="Repository registry URL"
                placeholder="http://localhost:3000/api/studio/npm"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900"
              />
              <input
                type="text"
                value={repoScopes}
                onChange={(e) => setRepoScopes(e.target.value)}
                aria-label="Repository scopes"
                placeholder="@valdevra"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Add Repository to Project
            </button>
          </form>

          <div className="space-y-2.5">
            {repositories.map((repo) => (
              <div
                key={repo.id}
                className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{repo.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                      {repo.scopes.join(', ')}
                    </span>
                    {repo.credentialConfigured ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        Secured Credential
                      </span>
                    ) : null}
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 break-all">{repo.registryUrl}</p>
                  <p className="text-[11px] text-slate-500">
                    Discovered: {repo.discoveredCount} · Last synced:{' '}
                    {repo.lastSyncedAt ? new Date(repo.lastSyncedAt).toLocaleString() : 'Never'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSyncRepo(repo.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Sync Metadata
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveRepo(repo.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/60 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
            {repositories.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No repositories registered for this project yet. Add one above or from Catalog → Packages.
              </div>
            ) : null}
          </div>

          {npmrcText ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                Generated Project <code>.npmrc</code> (Secret-Safe)
              </div>
              <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-800">
                {npmrcText}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* PACKAGE LIST TABS */}
      {tab !== 'repositories' && tab !== 'history' ? (
        <div className="space-y-2.5">
          {visibleList.map((pkg) => (
            <div
              key={pkg.key}
              className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Package className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span className="font-mono text-sm font-semibold text-slate-900">{pkg.name}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    v{pkg.version}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      pkg.state === 'ENABLED'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : pkg.state === 'INSTALLED_DISABLED' || pkg.state === 'DISABLED'
                          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {getPackageLifecycleLabel(pkg.state)}
                  </span>
                  {pkg.updateAvailable && pkg.latestAvailableVersion ? (
                    <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                      Update: v{pkg.latestAvailableVersion}
                    </span>
                  ) : null}
                </div>
                <p className="font-mono text-[10px] text-slate-500 truncate">
                  {pkg.integrity.slice(0, 36)}… · Lifecycle scripts executed: {pkg.lifecycleScriptsExecuted ? 'yes' : 'no (blocked)'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {!pkg.installedAt ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePackageAction('download', pkg)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Download
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePackageAction('install', pkg)}
                      className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Install (Disabled)
                    </button>
                  </>
                ) : (
                  <>
                    {pkg.updateAvailable && pkg.latestAvailableVersion ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePackageAction('install', pkg, pkg.latestAvailableVersion)}
                        className="rounded-md bg-sky-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                      >
                        Update to v{pkg.latestAvailableVersion}
                      </button>
                    ) : null}
                    {pkg.enabled ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePackageAction('disable', pkg)}
                        className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200 cursor-pointer"
                      >
                        Disable
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePackageAction('enable', pkg)}
                        className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        Enable
                      </button>
                    )}
                    {pkg.rollbackSnapshots.length > 0 ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePackageAction('rollback', pkg)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Rollback
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePackageAction('uninstall', pkg)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Uninstall
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {visibleList.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              No packages in the <strong>{tab}</strong> view for this project yet.
            </div>
          ) : null}
        </div>
      ) : null}

      {/* HISTORY TAB */}
      {tab === 'history' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 text-xs font-bold text-slate-900">
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Project Package History ({history.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {history.map((ev) => (
              <div key={ev.id} className="px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">{ev.action}</span>{' '}
                  <span className="font-mono text-[11px] text-slate-500">{ev.packageName}</span>
                  <p className="text-[11px] text-slate-600">{ev.detail}</p>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {ev.outcome} · {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
            {history.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No package operations recorded for this project yet.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
        </>
      ) : null}
    </div>
  );
}
