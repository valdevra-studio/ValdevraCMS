/**
 * Typed browser client for Valdevra Studio and Project v2 Configuration Platform APIs.
 * Sends session tokens strictly via in-memory Authorization headers.
 * Never sends or receives plaintext secret values.
 */
import type {
  ConfigImportPreviewResult,
  ConfigProfileDiffEntry,
  ConfigProfileRecord,
  ConfigValidationReport,
  ConfigValidationRule,
  ConfigVariableRecord,
  ConfigVariableType,
  ConfigHistoryEntry,
  ExtensionConfigDeclaration,
  SafeConfigExportPayload,
} from '@valdevra-cms/config';
import { getStudioAuthHeaders } from './studioAuthClient';
import type { EnvVarInventoryItem, EnvVarScope } from './studioEnvClient';

export interface IntegrationStatusItem {
  id: string;
  name: string;
  group: 'ai' | 'dns' | 'database';
  description: string;
  configured: boolean;
  requiredVars: Array<{
    key: string;
    sensitive: boolean;
    configured: boolean;
    source: 'env' | 'dashboard' | 'unset';
  }>;
  testEndpoint?: string;
}

export interface ConfigPlatformSnapshot {
  scope: EnvVarScope;
  projectId?: string;
  activeProfileId: string;
  selectedProfileId: string;
  profiles: ConfigProfileRecord[];
  coreVariables: EnvVarInventoryItem[];
  variables: ConfigVariableRecord[];
  secretMetadata: ConfigVariableRecord[];
  integrations: IntegrationStatusItem[];
  extensions: ExtensionConfigDeclaration[];
  validationReport: ConfigValidationReport;
  history: ConfigHistoryEntry[];
  vaultMasterKeyConfigured: boolean;
  persistenceMode: 'disk-json' | 'memory';
  updatedAt: string;
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code?: string; error: string };

function basePathFor(scope: EnvVarScope, projectId?: string): string {
  if (scope === 'studio') return '/api/studio/settings';
  return `/api/studio/projects/${encodeURIComponent(projectId || '')}/settings`;
}

async function requestJson<T>(
  url: string,
  init?: RequestInit
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    ...getStudioAuthHeaders(),
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
  };
  const res = await fetch(url, { ...init, headers, cache: 'no-store' });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    error?: string;
    data?: T;
  } & T;

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: json.code,
      error: json.error || `Request failed (HTTP ${res.status}).`,
    };
  }
  const payload =
    json && typeof json === 'object' && 'ok' in json && 'data' in json && json.data !== undefined
      ? (json.data as T)
      : (json as T);
  return { ok: true, data: payload };
}

export function fetchConfigSnapshot(
  scope: EnvVarScope,
  projectId?: string,
  profileId?: string
): Promise<ApiResult<ConfigPlatformSnapshot>> {
  const qs = profileId ? `?profileId=${encodeURIComponent(profileId)}` : '';
  return requestJson<ConfigPlatformSnapshot>(`${basePathFor(scope, projectId)}/config${qs}`);
}

export interface CreateVariableInput {
  key: string;
  type: ConfigVariableType;
  category: string;
  description: string;
  value?: string | null;
  defaultValue?: string | null;
  required?: boolean;
  enabled?: boolean;
  validation?: ConfigValidationRule;
  profileId?: string;
  confirmProduction?: boolean;
}

