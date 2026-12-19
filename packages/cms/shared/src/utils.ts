import type {
  ValdevraContentEntry,
  ValdevraLocale,
  ValdevraLocaleDictionary,
  ValdevraPaginatedQueryOptions,
  ValdevraPaginatedResult,
  ValdevraTranslatorFn,
} from './types.js';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(input: string): string {
  return String(input).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function createTranslator(
  catalog: ValdevraLocaleDictionary,
  defaultLocale: ValdevraLocale | string = 'en'
): ValdevraTranslatorFn {
  return (key, vars, locale) => {
    const target = (locale ?? defaultLocale).trim().toLowerCase();
    const fallback = defaultLocale.trim().toLowerCase();
    const template =
      catalog[target]?.[key] ??
      catalog[fallback]?.[key] ??
      catalog.en?.[key] ??
      key;

    if (!vars) return template;
    return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, varName: string) => {
      if (!(varName in vars)) return `{{${varName}}}`;
      const val = vars[varName];
      return val === undefined || val === null ? '' : String(val);
    });
  };
}

export interface EventBusInstance {
  on: <T = unknown>(
    pluginId: string,
    event: string,
    handler: (payload: T) => void | Promise<void>
  ) => () => void;
  once: <T = unknown>(
    pluginId: string,
    event: string,
    handler: (payload: T) => void | Promise<void>
  ) => () => void;
  emit: <T = unknown>(event: string, payload?: T) => Promise<void>;
  listenerCount: (event?: string) => number;
  clear: () => void;
}

interface EventSubscriber {
  pluginId: string;
  handler: (payload: unknown) => void | Promise<void>;
}

export function createIsolatedEventBus(options?: {
  maxListenersPerEvent?: number;
  onError?: (pluginId: string, event: string, error: unknown) => void;
}): EventBusInstance {
  const maxListeners = Math.max(1, options?.maxListenersPerEvent ?? 50);
  const channels = new Map<string, Set<EventSubscriber>>();

  const assertEventName = (event: string): string => {
    const clean = event.trim();
    if (!clean || clean.length > 120) {
      throw new Error(`Invalid event name "${event}". Must be 1–120 characters.`);
    }
    return clean;
  };

  const on = <T = unknown>(
    pluginId: string,
    event: string,
    handler: (payload: T) => void | Promise<void>
  ): (() => void) => {
    const clean = assertEventName(event);
    let set = channels.get(clean);
    if (!set) {
      set = new Set<EventSubscriber>();
      channels.set(clean, set);
    }
    if (set.size >= maxListeners) {
      throw new Error(
        `Event "${clean}" reached the maximum subscriber limit (${maxListeners}).`
      );
    }
    const sub: EventSubscriber = {
      pluginId,
      handler: handler as (payload: unknown) => void | Promise<void>,
    };
    set.add(sub);
    return () => {
      const current = channels.get(clean);
      if (!current) return;
      current.delete(sub);
      if (current.size === 0) {
        channels.delete(clean);
      }
    };
  };

  const once = <T = unknown>(
    pluginId: string,
    event: string,
    handler: (payload: T) => void | Promise<void>
  ): (() => void) => {
    let dispose = () => {};
    dispose = on<T>(pluginId, event, async (payload) => {
      dispose();
      await handler(payload);
    });
    return dispose;
  };

  const emit = async <T = unknown>(event: string, payload?: T): Promise<void> => {
    const clean = assertEventName(event);
    const set = channels.get(clean);
    if (!set || set.size === 0) return;
    for (const sub of [...set]) {
      try {
        await sub.handler(payload);
      } catch (err) {
        options?.onError?.(sub.pluginId, clean, err);
      }
    }
  };

  const listenerCount = (event?: string): number => {
    if (event) return channels.get(event.trim())?.size ?? 0;
    let total = 0;
    for (const set of channels.values()) total += set.size;
    return total;
  };

  const clear = (): void => {
    channels.clear();
  };

  return { on, once, emit, listenerCount, clear };
}

export function slugify(
  input: string,
  options?: { leadingSlash?: boolean; maxLength?: number }
): string {
  const maxLen = Math.max(4, Math.min(200, Math.floor(options?.maxLength ?? 96)));
  const cleaned = String(input ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen)
    .replace(/-+$/g, '');
  const base = cleaned || 'untitled';
  return options?.leadingSlash ? `/${base}` : base;
}

export function paginateContentEntries(
  entries: readonly ValdevraContentEntry[],
  options?: Pick<ValdevraPaginatedQueryOptions, 'page' | 'pageSize' | 'sortBy' | 'sortOrder'>
): ValdevraPaginatedResult<ValdevraContentEntry> {
  const pageSize = Math.max(1, Math.min(100, Math.floor(options?.pageSize ?? 10)));
  const sortBy = options?.sortBy ?? 'updatedAt';
  const sortOrder = options?.sortOrder ?? 'desc';
  const dir = sortOrder === 'asc' ? 1 : -1;

  const sorted = [...entries].sort((a, b) => {
    const av = String(a[sortBy] ?? '');
    const bv = String(b[sortBy] ?? '');
    return av.localeCompare(bv) * dir;
  });

  const total = sorted.length;
  const totalPages = total === 0 ? 1 : Math.ceil(total / pageSize);
  const requestedPage = Math.max(1, Math.floor(options?.page ?? 1));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  const items = sorted.slice(start, start + pageSize);

  return Object.freeze({
    items,
    total,
    page,
    pageSize,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  });
}

export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(obj[k])}`).join(',')}}`;
}

export async function computePackageIntegrity(pkg: unknown): Promise<string> {
  let normalized: unknown = pkg;
  if (pkg && typeof pkg === 'object' && !Array.isArray(pkg)) {
    const clone = { ...(pkg as Record<string, unknown>) };
    delete clone.$schema;
    delete clone.integrity;
    normalized = clone;
  }
  const bytes = new TextEncoder().encode(canonicalJsonStringify(normalized));
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `sha256-${hex}`;
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i]!;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i]!;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fnv1a-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function getLocalizedContent(entry: ValdevraContentEntry, locale: ValdevraLocale | string) {
  const loc = entry.i18n?.[locale];
  return {
    title: loc?.title?.trim() || entry.title,
    fields: { ...entry.fields, ...(loc?.fields ?? {}) },
    blocks: loc?.blocks && loc.blocks.length > 0 ? loc.blocks : entry.blocks,
  };
}

export async function verifyPackageIntegrity(
  pkg: unknown,
  expectedDigest: string
): Promise<{ valid: boolean; expected: string; actual: string }> {
  const expected = expectedDigest.trim().toLowerCase();
  const actual = (await computePackageIntegrity(pkg)).toLowerCase();
  return {
    valid: expected.length > 0 && expected === actual,
    expected,
    actual,
  };
}
