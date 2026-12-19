import { ContentTypeRegistry } from '@valdevra-cms/content-types';
import { findDueScheduledEntries } from '@valdevra-cms/scheduler';
import {
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  paginateContentEntries,
  slugify,
  type IValdevraDataAdapter,
  type ValdevraBlockInstance,
  type ValdevraContentEntry,
  type ValdevraContentQueryFilter,
  type ValdevraContentRevision,
  type ValdevraContentStatus,
  type ValdevraPaginatedQueryOptions,
  type ValdevraPaginatedResult,
  type ValdevraPersistedState,
} from '@valdevra-cms/shared';

export * from './review.js';

export interface CreateContentInput {
  id?: string;
  typeId?: string;
  type?: string;
  title: string;
  slug?: string;
  status?: ValdevraContentStatus;
  scheduledAt?: string;
  publishedAt?: string;
  authorId?: string;
  fields?: Record<string, unknown>;
  blocks?: ValdevraBlockInstance[];
  i18n?: ValdevraContentEntry['i18n'];
  excerpt?: string;
  body?: string;
  category?: string;
  tags?: string[];
  featuredImage?: string;
  seoTitle?: string;
  seoDescription?: string;
  note?: string;
}

export interface ContentSaveOptions {
  note?: string;
  authorId?: string;
  maxRevisions?: number;
  normalizeLeadingSlash?: boolean;
}

function normalizeFlatFields(input: CreateContentInput): Record<string, unknown> {
  const fields: Record<string, unknown> = structuredClone(input.fields ?? {});
  if (input.excerpt !== undefined) fields.excerpt = input.excerpt;
  if (input.category !== undefined) fields.category = input.category;
  if (input.tags !== undefined) fields.tags = [...input.tags];
  if (input.featuredImage !== undefined) fields.featuredImage = input.featuredImage;
  if (input.seoTitle !== undefined) fields.seoTitle = input.seoTitle;
  if (input.seoDescription !== undefined) fields.seoDescription = input.seoDescription;
  if (input.body !== undefined) fields.body = input.body;
  return fields;
}

function normalizeBlocks(input: CreateContentInput, fallbackBlocks: ValdevraBlockInstance[] = []): ValdevraBlockInstance[] {
  if (Array.isArray(input.blocks)) {
    return structuredClone(input.blocks);
  }
  if (typeof input.body === 'string' && input.body.trim().length > 0) {
    return [
      {
        id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'paragraph',
        data: { text: input.body },
      },
    ];
  }
  return structuredClone(fallbackBlocks);
}

export class ContentService {
  private entries: ValdevraContentEntry[] = [];
  private readonly adapter?: IValdevraDataAdapter;
  private readonly contentTypes: ContentTypeRegistry;
  private seq = 0;

  constructor(
    adapter?: IValdevraDataAdapter,
    contentTypes?: ContentTypeRegistry,
    initialEntries: ReadonlyArray<ValdevraContentEntry> = []
  ) {
    this.adapter = adapter;
    this.contentTypes = contentTypes ?? new ContentTypeRegistry();
    this.entries = structuredClone([...initialEntries]);
  }

  async init(): Promise<ValdevraContentEntry[]> {
    if (!this.adapter) return this.listAll();
    const state = await this.adapter.loadState();
    if (state && Array.isArray(state.entries)) {
      this.entries = structuredClone(state.entries);
    }
    return this.listAll();
  }

  private async persistEntries(): Promise<void> {
    if (!this.adapter) return;
    try {
      const existing = await this.adapter.loadState();
      if (!existing) return;
      const nextState: ValdevraPersistedState = {
        ...existing,
        entries: structuredClone(this.entries),
      };
      await this.adapter.saveState(nextState);
    } catch {
      // Headless adapters can be ephemeral during synchronous unit usage.
    }
  }

  getContentTypeRegistry(): ContentTypeRegistry {
    return this.contentTypes;
  }

