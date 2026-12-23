import {
  ValdevraDatabaseError,
  type DatabaseBackupRecord,
  type DatabaseConnectionRole,
  type DatabaseEnvironmentName,
  type DatabaseExplorerSchema,
  type DatabaseHealth,
  type DatabaseMigrationRecord,
  type DatabaseMigrationStep,
  type DatabaseQueryResult,
} from '@/src/valdevra/database';
import type {
  DataOwnershipRecord,
  DatabaseAuditEntry,
  ModuleRoutingRule,
  PortabilityAnalysisResult,
  ProjectDatabaseConnectionRecord,
  ProjectDatabaseSettings,
  ProjectMultiDatabaseOverview,
} from './contracts';

export interface CreateConnectionInput {
  name: string;
  providerId: string;
  environment: DatabaseEnvironmentName;
  role: DatabaseConnectionRole;
  readOnly: boolean;
  options: Record<string, string | number | boolean>;
  secretRef?: string;
}

export interface UpdateConnectionInput {
  name?: string;
  role?: DatabaseConnectionRole;
  readOnly?: boolean;
  environment?: DatabaseEnvironmentName;
  options?: Record<string, string | number | boolean>;
  secretRef?: string;
}

function projectDbBase(projectId: string): string {
  const clean = projectId.trim();
  if (!clean) {
    throw new ValdevraDatabaseError(
      'STUDIO_SCOPE_FORBIDDEN',
      'MULTI-DATABASE requires an explicit project context. Global Studio scope is forbidden.'
    );
  }
  return `/api/studio/projects/${encodeURIComponent(clean)}/databases`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text };
    }
  }
  if (!res.ok) {
    const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const code = typeof obj.code === 'string' ? obj.code : 'PROVIDER_UNAVAILABLE';
    const message =
      typeof obj.error === 'string'
        ? obj.error
        : typeof obj.message === 'string'
          ? obj.message
          : `Request failed with HTTP ${res.status}`;
    const diagnostic = typeof obj.diagnostic === 'string' ? obj.diagnostic : undefined;
    throw new ValdevraDatabaseError(code as ValdevraDatabaseError['code'], message, {
      status: res.status,
      diagnostic,
    });
  }
  return payload as T;
}

