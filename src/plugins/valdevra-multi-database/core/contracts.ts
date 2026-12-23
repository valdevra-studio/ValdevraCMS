import type {
  DatabaseBackupRecord,
  DatabaseConnectionRole,
  DatabaseEnvironmentName,
  DatabaseHealth,
  DatabaseMigrationRecord,
  DatabaseProviderManifest,
} from '@/src/valdevra/database';

export type ProjectDatabaseModuleId =
  | 'cms:content'
  | 'cms:settings'
  | 'cms:members'
  | 'media:metadata'
  | 'analytics'
  | 'realtime'
  | 'cache';

export interface InstalledProviderState {
  providerId: string;
  installed: boolean;
  enabled: boolean;
  version: string;
  contractVersion: string;
  installedAt: string;
  compatibilityStatus: 'compatible' | 'incompatible' | 'planned';
  compatibilityNote?: string;
}

export interface ProjectDatabaseConnectionRecord {
  id: string;
  projectId: string;
  name: string;
  providerId: string;
  environment: DatabaseEnvironmentName;
  role: DatabaseConnectionRole;
  readOnly: boolean;
  isPrimary: boolean;
  /** Non-secret configuration fields only. Plaintext passwords/keys are never stored or echoed. */
  options: Record<string, string | number | boolean>;
  /** Name of the server-side environment variable holding credentials (never its value). */
  secretRef?: string;
  hasSecretConfigured: boolean;
  lastTestedAt?: string;
  health: DatabaseHealth;
  circuitState: 'closed' | 'open' | 'half-open';
  createdAt: string;
  updatedAt: string;
}

export interface ModuleRoutingRule {
  moduleId: ProjectDatabaseModuleId;
  label: string;
  connectionId: string | null;
  readReplicaConnectionId?: string | null;
  fallbackPolicy: 'fail-closed' | 'use-primary';
  requiredCapabilities: readonly ('crud' | 'query' | 'transactions' | 'realtimeSubscriptions')[];
}

export interface DataOwnershipRecord {
  moduleId: ProjectDatabaseModuleId;
  entityGroup: string;
  primaryOwnerConnectionId: string | null;
  sourceOfTruth: 'project-database' | 'cache-ephemeral' | 'unassigned';
  notes: string;
  updatedAt: string;
}

export interface DatabaseAuditEntry {
  id: string;
  projectId: string;
  timestamp: string;
  actor: string;
  action: string;
  targetType:
    | 'provider'
    | 'connection'
    | 'routing'
    | 'ownership'
    | 'query'
    | 'migration'
    | 'backup'
    | 'portability'
    | 'settings';
  targetId: string;
  status: 'ok' | 'blocked' | 'error';
  detail: string;
}

export interface ProjectDatabaseSettings {
  backupRetentionDays: number;
  rpoTargetMinutes: number;
  rtoTargetMinutes: number;
  maxQueryRows: number;
  queryTimeoutMs: number;
}

export interface DatabaseMetricsSnapshot {
  recordedQueries: number;
  failedQueries: number;
  avgQueryLatencyMs: number | null;
  lastQueryAt: string | null;
  healthChecksRun: number;
  migrationsApplied: number;
  backupsVerified: number;
  note: string;
}

export interface PortabilityWarning {
  severity: 'breaking' | 'warning' | 'info';
  area: string;
  message: string;
  remediation: string;
}

export interface PortabilityAnalysisResult {
  sourceProviderId: string;
  targetProviderId: string;
  sourceKind: DatabaseProviderManifest['engineKind'];
  targetKind: DatabaseProviderManifest['engineKind'];
  compatibilityScore: number;
  mode: 'homogeneous' | 'relational-to-document' | 'document-to-relational' | 'cross-engine';
  requiresTransformation: boolean;
  warnings: PortabilityWarning[];
  steps: string[];
  generatedAt: string;
}

export interface ProjectMultiDatabaseOverview {
  projectId: string;
  projectName: string;
  pluginId: string;
  pluginVersion: string;
  contractVersion: string;
  scope: 'project-only';
  installedProviders: InstalledProviderState[];
  providerCatalog: DatabaseProviderManifest[];
  connections: ProjectDatabaseConnectionRecord[];
  routingRules: ModuleRoutingRule[];
  ownership: DataOwnershipRecord[];
  migrations: DatabaseMigrationRecord[];
  backups: DatabaseBackupRecord[];
  metrics: DatabaseMetricsSnapshot;
  auditLog: DatabaseAuditEntry[];
  settings: ProjectDatabaseSettings;
}
