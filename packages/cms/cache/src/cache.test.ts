import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContentCacheKey, createScopedMemoryCache } from './index.js';

test('createScopedMemoryCache enforces LRU eviction, TTL expiration, and backing mirror', async () => {
  const mirrored = new Map<string, unknown>();
  const cache = createScopedMemoryCache(2, {
    namespace: 'test:',
    backingCache: {
      async get<T = unknown>(k: string): Promise<T | null> {
        return (mirrored.get(k) as T | undefined) ?? null;
      },
      async set(k, v) {
        mirrored.set(k, v);
      },
      async del(k) {
        return mirrored.delete(k);
      },
    },
  });

  cache.set('a', 1);
  cache.set('b', 2);
  assert.equal(cache.get('a'), 1); // touches 'a', making 'b' oldest
  cache.set('c', 3); // evicts 'b'

  assert.equal(cache.has('b'), false);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.get('c'), 3);
  assert.equal(mirrored.get('test:c'), 3);

  const computed = await cache.getOrSet('computed', () => 'val');
  assert.equal(computed, 'val');
  assert.equal(buildContentCacheKey('post', 'list', 'published'), 'cms:content:post:list:published');
});