export const multiDatabaseApi = {
  getOverview(projectId: string): Promise<ProjectMultiDatabaseOverview> {
    return requestJson<ProjectMultiDatabaseOverview>(`${projectDbBase(projectId)}/overview`);
  },

  installProvider(projectId: string, providerId: string): Promise<ProjectMultiDatabaseOverview> {
    return requestJson<ProjectMultiDatabaseOverview>(
      `${projectDbBase(projectId)}/providers/${encodeURIComponent(providerId)}/install`,
      { method: 'POST' }
    );
  },

  toggleProvider(
    projectId: string,
    providerId: string,
    enabled: boolean
  ): Promise<ProjectMultiDatabaseOverview> {
    return requestJson<ProjectMultiDatabaseOverview>(
      `${projectDbBase(projectId)}/providers/${encodeURIComponent(providerId)}/toggle`,
      { method: 'POST', body: JSON.stringify({ enabled }) }
    );
  },

  uninstallProvider(projectId: string, providerId: string): Promise<ProjectMultiDatabaseOverview> {
    return requestJson<ProjectMultiDatabaseOverview>(
      `${projectDbBase(projectId)}/providers/${encodeURIComponent(providerId)}`,
      { method: 'DELETE' }
    );
  },

  createConnection(
    projectId: string,
    input: CreateConnectionInput
  ): Promise<{
    connection: ProjectDatabaseConnectionRecord;
    warnings?: string[];
    overview: ProjectMultiDatabaseOverview;
  }> {
    return requestJson(`${projectDbBase(projectId)}/connections`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateConnection(
    projectId: string,
    connId: string,
    input: UpdateConnectionInput
  ): Promise<{
    connection: ProjectDatabaseConnectionRecord;
    warnings?: string[];
    overview: ProjectMultiDatabaseOverview;
  }> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}`,
      { method: 'PATCH', body: JSON.stringify(input) }
    );
  },

  deleteConnection(projectId: string, connId: string): Promise<ProjectMultiDatabaseOverview> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}`,
      { method: 'DELETE' }
    );
  },

  testConnection(
    projectId: string,
    connId: string
  ): Promise<{ health: DatabaseHealth; overview: ProjectMultiDatabaseOverview }> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}/test`,
      { method: 'POST' }
    );
  },

  testAllConnections(
    projectId: string
  ): Promise<{
    results: Array<{ connectionId: string; name: string; health: DatabaseHealth }>;
    overview: ProjectMultiDatabaseOverview;
  }> {
    return requestJson(`${projectDbBase(projectId)}/connections/test-all`, { method: 'POST' });
  },

  resetCircuitBreaker(
    projectId: string,
    connId: string
  ): Promise<{ connection: ProjectDatabaseConnectionRecord; overview: ProjectMultiDatabaseOverview }> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}/reset-circuit`,
      { method: 'POST' }
    );
  },

  setPrimaryConnection(
    projectId: string,
    connId: string
  ): Promise<ProjectMultiDatabaseOverview> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}/set-primary`,
      { method: 'POST' }
    );
  },

  rotateSecretRef(
    projectId: string,
    connId: string,
    secretRef: string
  ): Promise<{
    connection: ProjectDatabaseConnectionRecord;
    warnings?: string[];
    overview: ProjectMultiDatabaseOverview;
  }> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}/rotate-secret`,
      { method: 'POST', body: JSON.stringify({ secretRef }) }
    );
  },

  updateRouting(
    projectId: string,
    routingRules: ModuleRoutingRule[]
  ): Promise<ProjectMultiDatabaseOverview> {
    return requestJson(`${projectDbBase(projectId)}/routing`, {
      method: 'PUT',
      body: JSON.stringify({ routingRules }),
    });
  },

  resolveRoute(
    projectId: string,
    moduleId: ModuleRoutingRule['moduleId'],
    operation: 'read' | 'write'
  ): Promise<{
    moduleId: string;
    operation: 'read' | 'write';
    resolvedVia: 'explicit-rule' | 'read-replica' | 'project-primary';
    connection: ProjectDatabaseConnectionRecord;
  }> {
    const qs = new URLSearchParams({ moduleId, operation });
    return requestJson(`${projectDbBase(projectId)}/routing/resolve?${qs.toString()}`);
  },

  updateOwnership(
    projectId: string,
    ownership: DataOwnershipRecord[]
  ): Promise<ProjectMultiDatabaseOverview> {
    return requestJson(`${projectDbBase(projectId)}/ownership`, {
      method: 'PUT',
      body: JSON.stringify({ ownership }),
    });
  },

  exploreConnection(projectId: string, connId: string): Promise<DatabaseExplorerSchema> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}/explore`
    );
  },

  updateSettings(
    projectId: string,
    settings: Partial<ProjectDatabaseSettings>
  ): Promise<ProjectMultiDatabaseOverview> {
    return requestJson(`${projectDbBase(projectId)}/settings`, {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  executeQuery(
    projectId: string,
    connId: string,
    payload: { query: string; params?: unknown[]; maxRows?: number; cursor?: string }
  ): Promise<DatabaseQueryResult> {
    return requestJson(
      `${projectDbBase(projectId)}/connections/${encodeURIComponent(connId)}/query`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  runMigration(
    projectId: string,
    payload: {
      connectionId: string;
      step: DatabaseMigrationStep;
      dryRun?: boolean;
    }
  ): Promise<{ record: DatabaseMigrationRecord; note?: string; overview: ProjectMultiDatabaseOverview }> {
    return requestJson(`${projectDbBase(projectId)}/migrations/run`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createBackup(
    projectId: string,
    payload: {
      connectionId: string;
      label: string;
      scope: DatabaseBackupRecord['scope'];
    }
  ): Promise<{ backup: DatabaseBackupRecord; overview: ProjectMultiDatabaseOverview }> {
    return requestJson(`${projectDbBase(projectId)}/backups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  restoreBackup(
    projectId: string,
    backupId: string,
    payload: { targetConnectionId: string; confirmProductionOverwrite?: string }
  ): Promise<{ restored: boolean; preflightVerified?: boolean; message: string; overview: ProjectMultiDatabaseOverview }> {
    return requestJson(
      `${projectDbBase(projectId)}/backups/${encodeURIComponent(backupId)}/restore`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  deleteBackup(projectId: string, backupId: string): Promise<ProjectMultiDatabaseOverview> {
    return requestJson(
      `${projectDbBase(projectId)}/backups/${encodeURIComponent(backupId)}`,
      { method: 'DELETE' }
    );
  },

  analyzePortability(
    projectId: string,
    payload: { sourceProviderId: string; targetProviderId: string }
  ): Promise<PortabilityAnalysisResult> {
    return requestJson(`${projectDbBase(projectId)}/portability/analyze`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAuditLog(
    projectId: string,
    filters?: { status?: DatabaseAuditEntry['status']; targetType?: DatabaseAuditEntry['targetType'] }
  ): Promise<{ auditLog: DatabaseAuditEntry[] }> {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.targetType) qs.set('targetType', filters.targetType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson(`${projectDbBase(projectId)}/audit${suffix}`);
  },
};
