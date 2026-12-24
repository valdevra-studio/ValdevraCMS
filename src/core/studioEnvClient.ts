/**
 * Browser client for Valdevra Studio and Project runtime environment settings.
 * Secret values are never accepted or returned; only non-secret config values
 * and read-only server secret readiness indicators are exchanged.
 */
import { getStudioAuthHeaders } from './studioAuthClient';

export type EnvVarScope = 'studio' | 'project';
export type EnvVarSource = 'env' | 'dashboard' | 'unset';

export interface EnvVarInventoryItem {
  name: string;
  scope: EnvVarScope;
  category: 'runtime' | 'domain' | 'ai' | 'database' | 'dns' | 'auth';
  label: string;
  description: string;
  sensitive: boolean;
  readOnlyBoot?: boolean;
  placeholder?: string;
  value: string | null;
  dashboardValue: string | null;
  hasEnvOverride: boolean;
  configured: boolean;
  source: EnvVarSource;
}

export interface EnvConfigResponse {
  scope: EnvVarScope;
  projectId?: string;
  persistenceMode: 'disk-json' | 'memory';
  updatedAt: string;
  variables: EnvVarInventoryItem[];
}

export async function fetchStudioEnvConfig(): Promise<
  { ok: true; data: EnvConfigResponse } | { ok: false; status: number; error: string }
> {
  const res = await fetch('/api/studio/settings/env', {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as EnvConfigResponse & { error?: string };
  if (!res.ok || !Array.isArray(body.variables)) {
    return {
      ok: false,
      status: res.status,
      error: body.error || `Failed to load Studio environment settings (HTTP ${res.status}).`,
    };
  }
  return { ok: true, data: body };
}

export async function saveStudioEnvConfig(
  values: Record<string, string | null>
): Promise<
  { ok: true; data: EnvConfigResponse; updatedKeys: string[] } | { ok: false; error: string }
> {
  const res = await fetch('/api/studio/settings/env', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify({ values }),
  });
  const body = (await res.json().catch(() => ({}))) as EnvConfigResponse & {
    updatedKeys?: string[];
    error?: string;
  };
  if (!res.ok || !Array.isArray(body.variables)) {
    return {
      ok: false,
      error: body.error || `Failed to save Studio environment settings (HTTP ${res.status}).`,
    };
  }
  return { ok: true, data: body, updatedKeys: body.updatedKeys ?? [] };
}

export async function fetchProjectEnvConfig(
  projectId: string
): Promise<{ ok: true; data: EnvConfigResponse } | { ok: false; status: number; error: string }> {
  const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/settings/env`, {
    headers: getStudioAuthHeaders(),
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as EnvConfigResponse & { error?: string };
  if (!res.ok || !Array.isArray(body.variables)) {
    return {
      ok: false,
      status: res.status,
      error: body.error || `Failed to load project environment settings (HTTP ${res.status}).`,
    };
  }
  return { ok: true, data: body };
}

export async function saveProjectEnvConfig(
  projectId: string,
  values: Record<string, string | null>
): Promise<
  { ok: true; data: EnvConfigResponse; updatedKeys: string[] } | { ok: false; error: string }
> {
  const res = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/settings/env`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify({ values }),
  });
  const body = (await res.json().catch(() => ({}))) as EnvConfigResponse & {
    updatedKeys?: string[];
    error?: string;
  };
  if (!res.ok || !Array.isArray(body.variables)) {
    return {
      ok: false,
      error: body.error || `Failed to save project environment settings (HTTP ${res.status}).`,
    };
  }
  return { ok: true, data: body, updatedKeys: body.updatedKeys ?? [] };
}
