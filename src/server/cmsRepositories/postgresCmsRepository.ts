import { ValdevraDatabaseError } from '../../valdevra/database.ts';
import { POSTGRES_PROVIDER_ID } from '../../plugins/valdevra-multi-database/core/providerCatalog.ts';
import type {
  CmsContentRecord,
  CmsMediaMetadataRecord,
  CmsMemberRecord,
  CmsSettingsRecord,
  ProjectCmsRepository,
} from './types.ts';

export interface PgQueryResultLike {
  rows: Array<Record<string, unknown>>;
}

export interface PgQueryExecutor {
  query: (text: string, values?: unknown[]) => Promise<PgQueryResultLike>;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS valdevra_cms_content (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    type_id TEXT NOT NULL,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    status TEXT NOT NULL,
    excerpt TEXT,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (project_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS valdevra_cms_settings (
    project_id TEXT PRIMARY KEY,
    active_theme_id TEXT NOT NULL,
    enabled_plugins JSONB NOT NULL DEFAULT '[]'::jsonb,
    site_title TEXT NOT NULL,
    tagline TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS valdevra_cms_members (
    project_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    added_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (project_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS valdevra_cms_media_meta (
    project_id TEXT NOT NULL,
    id TEXT NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,
    alt_text TEXT,
    storage_path TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (project_id, id)
  )`,
] as const;

export class PostgresCmsRepository implements ProjectCmsRepository {
  public readonly providerId = POSTGRES_PROVIDER_ID;
  public readonly projectId: string;
  private readonly executor: PgQueryExecutor;
  private readonly readOnly: boolean;

  constructor(options: { projectId: string; executor: PgQueryExecutor; readOnly?: boolean }) {
    this.projectId = options.projectId;
    this.executor = options.executor;
    this.readOnly = Boolean(options.readOnly);
  }

  private assertWritable() {
    if (this.readOnly) {
      throw new ValdevraDatabaseError(
        'READ_ONLY_VIOLATION',
        `Cannot write CMS data to read-only PostgreSQL connection for project "${this.projectId}".`,
        { providerId: POSTGRES_PROVIDER_ID }
      );
    }
  }

  async ensureSchema(): Promise<void> {
    this.assertWritable();
    for (const stmt of SCHEMA_STATEMENTS) {
      await this.executor.query(stmt);
    }
  }

  async listContent(): Promise<CmsContentRecord[]> {
    const res = await this.executor.query(
      `SELECT project_id, id, type_id, title, slug, status, excerpt, updated_at
       FROM valdevra_cms_content
       WHERE project_id = $1
       ORDER BY updated_at DESC`,
      [this.projectId]
    );
    return res.rows.map((r) => ({
      projectId: String(r.project_id),
      id: String(r.id),
      typeId: String(r.type_id),
      title: String(r.title),
      slug: String(r.slug),
      status: r.status === 'draft' ? 'draft' : 'published',
      excerpt: typeof r.excerpt === 'string' ? r.excerpt : undefined,
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    }));
  }

  async upsertContent(record: CmsContentRecord): Promise<void> {
    this.assertWritable();
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Content record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: POSTGRES_PROVIDER_ID }
      );
    }
    await this.executor.query(
      `INSERT INTO valdevra_cms_content (project_id, id, type_id, title, slug, status, excerpt, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (project_id, id) DO UPDATE SET
         type_id = EXCLUDED.type_id,
         title = EXCLUDED.title,
         slug = EXCLUDED.slug,
         status = EXCLUDED.status,
         excerpt = EXCLUDED.excerpt,
         updated_at = EXCLUDED.updated_at`,
      [
        this.projectId,
        record.id,
        record.typeId,
        record.title,
        record.slug,
        record.status,
        record.excerpt ?? null,
        record.updatedAt,
      ]
    );
  }

  async deleteContent(id: string): Promise<void> {
    this.assertWritable();
    await this.executor.query(
      `DELETE FROM valdevra_cms_content WHERE project_id = $1 AND id = $2`,
      [this.projectId, id]
    );
  }

  async getSettings(): Promise<CmsSettingsRecord | null> {
    const res = await this.executor.query(
      `SELECT project_id, active_theme_id, enabled_plugins, site_title, tagline, updated_at
       FROM valdevra_cms_settings
       WHERE project_id = $1`,
      [this.projectId]
    );
    const r = res.rows[0];
    if (!r) return null;
    const rawPlugins = Array.isArray(r.enabled_plugins)
      ? r.enabled_plugins
      : typeof r.enabled_plugins === 'string'
        ? (JSON.parse(r.enabled_plugins) as unknown[])
        : [];
    return {
      projectId: String(r.project_id),
      activeThemeId: String(r.active_theme_id),
      enabledPlugins: rawPlugins.map(String),
      siteTitle: String(r.site_title),
      tagline: String(r.tagline),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    };
  }

  async saveSettings(record: CmsSettingsRecord): Promise<void> {
    this.assertWritable();
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Settings record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: POSTGRES_PROVIDER_ID }
      );
    }
    await this.executor.query(
      `INSERT INTO valdevra_cms_settings (project_id, active_theme_id, enabled_plugins, site_title, tagline, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6)
       ON CONFLICT (project_id) DO UPDATE SET
         active_theme_id = EXCLUDED.active_theme_id,
         enabled_plugins = EXCLUDED.enabled_plugins,
         site_title = EXCLUDED.site_title,
         tagline = EXCLUDED.tagline,
         updated_at = EXCLUDED.updated_at`,
      [
        this.projectId,
        record.activeThemeId,
        JSON.stringify(record.enabledPlugins),
        record.siteTitle,
        record.tagline,
        record.updatedAt,
      ]
    );
  }

  async listMembers(): Promise<CmsMemberRecord[]> {
    const res = await this.executor.query(
      `SELECT project_id, user_id, role_id, added_at
       FROM valdevra_cms_members
       WHERE project_id = $1
       ORDER BY added_at ASC`,
      [this.projectId]
    );
    return res.rows.map((r) => ({
      projectId: String(r.project_id),
      userId: String(r.user_id),
      roleId: String(r.role_id),
      addedAt: r.added_at instanceof Date ? r.added_at.toISOString() : String(r.added_at),
    }));
  }

  async upsertMember(record: CmsMemberRecord): Promise<void> {
    this.assertWritable();
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Member record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: POSTGRES_PROVIDER_ID }
      );
    }
    await this.executor.query(
      `INSERT INTO valdevra_cms_members (project_id, user_id, role_id, added_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (project_id, user_id) DO UPDATE SET
         role_id = EXCLUDED.role_id,
         added_at = EXCLUDED.added_at`,
      [this.projectId, record.userId, record.roleId, record.addedAt]
    );
  }

  async deleteMember(userId: string): Promise<void> {
    this.assertWritable();
    await this.executor.query(
      `DELETE FROM valdevra_cms_members WHERE project_id = $1 AND user_id = $2`,
      [this.projectId, userId]
    );
  }

  async listMedia(): Promise<CmsMediaMetadataRecord[]> {
    const res = await this.executor.query(
      `SELECT project_id, id, filename, mime_type, size_bytes, alt_text, storage_path, updated_at
       FROM valdevra_cms_media_meta
       WHERE project_id = $1
       ORDER BY updated_at DESC`,
      [this.projectId]
    );
    return res.rows.map((r) => ({
      projectId: String(r.project_id),
      id: String(r.id),
      filename: String(r.filename),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes ?? 0),
      altText: typeof r.alt_text === 'string' ? r.alt_text : undefined,
      storagePath: String(r.storage_path),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    }));
  }

  async upsertMedia(record: CmsMediaMetadataRecord): Promise<void> {
    this.assertWritable();
    if (record.projectId !== this.projectId) {
      throw new ValdevraDatabaseError(
        'PERMISSION_DENIED',
        `Media record project "${record.projectId}" does not match repository scope "${this.projectId}".`,
        { providerId: POSTGRES_PROVIDER_ID }
      );
    }
    await this.executor.query(
      `INSERT INTO valdevra_cms_media_meta (project_id, id, filename, mime_type, size_bytes, alt_text, storage_path, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (project_id, id) DO UPDATE SET
         filename = EXCLUDED.filename,
         mime_type = EXCLUDED.mime_type,
         size_bytes = EXCLUDED.size_bytes,
         alt_text = EXCLUDED.alt_text,
         storage_path = EXCLUDED.storage_path,
         updated_at = EXCLUDED.updated_at`,
      [
        this.projectId,
        record.id,
        record.filename,
        record.mimeType,
        record.sizeBytes,
        record.altText ?? null,
        record.storagePath,
        record.updatedAt,
      ]
    );
  }

  async deleteMedia(id: string): Promise<void> {
    this.assertWritable();
    await this.executor.query(
      `DELETE FROM valdevra_cms_media_meta WHERE project_id = $1 AND id = $2`,
      [this.projectId, id]
    );
  }
}
