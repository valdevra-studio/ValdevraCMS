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
import { resolveEffectiveStudioVar } from '../runtimeEnvConfig.ts';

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
      config.options.emulatorHost || resolveEffectiveStudioVar('FIRESTORE_EMULATOR_HOST') || ''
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
        config.options.emulatorHost || resolveEffectiveStudioVar('FIRESTORE_EMULATOR_HOST') || ''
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
    const handle = connection as FirestoreHandle;
    const raw = step.upStatement?.trim() ?? '';
    if (!raw) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Firestore migration descriptor must not be empty.',
        { providerId: this.id }
      );
    }
    const started = Date.now();
    const dryRun = Boolean(options?.dryRun);
    if (!dryRun) {
      assertWritableConnection(handle);
    }

    // Parse optional executable JSON backfill-field transform
    const parsedTransform = parseFirestoreBackfillTransform(raw);
    if (!parsedTransform) {
      return {
        applied: false,
        durationMs: Date.now() - started,
        note: dryRun
          ? `Dry-run validated metadata descriptor ${step.version} (${step.name}). SQL DDL is not applicable on Firestore.`
          : `Validated descriptor ${step.version} as metadata only — no Firestore documents were modified. Supply a JSON backfill-field transform to execute directly.`,
      };
    }

    const { collection, defaults } = parsedTransform;
    const defaultKeys = Object.keys(defaults);
    const listUrl = `${handle.baseUrl}/projects/${encodeURIComponent(handle.gcpProjectId)}/databases/${encodeURIComponent(handle.databaseId)}/documents/${encodeURIComponent(collection)}?pageSize=100`;
    try {
      const listController = new AbortController();
      const listTimer = setTimeout(() => listController.abort(), 8_000);
      const listRes = await fetch(listUrl, {
        method: 'GET',
        headers: authHeaders(handle),
        signal: listController.signal,
      }).finally(() => clearTimeout(listTimer));

      if (!listRes.ok) {
        const errCode =
          listRes.status === 401 || listRes.status === 403
            ? 'AUTHENTICATION_FAILURE'
            : listRes.status === 429
              ? 'RATE_LIMIT'
              : 'CONNECTION_FAILURE';
        throw new ValdevraDatabaseError(
          errCode,
          `Firestore migration read failed for collection "${collection}" (HTTP ${listRes.status}).`,
          { providerId: this.id }
        );
      }

      const data = (await listRes.json()) as {
        documents?: Array<{ name: string; fields?: Record<string, unknown> }>;
        nextPageToken?: string;
      };
      const docs = Array.isArray(data.documents) ? data.documents : [];
      const pendingUpdates: Array<{ name: string; missingFields: Record<string, unknown> }> = [];
      for (const doc of docs) {
        const existingFields = doc.fields && typeof doc.fields === 'object' ? doc.fields : {};
        const missingFields: Record<string, unknown> = {};
        for (const key of defaultKeys) {
          if (!Object.prototype.hasOwnProperty.call(existingFields, key)) {
            missingFields[key] = encodeFirestoreValue(defaults[key]);
          }
        }
        if (Object.keys(missingFields).length > 0) {
          pendingUpdates.push({ name: doc.name, missingFields });
        }
      }

      const pageNote = data.nextPageToken ? ' (bounded to first 100 documents)' : '';
      if (dryRun) {
        return {
          applied: false,
          durationMs: Date.now() - started,
          note: `Dry-run inspected ${docs.length} document(s) in "${collection}"${pageNote}: ${pendingUpdates.length} document(s) missing field(s) [${defaultKeys.join(', ')}]. No writes executed.`,
        };
      }

      let updatedCount = 0;
      for (const item of pendingUpdates) {
        const fieldKeys = Object.keys(item.missingFields);
        const maskQuery = fieldKeys
          .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
          .join('&');
        const patchUrl = `${handle.baseUrl}/${item.name}?${maskQuery}`;
        const patchController = new AbortController();
        const patchTimer = setTimeout(() => patchController.abort(), 8_000);
        const patchRes = await fetch(patchUrl, {
          method: 'PATCH',
          headers: { ...authHeaders(handle), 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: item.missingFields }),
          signal: patchController.signal,
        }).finally(() => clearTimeout(patchTimer));

        if (!patchRes.ok) {
          const errCode =
            patchRes.status === 401 || patchRes.status === 403
              ? 'AUTHENTICATION_FAILURE'
              : patchRes.status === 429
                ? 'RATE_LIMIT'
                : 'MIGRATION_FAILURE';
          throw new ValdevraDatabaseError(
            errCode,
            `Firestore backfill patch failed after updating ${updatedCount} document(s) (HTTP ${patchRes.status}).`,
            { providerId: this.id }
          );
        }
        updatedCount += 1;
      }

      return {
        applied: true,
        durationMs: Date.now() - started,
        note: `Applied idempotent backfill-field migration ${step.version} on "${collection}"${pageNote}: updated ${updatedCount} of ${docs.length} inspected document(s).`,
      };
    } catch (err) {
      throw normalizeDatabaseError(err, this.id);
    }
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
    note?: string;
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
    const colCount = (schema.collections ?? []).length;
    const scopeNote =
      meta.scope === 'collections' || meta.scope === 'schema'
        ? `Collection discovery & sample field metadata snapshot captured (${colCount} collection(s)).`
        : `Collection metadata snapshot captured for requested scope "${meta.scope}" (${colCount} collection(s)). Full document dumps require managed Firestore export.`;
    return {
      verified: true,
      integrityHash: hash,
      sizeBytes: Buffer.byteLength(payload, 'utf8'),
      recordCount: colCount,
      payloadJson: payload,
      note: scopeNote,
    };
  }
}