  listAll(): ValdevraContentEntry[] {
    return structuredClone(this.entries);
  }

  create(input: CreateContentInput): ValdevraContentEntry {
    const now = new Date().toISOString();
    const typeId = (input.typeId ?? input.type ?? 'post').trim() || 'post';
    const rawSlug = input.slug !== undefined ? input.slug.trim() : slugify(input.title);
    const cleanSlug = rawSlug || slugify(input.title);
    const status: ValdevraContentStatus = input.status ?? 'draft';
    const authorId = input.authorId?.trim() || 'system';
    const id = input.id?.trim() || `entry-${++this.seq}-${Date.now()}`;
    const fields = normalizeFlatFields(input);
    const blocks = normalizeBlocks(input);
    const i18n = structuredClone(input.i18n ?? {});

    const rev: ValdevraContentRevision = {
      id: `rev-${++this.seq}-${Date.now()}`,
      entryId: id,
      version: 1,
      title: input.title,
      slug: cleanSlug,
      status,
      fields: structuredClone(fields),
      blocks: structuredClone(blocks),
      i18n: structuredClone(i18n),
      authorId,
      note: input.note ?? 'Created entry',
      createdAt: now,
    };

    const created: ValdevraContentEntry = {
      id,
      typeId,
      title: input.title,
      slug: cleanSlug,
      status,
      ...(input.scheduledAt ? { scheduledAt: input.scheduledAt } : {}),
      ...(status === 'published' ? { publishedAt: input.publishedAt ?? now } : {}),
      authorId,
      fields,
      blocks,
      i18n,
      revisions: [rev],
      createdAt: now,
      updatedAt: now,
    };

    this.entries.unshift(created);
    void this.persistEntries();
    return structuredClone(created);
  }

  async save(
    input: Partial<ValdevraContentEntry> & Pick<ValdevraContentEntry, 'title'> & { type?: string },
    options: ContentSaveOptions = {}
  ): Promise<ValdevraContentEntry> {
    const now = new Date().toISOString();
    const existing = input.id ? this.entries.find((e) => e.id === input.id) : undefined;
    const typeId = input.typeId ?? input.type ?? existing?.typeId ?? 'post';
    const rawSlug = (input.slug ?? existing?.slug ?? slugify(input.title)).trim();
    const slug = options.normalizeLeadingSlash
      ? rawSlug.startsWith('/')
        ? rawSlug
        : `/${rawSlug || 'entry'}`
      : rawSlug || slugify(input.title);

    const status: ValdevraContentStatus = input.status ?? existing?.status ?? 'draft';
    const fields = input.fields ? structuredClone(input.fields) : structuredClone(existing?.fields ?? {});
    const blocks = input.blocks ? structuredClone(input.blocks) : structuredClone(existing?.blocks ?? []);
    const i18n = input.i18n ? structuredClone(input.i18n) : structuredClone(existing?.i18n ?? {});
    const authorId = input.authorId ?? options.authorId ?? existing?.authorId ?? 'system';
    const id = existing?.id ?? input.id ?? `entry-${++this.seq}-${Date.now()}`;

    const latestVersion = existing?.revisions[0]?.version ?? existing?.revisions.length ?? 0;
    const nextVersion = latestVersion + 1;
    const rev: ValdevraContentRevision = {
      id: `rev-${++this.seq}-${Date.now()}`,
      entryId: id,
      version: nextVersion,
      title: input.title,
      slug,
      status,
      fields: structuredClone(fields),
      blocks: structuredClone(blocks),
      i18n: structuredClone(i18n),
      authorId: options.authorId ?? authorId,
      note: options.note ?? (existing ? 'Content updated' : 'Created entry'),
      createdAt: now,
    };

    const maxRevs = Math.min(100, Math.max(5, Math.floor(options.maxRevisions ?? 25)));
    const revisions = [rev, ...(existing?.revisions ?? [])].slice(0, maxRevs);

    const saved: ValdevraContentEntry = {
      id,
      typeId,
      title: input.title,
      slug,
      status,
      ...(input.scheduledAt ?? existing?.scheduledAt
        ? { scheduledAt: input.scheduledAt ?? existing?.scheduledAt }
        : {}),
      ...(status === 'published'
        ? { publishedAt: input.publishedAt ?? existing?.publishedAt ?? now }
        : existing?.publishedAt
          ? { publishedAt: existing.publishedAt }
          : {}),
      authorId,
      fields,
      blocks,
      i18n,
      revisions,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    if (existing) {
      this.entries = this.entries.map((e) => (e.id === id ? saved : e));
    } else {
      this.entries.unshift(saved);
    }

    await this.persistEntries();
    return structuredClone(saved);
  }

  async batchSave(
    inputs: ReadonlyArray<Partial<ValdevraContentEntry> & Pick<ValdevraContentEntry, 'title'>>,
    options: ContentSaveOptions = {}
  ): Promise<ValdevraContentEntry[]> {
    const out: ValdevraContentEntry[] = [];
    for (const item of inputs) {
      out.push(await this.save(item, options));
    }
    return out;
  }

  private filterEntries(typeId: string, filter?: ValdevraContentQueryFilter): ValdevraContentEntry[] {
    let items = typeId === '*' ? [...this.entries] : this.entries.filter((e) => e.typeId === typeId);
    if (filter?.status && filter.status !== 'all') {
      items = items.filter((e) => e.status === filter.status);
    }
    if (filter?.slug) {
      const target = filter.slug.trim().toLowerCase();
      items = items.filter((e) => e.slug.trim().toLowerCase() === target);
    }
    if (filter?.authorId) {
      items = items.filter((e) => e.authorId === filter.authorId);
    }
    if (filter?.search) {
      const q = filter.search.trim().toLowerCase();
      items = items.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.slug.toLowerCase().includes(q) ||
          JSON.stringify(e.fields).toLowerCase().includes(q)
      );
    }
    return items;
  }

