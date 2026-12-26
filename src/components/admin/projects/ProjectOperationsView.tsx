import React, { useState } from 'react';
import {
  Activity,
  Archive,
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  Server,
  Settings,
  Trash2,
  Users,
} from '@/src/valdevra/iconsReact';
import {
  DNS_ADAPTER_REGISTRY,
  HOSTING_ADAPTER_REGISTRY,
  PROJECT_ROLE_PERMISSIONS,
  type DnsProviderId,
  type DnsRecordType,
  type HostingProviderId,
  type ProjectEnvironmentName,
  type ProjectIsolationStrategy,
  type ProjectRoleId,
} from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, type ProjectOpsSectionId } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { MemberCredentialsPanel } from './MemberCredentialsPanel';
import { ServerBackupsPanel } from './ServerBackupsPanel';
import { LiveHealthPanel } from './LiveHealthPanel';
import { ProjectEnvConfigPanel } from './ProjectEnvConfigPanel';
import {
  probeProjectDomainTls,
  syncProjectCloudflareDns,
  syncProjectDigitalOceanDns,
} from '@/src/core/studioOpsClient';

interface ProjectOperationsViewProps {
  projectId: string;
  section: ProjectOpsSectionId;
}

const SECTION_TABS: { id: ProjectOpsSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'domains', label: 'Domains', icon: Globe },
  { id: 'dns', label: 'DNS', icon: Globe },
  { id: 'deployments', label: 'Deployments', icon: Server },
  { id: 'environments', label: 'Environments', icon: Activity },
  { id: 'apis', label: 'API Keys', icon: KeyRound },
  { id: 'backups', label: 'Backups', icon: Database },
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<ProjectOpsSectionId, string> = {
  domains: 'Domains',
  dns: 'DNS Records',
  deployments: 'Deployments',
  environments: 'Environments',
  apis: 'API Keys',
  backups: 'Backups',
  monitoring: 'Monitoring',
  users: 'Users & Roles',
  settings: 'Settings',
};

