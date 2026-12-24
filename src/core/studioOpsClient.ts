/**
 * Browser-safe client for live Studio operations (TLS probe, server health, DNS adapter status).
 * Uses strictly in-memory Bearer session headers from studioAuthClient.
 */
import { getStudioAuthHeaders } from './studioAuthClient';

export interface DomainTlsProbeResponse {
  hostname: string;
  reachable: boolean;
  authorized: boolean;
  sslStatus: 'active' | 'pending' | 'none';
  checkedAt: string;
  validFrom?: string;
  validTo?: string;
  daysRemaining?: number;
  issuer?: string;
  subject?: string;
  protocol?: string;
  resolvedAddress?: string;
  error?: string;
  blocked?: boolean;
}

export interface ProjectLiveHealthResponse {
  projectId: string;
  checkedAt: string;
  persistenceMode: 'disk-json' | 'memory';
  localRuntime: {
    status: string;
    entryCount: number;
    activeThemeId: string;
    enabledPluginCount: number;
    memberCount: number;
    verifiedDomains: number;
    pendingDomains: number;
    activeApiKeys: number;
    backupCount: number;
    lastBackupAt: string | null;
    backupRetentionCount: number;
    tlsProbedDomains: number;
    tlsActiveDomains: number;
  };
  externalProbes: {
    hosting: string;
    dnsProvider: string;
    sslMonitoring: string;
    offsiteBackups: string;
    note: string;
  };
}

export interface DnsAdapterStatusItem {
  id: string;
  configured: boolean;
  mode: 'manual' | 'api-configured' | 'unconfigured';
  requiredEnvVars: string[];
  note: string;
}

export async function probeProjectDomainTls(
  projectId: string,
  domainId: string
): Promise<{ ok: true; result: DomainTlsProbeResponse } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/studio/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(domainId)}/probe-tls`,
    {
      method: 'POST',
      headers: getStudioAuthHeaders(),
    }
  );
  const data = (await res.json().catch(() => ({}))) as DomainTlsProbeResponse & { error?: string };
  if (!res.ok) {
    return { ok: false, error: data.error || `TLS probe failed (HTTP ${res.status}).` };
  }
  return { ok: true, result: data };
}

export async function fetchProjectLiveHealth(
  projectId: string
): Promise<{ ok: true; health: ProjectLiveHealthResponse } | { ok: false; error: string }> {
  const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/health`, {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as ProjectLiveHealthResponse & { error?: string };
  if (!res.ok || !data.localRuntime) {
    return { ok: false, error: data.error || 'Could not load live server health.' };
  }
  return { ok: true, health: data };
}

export async function fetchDnsAdapterStatuses(): Promise<
  { ok: true; adapters: DnsAdapterStatusItem[] } | { ok: false; error: string }
> {
  const res = await fetch('/api/studio/dns-adapters', {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    adapters?: DnsAdapterStatusItem[];
    error?: string;
  };
  if (!res.ok) {
    return { ok: false, error: data.error || 'Could not load DNS adapter status.' };
  }
  return { ok: true, adapters: data.adapters ?? [] };
}

export async function syncProjectCloudflareDns(
  projectId: string,
  input: {
    domainId?: string;
    type: string;
    name: string;
    value: string;
    ttl?: number;
    proxied?: boolean;
  }
): Promise<
  { ok: true; providerRecordId: string } | { ok: false; code?: string; error: string }
> {
  const res = await fetch(
    `/api/studio/projects/${encodeURIComponent(projectId)}/dns/cloudflare-sync`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
      body: JSON.stringify(input),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    providerRecordId?: string;
    code?: string;
    error?: string;
  };
  if (!res.ok || !data.providerRecordId) {
    return {
      ok: false,
      code: data.code,
      error: data.error || `Cloudflare DNS sync failed (HTTP ${res.status}).`,
    };
  }
  return { ok: true, providerRecordId: data.providerRecordId };
}

export async function syncProjectDigitalOceanDns(
  projectId: string,
  input: {
    domainId?: string;
    domain?: string;
    type: string;
    name: string;
    value: string;
    ttl?: number;
  }
): Promise<
  { ok: true; providerRecordId: string } | { ok: false; code?: string; error: string }
> {
  const res = await fetch(
    `/api/studio/projects/${encodeURIComponent(projectId)}/dns/digitalocean-sync`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
      body: JSON.stringify(input),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    providerRecordId?: string;
    code?: string;
    error?: string;
  };
  if (!res.ok || !data.providerRecordId) {
    return {
      ok: false,
      code: data.code,
      error: data.error || `DigitalOcean DNS sync failed (HTTP ${res.status}).`,
    };
  }
  return { ok: true, providerRecordId: data.providerRecordId };
}