const SAFE_FIELD_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;
const FORBIDDEN_TRANSFORM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

type FirestoreScalar = string | number | boolean | null;

function encodeFirestoreValue(value: FirestoreScalar): Record<string, unknown> {
  if (value === null) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  return { stringValue: value };
}

function parseFirestoreBackfillTransform(
  raw: string
): { collection: string; defaults: Record<string, FirestoreScalar> } | null {
  if (!raw.startsWith('{')) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw, (key, value) => {
      if (FORBIDDEN_TRANSFORM_KEYS.has(key)) {
        throw new ValdevraDatabaseError(
          'DATA_VALIDATION_FAILURE',
          `Forbidden JSON property "${key}" in Firestore migration transform.`,
          { providerId: FIRESTORE_PROVIDER_ID }
        );
      }
      return value;
    });
  } catch (err) {
    if (err instanceof ValdevraDatabaseError) throw err;
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.operation !== 'backfill-field') return null;
  const collection = typeof obj.collection === 'string' ? obj.collection.trim() : '';
  if (!SAFE_COLLECTION_PATTERN.test(collection)) {
    throw new ValdevraDatabaseError(
      'DATA_VALIDATION_FAILURE',
      'Firestore backfill-field transform requires a valid collection name.',
      { providerId: FIRESTORE_PROVIDER_ID }
    );
  }
  if (!obj.defaults || typeof obj.defaults !== 'object' || Array.isArray(obj.defaults)) {
    throw new ValdevraDatabaseError(
      'DATA_VALIDATION_FAILURE',
      'Firestore backfill-field transform requires a "defaults" object.',
      { providerId: FIRESTORE_PROVIDER_ID }
    );
  }
  const entries = Object.entries(obj.defaults as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 20) {
    throw new ValdevraDatabaseError(
      'DATA_VALIDATION_FAILURE',
      'Firestore backfill-field "defaults" must contain between 1 and 20 fields.',
      { providerId: FIRESTORE_PROVIDER_ID }
    );
  }
  const defaults: Record<string, FirestoreScalar> = {};
  for (const [key, val] of entries) {
    if (!SAFE_FIELD_NAME_PATTERN.test(key)) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        `Invalid Firestore field name "${key}" in backfill-field defaults.`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    if (
      val !== null &&
      typeof val !== 'string' &&
      typeof val !== 'boolean' &&
      (typeof val !== 'number' || !Number.isFinite(val))
    ) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        `Firestore backfill-field value for "${key}" must be a string, finite number, boolean, or null.`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    defaults[key] = val as FirestoreScalar;
  }
  return { collection, defaults };
}

export const firestoreDatabaseProvider = new FirestoreDatabaseProvider();
