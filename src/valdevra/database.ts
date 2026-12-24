// ---------------------------------------------------------------------------
// Valdevra.js Vendor-Neutral Database Contracts & Infrastructure Primitives
// Zero external dependencies. Zero database drivers. Browser/Edge/Node safe.
// ---------------------------------------------------------------------------

export const DATABASE_CONTRACT_VERSION = '1.0.0' as const;

export type DatabaseEngineKind = 'relational' | 'document' | 'key-value' | 'search' | 'custom';

export type DatabaseConnectionRole = 'primary' | 'read-replica' | 'analytics' | 'realtime' | 'cache' | 'secondary';

export type DatabaseEnvironmentName = 'development' | 'testing' | 'staging' | 'production';

export type DatabaseHealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'disconnected' | 'unknown';

export type DatabaseErrorCode =
  | 'AUTHENTICATION_FAILURE'
  | 'CONNECTION_FAILURE'
  | 'CONNECTION_TIMEOUT'
  | 'QUERY_TIMEOUT'
  | 'PERMISSION_DENIED'
  | 'CONSTRAINT_VIOLATION'
  | 'RATE_LIMIT'
  | 'RESOURCE_EXHAUSTION'
  | 'UNSUPPORTED_CAPABILITY'
  | 'MIGRATION_FAILURE'
  | 'PROVIDER_UNAVAILABLE'
  | 'DATA_VALIDATION_FAILURE'
  | 'CONFLICT'
  | 'PARTIAL_FAILURE'
  | 'READ_ONLY_VIOLATION'
  | 'STUDIO_SCOPE_FORBIDDEN';

export class ValdevraDatabaseError extends Error {
  public readonly code: DatabaseErrorCode;
  public readonly status: number;
  public readonly providerId?: string;
  public readonly retryable: boolean;
  public readonly diagnostic?: string;

