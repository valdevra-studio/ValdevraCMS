import { ValdevraDatabaseError, normalizeDatabaseError } from '../../valdevra/database.ts';
import { FIRESTORE_PROVIDER_ID } from '../../plugins/valdevra-multi-database/core/providerCatalog.ts';
import {
  hasForbiddenRepositoryKey,
  type CmsContentRecord,
  type CmsMediaMetadataRecord,
  type CmsMemberRecord,
  type CmsSettingsRecord,
  type ProjectCmsRepository,
} from './types.ts';
import { resolveEffectiveStudioVar } from '../runtimeEnvConfig.ts';

const SAFE_LOOPBACK_HOST_PORT = /^(127\.0\.0\.1|localhost|\[::1\]):(\d{2,5})$/;
const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,128}$/;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function encodeValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number' && Number.isFinite(value)) return { integerValue: String(Math.trunc(value)) };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => encodeValue(item)) } };
  }
  return { stringValue: String(value) };
}

function decodeFields(fields: Record<string, FirestoreValue> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [key, val] of Object.entries(fields)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof val.stringValue === 'string') out[key] = val.stringValue;
    else if (typeof val.integerValue === 'string') out[key] = Number(val.integerValue);
    else if (typeof val.booleanValue === 'boolean') out[key] = val.booleanValue;
    else if (val.nullValue === null) out[key] = undefined;
    else if (val.arrayValue?.values) {
      out[key] = val.arrayValue.values.map((v) => v.stringValue ?? v.integerValue ?? v.booleanValue ?? '');
    }
  }
  return out;
}

function resolveBaseUrl(options: { useEmulator?: boolean; emulatorHost?: string }): string {
  if (options.useEmulator) {
    const rawHost = String(options.emulatorHost || resolveEffectiveStudioVar('FIRESTORE_EMULATOR_HOST') || '').trim();
    const match = SAFE_LOOPBACK_HOST_PORT.exec(rawHost);
    if (!match) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Firestore emulator host must be a loopback host:port (e.g., 127.0.0.1:8080).',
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
    return `http://${match[1]}:${port}/v1`;
  }
  return 'https://firestore.googleapis.com/v1';
}

export class FirestoreCmsRepository implements ProjectCmsRepository {
  public readonly providerId = FIRESTORE_PROVIDER_ID;
  public readonly projectId: string;
  private readonly baseUrl: string;
  private readonly gcpProjectId: string;
  private readonly databaseId: string;
  private readonly accessToken?: string;
  private readonly useEmulator: boolean;
  private readonly readOnly: boolean;

  constructor(options: {
    projectId: string;
    gcpProjectId: string;
    databaseId?: string;
    accessToken?: string;
    useEmulator?: boolean;
    emulatorHost?: string;
    readOnly?: boolean;
  }) {
    if (!SAFE_SEGMENT.test(options.projectId)) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        `Invalid project ID "${options.projectId}" for Firestore path isolation.`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    this.projectId = options.projectId;
    this.gcpProjectId = options.gcpProjectId;
    this.databaseId = options.databaseId || '(default)';
    this.useEmulator = Boolean(options.useEmulator);
    this.accessToken = options.accessToken;
    this.readOnly = Boolean(options.readOnly);
    this.baseUrl = resolveBaseUrl({ useEmulator: this.useEmulator, emulatorHost: options.emulatorHost });
  }

  private get rootDocumentsUrl(): string {
    return `${this.baseUrl}/projects/${encodeURIComponent(this.gcpProjectId)}/databases/${encodeURIComponent(this.databaseId)}/documents/valdevra_projects/${encodeURIComponent(this.projectId)}`;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (this.accessToken) h.Authorization = `Bearer ${this.accessToken}`;
    else if (this.useEmulator) h.Authorization = 'Bearer owner';
    return h;
  }

  private assertWritable(record?: unknown) {
    if (this.readOnly) {
      throw new ValdevraDatabaseError(
        'READ_ONLY_VIOLATION',
        `Cannot write CMS data to read-only Firestore connection for project "${this.projectId}".`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    if (record !== undefined && hasForbiddenRepositoryKey(record)) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'Forbidden prototype property rejected in Firestore CMS record.',
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
  }

  private assertSafeDocId(id: string) {
    if (!SAFE_SEGMENT.test(id)) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        `Invalid Firestore document ID "${id}".`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs = 8_000
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      throw normalizeDatabaseError(err, FIRESTORE_PROVIDER_ID);
    } finally {
      clearTimeout(timer);
    }
  }

  private mapHttpError(status: number, context: string): ValdevraDatabaseError {
    const code =
      status === 401 || status === 403
        ? 'AUTHENTICATION_FAILURE'
        : status === 429
          ? 'RATE_LIMIT'
          : 'PROVIDER_UNAVAILABLE';
    return new ValdevraDatabaseError(
      code,
      `${context} failed with HTTP ${status}.`,
      { providerId: FIRESTORE_PROVIDER_ID, status }
    );
  }

  private async listCollectionDocs(subcollection: string): Promise<FirestoreDocument[]> {
    const docs: FirestoreDocument[] = [];
    let pageToken = '';
    for (let page = 0; page < 20; page++) {
      const qs = new URLSearchParams({ pageSize: '100' });
      if (pageToken) qs.set('pageToken', pageToken);
      const res = await this.fetchWithTimeout(`${this.rootDocumentsUrl}/${subcollection}?${qs.toString()}`, {
        headers: this.headers(),
      });
      if (res.status === 404) return [];
      if (!res.ok) {
        throw this.mapHttpError(res.status, `Firestore list "${subcollection}"`);
      }
      const data = (await res.json()) as { documents?: FirestoreDocument[]; nextPageToken?: string };
      docs.push(...(data.documents ?? []));
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    return docs;
  }

  private async putDoc(subcollection: string, docId: string, rawFields: Record<string, unknown>): Promise<void> {
    this.assertWritable(rawFields);
    this.assertSafeDocId(docId);
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(rawFields)) {
      fields[k] = encodeValue(v);
    }
    const res = await this.fetchWithTimeout(`${this.rootDocumentsUrl}/${subcollection}/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      headers: this.headers(),
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) {
      throw this.mapHttpError(res.status, `Firestore upsert "${subcollection}/${docId}"`);
    }
  }

  private async deleteDoc(subcollection: string, docId: string): Promise<void> {
    this.assertWritable();
    this.assertSafeDocId(docId);
    const res = await this.fetchWithTimeout(`${this.rootDocumentsUrl}/${subcollection}/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      headers: this.headers(),
    });
    if (!res.ok && res.status !== 404) {
      throw this.mapHttpError(res.status, `Firestore delete "${subcollection}/${docId}"`);
    }
  }

