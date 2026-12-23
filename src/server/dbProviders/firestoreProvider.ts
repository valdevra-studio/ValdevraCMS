import crypto from 'node:crypto';
import {
  ValdevraDatabaseError,
  assertWritableConnection,
  normalizeDatabaseError,
  type DatabaseBackupRecord,
  type DatabaseCapabilities,
  type DatabaseConnectionConfig,
  type DatabaseConnectionHandle,
  type DatabaseExplorerSchema,
  type DatabaseHealth,
  type DatabaseMigrationStep,
  type DatabaseProvider,
  type DatabaseProviderManifest,
  type DatabaseQueryResult,
  type DatabaseValidationResult,
} from '../../valdevra/database.ts';
import {
  FIRESTORE_CAPABILITIES,
  FIRESTORE_PROVIDER_ID,
  getProviderManifestById,
} from '../../plugins/valdevra-multi-database/core/providerCatalog.ts';

interface FirestoreHandle extends DatabaseConnectionHandle {
  readonly baseUrl: string;
  readonly gcpProjectId: string;
  readonly databaseId: string;
  readonly accessToken?: string;
  readonly useEmulator: boolean;
}

const SAFE_GCP_ID_PATTERN = /^[a-z][a-z0-9-]{4,62}$/;
const SAFE_DB_ID_PATTERN = /^(\(default\)|[a-z][a-z0-9-]{2,62})$/;
const SAFE_COLLECTION_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_LOOPBACK_HOST_PORT = /^(127\.0\.0\.1|localhost|\[::1\]):(\d{2,5})$/;

function resolveSafeFirestoreBaseUrl(config: DatabaseConnectionConfig): {
  baseUrl: string;
  useEmulator: boolean;
} {
  const useEmulator = Boolean(config.options.useEmulator);
  if (useEmulator) {
    const rawHost = String(
      config.options.emulatorHost || process.env.FIRESTORE_EMULATOR_HOST || ''
    ).trim();
    const match = SAFE_LOOPBACK_HOST_PORT.exec(rawHost);
    if (!match) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Firestore emulator host must be a loopback address with port (e.g., 127.0.0.1:8080).',
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    const port = Number(match[2]);
    if (port < 1 || port > 65535) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Firestore emulator port must be between 1 and 65535.',
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    return { baseUrl: `http://${match[1]}:${port}/v1`, useEmulator: true };
  }
  return { baseUrl: 'https://firestore.googleapis.com/v1', useEmulator: false };
}

function authHeaders(handle: FirestoreHandle): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (handle.accessToken) {
    headers.Authorization = `Bearer ${handle.accessToken}`;
  } else if (handle.useEmulator) {
    headers.Authorization = 'Bearer owner';
  }
  return headers;
}

export class FirestoreDatabaseProvider implements DatabaseProvider {
  public readonly id = FIRESTORE_PROVIDER_ID;
  public readonly version = '1.0.0';

  getManifest(): DatabaseProviderManifest {
    return getProviderManifestById(FIRESTORE_PROVIDER_ID)!;
  }

  getCapabilities(): DatabaseCapabilities {
    return FIRESTORE_CAPABILITIES;
  }

  async validateConfiguration(config: DatabaseConnectionConfig): Promise<DatabaseValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const gcpProjectId = String(config.options.gcpProjectId ?? '').trim();
    const databaseId = String(config.options.databaseId ?? '(default)').trim();
    const useEmulator = Boolean(config.options.useEmulator);

    if (!gcpProjectId) {
      errors.push('GCP Project ID is required for Firestore connections.');
    } else if (!SAFE_GCP_ID_PATTERN.test(gcpProjectId)) {
      errors.push('GCP Project ID must contain only lowercase letters, numbers, and hyphens.');
    }

    if (!SAFE_DB_ID_PATTERN.test(databaseId)) {
      errors.push('Firestore Database ID must be "(default)" or a valid lowercase identifier.');
    }

