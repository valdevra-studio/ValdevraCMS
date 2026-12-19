import {
  PLUGIN_CACHE_MAX_ENTRIES,
  type ValdevraScopedCacheAPI,
} from '@valdevra-cms/shared';

export interface BackingCacheAdapterLike {
  get: <T = unknown>(key: string) => Promise<T | null | undefined>;
  set: <T = unknown>(key: string, value: T, ttlSeconds?: number) => Promise<void>;
  del: (key: string) => Promise<boolean | void>;
}

interface CacheRecord {
  value: unknown;
  expiresAt: number | null;
}

export interface ScopedMemoryCacheOptions {
  backingCache?: BackingCacheAdapterLike;
  namespace?: string;
}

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

export function buildContentCacheKey(typeId: string, scope: string, qualifier = 'all'): string {
  return `cms:content:${typeId}:${scope}:${qualifier}`;
}