export function ProjectOperationsView({ projectId, section }: ProjectOperationsViewProps) {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  const [newDomainHost, setNewDomainHost] = useState('');
  const [newDomainStrategy, setNewDomainStrategy] = useState<'custom' | 'subdomain' | 'path'>('custom');
  const [dnsType, setDnsType] = useState<DnsRecordType>('A');
  const [dnsName, setDnsName] = useState('@');
  const [dnsValue, setDnsValue] = useState('');
  const [deployEnv, setDeployEnv] = useState<ProjectEnvironmentName>('production');
  const [apiKeyName, setApiKeyName] = useState('');
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [backupLabel, setBackupLabel] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<ProjectRoleId>('editor');
  const [envTarget, setEnvTarget] = useState<ProjectEnvironmentName>('development');
  const [envVarKey, setEnvVarKey] = useState('');
  const [envVarValue, setEnvVarValue] = useState('');
  const [restoreConfirmId, setRestoreConfirmId] = useState<string | null>(null);
  const project = (snapshot?.projects ?? []).find((p) => p.id === projectId);
  const [editName, setEditName] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState('');
  const [deleteRetentionPolicy, setDeleteRetentionPolicy] = useState<'archive-backup' | 'purge'>('archive-backup');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  if (!kernel || !snapshot) return null;

  const effectiveName = editName ?? project?.name ?? '';
  const effectiveDesc = editDesc ?? project?.description ?? '';

  if (!project) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm dark:border-slate-800 dark:bg-slate-900">
        Project not found.
      </div>
    );
  }

  const dnsRecords = snapshot.projectDnsRecords?.[project.id] ?? [];
  const deployments = snapshot.projectDeployments?.[project.id] ?? [];
  const apiKeys = snapshot.projectApiKeys?.[project.id] ?? [];
  const backups = snapshot.projectBackups?.[project.id] ?? [];
  const members = (snapshot.projectMembers ?? []).filter((m) => m.projectId === project.id);
  const auditEvents = (snapshot.projectAuditLog ?? []).filter(
    (e) => e.projectId === project.id || e.targetProjectId === project.id
  );
  const canManageRoot = kernel.can('settings:write') || kernel.can('auth:manage');

  const notifyLocal = (kind: 'ok' | 'err' | 'warn', text: string) => {
    setFeedback({ kind, text });
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-widest opacity-60">
          {project.name} · Operations
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">{SECTION_TITLES[section] ?? section}</h1>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === section;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFeedback(null);
                router.push(cmsRoutes.projectSection(project.id, tab.id));
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                  : 'hover:opacity-90'
              }`}
              style={
                !active
                  ? {
                      borderColor: 'var(--dash-border, #e2e8f0)',
                      backgroundColor: 'var(--dash-surface-bg, #ffffff)',
                    }
                  : undefined
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {feedback ? (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100'
              : feedback.kind === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100'
                : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-100'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <section
        className="rounded-2xl border p-5 space-y-5"
        style={{
          borderColor: 'var(--dash-border, #e2e8f0)',
          backgroundColor: 'var(--dash-surface-bg, #ffffff)',
        }}
      >
        {section === 'domains' ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">Domain Mappings</h2>
            <div className="space-y-2">
              {project.domains.map((dom) => (
                <div
                  key={dom.id}
                  className="flex flex-col gap-2 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold">{dom.hostname}{dom.pathPrefix ?? ''}</span>
                      {dom.isRootMapping ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <Lock className="h-2.5 w-2.5" />
                          Root Mapping
                        </span>
                      ) : (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {dom.strategy}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          dom.verified
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {dom.verified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] opacity-60">
                      TXT host: _valdevra-verify.{dom.hostname} · Value: {dom.verificationToken} · SSL: {dom.sslStatus}
                    </p>
                    {dom.verificationError ? (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">{dom.verificationError}</p>
                    ) : null}
                    {dom.lastCheckedAt ? (
                      <p className="text-[10px] opacity-55">
                        Last checked: {new Date(dom.lastCheckedAt).toLocaleString()}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {!dom.verified ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await kernel.verifyProjectDomain(project.id, dom.id);
                          notifyLocal(res.verified ? 'ok' : 'warn', res.message);
                        }}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Check DNS TXT
                      </button>
                    ) : null}
                    {dom.strategy !== 'path' && !dom.isRootMapping ? (
                      <button
                        type="button"
                        aria-label={`Check TLS certificate for ${dom.hostname}`}
                        onClick={async () => {
                          const res = await probeProjectDomainTls(project.id, dom.id);
                          if (!res.ok) {
                            notifyLocal('warn', res.error);
                            return;
                          }
                          const r = res.result;
                          if (r.sslStatus === 'active') {
                            notifyLocal(
                              'ok',
                              `TLS active for ${r.hostname}${r.daysRemaining !== undefined ? ` (${r.daysRemaining} days left)` : ''}${r.issuer ? ` · ${r.issuer}` : ''}.`
                            );
                          } else {
                            notifyLocal('warn', r.error || `TLS status for ${r.hostname}: ${r.sslStatus}.`);
                          }
                        }}
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                        style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                      >
                        Check TLS
                      </button>
                    ) : null}
                    {!dom.isRootMapping ? (
                      <button
                        type="button"
                        aria-label={`Remove domain ${dom.hostname}`}
                        onClick={async () => {
                          const res = await kernel.removeProjectDomain(project.id, dom.id);
                          notifyLocal(res.ok ? 'ok' : 'err', res.ok ? 'Domain removed.' : res.error ?? 'Blocked.');
                        }}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-2 border-t pt-4" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <label className="text-xs space-y-1">
                <span className="font-semibold">Strategy</span>
                <select
                  value={newDomainStrategy}
                  onChange={(e) => setNewDomainStrategy(e.target.value as 'custom' | 'subdomain' | 'path')}
                  className="block rounded-lg border px-2.5 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  <option value="custom">Custom Domain</option>
                  <option value="subdomain">Subdomain</option>
                  <option value="path">Path Prefix</option>
                </select>
              </label>
              <label className="flex-1 min-w-[200px] text-xs space-y-1">
                <span className="font-semibold">Hostname</span>
                <input
                  type="text"
                  value={newDomainHost}
                  onChange={(e) => setNewDomainHost(e.target.value)}
                  placeholder="app.example.com"
                  className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  const res = await kernel.addProjectDomain(project.id, {
                    hostname: newDomainHost,
                    strategy: newDomainStrategy,
                  });
                  if (res.ok) {
                    setNewDomainHost('');
                    notifyLocal('ok', 'Domain mapping added.');
                  } else {
                    notifyLocal('err', res.error ?? 'Could not add domain.');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Domain
              </button>
            </div>
          </div>
        ) : null}

        {section === 'dns' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">DNS Management</h2>
              <select
                aria-label="DNS provider"
                value={project.dnsProvider}
                onChange={async (e) => {
                  const nextProvider = e.target.value as DnsProviderId;
                  const res = await kernel.updateProject(project.id, { dnsProvider: nextProvider });
                  notifyLocal(res.ok ? 'ok' : 'err', res.ok ? `DNS provider set to ${nextProvider}.` : res.error ?? 'Update failed.');
                }}
                className="rounded-lg border px-2.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                {DNS_ADAPTER_REGISTRY.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}{d.id === 'manual' ? '' : ' (External — Unconfigured)'}
                  </option>
                ))}
              </select>
            </div>
            {project.dnsProvider !== 'manual' ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
                External DNS API adapter <strong>{project.dnsProvider}</strong> is not configured with credentials in this environment. Records added here are tracked manually and marked <strong>unverified</strong>.
              </p>
            ) : (
              <p className="text-xs opacity-70">
                Manual DNS workflow: configure records with your domain registrar, then run <strong>Check DNS TXT</strong> on the Domains tab to perform a live lookup.
              </p>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <select
                aria-label="DNS record type"
                value={dnsType}
                onChange={(e) => setDnsType(e.target.value as DnsRecordType)}
                className="rounded-lg border px-2.5 py-2 text-xs font-mono"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                {(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV'] as const).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input
                type="text"
                aria-label="DNS record name"
                value={dnsName}
                onChange={(e) => setDnsName(e.target.value)}
                placeholder="@ or www"
                className="w-32 rounded-lg border px-3 py-2 font-mono text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
              <input
                type="text"
                aria-label="DNS record value"
                value={dnsValue}
                onChange={(e) => setDnsValue(e.target.value)}
                placeholder="Value / Target"
                className="flex-1 min-w-[180px] rounded-lg border px-3 py-2 font-mono text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
              <button
                type="button"
                disabled={!dnsValue.trim()}
                onClick={async () => {
                  const primaryDomId = project.domains[0]?.id ?? 'default';
                  await kernel.addProjectDnsRecord(project.id, {
                    domainId: primaryDomId,
                    type: dnsType,
                    name: dnsName,
                    value: dnsValue,
                  });
                  setDnsValue('');
                  notifyLocal('warn', 'Manual DNS record saved as unverified. Apply it at your DNS registrar.');
                }}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white disabled:opacity-45 cursor-pointer"
              >
                Add Record
              </button>
              {project.dnsProvider === 'cloudflare' ? (
                <button
                  type="button"
                  disabled={!dnsValue.trim()}
                  onClick={async () => {
                    const primaryDomId = project.domains[0]?.id ?? 'default';
                    const res = await syncProjectCloudflareDns(project.id, {
                      domainId: primaryDomId,
                      type: dnsType,
                      name: dnsName,
                      value: dnsValue,
                    });
                    if (!res.ok) {
                      notifyLocal('warn', res.error);
                      return;
                    }
                    setDnsValue('');
                    notifyLocal(
                      'ok',
                      `Synced ${dnsType} record "${dnsName}" to Cloudflare (ID: ${res.providerRecordId}).`
                    );
                  }}
                  className="rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-45 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-950 cursor-pointer"
                >
                  Sync to Cloudflare
                </button>
              ) : null}
              {project.dnsProvider === 'digitalocean' ? (
                <button
                  type="button"
                  disabled={!dnsValue.trim()}
                  onClick={async () => {
                    const primaryDom = project.domains[0];
                    const res = await syncProjectDigitalOceanDns(project.id, {
                      domainId: primaryDom?.id ?? 'default',
                      domain: primaryDom?.hostname,
                      type: dnsType,
                      name: dnsName,
                      value: dnsValue,
                    });
                    if (!res.ok) {
                      notifyLocal('warn', res.error);
                      return;
                    }
                    setDnsValue('');
                    notifyLocal(
                      'ok',
                      `Synced ${dnsType} record "${dnsName}" to DigitalOcean (ID: ${res.providerRecordId}).`
                    );
                  }}
                  className="rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-45 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-sky-950 cursor-pointer"
                >
                  Sync to DigitalOcean
                </button>
              ) : null}
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {dnsRecords.length === 0 ? (
                <p className="py-4 text-xs opacity-65">No custom DNS records configured yet.</p>
              ) : (
                dnsRecords.map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <span className="font-bold">{rec.type}</span>
                      <span>{rec.name}</span>
                      <span className="opacity-40">→</span>
                      <span className="opacity-80">{rec.value}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase ${
                          rec.status === 'propagated'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove DNS record ${rec.type} ${rec.name}`}
                      onClick={() => void kernel.removeProjectDnsRecord(project.id, rec.id)}
                      className="text-rose-600 p-1 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {section === 'deployments' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Deployments</h2>
                <p className="text-xs opacity-65">Deploy isolated releases for this project.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Hosting provider"
                  value={project.hostingProvider}
                  onChange={async (e) => {
                    const nextHosting = e.target.value as HostingProviderId;
                    const res = await kernel.updateProject(project.id, { hostingProvider: nextHosting });
                    notifyLocal(res.ok ? 'ok' : 'err', res.ok ? `Hosting provider set to ${nextHosting}.` : res.error ?? 'Update failed.');
                  }}
                  className="rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  {HOSTING_ADAPTER_REGISTRY.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}{h.id === 'valdevra-cloud' ? ' (Local Runtime)' : ' (External — Unconfigured)'}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Deployment environment"
                  value={deployEnv}
                  onChange={(e) => setDeployEnv(e.target.value as ProjectEnvironmentName)}
                  className="rounded-lg border px-2.5 py-1.5 text-xs capitalize"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  <option value="development">development</option>
                  <option value="staging">staging</option>
                  <option value="production">production</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const dep = await kernel.triggerProjectDeployment(project.id, deployEnv);
                    if (!dep) return;
                    if (dep.status === 'succeeded') {
                      notifyLocal('ok', `Validated release v${dep.version} for local ${deployEnv} runtime.`);
                    } else if (dep.status === 'pending-external') {
                      notifyLocal('warn', `Release v${dep.version} recorded as pending-external. Provider "${dep.provider}" is not configured.`);
                    } else {
                      notifyLocal('err', `Release v${dep.version} failed validation checks.`);
                    }
                  }}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  {project.hostingProvider === 'valdevra-cloud' ? 'Validate & Record Release' : 'Run Preflight'}
                </button>
              </div>
            </div>
            {project.hostingProvider !== 'valdevra-cloud' ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100">
                External hosting target <strong>{project.hostingProvider}</strong> is not configured with deployment credentials or runners. Preflight validates local theme/plugin readiness only and records status <strong>pending-external</strong>.
              </p>
            ) : null}
            <div className="space-y-3">
              {deployments.map((dep) => (
                <div
                  key={dep.id}
                  className="rounded-xl border p-3.5 space-y-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold">
                      v{dep.version} · <span className="capitalize">{dep.environment}</span>
                      <span className="ml-2 font-mono text-[10px] font-normal opacity-60">{dep.provider}</span>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        dep.status === 'succeeded'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : dep.status === 'failed'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                      }`}
                    >
                      {dep.status} · {dep.durationMs}ms
                    </span>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {dep.steps.map((s) => (
                      <div key={s.label} className="flex items-start gap-1.5 opacity-80">
                        <CheckCircle2
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            s.status === 'ok'
                              ? 'text-emerald-600'
                              : s.status === 'error'
                                ? 'text-rose-600'
                                : 'text-amber-600'
                          }`}
                        />
                        <div>
                          <span>{s.label}</span>
                          {s.detail ? <p className="text-[10px] opacity-70">{s.detail}</p> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {section === 'environments' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Isolated Environments</h2>
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.projectDatabases(project.id))}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                Open Multi-Database
              </button>
            </div>
            <p className="text-xs opacity-70">
              Secret values are never sent to or stored in client state. Only secret key names are displayed here; the editor below accepts non-secret public configuration variables only. Manage server-scoped integration IDs and secret readiness in{' '}
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.projectSection(project.id, 'settings'))}
                className="font-semibold underline cursor-pointer"
              >
                Project Settings
              </button>
              .
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              {project.environments.map((env) => (
                <div
                  key={env.name}
                  className="rounded-xl border p-4 space-y-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold capitalize">{env.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        env.status === 'healthy'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : env.status === 'degraded'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : env.status === 'deploying'
                              ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {env.status}
                    </span>
                  </div>
                  <p className="font-mono text-[10px] opacity-70">{env.domain}</p>
                  <p className="text-[11px] opacity-75">DB Target: <span className="font-mono">{env.databaseTarget}</span></p>
                  <p className="text-[11px] opacity-75 truncate" title={`Storage: ${env.storageBucket}`}>Storage: <span className="font-mono">{env.storageBucket}</span></p>
                  <div className="pt-1 space-y-1">
                    <p className="font-semibold text-[10px] uppercase opacity-60">Public Variables</p>
                    {Object.entries(env.publicVars).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="truncate"><span className="font-bold">{k}</span>={v}</span>
                        {k !== 'APP_ENV' && k !== 'PROJECT_SLUG' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await kernel.updateProjectEnvVar(project.id, env.name, k, null);
                              notifyLocal('ok', `Removed ${k} from ${env.name}.`);
                            }}
                            className="text-rose-600 cursor-pointer"
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  <div className="pt-1">
                    <p className="font-semibold text-[10px] uppercase opacity-60">Secret Keys (Server Only)</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {env.secretKeys.map((k) => (
                        <span
                          key={k}
                          className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                        >
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2 border-t pt-4" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <select
                aria-label="Target environment"
                value={envTarget}
                onChange={(e) => setEnvTarget(e.target.value as ProjectEnvironmentName)}
                className="rounded-lg border px-2.5 py-2 text-xs capitalize"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                <option value="development">development</option>
                <option value="staging">staging</option>
                <option value="production">production</option>
              </select>
              <input
                type="text"
                aria-label="Public environment variable key"
                value={envVarKey}
                onChange={(e) => setEnvVarKey(e.target.value)}
                placeholder="PUBLIC_SITE_MODE"
                className="w-48 rounded-lg border px-3 py-2 font-mono text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
              <input
                type="text"
                aria-label="Public environment variable value"
                value={envVarValue}
                onChange={(e) => setEnvVarValue(e.target.value)}
                placeholder="Value"
                className="flex-1 min-w-[160px] rounded-lg border px-3 py-2 font-mono text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
              <button
                type="button"
                disabled={!envVarKey.trim()}
                onClick={async () => {
                  const res = await kernel.updateProjectEnvVar(project.id, envTarget, envVarKey, envVarValue);
                  if (res.ok) {
                    setEnvVarKey('');
                    setEnvVarValue('');
                    notifyLocal('ok', `Saved public variable on ${envTarget}.`);
                  } else {
                    notifyLocal('err', res.error ?? 'Could not save variable.');
                  }
                }}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white disabled:opacity-45 cursor-pointer"
              >
                Save Public Var
              </button>
            </div>
          </div>
        ) : null}

        {section === 'apis' ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">Project API Keys</h2>
            <p className="text-xs opacity-70">Keys are scoped strictly to this project. Full tokens are revealed only once upon creation.</p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                aria-label="API key name"
                value={apiKeyName}
                onChange={(e) => setApiKeyName(e.target.value)}
                placeholder="e.g. Frontend Read Token"
                className="flex-1 min-w-[200px] rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
              <button
                type="button"
                disabled={!apiKeyName.trim()}
                onClick={async () => {
                  const res = await kernel.createProjectApiKey(project.id, apiKeyName.trim());
                  setApiKeyName('');
                  setRevealedToken(res.plainToken);
                }}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white disabled:opacity-45 cursor-pointer"
              >
                Create Key
              </button>
            </div>
            {revealedToken ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100">
                <p className="font-bold">Copy this key now — it will not be shown again:</p>
                <code className="mt-1 block break-all font-mono">{revealedToken}</code>
              </div>
            ) : null}
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {apiKeys.length === 0 ? (
                <p className="py-4 text-xs opacity-65">No API keys created for this project.</p>
              ) : (
                apiKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-semibold">{k.name}</p>
                      <p className="font-mono text-[10px] opacity-65">{k.prefix}</p>
                    </div>
                    {k.revokedAt ? (
                      <span className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">Revoked</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void kernel.revokeProjectApiKey(project.id, k.id)}
                        className="rounded border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {section === 'backups' ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">Isolated Project Backups</h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                aria-label="Backup label"
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                placeholder="Backup label (optional)"
                className="flex-1 min-w-[200px] rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
              <button
                type="button"
                onClick={async () => {
                  const bk = await kernel.createProjectBackup(project.id, backupLabel);
                  setBackupLabel('');
                  if (bk) notifyLocal('ok', `Created backup "${bk.label}".`);
                }}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white cursor-pointer"
              >
                Create Backup
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {backups.length === 0 ? (
                <p className="py-4 text-xs opacity-65">No backups created yet.</p>
              ) : (
                backups.map((b) => (
                  <div key={b.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-semibold">{b.label}</p>
                      <p className="font-mono text-[10px] opacity-60">
                        {b.entryCount} entries · {b.mediaCount} media · {Math.max(1, Math.round(b.sizeBytes / 1024))} KB
                      </p>
                    </div>
                    {restoreConfirmId === b.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRestoreConfirmId(null)}
                          className="rounded border px-2 py-1 text-[11px] cursor-pointer"
                          style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await kernel.restoreProjectBackup(project.id, b.id);
                            setRestoreConfirmId(null);
                            notifyLocal(ok ? 'ok' : 'err', ok ? `Restored "${b.label}".` : 'Restore failed.');
                          }}
                          className="rounded bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Confirm Restore
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRestoreConfirmId(b.id)}
                        className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
            <ServerBackupsPanel projectId={project.id} />
          </div>
        ) : null}

        {section === 'monitoring' ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">Monitoring & Project Audit Log</h2>
            <div className="grid gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
                <span className="opacity-60">Local Health</span>
                <p
                  className={`mt-1 font-bold uppercase ${
                    project.health === 'healthy'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : project.health === 'warning'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {project.health}
                </p>
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
                <span className="opacity-60">Domains Verified</span>
                <p className="mt-1 font-bold">
                  {project.domains.filter((d) => d.verified).length} / {project.domains.length}
                </p>
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
                <span className="opacity-60">External Probes</span>
                <p className="mt-1 font-semibold text-amber-800 dark:text-amber-300">Not Configured</p>
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
                <span className="opacity-60">Audit Events</span>
                <p className="mt-1 font-bold">{auditEvents.length}</p>
              </div>
            </div>
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
              Monitoring displays real local project metrics and audit events only. External uptime checks, live TLS certificate expiration monitors, and remote hosting telemetry require external provider integration.
            </p>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {auditEvents.map((ev) => (
                <li key={ev.id} className="py-2.5 text-xs">
                  <p className="font-medium">{ev.summary}</p>
                  <p className="font-mono text-[10px] opacity-55">{ev.action} · {new Date(ev.timestamp).toLocaleString()}</p>
                </li>
              ))}
            </ul>
            <LiveHealthPanel projectId={project.id} />
          </div>
        ) : null}

        {section === 'users' ? (
          <div className="space-y-4">
            <h2 className="text-base font-bold">Project Members & Roles</h2>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Select user to assign"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1 min-w-[180px] rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                <option value="">Select user...</option>
                {snapshot.users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                ))}
              </select>
              <select
                aria-label="Project role"
                value={selectedRoleId}
                onChange={(e) => setSelectedRoleId(e.target.value as ProjectRoleId)}
                className="rounded-lg border px-3 py-2 text-xs capitalize"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                {(['owner', 'admin', 'developer', 'editor', 'contributor', 'viewer'] as const).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedUserId}
                onClick={async () => {
                  await kernel.addProjectMember(project.id, selectedUserId, selectedRoleId);
                  setSelectedUserId('');
                  notifyLocal('ok', 'Project member updated.');
                }}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white disabled:opacity-45 cursor-pointer"
              >
                Assign Role
              </button>
            </div>
            <p className="text-[11px] opacity-70">
              Selected role <strong>{selectedRoleId}</strong> grants {PROJECT_ROLE_PERMISSIONS[selectedRoleId].length}{' '}
              project {PROJECT_ROLE_PERMISSIONS[selectedRoleId].length === 1 ? 'permission' : 'permissions'}.
            </p>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {members.map((m) => {
                const user = snapshot.users.find((u) => u.id === m.userId);
                const permCount = PROJECT_ROLE_PERMISSIONS[m.roleId]?.length ?? 0;
                return (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-semibold">{user?.name ?? m.userId}</p>
                      <p className="opacity-60">
                        {user?.email ?? ''}{user?.email ? ' · ' : ''}{permCount} permissions
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {m.roleId}
                      </span>
                      {m.roleId !== 'owner' ? (
                        <button
                          type="button"
                          aria-label={`Remove ${user?.name ?? m.userId} from project`}
                          onClick={() => void kernel.removeProjectMember(project.id, m.userId)}
                          className="text-rose-600 p-1 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 rounded cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            <MemberCredentialsPanel
              users={snapshot.users.map((u) => ({ id: u.id, name: u.name, email: u.email }))}
            />
          </div>
        ) : null}

        {section === 'settings' ? (
          <div className="space-y-5">
            <h2 className="text-base font-bold">Project Settings</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs space-y-1">
                <span className="font-semibold">Project Name</span>
                <input
                  type="text"
                  value={effectiveName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="font-semibold">Isolation Strategy</span>
                <select
                  value={project.isolationStrategy}
                  onChange={async (e) => {
                    const nextIsolation = e.target.value as ProjectIsolationStrategy;
                    const res = await kernel.updateProject(project.id, { isolationStrategy: nextIsolation });
                    notifyLocal(res.ok ? 'ok' : 'err', res.ok ? `Isolation strategy set to ${nextIsolation}.` : res.error ?? 'Update failed.');
                  }}
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                >
                  <option value="shared-db-tenant">Shared DB (Tenant Isolated)</option>
                  <option value="separate-schema">Separate Schema</option>
                  <option value="dedicated-db">Dedicated Database</option>
                  <option value="dedicated-infra">Dedicated Infrastructure</option>
                </select>
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span className="font-semibold">Description</span>
              <textarea
                rows={3}
                value={effectiveDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs leading-relaxed"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              />
            </label>
            <button
              type="button"
              onClick={async () => {
                const trimmedName = effectiveName.trim();
                if (trimmedName.length < 2) {
                  notifyLocal('err', 'Project name must be at least 2 characters.');
                  return;
                }
                const res = await kernel.updateProject(project.id, {
                  name: trimmedName,
                  description: effectiveDesc.trim(),
                });
                if (res.ok) {
                  setEditName(null);
                  setEditDesc(null);
                }
                notifyLocal(res.ok ? 'ok' : 'err', res.ok ? 'Settings saved.' : res.error ?? 'Failed.');
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white cursor-pointer"
            >
              Save Changes
            </button>

            <ProjectEnvConfigPanel projectId={project.id} />

            <div className="border-t pt-5 space-y-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <h3 className="text-sm font-bold">Root Domain Assignment & Lifecycle</h3>
              {project.isRootProject ? (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <p>
                    This project is the <strong>active protected Root Project</strong> serving{' '}
                    <code className="font-mono">{snapshot.primaryRootDomain}/</code>. It cannot be archived or deleted
                    until you assign another active project as Root Project from the Projects directory.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {canManageRoot && project.status === 'active' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await kernel.setRootProject(project.id);
                        notifyLocal(res.ok ? 'ok' : 'err', res.ok ? 'Assigned as Root Project.' : res.error ?? 'Failed.');
                      }}
                      className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Set as Root Project
                    </button>
                  ) : null}
                  {project.status !== 'archived' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await kernel.togglePauseProject(project.id);
                        notifyLocal(
                          res.ok ? 'ok' : 'err',
                          res.ok
                            ? project.status === 'paused'
                              ? 'Project resumed.'
                              : 'Project paused.'
                            : res.error ?? 'Blocked.'
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                      style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                    >
                      {project.status === 'paused' ? 'Resume' : 'Pause'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await kernel.archiveProject(project.id);
                      notifyLocal(res.ok ? 'ok' : 'err', res.ok ? 'Project status updated.' : res.error ?? 'Blocked.');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {project.status === 'archived' ? 'Restore' : 'Archive'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmSlug('');
                      setDeleteConfirmOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Project
                  </button>
                  {deleteConfirmOpen ? (
                    <div className="mt-2 w-full rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-2.5 text-xs dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-100">
                      <p className="text-rose-900 dark:text-rose-100">
                        This removes <strong>{project.name}</strong> and its live isolated content, media,
                        menus, deployments, and cache namespace. Choose a data retention policy and type{' '}
                        <code className="font-mono font-bold">{project.slug}</code> to confirm.
                      </p>
                      <label className="block space-y-1 text-rose-900 dark:text-rose-100">
                        <span className="font-semibold">Data retention policy</span>
                        <select
                          aria-label="Deletion data retention policy"
                          value={deleteRetentionPolicy}
                          onChange={(e) =>
                            setDeleteRetentionPolicy(
                              e.target.value === 'purge' ? 'purge' : 'archive-backup'
                            )
                          }
                          className="w-full rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs dark:border-rose-800 dark:bg-slate-950 dark:text-slate-100"
                        >
                          <option value="archive-backup">Archive final backup before deleting live resources</option>
                          <option value="purge">Purge all project data and backups permanently</option>
                        </select>
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={deleteConfirmSlug}
                          onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                          placeholder={project.slug}
                          className="min-w-[180px] flex-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-rose-800 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmOpen(false);
                            setDeleteConfirmSlug('');
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleteConfirmSlug.trim() !== project.slug}
                          onClick={async () => {
                            const res = await kernel.deleteProject(project.id, {
                              retentionPolicy: deleteRetentionPolicy,
                            });
                            if (res.ok) {
                              router.push(cmsRoutes.projects());
                            } else {
                              notifyLocal('err', res.error ?? 'Deletion blocked.');
                            }
                          }}
                          className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
