import type { CacheAdapter } from '@valdevra/core';
import {
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_SCHEDULER_MAX_DELAY_MS,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_SCHEDULER_MIN_INTERVAL_MS,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  type ValdevraContentEntry,
  type ValdevraLocale,
  type ValdevraLocaleDictionary,
  type ValdevraPaginatedQueryOptions,
  type ValdevraPaginatedResult,
  type ValdevraSchedulerAPI,
  type ValdevraScopedCacheAPI,
  type ValdevraTranslatorFn,
} from './types';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes HTML special characters for safe plain-text interpolation inside markup.
 */
export function escapeHtml(input: string): string {
  return String(input).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/**
 * Creates a pure, ICU-lite translator bound to a plugin or theme locale catalog.
 * Supports `{{variable}}` interpolation and fallback chain: locale -> defaultLocale -> 'en' -> key.
 */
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

interface CacheRecord {
  value: unknown;
  expiresAt: number | null;
}

export interface ScopedMemoryCacheOptions {
  backingCache?: CacheAdapter;
  namespace?: string;
}

/**
 * Creates a bounded, TTL-aware in-memory cache scoped to a single plugin instance.
 * Preserves synchronous LRU/TTL reads and writes while optionally mirroring keys into
 * a shared @valdevra/core CacheAdapter namespace.
 */
export function createScopedMemoryCache(
  maxEntries: number = PLUGIN_CACHE_MAX_ENTRIES,
  options?: ScopedMemoryCacheOptions
): ValdevraScopedCacheAPI {
  const safeMax = Math.max(1, Math.min(1000, Math.floor(maxEntries)));
  const store = new Map<string, CacheRecord>();
  const backingCache = options?.backingCache;
  const nsPrefix = options?.namespace ?? 'plugin:';
  let hits = 0;
  let misses = 0;

  const qualifyKey = (key: string): string => `${nsPrefix}${key}`;

  const isExpired = (rec: CacheRecord, now: number): boolean =>
    rec.expiresAt !== null && rec.expiresAt <= now;

  const pruneExpired = (now: number): void => {
    for (const [k, rec] of store.entries()) {
      if (isExpired(rec, now)) {
        store.delete(k);
        if (backingCache) void backingCache.del(qualifyKey(k));
      }
    }
  };

  const get = <T = unknown>(key: string): T | null => {
    const rec = store.get(key);
    if (!rec) {
      misses += 1;
      return null;
    }
    const now = Date.now();
    if (isExpired(rec, now)) {
      store.delete(key);
      if (backingCache) void backingCache.del(qualifyKey(key));
      misses += 1;
      return null;
    }
    hits += 1;
    // Refresh recency ordering
    store.delete(key);
    store.set(key, rec);
    return rec.value as T;
  };

  const set = <T = unknown>(key: string, value: T, ttlMs?: number): void => {
    const cleanKey = String(key);
    if (!cleanKey) return;
    const now = Date.now();
    if (ttlMs !== undefined && (!Number.isFinite(ttlMs) || ttlMs <= 0)) {
      store.delete(cleanKey);
      if (backingCache) void backingCache.del(qualifyKey(cleanKey));
      return;
    }
    const expiresAt = ttlMs !== undefined ? now + Math.floor(ttlMs) : null;
    if (store.has(cleanKey)) {
      store.delete(cleanKey);
    } else if (store.size >= safeMax) {
      pruneExpired(now);
      if (store.size >= safeMax) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) {
          store.delete(oldestKey);
          if (backingCache) void backingCache.del(qualifyKey(oldestKey));
        }
      }
    }
    store.set(cleanKey, { value, expiresAt });
    if (backingCache) {
      const ttlSeconds = ttlMs !== undefined ? Math.max(0.001, ttlMs / 1000) : undefined;
      void backingCache.set(qualifyKey(cleanKey), value, ttlSeconds);
    }
  };

  const has = (key: string): boolean => {
    const rec = store.get(key);
    if (!rec) return false;
    if (isExpired(rec, Date.now())) {
      store.delete(key);
      if (backingCache) void backingCache.del(qualifyKey(key));
      return false;
    }
    return true;
  };

  const del = (key: string): boolean => {
    const deleted = store.delete(key);
    if (deleted && backingCache) {
      void backingCache.del(qualifyKey(key));
    }
    return deleted;
  };

  const clear = (): void => {
    if (backingCache) {
      for (const key of store.keys()) {
        void backingCache.del(qualifyKey(key));
      }
    }
    store.clear();
  };

  const getOrSet = async <T = unknown>(
    key: string,
    factory: () => T | Promise<T>,
    ttlMs?: number
  ): Promise<T> => {
    const existing = store.get(key);
    const now = Date.now();
    if (existing && !isExpired(existing, now)) {
      hits += 1;
      store.delete(key);
      store.set(key, existing);
      return existing.value as T;
    }
    if (existing) {
      store.delete(key);
      if (backingCache) void backingCache.del(qualifyKey(key));
    }
    misses += 1;
    const computed = await factory();
    set(key, computed, ttlMs);
    return computed;
  };

  const stats = () => {
    pruneExpired(Date.now());
    return {
      size: store.size,
      maxEntries: safeMax,
      hits,
      misses,
    };
  };

  return Object.freeze({
    get,
    set,
    has,
    delete: del,
    clear,
    getOrSet,
    stats,
  });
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
  emit: <T = unknown>(event: string, payload: T) => Promise<void>;
  listenerCount: (event?: string) => number;
  clear: () => void;
}