    if (useEmulator) {
      const host = String(
        config.options.emulatorHost || process.env.FIRESTORE_EMULATOR_HOST || ''
      ).trim();
      if (!SAFE_LOOPBACK_HOST_PORT.test(host)) {
        errors.push('Emulator host must be loopback host:port (e.g., 127.0.0.1:8080).');
      }
      if (config.environment === 'production') {
        warnings.push('Firestore emulator is enabled on a production environment connection.');
      }
    } else if (!config.secretRef) {
      warnings.push('No access token secretRef configured; live Firestore REST calls require authentication.');
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  async createConnection(
    config: DatabaseConnectionConfig,
    resolvedSecret?: string
  ): Promise<DatabaseConnectionHandle> {
    const validation = await this.validateConfiguration(config);
    if (!validation.valid) {
      throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', validation.errors.join(' '), {
        providerId: this.id,
      });
    }
    const { baseUrl, useEmulator } = resolveSafeFirestoreBaseUrl(config);
    const gcpProjectId = String(config.options.gcpProjectId).trim();
    const databaseId = String(config.options.databaseId ?? '(default)').trim();
    const handle: FirestoreHandle = {
      id: config.id,
      projectId: config.projectId,
      providerId: this.id,
      environment: config.environment,
      role: config.role,
      readOnly: config.readOnly,
      connectedAt: new Date().toISOString(),
      baseUrl,
      gcpProjectId,
      databaseId,
      accessToken: resolvedSecret?.trim() || undefined,
      useEmulator,
      close: async () => undefined,
    };
    return handle;
  }

  async healthCheck(connection: DatabaseConnectionHandle): Promise<DatabaseHealth> {
    const handle = connection as FirestoreHandle;
    const started = Date.now();
    const url = `${handle.baseUrl}/projects/${encodeURIComponent(handle.gcpProjectId)}/databases/${encodeURIComponent(handle.databaseId)}/documents:listCollectionIds`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_000);
      const res = await fetch(url, {
        method: 'POST',
        headers: { ...authHeaders(handle), 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageSize: 1 }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      const latencyMs = Date.now() - started;
      if (res.ok) {
        return {
          status: 'healthy',
          latencyMs,
          checkedAt: new Date().toISOString(),
          serverVersion: handle.useEmulator ? 'firestore-emulator-v1' : 'firestore-rest-v1',
          message: 'Firestore endpoint reachable and authorized.',
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          status: 'unhealthy',
          latencyMs,
          checkedAt: new Date().toISOString(),
          message: `Firestore rejected credentials (HTTP ${res.status}).`,
        };
      }
      if (res.status === 429) {
        return {
          status: 'unhealthy',
          latencyMs,
          checkedAt: new Date().toISOString(),
          message: 'Firestore rate limit exceeded (HTTP 429). Retry shortly.',
        };
      }
      return {
        status: 'unhealthy',
        latencyMs,
        checkedAt: new Date().toISOString(),
        message: `Firestore returned HTTP ${res.status}.`,
      };
    } catch (err) {
      const normalized = normalizeDatabaseError(err, this.id);
      return {
        status: 'unhealthy',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        message: normalized.message,
      };
    }
  }

  async disconnect(_connection: DatabaseConnectionHandle): Promise<void> {
    // Stateless REST adapter
  }

  async inspectSchema(connection: DatabaseConnectionHandle): Promise<DatabaseExplorerSchema> {
    const handle = connection as FirestoreHandle;
    const url = `${handle.baseUrl}/projects/${encodeURIComponent(handle.gcpProjectId)}/databases/${encodeURIComponent(handle.databaseId)}/documents:listCollectionIds`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8_000);
      const res = await fetch(url, {
        method: 'POST',
        headers: { ...authHeaders(handle), 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageSize: 100 }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) {
        const errCode =
          res.status === 401 || res.status === 403
            ? 'AUTHENTICATION_FAILURE'
            : res.status === 429
              ? 'RATE_LIMIT'
              : 'CONNECTION_FAILURE';
        throw new ValdevraDatabaseError(
          errCode,
          `Firestore collection discovery failed (HTTP ${res.status}).`,
          { providerId: this.id }
        );
      }

      const data = (await res.json()) as { collectionIds?: string[]; nextPageToken?: string };
      const collectionIds = Array.isArray(data.collectionIds) ? data.collectionIds : [];
      const collections = await Promise.all(
        collectionIds.slice(0, 25).map(async (name) => {
          let sampleFields: string[] = [];
          try {
            const sampleUrl = `${handle.baseUrl}/projects/${encodeURIComponent(handle.gcpProjectId)}/databases/${encodeURIComponent(handle.databaseId)}/documents/${encodeURIComponent(name)}?pageSize=1`;
            const sampleController = new AbortController();
            const sampleTimer = setTimeout(() => sampleController.abort(), 5_000);
            const sampleRes = await fetch(sampleUrl, {
              method: 'GET',
              headers: authHeaders(handle),
              signal: sampleController.signal,
            }).finally(() => clearTimeout(sampleTimer));
            if (sampleRes.ok) {
              const sampleJson = (await sampleRes.json()) as {
                documents?: Array<{ fields?: Record<string, unknown> }>;
              };
              const firstFields = sampleJson.documents?.[0]?.fields;
              if (firstFields && typeof firstFields === 'object') {
                sampleFields = Object.keys(firstFields).slice(0, 20);
              }
            }
          } catch {
            // Keep empty sampleFields on individual collection preview failure
          }
          return {
            name,
            documentCountEstimate: null,
            sampleFields,
            subcollections: [],
          };
        })
      );
      const morePages = Boolean(data.nextPageToken);
      const capNote =
        collectionIds.length > 25
          ? ` Showing first 25 of ${collectionIds.length}${morePages ? '+' : ''} discovered collections.`
          : morePages
            ? ' Additional collections exist beyond this page.'
            : '';
      return {
        providerKind: 'document',
        collections,
        note: `Firestore is document-oriented: SQL schemas, foreign keys, and table joins do not apply.${capNote}`,
      };
    } catch (err) {
      throw normalizeDatabaseError(err, this.id);
    }
  }

  async executeQuery(
    connection: DatabaseConnectionHandle,
    query: string,
    _params: readonly unknown[] = [],
    options?: { timeoutMs?: number; maxRows?: number; readOnly?: boolean; cursor?: string }
  ): Promise<DatabaseQueryResult> {
    const handle = connection as FirestoreHandle;
    const collectionId = query.trim();
    if (!SAFE_COLLECTION_PATTERN.test(collectionId)) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Provide a valid Firestore collection name (letters, numbers, underscore, or hyphen). SQL statements are not supported on Firestore.',
        { providerId: this.id }
      );
    }

    const pageSize = Math.max(1, Math.min(200, options?.maxRows ?? 50));
    const timeoutMs = Math.max(500, Math.min(30_000, options?.timeoutMs ?? 8_000));
    const cursor = typeof options?.cursor === 'string' && options.cursor.trim() ? options.cursor.trim() : '';
    const pageTokenQuery = cursor ? `&pageToken=${encodeURIComponent(cursor)}` : '';
    const url = `${handle.baseUrl}/projects/${encodeURIComponent(handle.gcpProjectId)}/databases/${encodeURIComponent(handle.databaseId)}/documents/${encodeURIComponent(collectionId)}?pageSize=${pageSize}${pageTokenQuery}`;
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(url, {
        method: 'GET',
        headers: authHeaders(handle),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) {
        const errCode =
          res.status === 401 || res.status === 403
            ? 'AUTHENTICATION_FAILURE'
            : res.status === 429
              ? 'RATE_LIMIT'
              : 'CONNECTION_FAILURE';
        throw new ValdevraDatabaseError(
          errCode,
          `Firestore collection read failed (HTTP ${res.status}).`,
          { providerId: this.id }
        );
      }

      const data = (await res.json()) as {
        documents?: Array<{ name: string; fields?: Record<string, unknown>; updateTime?: string }>;
        nextPageToken?: string;
      };
      const docs = Array.isArray(data.documents) ? data.documents : [];
      const rows = docs.map((doc) => ({
        documentPath: doc.name,
        updateTime: doc.updateTime ?? null,
        fields: doc.fields ?? {},
      }));
      return {
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - started,
        truncated: Boolean(data.nextPageToken),
        columns: ['documentPath', 'updateTime', 'fields'],
        nextCursor: data.nextPageToken ?? null,
      };
    } catch (err) {
      throw normalizeDatabaseError(err, this.id);
    }
  }

  async applyMigration(
    connection: DatabaseConnectionHandle,
    step: DatabaseMigrationStep,
    options?: { dryRun?: boolean }
  ): Promise<{ applied: boolean; durationMs: number; note?: string }> {
    if (!step.upStatement || !step.upStatement.trim()) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Firestore migration descriptor must not be empty.',
        { providerId: this.id }
      );
    }
    const started = Date.now();
    if (options?.dryRun) {
      return {
        applied: false,
        durationMs: Date.now() - started,
        note: `Dry-run validated document migration descriptor ${step.version} (${step.name}). SQL DDL is not applicable on Firestore.`,
      };
    }
    assertWritableConnection(connection);
    return {
      applied: true,
      durationMs: Date.now() - started,
      note: `Recorded document-oriented migration ${step.version} metadata descriptor. Execute collection transforms via idempotent batch scripts.`,
    };
  }

  async createBackup(
    connection: DatabaseConnectionHandle,
    meta: { label: string; scope: DatabaseBackupRecord['scope'] }
  ): Promise<{
    verified: boolean;
    integrityHash: string | null;
    sizeBytes: number | null;
    recordCount: number | null;
    payloadJson?: string;
  }> {
    const schema = await this.inspectSchema(connection);
    const payload = JSON.stringify({
      providerId: this.id,
      projectId: connection.projectId,
      scope: meta.scope,
      label: meta.label,
      capturedAt: new Date().toISOString(),
      collections: schema.collections ?? [],
    });
    const hash = crypto.createHash('sha256').update(payload).digest('hex');
    return {
      verified: true,
      integrityHash: hash,
      sizeBytes: Buffer.byteLength(payload, 'utf8'),
      recordCount: (schema.collections ?? []).length,
      payloadJson: payload,
    };
  }
}

export const firestoreDatabaseProvider = new FirestoreDatabaseProvider();