  async query(typeId: string, filter?: ValdevraContentQueryFilter): Promise<ValdevraContentEntry[]> {
    const items = this.filterEntries(typeId, filter);
    const offset = filter?.offset ?? 0;
    const sliced =
      filter?.limit !== undefined ? items.slice(offset, offset + filter.limit) : items.slice(offset);
    return structuredClone(sliced);
  }

  async queryPaginated(
    typeId: string,
    options?: ValdevraPaginatedQueryOptions
  ): Promise<ValdevraPaginatedResult<ValdevraContentEntry>> {
    const all = this.filterEntries(typeId, {
      status: options?.status,
      slug: options?.slug,
      search: options?.search,
      authorId: options?.authorId,
    });
    const page = paginateContentEntries(all, options);
    return {
      ...page,
      items: structuredClone(page.items),
    };
  }

  async count(typeId: string, filter?: ValdevraContentQueryFilter): Promise<number> {
    return this.filterEntries(typeId, filter).length;
  }

  async getById(entryId: string): Promise<ValdevraContentEntry | null> {
    const found = this.entries.find((e) => e.id === entryId);
    return found ? structuredClone(found) : null;
  }

  async getBySlug(typeIdOrSlug: string, maybeSlug?: string): Promise<ValdevraContentEntry | null> {
    const hasType = maybeSlug !== undefined;
    const targetSlug = (hasType ? maybeSlug : typeIdOrSlug).trim().toLowerCase();
    const found = this.entries.find((e) => {
      if (hasType && e.typeId !== typeIdOrSlug) return false;
      return e.slug.trim().toLowerCase() === targetSlug;
    });
    return found ? structuredClone(found) : null;
  }

