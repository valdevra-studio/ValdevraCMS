/**
 * Browser-safe client for server-persisted project backups and retention policies.
 * Uses strictly in-memory Bearer session headers from studioAuthClient.
 */
import { getStudioAuthHeaders } from './studioAuthClient';

export type ServerBackupScope = 'full' | 'content' | 'config';

export interface ServerProjectBackupRecord {
  id: string;
  projectId: string;
  label: string;
  scope: ServerBackupScope;
  sizeBytes: number;
  sha256: string;
  entryCount: number;
  memberCount: number;
  dnsRecordCount: number;
  createdBy: string;
  createdAt: string;
}

export interface ServerBackupPolicy {
  retentionCount: number;
  updatedAt: string;
  updatedBy: string;
}

export async function listServerProjectBackups(projectId: string): Promise<
  | {
      ok: true;
      backups: ServerProjectBackupRecord[];
      policy: ServerBackupPolicy;
      storageMode: 'disk-json' | 'memory';
      offsiteConfigured: boolean;
    }
  | { ok: false; error: string }
> {
  const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/backups`, {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    backups?: ServerProjectBackupRecord[];
    policy?: ServerBackupPolicy;
    storageMode?: 'disk-json' | 'memory';
    offsiteConfigured?: boolean;
    error?: string;
  };
  if (!res.ok || !data.policy) {
    return { ok: false, error: data.error || 'Could not load server backups.' };
  }
  return {
    ok: true,
    backups: data.backups ?? [],
    policy: data.policy,
    storageMode: data.storageMode ?? 'disk-json',
    offsiteConfigured: Boolean(data.offsiteConfigured),
  };
}

export async function createServerProjectBackup(
  projectId: string,
  input: { label?: string; scope: ServerBackupScope }
): Promise<
  | { ok: true; backup: ServerProjectBackupRecord; prunedCount: number; policy: ServerBackupPolicy }
  | { ok: false; error: string }
> {
  const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/backups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    backup?: ServerProjectBackupRecord;
    prunedCount?: number;
    policy?: ServerBackupPolicy;
    error?: string;
  };
  if (!res.ok || !data.backup || !data.policy) {
    return { ok: false, error: data.error || 'Could not create server backup.' };
  }
  return {
    ok: true,
    backup: data.backup,
    prunedCount: data.prunedCount ?? 0,
    policy: data.policy,
  };
}

export async function updateServerBackupPolicy(
  projectId: string,
  retentionCount: number
): Promise<
  { ok: true; policy: ServerBackupPolicy; prunedCount: number } | { ok: false; error: string }
> {
  const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/backups/policy`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify({ retentionCount }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    policy?: ServerBackupPolicy;
    prunedCount?: number;
    error?: string;
  };
  if (!res.ok || !data.policy) {
    return { ok: false, error: data.error || 'Could not update retention policy.' };
  }
  return { ok: true, policy: data.policy, prunedCount: data.prunedCount ?? 0 };
}

export async function downloadServerProjectBackup(
  projectId: string,
  backupId: string
): Promise<{ ok: true; checksum: string; filename: string } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/studio/projects/${encodeURIComponent(projectId)}/backups/${encodeURIComponent(backupId)}/download`,
    {
      headers: getStudioAuthHeaders(),
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: data.error || 'Could not download backup snapshot.' };
  }
  const blob = await res.blob();
  const checksum = res.headers.get('X-Valdevra-Checksum-Sha256') ?? '';
  const filename = `valdevra-backup-${projectId}-${backupId}.json`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return { ok: true, checksum, filename };
}

export async function restoreServerProjectBackup(
  projectId: string,
  backupId: string
): Promise<
  | {
      ok: true;
      restoredBackupId: string;
      restoredCounts: { entries: number; members: number; dnsRecords: number };
    }
  | { ok: false; error: string }
> {
  const res = await fetch(
    `/api/studio/projects/${encodeURIComponent(projectId)}/backups/${encodeURIComponent(backupId)}/restore`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
      body: JSON.stringify({ confirmRestore: true }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    restoredBackupId?: string;
    restoredCounts?: { entries: number; members: number; dnsRecords: number };
    error?: string;
  };
  if (!res.ok || !data.restoredBackupId || !data.restoredCounts) {
    return { ok: false, error: data.error || 'Could not restore server backup.' };
  }
  return {
    ok: true,
    restoredBackupId: data.restoredBackupId,
    restoredCounts: data.restoredCounts,
  };
}

export async function deleteServerProjectBackup(
  projectId: string,
  backupId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/studio/projects/${encodeURIComponent(projectId)}/backups/${encodeURIComponent(backupId)}`,
    {
      method: 'DELETE',
      headers: getStudioAuthHeaders(),
    }
  );
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    return { ok: false, error: data.error || 'Could not delete server backup.' };
  }
  return { ok: true };
}