interface EventSubscriber {
  pluginId: string;
  handler: (payload: unknown) => void | Promise<void>;
}

/**
 * Isolated cross-plugin pub/sub event bus with error containment and listener caps.
 */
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

  const emit = async <T = unknown>(event: string, payload: T): Promise<void> => {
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

/**
 * Normalizes arbitrary Unicode text into a URL-safe lowercase slug.
 * Strips combining diacritics, collapses non-alphanumeric separators to single hyphens,
 * and enforces bounded output length.
 */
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

/**
 * Deterministically sorts and paginates an array of CMS content entries.
 * Clamps pageSize safely between 1 and 100.
 */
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

export interface ScopedSchedulerHandle {
  readonly api: ValdevraSchedulerAPI;
  readonly clearAll: () => number;
}

/**
 * Builds an isolated, bounded, error-contained timer scheduler for a single plugin.
 * Every active timeout/interval is cancelled deterministically on plugin deactivation.
 */
export function createScopedScheduler(options: {
  pluginId: string;
  maxTimers?: number;
  minIntervalMs?: number;
  maxDelayMs?: number;
  onError?: (label: string, error: unknown) => void;
}): ScopedSchedulerHandle {
  const maxTimers = Math.max(1, Math.min(100, Math.floor(options.maxTimers ?? PLUGIN_SCHEDULER_MAX_TIMERS)));
  const minIntervalMs = Math.max(
    10,
    Math.floor(options.minIntervalMs ?? PLUGIN_SCHEDULER_MIN_INTERVAL_MS)
  );
  const maxDelayMs = Math.max(1000, Math.floor(options.maxDelayMs ?? PLUGIN_SCHEDULER_MAX_DELAY_MS));

  const activeHandles = new Map<number, () => void>();
  let seq = 0;

  const assertCapacity = () => {
    if (activeHandles.size >= maxTimers) {
      throw new ValdevraError(
        `Plugin "${options.pluginId}" exceeded the maximum of ${maxTimers} active scheduled timers.`,
        VALDEVRA_ERROR_CODES.SCHEDULER_LIMIT_EXCEEDED,
        options.pluginId
      );
    }
  };

  const clampDelay = (ms: number, floor: number): number => {
    if (!Number.isFinite(ms)) return floor;
    return Math.max(floor, Math.min(maxDelayMs, Math.floor(ms)));
  };

  const runSafely = (label: string, fn: () => void | Promise<void>) => {
    try {
      const maybePromise = fn();
      if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
        void (maybePromise as Promise<unknown>).catch((err) => {
          options.onError?.(label, err);
        });
      }
    } catch (err) {
      options.onError?.(label, err);
    }
  };

  const scheduleTimeout = (
    fn: () => void | Promise<void>,
    delayMs: number,
    label = 'timeout'
  ): (() => void) => {
    assertCapacity();
    const id = ++seq;
    const safeDelay = clampDelay(delayMs, 0);
    const timer = globalThis.setTimeout(() => {
      activeHandles.delete(id);
      runSafely(label, fn);
    }, safeDelay);
    const cancel = () => {
      if (!activeHandles.has(id)) return;
      activeHandles.delete(id);
      globalThis.clearTimeout(timer);
    };
    activeHandles.set(id, cancel);
    return cancel;
  };

  const scheduleInterval = (
    fn: () => void | Promise<void>,
    intervalMs: number,
    label = 'interval'
  ): (() => void) => {
    assertCapacity();
    const id = ++seq;
    const safeInterval = clampDelay(intervalMs, minIntervalMs);
    const timer = globalThis.setInterval(() => {
      runSafely(label, fn);
    }, safeInterval);
    const cancel = () => {
      if (!activeHandles.has(id)) return;
      activeHandles.delete(id);
      globalThis.clearInterval(timer);
    };
    activeHandles.set(id, cancel);
    return cancel;
  };

  const clearAll = (): number => {
    const cancels = [...activeHandles.values()];
    for (const cancel of cancels) {
      cancel();
    }
    return cancels.length;
  };

  const api: ValdevraSchedulerAPI = Object.freeze({
    maxTimers,
    minIntervalMs,
    setTimeout: scheduleTimeout,
    setInterval: scheduleInterval,
    activeCount: () => activeHandles.size,
    clearAll: () => {
      clearAll();
    },
  });

  return { api, clearAll };
}

/**
 * Serializes JSON values with deterministically sorted object keys for reproducible hashing.
 */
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

/**
 * Computes a tamper-evident SHA-256 integrity digest (`sha256-<hex>`) over canonical JSON.
 * Strips any top-level `$schema` or `integrity` properties so digests stay self-consistent.
 */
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
  // Deterministic 64-bit FNV-1a fallback when subtle crypto is unavailable in non-secure origins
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

/**
 * Verifies a portable extension package against an expected `sha256-<hex>` integrity digest.
 */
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