  async duplicate(
    entryId: string,
    overrides?: { title?: string; slug?: string }
  ): Promise<ValdevraContentEntry> {
    const source = this.entries.find((e) => e.id === entryId);
    if (!source) {
      throw new ValdevraError(
        `Content entry "${entryId}" not found.`,
        VALDEVRA_ERROR_CODES.NOT_FOUND,
        '@valdevra-cms/content'
      );
    }
    const nextTitle = overrides?.title?.trim() || `${source.title} (Copy)`;
    const baseSlug = overrides?.slug?.trim() || `${source.slug.replace(/\/+$/, '')}-copy`;
    const nextSlug =
      source.slug.startsWith('/') && !baseSlug.startsWith('/') ? `/${baseSlug}` : baseSlug;
    return this.save(
      {
        typeId: source.typeId,
        title: nextTitle,
        slug: nextSlug,
        status: 'draft',
        authorId: source.authorId,
        fields: structuredClone(source.fields),
        blocks: structuredClone(source.blocks),
        i18n: structuredClone(source.i18n),
      },
      { note: `Duplicated from "${source.title}"` }
    );
  }

  async publish(entryId: string): Promise<ValdevraContentEntry> {
    const existing = this.entries.find((e) => e.id === entryId);
    if (!existing) {
      throw new ValdevraError(
        `Content entry "${entryId}" not found.`,
        VALDEVRA_ERROR_CODES.NOT_FOUND,
        '@valdevra-cms/content'
      );
    }
    return this.save(
      {
        ...existing,
        status: 'published',
        publishedAt: existing.publishedAt ?? new Date().toISOString(),
      },
      { note: 'Published entry' }
    );
  }

  async unpublish(entryId: string): Promise<ValdevraContentEntry> {
    const existing = this.entries.find((e) => e.id === entryId);
    if (!existing) {
      throw new ValdevraError(
        `Content entry "${entryId}" not found.`,
        VALDEVRA_ERROR_CODES.NOT_FOUND,
        '@valdevra-cms/content'
      );
    }
    return this.save(
      {
        ...existing,
        status: 'draft',
      },
      { note: 'Reverted entry to draft' }
    );
  }

  async processDueScheduled(nowMs: number = Date.now()): Promise<ValdevraContentEntry[]> {
    const dueIds = findDueScheduledEntries(this.entries, nowMs);
    const published: ValdevraContentEntry[] = [];
    for (const id of dueIds) {
      published.push(await this.publish(id));
    }
    return published;
  }

  async listRevisions(entryId: string): Promise<ValdevraContentRevision[]> {
    const existing = this.entries.find((e) => e.id === entryId);
    return structuredClone(existing?.revisions ?? []);
  }

  async restoreRevision(entryId: string, revisionId: string): Promise<ValdevraContentEntry> {
    const existing = this.entries.find((e) => e.id === entryId);
    const rev = existing?.revisions.find((r) => r.id === revisionId);
    if (!existing || !rev) {
      throw new ValdevraError(
        `Revision "${revisionId}" on entry "${entryId}" not found.`,
        VALDEVRA_ERROR_CODES.NOT_FOUND,
        '@valdevra-cms/content'
      );
    }
    return this.save(
      {
        ...existing,
        title: rev.title,
        slug: rev.slug,
        status: rev.status,
        fields: structuredClone(rev.fields),
        blocks: structuredClone(rev.blocks),
        i18n: structuredClone(rev.i18n ?? {}),
      },
      { note: `Rolled back to v${rev.version}` }
    );
  }

  async delete(entryId: string): Promise<boolean> {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.id !== entryId);
    if (this.entries.length === before) return false;
    await this.persistEntries();
    return true;
  }
}

export function createContentService(
  adapter?: IValdevraDataAdapter,
  contentTypes?: ContentTypeRegistry,
  initialEntries: ReadonlyArray<ValdevraContentEntry> = []
): ContentService {
  return new ContentService(adapter, contentTypes, initialEntries);
}
