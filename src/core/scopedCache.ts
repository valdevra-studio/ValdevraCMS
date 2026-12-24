import type { CacheAdapter, CacheAdapterStats } from '@/src/valdevra/adapters';

function sanitizeSegment(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || 'default';
}

export function buildScopedCachePrefix(scope: string, pluginId?: string): string {
  const scopeSeg = sanitizeSegment(scope);
  return pluginId ? `scope:${scopeSeg}:plugin:${sanitizeSegment(pluginId)}:` : `scope:${scopeSeg}:`;
}

/**
 * Wraps a base CacheAdapter so all reads, writes, deletes, prefix purges, and
 * key listings are strictly confined to a project/extension namespace prefix.
 */
export function createScopedCacheAdapter(
  base: CacheAdapter,
  namespacePrefix: string
): CacheAdapter {
  const prefix = namespacePrefix.endsWith(':') ? namespacePrefix : `${namespacePrefix}:`;

  const qualify = (key: string): string => `${prefix}${key}`;
  const strip = (key: string): string => (key.startsWith(prefix) ? key.slice(prefix.length) : key);

  return {
    get provider(): string {
      return `${base.provider}[scoped]`;
    },

    async get<T = unknown>(key: string): Promise<T | null> {
      return base.get<T>(qualify(key));
    },

    async set<T = unknown>(key: string, value: T, ttlSeconds?: number): Promise<void> {
      return base.set<T>(qualify(key), value, ttlSeconds);
    },

    async del(key: string): Promise<boolean> {
      return base.del(qualify(key));
    },

    async has(key: string): Promise<boolean> {
      return base.has(qualify(key));
    },

    async clear(): Promise<void> {
      if (base.delByPrefix) {
        await base.delByPrefix(prefix);
        return;
      }
      if (base.keys) {
        const ownKeys = await base.keys(`${prefix}*`);
        for (const k of ownKeys) {
          await base.del(k);
        }
      }
    },

    async mget<T = unknown>(keys: readonly string[]): Promise<Array<T | null>> {
      if (base.mget) {
        return base.mget<T>(keys.map(qualify));
      }
      return Promise.all(keys.map((k) => base.get<T>(qualify(k))));
    },

    async mset<T = unknown>(
      entries: ReadonlyArray<{ key: string; value: T; ttlSeconds?: number }>
    ): Promise<void> {
      const scoped = entries.map((e) => ({ ...e, key: qualify(e.key) }));
      if (base.mset) {
        return base.mset<T>(scoped);
      }
      for (const e of scoped) {
        await base.set<T>(e.key, e.value, e.ttlSeconds);
      }
    },

    async delByPrefix(subPrefix: string): Promise<number> {
      if (base.delByPrefix) {
        return base.delByPrefix(qualify(subPrefix));
      }
      if (base.keys) {
        const ownKeys = await base.keys(`${qualify(subPrefix)}*`);
        let count = 0;
        for (const k of ownKeys) {
          if (await base.del(k)) count += 1;
        }
        return count;
      }
      return 0;
    },

    async keys(pattern?: string): Promise<string[]> {
      if (!base.keys) return [];
      const fullPattern = pattern ? qualify(pattern) : `${prefix}*`;
      const raw = await base.keys(fullPattern);
      return raw.filter((k) => k.startsWith(prefix)).map(strip);
    },

    async ttl(key: string): Promise<number | null> {
      return base.ttl ? base.ttl(qualify(key)) : null;
    },

    async ping(): Promise<boolean> {
      return base.ping ? base.ping() : true;
    },

    getStats(): CacheAdapterStats {
      return (
        base.getStats?.() ?? {
          provider: `${base.provider}[scoped]`,
          entries: 0,
          hits: 0,
          misses: 0,
          evictions: 0,
        }
      );
    },
  };
}