  constructor(
    code: DatabaseErrorCode,
    message: string,
    options?: {
      status?: number;
      providerId?: string;
      retryable?: boolean;
      diagnostic?: string;
      cause?: unknown;
    }
  ) {
    super(message);
    this.name = 'ValdevraDatabaseError';
    this.code = code;
    this.status = options?.status ?? defaultStatusForDbError(code);
    this.providerId = options?.providerId;
    this.retryable = options?.retryable ?? defaultRetryableForDbError(code);
    // Strip likely secret patterns from any diagnostic string before attaching
    this.diagnostic = options?.diagnostic ? redactSensitiveText(options.diagnostic) : undefined;
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export function defaultStatusForDbError(code: DatabaseErrorCode): number {
  switch (code) {
    case 'AUTHENTICATION_FAILURE':
      return 401;
    case 'PERMISSION_DENIED':
    case 'READ_ONLY_VIOLATION':
    case 'STUDIO_SCOPE_FORBIDDEN':
      return 403;
    case 'DATA_VALIDATION_FAILURE':
    case 'UNSUPPORTED_CAPABILITY':
      return 400;
    case 'CONSTRAINT_VIOLATION':
    case 'CONFLICT':
      return 409;
    case 'RATE_LIMIT':
      return 429;
    case 'CONNECTION_TIMEOUT':
    case 'QUERY_TIMEOUT':
      return 504;
    case 'PROVIDER_UNAVAILABLE':
    case 'CONNECTION_FAILURE':
    case 'RESOURCE_EXHAUSTION':
      return 503;
    default:
      return 500;
  }
}

export function defaultRetryableForDbError(code: DatabaseErrorCode): boolean {
  return (
    code === 'CONNECTION_TIMEOUT' ||
    code === 'QUERY_TIMEOUT' ||
    code === 'RATE_LIMIT' ||
    code === 'PROVIDER_UNAVAILABLE' ||
    code === 'CONNECTION_FAILURE'
  );
}

const SECRET_PATTERNS: readonly RegExp[] = [
  /((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?):\/\/[^:\s]+:)[^@\s]+(@)/gi,
  /(password|passwd|secret|token|private_key|apiKey|api_key|api-key)(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];

export function redactSensitiveText(raw: string): string {
  let out = raw;
  out = out.replace(SECRET_PATTERNS[0], '$1[REDACTED]$2');
  out = out.replace(SECRET_PATTERNS[1], '$1$2[REDACTED]');
  out = out.replace(SECRET_PATTERNS[2], '$1[REDACTED]');
  out = out.replace(SECRET_PATTERNS[3], '[REDACTED_PRIVATE_KEY]');
  return out;
}

export function normalizeDatabaseError(
  err: unknown,
  providerId?: string
): ValdevraDatabaseError {
  if (err instanceof ValdevraDatabaseError) return err;
  const message = err instanceof Error ? err.message : String(err ?? 'Unknown database error');
  const safeMsg = redactSensitiveText(message);
  const pgCode =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';

  if (/28P01|28000|unauthenticated|auth.*fail/i.test(`${pgCode} ${message}`)) {
    return new ValdevraDatabaseError('AUTHENTICATION_FAILURE', 'Database authentication failed.', {
      providerId,
      diagnostic: safeMsg,
    });
  }
  if (/42501|permission denied|insufficient permissions/i.test(`${pgCode} ${message}`)) {
    return new ValdevraDatabaseError('PERMISSION_DENIED', 'Database permission denied.', {
      providerId,
      diagnostic: safeMsg,
    });
  }
  if (/23505|23503|23502|23514|already exists|constraint/i.test(`${pgCode} ${message}`)) {
    return new ValdevraDatabaseError('CONSTRAINT_VIOLATION', 'Database constraint violation.', {
      providerId,
      diagnostic: safeMsg,
    });
  }
  if (/ETIMEDOUT|timeout|57014|deadline/i.test(`${pgCode} ${message}`)) {
    const isQuery = /57014|query|statement/i.test(`${pgCode} ${message}`);
    return new ValdevraDatabaseError(
      isQuery ? 'QUERY_TIMEOUT' : 'CONNECTION_TIMEOUT',
      isQuery ? 'Database query timed out.' : 'Database connection timed out.',
      { providerId, diagnostic: safeMsg }
    );
  }
  if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|unavailable|network/i.test(`${pgCode} ${message}`)) {
    return new ValdevraDatabaseError('CONNECTION_FAILURE', 'Unable to reach database host.', {
      providerId,
      diagnostic: safeMsg,
    });
  }
  if (/rate.?limit|too many requests|\bHTTP\s*429\b/i.test(`${pgCode} ${message}`)) {
    return new ValdevraDatabaseError('RATE_LIMIT', 'Database rate limit exceeded.', {
      providerId,
      diagnostic: safeMsg,
    });
  }
  if (/53300|too many connections|resource_exhausted/i.test(`${pgCode} ${message}`)) {
    return new ValdevraDatabaseError('RESOURCE_EXHAUSTION', 'Database resource limit reached.', {
      providerId,
      diagnostic: safeMsg,
    });
  }
  return new ValdevraDatabaseError('PROVIDER_UNAVAILABLE', safeMsg || 'Database operation failed.', {
    providerId,
    diagnostic: safeMsg,
  });
}

export interface DatabaseCapabilities {
  crud: boolean;
  query: boolean;
  parameterizedSql: boolean;
  transactions: boolean;
  savepoints: boolean;
  batchOperations: boolean;
  bulkOperations: boolean;
  schemaManagement: boolean;
  collectionManagement: boolean;
  indexManagement: boolean;
  relationships: boolean;
  joins: boolean;
  aggregation: boolean;
  pagination: 'offset' | 'cursor' | 'both' | 'none';
  fullTextSearch: boolean;
  streaming: boolean;
  realtimeSubscriptions: boolean;
  migrations: boolean;
  migrationMode: 'sql-transactional' | 'document-transform' | 'none';
  backup: boolean;
  restore: boolean;
  pointInTimeRecovery: boolean;
  importExport: boolean;
  monitoring: boolean;
  connectionPooling: boolean;
  readReplicas: boolean;
  nativeAdmin: boolean;
}

export interface DatabaseConfigField {
  key: string;
  label: string;
  type: 'text' | 'password' | 'number' | 'boolean' | 'select' | 'textarea';
  required?: boolean;
  secret?: boolean;
  placeholder?: string;
  description?: string;
  defaultValue?: string | number | boolean;
  options?: readonly { label: string; value: string }[];
}

export interface DatabaseProviderManifest {
  id: string;
  name: string;
  engineKind: DatabaseEngineKind;
  version: string;
  contractVersion: string;
  minFrameworkVersion: string;
  minCmsVersion: string;
  author: string;
  license: string;
  description: string;
  releaseStatus: 'official-ready' | 'planned' | 'third-party';
  recommendedRoles: readonly DatabaseConnectionRole[];
  positioningNote?: string;
  configSchema: readonly DatabaseConfigField[];
  capabilities: DatabaseCapabilities;
  dependencies: readonly string[];
}

export interface DatabaseValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface DatabaseConnectionConfig {
  id: string;
  projectId: string;
  name: string;
  providerId: string;
  environment: DatabaseEnvironmentName;
  role: DatabaseConnectionRole;
  readOnly: boolean;
  /** Non-secret connection fields (host, port, database, sslMode, gcpProjectId, etc.). */
  options: Record<string, string | number | boolean>;
  /** Named reference pointing to a server-side secret / env var (never plaintext in browser state). */
  secretRef?: string;
}

export interface DatabaseHealth {
  status: DatabaseHealthStatus;
  latencyMs: number | null;
  checkedAt: string;
  serverVersion?: string;
  activeConnections?: number | null;
  idleConnections?: number | null;
  waitingRequests?: number | null;
  message?: string;
}

export interface DatabaseConnectionHandle {
  readonly id: string;
  readonly projectId: string;
  readonly providerId: string;
  readonly environment: DatabaseEnvironmentName;
  readonly role: DatabaseConnectionRole;
  readonly readOnly: boolean;
  readonly connectedAt: string;
  close(): Promise<void>;
}

export interface DatabaseQueryResult<TRow = Record<string, unknown>> {
  rows: TRow[];
  rowCount: number;
  durationMs: number;
  truncated?: boolean;
  columns?: string[];
  nextCursor?: string | null;
}

export interface DatabaseMigrationRecord {
  id: string;
  version: string;
  name: string;
  scope: 'cms' | 'provider' | 'plugin' | 'project';
  providerId: string;
  connectionId: string;
  projectId: string;
  environment: DatabaseEnvironmentName;
  checksum: string;
  status: 'pending' | 'applied' | 'failed' | 'rolled-back';
  mode: 'sql-transactional' | 'document-transform';
  appliedAt?: string;
  durationMs?: number;
  error?: string;
}

export interface DatabaseMigrationStep {
  version: string;
  name: string;
  scope: 'cms' | 'provider' | 'plugin' | 'project';
  upStatement: string;
  downStatement?: string;
  checksum: string;
  description?: string;
}

export interface DatabaseBackupRecord {
  id: string;
  projectId: string;
  connectionId: string;
  providerId: string;
  environment: DatabaseEnvironmentName;
  label: string;
  scope: 'full' | 'schema' | 'content' | 'collections';
  status: 'completed' | 'failed' | 'verifying';
  verified: boolean;
  integrityHash: string | null;
  sizeBytes: number | null;
  recordCount: number | null;
  createdAt: string;
  createdBy: string;
  retentionDays: number;
  note?: string;
  error?: string;
}

export interface DatabaseExplorerSchema {
  providerKind: DatabaseEngineKind;
  schemas?: Array<{
    name: string;
    tables: Array<{
      name: string;
      rowEstimate: number | null;
      columns: Array<{ name: string; dataType: string; nullable: boolean; isPrimaryKey?: boolean }>;
      indexes: Array<{ name: string; columns: string[]; unique: boolean }>;
    }>;
  }>;
  collections?: Array<{
    name: string;
    documentCountEstimate: number | null;
    sampleFields: string[];
    subcollections: string[];
  }>;
  note?: string;
}

export interface DatabaseProvider {
  readonly id: string;
  readonly version: string;
  getManifest(): DatabaseProviderManifest;
  getCapabilities(): DatabaseCapabilities;
  validateConfiguration(config: DatabaseConnectionConfig): Promise<DatabaseValidationResult>;
  createConnection(
    config: DatabaseConnectionConfig,
    resolvedSecret?: string
  ): Promise<DatabaseConnectionHandle>;
  healthCheck(connection: DatabaseConnectionHandle): Promise<DatabaseHealth>;
  disconnect(connection: DatabaseConnectionHandle): Promise<void>;
  executeQuery?(
    connection: DatabaseConnectionHandle,
    query: string,
    params?: readonly unknown[],
    options?: { timeoutMs?: number; maxRows?: number; readOnly?: boolean; cursor?: string }
  ): Promise<DatabaseQueryResult>;
  inspectSchema?(connection: DatabaseConnectionHandle): Promise<DatabaseExplorerSchema>;
  applyMigration?(
    connection: DatabaseConnectionHandle,
    step: DatabaseMigrationStep,
    options?: { dryRun?: boolean }
  ): Promise<{ applied: boolean; durationMs: number; note?: string }>;
  createBackup?(
    connection: DatabaseConnectionHandle,
    meta: { label: string; scope: DatabaseBackupRecord['scope'] }
  ): Promise<{
    verified: boolean;
    integrityHash: string | null;
    sizeBytes: number | null;
    recordCount: number | null;
    payloadJson?: string;
    note?: string;
  }>;
}

export function isContractVersionCompatible(
  providerContractVersion: string,
  requiredMajorVersion = 1
): boolean {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(providerContractVersion.trim());
  if (!match) return false;
  return Number(match[1]) === requiredMajorVersion;
}

export function assertWritableConnection(connection: Pick<DatabaseConnectionConfig, 'id' | 'readOnly'>): void {
  if (connection.readOnly) {
    throw new ValdevraDatabaseError(
      'READ_ONLY_VIOLATION',
      `Write operation blocked: connection "${connection.id}" is configured as read-only.`
    );
  }
}

export interface CircuitBreakerState {
  failures: number;
  openedAt: number | null;
  state: 'closed' | 'open' | 'half-open';
}

export class DatabaseCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private failures = 0;
  private openedAt: number | null = null;
  private state: CircuitBreakerState['state'] = 'closed';
  private halfOpenProbeInFlight = false;

  constructor(failureThreshold = 5, resetTimeoutMs = 30_000) {
    this.failureThreshold = Math.max(1, Math.floor(failureThreshold));
    this.resetTimeoutMs = Math.max(100, Math.floor(resetTimeoutMs));
  }

  getState(): CircuitBreakerState {
    if (this.state === 'open' && this.openedAt !== null && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      return { failures: this.failures, openedAt: this.openedAt, state: 'half-open' };
    }
    return { failures: this.failures, openedAt: this.openedAt, state: this.state };
  }

  canAttempt(): boolean {
    const current = this.getState();
    if (current.state === 'half-open') {
      if (this.halfOpenProbeInFlight) return false;
      this.state = 'half-open';
      this.halfOpenProbeInFlight = true;
      return true;
    }
    return current.state === 'closed';
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openedAt = null;
    this.state = 'closed';
    this.halfOpenProbeInFlight = false;
  }

  recordFailure(): void {
    this.failures += 1;
    this.halfOpenProbeInFlight = false;
    if (this.failures >= this.failureThreshold) {
      this.state = 'open';
      this.openedAt = Date.now();
    }
  }
}

const NON_INFRA_ERROR_CODES: ReadonlySet<DatabaseErrorCode> = new Set([
  'READ_ONLY_VIOLATION',
  'DATA_VALIDATION_FAILURE',
  'UNSUPPORTED_CAPABILITY',
  'PERMISSION_DENIED',
]);

export async function withDatabaseRetry<T>(
  operation: () => Promise<T>,
  options?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    providerId?: string;
    breaker?: DatabaseCircuitBreaker;
  }
): Promise<T> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 3);
  const baseDelayMs = Math.max(10, options?.baseDelayMs ?? 150);
  const maxDelayMs = Math.max(baseDelayMs, options?.maxDelayMs ?? 3_000);
  const breaker = options?.breaker;

  if (breaker && !breaker.canAttempt()) {
    throw new ValdevraDatabaseError(
      'PROVIDER_UNAVAILABLE',
      'Database circuit breaker is open due to repeated recent failures.',
      { providerId: options?.providerId, retryable: true }
    );
  }

  let lastError: ValdevraDatabaseError | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await operation();
      breaker?.recordSuccess();
      return result;
    } catch (err) {
      const normalized = normalizeDatabaseError(err, options?.providerId);
      lastError = normalized;
      if (!normalized.retryable || attempt >= maxAttempts) {
        if (!NON_INFRA_ERROR_CODES.has(normalized.code)) {
          breaker?.recordFailure();
        }
        throw normalized;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * Math.min(200, exp * 0.25));
      await new Promise((resolve) => setTimeout(resolve, exp + jitter));
    }
  }
  throw lastError ?? new ValdevraDatabaseError('PROVIDER_UNAVAILABLE', 'Database operation failed.');
}
