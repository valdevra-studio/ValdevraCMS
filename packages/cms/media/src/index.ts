import {
  VALDEVRA_ERROR_CODES,
  ValdevraValidationError,
  sanitizeUrl,
  type IValdevraDataAdapter,
  type ValdevraMediaItem,
  type ValdevraPersistedState,
} from '@valdevra-cms/shared';

export interface MediaStorageBackend {
  readonly id: string;
  put(filename: string, data: Uint8Array | string, mimeType: string): Promise<{ key: string; url: string }>;
  delete(key: string): Promise<boolean>;
  getUrl(key: string): string;
}

export class InMemoryMediaStorageBackend implements MediaStorageBackend {
  readonly id = 'memory';
  private readonly blobs = new Map<string, { data: Uint8Array | string; mimeType: string }>();

  async put(
    filename: string,
    data: Uint8Array | string,
    mimeType: string
  ): Promise<{ key: string; url: string }> {
    const cleanName = filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '-') || 'asset.bin';
    const key = `${Date.now()}-${cleanName}`;
    this.blobs.set(key, { data, mimeType });
    return { key, url: this.getUrl(key) };
  }

  async delete(key: string): Promise<boolean> {
    return this.blobs.delete(key);
  }

  getUrl(key: string): string {
    return `/media/${encodeURIComponent(key)}`;
  }

  has(key: string): boolean {
    return this.blobs.has(key);
  }
}

export interface MediaValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/', 'application/pdf'];

export function validateMediaDescriptor(
  input: Omit<ValdevraMediaItem, 'id' | 'createdAt'>
): MediaValidationResult {
  const errors: string[] = [];
  if (!input.filename || !input.filename.trim()) {
    errors.push('filename is required.');
  }
  const safeUrl = sanitizeUrl(input.url);
  if (!input.url || !input.url.trim() || (safeUrl === '#' && !input.url.startsWith('data:image/'))) {
    errors.push('url must be a valid relative, http(s), or safe image data URL.');
  }
  if (typeof input.sizeBytes !== 'number' || !Number.isFinite(input.sizeBytes) || input.sizeBytes < 0) {
    errors.push('sizeBytes must be a non-negative finite number.');
  }
  const mime = (input.mimeType ?? '').trim().toLowerCase();
  if (!mime || !ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
    errors.push(`Unsupported media mimeType "${input.mimeType}".`);
  }
  return { valid: errors.length === 0, errors };
}

export class MediaLibraryService {
  private items: ValdevraMediaItem[] = [];
  private readonly adapter?: IValdevraDataAdapter;
  private readonly backend: MediaStorageBackend;
  private seq = 0;

  constructor(
    adapter?: IValdevraDataAdapter,
    backend?: MediaStorageBackend,
    initialMedia: ReadonlyArray<ValdevraMediaItem> = []
  ) {
    this.adapter = adapter;
    this.backend = backend ?? new InMemoryMediaStorageBackend();
    this.items = structuredClone([...initialMedia]);
  }

  getStorageBackend(): MediaStorageBackend {
    return this.backend;
  }

  async init(): Promise<ValdevraMediaItem[]> {
    if (!this.adapter) return this.listSync();
    const state = await this.adapter.loadState();
    if (state && Array.isArray(state.media)) {
      this.items = structuredClone(state.media);
    }
    return this.listSync();
  }

  private async persistMedia(): Promise<void> {
    if (!this.adapter) return;
    try {
      const existing = await this.adapter.loadState();
      if (!existing) return;
      const next: ValdevraPersistedState = {
        ...existing,
        media: structuredClone(this.items),
      };
      await this.adapter.saveState(next);
    } catch {
      // Ephemeral adapters may not have a full seeded state yet.
    }
  }

  listSync(): ValdevraMediaItem[] {
    return structuredClone(this.items);
  }

  async list(): Promise<ValdevraMediaItem[]> {
    return this.listSync();
  }

  async getById(mediaId: string): Promise<ValdevraMediaItem | null> {
    const found = this.items.find((m) => m.id === mediaId);
    return found ? structuredClone(found) : null;
  }

  async add(item: Omit<ValdevraMediaItem, 'id' | 'createdAt'>): Promise<ValdevraMediaItem> {
    const check = validateMediaDescriptor(item);
    if (!check.valid) {
      throw new ValdevraValidationError(
        'Invalid media asset descriptor.',
        [...check.errors],
        '@valdevra-cms/media'
      );
    }
    const created: ValdevraMediaItem = {
      ...structuredClone(item),
      filename: item.filename.trim(),
      alt: item.alt ?? '',
      id: `media-${++this.seq}-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    this.items.unshift(created);
    await this.persistMedia();
    return structuredClone(created);
  }

  async updateAlt(mediaId: string, alt: string, caption?: string): Promise<ValdevraMediaItem | null> {
    const existing = this.items.find((m) => m.id === mediaId);
    if (!existing) return null;
    const updated: ValdevraMediaItem = {
      ...existing,
      alt,
      ...(caption !== undefined ? { caption } : {}),
    };
    this.items = this.items.map((m) => (m.id === mediaId ? updated : m));
    await this.persistMedia();
    return structuredClone(updated);
  }

  async remove(mediaId: string): Promise<boolean> {
    const before = this.items.length;
    this.items = this.items.filter((m) => m.id !== mediaId);
    if (this.items.length === before) return false;
    await this.persistMedia();
    return true;
  }
}

export function createMediaLibraryService(
  adapter?: IValdevraDataAdapter,
  backend?: MediaStorageBackend,
  initialMedia: ReadonlyArray<ValdevraMediaItem> = []
): MediaLibraryService {
  return new MediaLibraryService(adapter, backend, initialMedia);
}

export { VALDEVRA_ERROR_CODES };
