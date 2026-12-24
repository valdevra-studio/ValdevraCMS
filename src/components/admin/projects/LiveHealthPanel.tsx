import React, { useCallback, useEffect, useState } from 'react';
import { Activity, ShieldCheck } from '@/src/valdevra/iconsReact';
import {
  getStudioAuthState,
  refreshStudioAuthSession,
  subscribeStudioAuth,
  type StudioAuthSessionState,
} from '@/src/core/studioAuthClient';
import {
  fetchDnsAdapterStatuses,
  fetchProjectLiveHealth,
  type DnsAdapterStatusItem,
  type ProjectLiveHealthResponse,
} from '@/src/core/studioOpsClient';
import { StudioAuthPanel } from '../StudioAuthPanel';

interface LiveHealthPanelProps {
  projectId: string;
}

export function LiveHealthPanel({ projectId }: LiveHealthPanelProps) {
  const [auth, setAuth] = useState<StudioAuthSessionState>(getStudioAuthState());
  const [health, setHealth] = useState<ProjectLiveHealthResponse | null>(null);
  const [adapters, setAdapters] = useState<DnsAdapterStatusItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeStudioAuth(setAuth);
    void refreshStudioAuthSession();
    return unsub;
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [hRes, aRes] = await Promise.all([
      fetchProjectLiveHealth(projectId),
      fetchDnsAdapterStatuses(),
    ]);
    setLoading(false);
    if (!hRes.ok) {
      setError(hRes.error);
      return;
    }
    setHealth(hRes.health);
    if (aRes.ok) {
      setAdapters(aRes.adapters);
    }
  }, [projectId]);

  useEffect(() => {
    if (!auth.authenticated) return;
    let cancelled = false;
    void Promise.all([fetchProjectLiveHealth(projectId), fetchDnsAdapterStatuses()]).then(
      ([hRes, aRes]) => {
        if (cancelled) return;
        if (!hRes.ok) {
          setError(hRes.error);
          return;
        }
        setHealth(hRes.health);
        if (aRes.ok) {
          setAdapters(aRes.adapters);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [auth.authenticated, projectId]);

  return (
    <div
      className="space-y-4 border-t pt-5"
      style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="inline-flex items-start gap-1.5 text-sm font-bold">
            <Activity className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <span>Live Server Health & Adapter Readiness</span>
          </h3>
          <p className="mt-0.5 text-xs opacity-70">
            Reads live counts from the Studio server and checks whether DNS API credentials are configured in the server environment.
          </p>
        </div>
        {auth.authenticated ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void refresh()}
            className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
          >
            {loading ? 'Refreshing…' : 'Refresh Health'}
          </button>
        ) : null}
      </div>

      {!auth.authenticated ? (
        <StudioAuthPanel
          compact
          title="Sign in to view live server health and adapter status"
          onAuthenticated={() => void refresh()}
        />
      ) : error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </div>
      ) : health ? (
        <div className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <span className="opacity-60">Server Backups</span>
              <p className="mt-1 font-bold">
                {health.localRuntime.backupCount} / {health.localRuntime.backupRetentionCount} retained
              </p>
              <p className="text-[10px] opacity-55">
                {health.localRuntime.lastBackupAt
                  ? `Latest: ${new Date(health.localRuntime.lastBackupAt).toLocaleString()}`
                  : 'No snapshots yet'}
              </p>
            </div>
            <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <span className="opacity-60">TLS Certificate Probes</span>
              <p className="mt-1 font-bold">
                {health.localRuntime.tlsActiveDomains} active / {health.localRuntime.tlsProbedDomains} probed
              </p>
              <p className="text-[10px] opacity-55">Mode: {health.externalProbes.sslMonitoring}</p>
            </div>
            <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <span className="opacity-60">Active API Keys</span>
              <p className="mt-1 font-bold">{health.localRuntime.activeApiKeys}</p>
              <p className="text-[10px] opacity-55">SHA-256 hashed on server</p>
            </div>
            <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <span className="opacity-60">External Status</span>
              <p className="mt-1 font-semibold text-amber-800 dark:text-amber-300">
                Offsite: {health.externalProbes.offsiteBackups}
              </p>
              <p className="text-[10px] opacity-55">Hosting: {health.externalProbes.hosting}</p>
            </div>
          </div>

          {adapters.length > 0 ? (
            <div className="rounded-xl border p-3.5 space-y-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <p className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Server DNS Adapters (Env Vars Only)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {adapters.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2"
                    style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold uppercase text-[11px]">{a.id}</p>
                      <p className="text-[10px] opacity-65">{a.note}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        a.configured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {a.mode}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <p className="text-[10px] opacity-55">
            Snapshot checked: {new Date(health.checkedAt).toLocaleString()} · Store: {health.persistenceMode}
          </p>
        </div>
      ) : (
        <p className="text-xs opacity-65">Loading server health…</p>
      )}
    </div>
  );
}
