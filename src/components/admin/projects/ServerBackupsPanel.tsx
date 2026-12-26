import React, { useCallback, useEffect, useState } from 'react';
import { Database, Download, RotateCcw, ShieldCheck, Trash2 } from '@/src/valdevra/iconsReact';
import {
  getStudioAuthState,
  refreshStudioAuthSession,
  subscribeStudioAuth,
  type StudioAuthSessionState,
} from '@/src/core/studioAuthClient';
import {
  createServerProjectBackup,
  deleteServerProjectBackup,
  downloadServerProjectBackup,
  listServerProjectBackups,
  restoreServerProjectBackup,
  updateServerBackupPolicy,
  type ServerBackupScope,
  type ServerProjectBackupRecord,
} from '@/src/core/studioBackupClient';
import { StudioAuthPanel } from '../StudioAuthPanel';

interface ServerBackupsPanelProps {
  projectId: string;
}

export function ServerBackupsPanel({ projectId }: ServerBackupsPanelProps) {
  const [auth, setAuth] = useState<StudioAuthSessionState>(getStudioAuthState());
  const [backups, setBackups] = useState<ServerProjectBackupRecord[]>([]);
  const [retentionInput, setRetentionInput] = useState('10');
  const [storageMode, setStorageMode] = useState<'disk-json' | 'memory'>('disk-json');
  const [label, setLabel] = useState('');
  const [scope, setScope] = useState<ServerBackupScope>('full');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeStudioAuth(setAuth);
    void refreshStudioAuthSession();
    return unsub;
  }, []);

  const reload = useCallback(async () => {
    setError(null);
    const res = await listServerProjectBackups(projectId);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBackups(res.backups);
    setRetentionInput(String(res.policy.retentionCount));
    setStorageMode(res.storageMode);
  }, [projectId]);

  useEffect(() => {
    if (!auth.authenticated) return;
    let cancelled = false;
    void listServerProjectBackups(projectId).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setBackups(res.backups);
      setRetentionInput(String(res.policy.retentionCount));
      setStorageMode(res.storageMode);
    });
    return () => {
      cancelled = true;
    };
  }, [auth.authenticated, projectId]);

  const visibleBackups = auth.authenticated ? backups : [];

  const handleCreate = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await createServerProjectBackup(projectId, {
      label: label.trim() || undefined,
      scope,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setLabel('');
    setNotice(
      `Created verified snapshot "${res.backup.label}" (SHA-256 ${res.backup.sha256.slice(0, 12)}…)${
        res.prunedCount > 0 ? `. Pruned ${res.prunedCount} oldest snapshot(s).` : '.'
      }`
    );
    await reload();
  };

  const handleSavePolicy = async () => {
    setError(null);
    setNotice(null);
    const parsed = Number(retentionInput);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
      setError('Retention count must be a whole number between 1 and 100.');
      return;
    }
    setBusy(true);
    const res = await updateServerBackupPolicy(projectId, parsed);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(
      `Retention policy saved: keep last ${res.policy.retentionCount} snapshot(s)${
        res.prunedCount > 0 ? `. Pruned ${res.prunedCount} oldest snapshot(s).` : '.'
      }`
    );
    await reload();
  };

  const handleDownload = async (backup: ServerProjectBackupRecord) => {
    setError(null);
    setNotice(null);
    const res = await downloadServerProjectBackup(projectId, backup.id);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(`Downloaded ${res.filename} (integrity verified).`);
  };

  const handleRestore = async (backup: ServerProjectBackupRecord) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await restoreServerProjectBackup(projectId, backup.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setConfirmRestoreId(null);
    setNotice(
      `Restored "${backup.label}" (${res.restoredCounts.entries} entries, ${res.restoredCounts.members} members, ${res.restoredCounts.dnsRecords} DNS records).`
    );
    await reload();
  };

  const handleDelete = async (backup: ServerProjectBackupRecord) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    const res = await deleteServerProjectBackup(projectId, backup.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setConfirmDeleteId(null);
    setNotice(`Deleted snapshot "${backup.label}".`);
    await reload();
  };

  return (
    <div
      className="mt-6 space-y-4 border-t pt-5"
      style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="inline-flex items-start gap-1.5 text-sm font-bold">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>Server-Persisted Snapshots & Retention Policy</span>
          </h3>
          <p className="mt-0.5 text-xs opacity-70">
            Stored on the Studio server with SHA-256 integrity checks. API key hashes and user passwords are never included.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:border dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
            <ShieldCheck className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
            {storageMode}
          </span>
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:border dark:border-amber-500/35 dark:bg-amber-950/60 dark:text-amber-300">
            Offsite: Not Configured
          </span>
        </div>
      </div>

      {!auth.authenticated ? (
        <StudioAuthPanel
          compact
          title="Sign in to manage server-persisted backups"
          onAuthenticated={() => void reload()}
        />
      ) : (
        <div className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          ) : null}
          {notice ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              {notice}
            </div>
          ) : null}

          <div
            className="flex flex-wrap items-end justify-between gap-3 rounded-xl border p-3.5 text-xs"
            style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}
          >
            <div className="flex flex-wrap items-end gap-2 flex-1 min-w-[240px]">
              <label className="text-xs space-y-1">
                <span className="font-semibold">Scope</span>
                <select
                  aria-label="Server backup scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as ServerBackupScope)}
                  className="block rounded-lg border bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-slate-100"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  <option value="full">Full (content + config)</option>
                  <option value="content">Content only</option>
                  <option value="config">Config only</option>
                </select>
              </label>
              <label className="flex-1 min-w-[160px] text-xs space-y-1">
                <span className="font-semibold">Snapshot Label</span>
                <input
                  type="text"
                  aria-label="Server backup label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Pre-release snapshot"
                  className="w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreate()}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 cursor-pointer"
              >
                Create Server Backup
              </button>
            </div>

            <div className="flex items-end gap-2">
              <label className="text-xs space-y-1">
                <span className="font-semibold">Keep last</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  aria-label="Backup retention count"
                  value={retentionInput}
                  onChange={(e) => setRetentionInput(e.target.value)}
                  className="block w-20 rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs dark:bg-slate-900 dark:text-slate-100"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSavePolicy()}
                className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                Save Policy
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visibleBackups.length === 0 ? (
              <p className="py-3 text-xs opacity-65">No server-persisted snapshots created yet.</p>
            ) : (
              visibleBackups.map((bk) => (
                <div key={bk.id} className="flex flex-col gap-2 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{bk.label}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-700">
                        {bk.scope}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] opacity-65">
                      {bk.entryCount} entries · {bk.memberCount} members · {bk.dnsRecordCount} DNS ·{' '}
                      {Math.max(1, Math.round(bk.sizeBytes / 1024))} KB · sha256:{bk.sha256.slice(0, 12)}…
                    </p>
                    <p className="text-[10px] opacity-55">
                      {new Date(bk.createdAt).toLocaleString()} · by {bk.createdBy}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Download server backup ${bk.label}`}
                      onClick={() => void handleDownload(bk)}
                      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                      style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </button>
                    {confirmRestoreId === bk.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreId(null)}
                          className="rounded border px-2 py-1 text-[11px] cursor-pointer"
                          style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Confirm restore server backup ${bk.label}`}
                          onClick={() => void handleRestore(bk)}
                          className="rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Confirm Restore
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Restore server backup ${bk.label}`}
                        onClick={() => {
                          setConfirmRestoreId(bk.id);
                          setConfirmDeleteId(null);
                        }}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                        style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    )}
                    {confirmDeleteId === bk.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded border px-2 py-1 text-[11px] cursor-pointer"
                          style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Confirm delete server backup ${bk.label}`}
                          onClick={() => void handleDelete(bk)}
                          className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete server backup ${bk.label}`}
                        onClick={() => {
                          setConfirmDeleteId(bk.id);
                          setConfirmRestoreId(null);
                        }}
                        className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