export function createConfigVariable(
  scope: EnvVarScope,
  projectId: string | undefined,
  input: CreateVariableInput
): Promise<ApiResult<ConfigVariableRecord>> {
  return requestJson<ConfigVariableRecord>(`${basePathFor(scope, projectId)}/config/variables`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateConfigVariable(
  scope: EnvVarScope,
  projectId: string | undefined,
  varId: string,
  patch: Partial<CreateVariableInput>
): Promise<ApiResult<ConfigVariableRecord>> {
  return requestJson<ConfigVariableRecord>(
    `${basePathFor(scope, projectId)}/config/variables/${encodeURIComponent(varId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export function deleteConfigVariable(
  scope: EnvVarScope,
  projectId: string | undefined,
  varId: string,
  profileId?: string,
  confirmProduction?: boolean
): Promise<ApiResult<{ deletedKey: string }>> {
  const params = new URLSearchParams();
  if (profileId) params.set('profileId', profileId);
  if (confirmProduction) params.set('confirmProduction', 'true');
  const qs = params.toString() ? `?${params.toString()}` : '';
  return requestJson<{ deletedKey: string }>(
    `${basePathFor(scope, projectId)}/config/variables/${encodeURIComponent(varId)}${qs}`,
    { method: 'DELETE' }
  );
}

export function duplicateConfigVariable(
  scope: EnvVarScope,
  projectId: string | undefined,
  varId: string,
  body: { profileId?: string; newKey?: string; confirmProduction?: boolean }
): Promise<ApiResult<ConfigVariableRecord>> {
  return requestJson<ConfigVariableRecord>(
    `${basePathFor(scope, projectId)}/config/variables/${encodeURIComponent(varId)}/duplicate`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export function createConfigProfile(
  scope: EnvVarScope,
  projectId: string | undefined,
  input: { name: string; description?: string; duplicateFromId?: string; isProduction?: boolean }
): Promise<ApiResult<ConfigProfileRecord>> {
  return requestJson<ConfigProfileRecord>(`${basePathFor(scope, projectId)}/config/profiles`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function renameConfigProfile(
  scope: EnvVarScope,
  projectId: string | undefined,
  profileId: string,
  input: { name?: string; description?: string }
): Promise<ApiResult<ConfigProfileRecord>> {
  return requestJson<ConfigProfileRecord>(
    `${basePathFor(scope, projectId)}/config/profiles/${encodeURIComponent(profileId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
}

export function deleteConfigProfile(
  scope: EnvVarScope,
  projectId: string | undefined,
  profileId: string
): Promise<ApiResult<{ deletedId: string }>> {
  return requestJson<{ deletedId: string }>(
    `${basePathFor(scope, projectId)}/config/profiles/${encodeURIComponent(profileId)}`,
    { method: 'DELETE' }
  );
}

export function activateConfigProfile(
  scope: EnvVarScope,
  projectId: string | undefined,
  profileId: string,
  confirmProduction?: boolean
): Promise<ApiResult<ConfigProfileRecord>> {
  return requestJson<ConfigProfileRecord>(
    `${basePathFor(scope, projectId)}/config/profiles/${encodeURIComponent(profileId)}/activate`,
    {
      method: 'POST',
      body: JSON.stringify({ confirmProduction: Boolean(confirmProduction) }),
    }
  );
}

export function compareConfigProfiles(
  scope: EnvVarScope,
  projectId: string | undefined,
  left: string,
  right: string
): Promise<ApiResult<{ leftProfileId: string; rightProfileId: string; entries: ConfigProfileDiffEntry[] }>> {
  const qs = `?left=${encodeURIComponent(left)}&right=${encodeURIComponent(right)}`;
  return requestJson(`${basePathFor(scope, projectId)}/config/profiles/compare${qs}`);
}

export function copyProfileVariables(
  scope: EnvVarScope,
  projectId: string | undefined,
  body: {
    sourceProfileId: string;
    targetProfileId: string;
    overwrite?: boolean;
    confirmProduction?: boolean;
  }
): Promise<ApiResult<{ copiedCount: number; skippedKeys: string[] }>> {
  return requestJson(`${basePathFor(scope, projectId)}/config/profiles/copy`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function rollbackConfigHistory(
  scope: EnvVarScope,
  projectId: string | undefined,
  entryId: string,
  confirmProduction?: boolean
): Promise<ApiResult<{ restoredKey: string }>> {
  return requestJson(
    `${basePathFor(scope, projectId)}/config/history/${encodeURIComponent(entryId)}/rollback`,
    {
      method: 'POST',
      body: JSON.stringify({ confirmProduction: Boolean(confirmProduction) }),
    }
  );
}

export function exportSafeConfig(
  scope: EnvVarScope,
  projectId: string | undefined,
  profileId?: string
): Promise<ApiResult<SafeConfigExportPayload>> {
  const qs = profileId ? `?profileId=${encodeURIComponent(profileId)}` : '';
  return requestJson(`${basePathFor(scope, projectId)}/config/export${qs}`);
}

export function previewConfigImport(
  scope: EnvVarScope,
  projectId: string | undefined,
  payload: unknown,
  profileId?: string
): Promise<ApiResult<ConfigImportPreviewResult>> {
  return requestJson(`${basePathFor(scope, projectId)}/config/import/preview`, {
    method: 'POST',
    body: JSON.stringify({ payload, profileId }),
  });
}

export function commitConfigImport(
  scope: EnvVarScope,
  projectId: string | undefined,
  payload: unknown,
  profileId?: string,
  confirmProduction?: boolean
): Promise<ApiResult<{ created: number; updated: number; skippedSecrets: string[] }>> {
  return requestJson(`${basePathFor(scope, projectId)}/config/import`, {
    method: 'POST',
    body: JSON.stringify({ payload, profileId, confirmProduction }),
  });
}

export function registerExtensionContract(
  scope: EnvVarScope,
  projectId: string | undefined,
  declaration: ExtensionConfigDeclaration
): Promise<ApiResult<ExtensionConfigDeclaration>> {
  return requestJson<ExtensionConfigDeclaration>(
    `${basePathFor(scope, projectId)}/config/extensions`,
    {
      method: 'POST',
      body: JSON.stringify(declaration),
    }
  );
}

export async function testAiProviderConnection(
  provider: 'openai' | 'gemini' | 'anthropic' | 'ollama'
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/ai/providers/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getStudioAuthHeaders() },
    body: JSON.stringify({ provider }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    message?: string;
    latencyMs?: number;
  };
  if (!res.ok || body.ok === false) {
    return {
      ok: false,
      message: body.error || body.message || `Connection test failed (HTTP ${res.status}).`,
    };
  }
  return {
    ok: true,
    message:
      body.message ||
      `Connected${typeof body.latencyMs === 'number' ? ` (${body.latencyMs}ms)` : ''}.`,
  };
}