  async ensureSchema(): Promise<void> {
    // Firestore is schemaless; subcollections are created implicitly on first write.
  }

  async listContent(): Promise<CmsContentRecord[]> {
    const docs = await this.listCollectionDocs('cms_content');
    return docs.map((d) => {
      const f = decodeFields(d.fields);
      return {
        projectId: String(f.projectId ?? this.projectId),
        id: String(f.id ?? d.name?.split('/').pop() ?? ''),
        typeId: String(f.typeId ?? 'page'),
        title: String(f.title ?? 'Untitled'),
        slug: String(f.slug ?? '/'),
        status: f.status === 'draft' ? 'draft' : 'published',
        excerpt: typeof f.excerpt === 'string' ? f.excerpt : undefined,
        updatedAt: String(f.updatedAt ?? new Date(0).toISOString()),
      };
    });
  }

  async upsertContent(record: CmsContentRecord): Promise<void> {
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Content record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    await this.putDoc('cms_content', record.id, { ...record });
  }

  async deleteContent(id: string): Promise<void> {
    await this.deleteDoc('cms_content', id);
  }

  async getSettings(): Promise<CmsSettingsRecord | null> {
    const res = await this.fetchWithTimeout(`${this.rootDocumentsUrl}/cms_settings/default`, {
      headers: this.headers(),
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw this.mapHttpError(res.status, 'Firestore settings read');
    }
    const doc = (await res.json()) as FirestoreDocument;
    const f = decodeFields(doc.fields);
    return {
      projectId: String(f.projectId ?? this.projectId),
      activeThemeId: String(f.activeThemeId ?? 'valdevra-core-theme'),
      enabledPlugins: Array.isArray(f.enabledPlugins) ? f.enabledPlugins.map(String) : [],
      siteTitle: String(f.siteTitle ?? ''),
      tagline: String(f.tagline ?? ''),
      updatedAt: String(f.updatedAt ?? new Date(0).toISOString()),
    };
  }

  async saveSettings(record: CmsSettingsRecord): Promise<void> {
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Settings record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    await this.putDoc('cms_settings', 'default', { ...record });
  }

  async listMembers(): Promise<CmsMemberRecord[]> {
    const docs = await this.listCollectionDocs('cms_members');
    return docs.map((d) => {
      const f = decodeFields(d.fields);
      return {
        projectId: String(f.projectId ?? this.projectId),
        userId: String(f.userId ?? d.name?.split('/').pop() ?? ''),
        roleId: String(f.roleId ?? 'viewer'),
        addedAt: String(f.addedAt ?? new Date(0).toISOString()),
      };
    });
  }

  async upsertMember(record: CmsMemberRecord): Promise<void> {
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Member record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    await this.putDoc('cms_members', record.userId, { ...record });
  }

  async deleteMember(userId: string): Promise<void> {
    await this.deleteDoc('cms_members', userId);
  }

  async listMedia(): Promise<CmsMediaMetadataRecord[]> {
    const docs = await this.listCollectionDocs('media_metadata');
    return docs.map((d) => {
      const f = decodeFields(d.fields);
      return {
        projectId: String(f.projectId ?? this.projectId),
        id: String(f.id ?? d.name?.split('/').pop() ?? ''),
        filename: String(f.filename ?? ''),
        mimeType: String(f.mimeType ?? 'application/octet-stream'),
        sizeBytes: Number(f.sizeBytes ?? 0),
        altText: typeof f.altText === 'string' ? f.altText : undefined,
        storagePath: String(f.storagePath ?? ''),
        updatedAt: String(f.updatedAt ?? new Date(0).toISOString()),
      };
    });
  }

  async upsertMedia(record: CmsMediaMetadataRecord): Promise<void> {
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Media record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: FIRESTORE_PROVIDER_ID }
      );
    }
    await this.putDoc('media_metadata', record.id, { ...record });
  }

  async deleteMedia(id: string): Promise<void> {
    await this.deleteDoc('media_metadata', id);
  }
}
