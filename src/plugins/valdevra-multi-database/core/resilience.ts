// ---------------------------------------------------------------------------
// Project-Scoped Cache Namespace & Cross-Provider Outbox Workflow Helpers
// Browser-safe, zero external dependencies, strict project boundary isolation.
// ---------------------------------------------------------------------------

import type { DatabaseEnvironmentName } from '@/src/valdevra/database';

export interface ProjectCacheEntry<T = unknown> {
  value: T;
  expiresAt: number;
  tags: string[];
}

export interface ProjectScopedCache {
  readonly projectId: string;
  readonly environment: DatabaseEnvironmentName;
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, options?: { ttlMs?: number; tags?: string[] }): void;
  getOrLoad<T>(
    key: string,
    loader: () => Promise<T>,
    options?: { ttlMs?: number; tags?: string[] }
  ): Promise<T>;
  invalidate(key: string): boolean;
  invalidateByTag(tag: string): number;
  pruneExpired(): number;
  clearProject(): void;
  stats(): { entries: number; inFlightLoads: number; hits: number; misses: number };
}

/**
 * Lightweight, strictly project- and environment-namespaced cache helper with
 * tag-based invalidation, bounded eviction, and concurrent stampede deduplication.
 * Cache entries are ephemeral performance aids — never the authoritative CMS store.
 */
export function createProjectCacheNamespace(
  projectId: string,
  environment: DatabaseEnvironmentName = 'development',
  options?: { maxEntries?: number }
): ProjectScopedCache {
  const cleanProject = projectId.trim();
  if (!cleanProject) {
    throw new Error('Project ID is required for project-scoped cache namespace.');
  }
  const maxEntries = Math.max(10, Math.min(50_000, Math.floor(options?.maxEntries ?? 500)));
  const prefix = `vdb:${cleanProject}:${environment}:`;
  const store = new Map<string, ProjectCacheEntry>();
  const inFlight = new Map<string, Promise<unknown>>();
  let hits = 0;
  let misses = 0;

  const namespaced = (key: string) => `${prefix}${key}`;

  return {
    projectId: cleanProject,
    environment,

    get<T>(key: string): T | undefined {
      const fullKey = namespaced(key);
      const entry = store.get(fullKey);
      if (!entry) {
        misses += 1;
        return undefined;
      }
      if (Date.now() > entry.expiresAt) {
        store.delete(fullKey);
        misses += 1;
        return undefined;
      }
      hits += 1;
      return entry.value as T;
    },

    set<T>(key: string, value: T, setOptions?: { ttlMs?: number; tags?: string[] }): void {
      const ttlMs = Math.max(100, setOptions?.ttlMs ?? 60_000);
      const fullKey = namespaced(key);
      if (!store.has(fullKey) && store.size >= maxEntries) {
        this.pruneExpired();
        if (store.size >= maxEntries) {
          const oldestKey = store.keys().next().value;
          if (oldestKey !== undefined) store.delete(oldestKey);
        }
      }
      store.set(fullKey, {
        value,
        expiresAt: Date.now() + ttlMs,
        tags: setOptions?.tags ? [...setOptions.tags] : [],
      });
    },

    async getOrLoad<T>(
      key: string,
      loader: () => Promise<T>,
      loadOptions?: { ttlMs?: number; tags?: string[] }
    ): Promise<T> {
      const existing = this.get<T>(key);
      if (existing !== undefined) return existing;

      const fullKey = namespaced(key);
      const pending = inFlight.get(fullKey);
      if (pending) return pending as Promise<T>;

      const promise = loader()
        .then((val) => {
          if (inFlight.get(fullKey) === promise) {
            this.set(key, val, loadOptions);
          }
          return val;
        })
        .finally(() => {
          if (inFlight.get(fullKey) === promise) {
            inFlight.delete(fullKey);
          }
        });
      inFlight.set(fullKey, promise);
      return promise;
    },

    invalidate(key: string): boolean {
      const fullKey = namespaced(key);
      inFlight.delete(fullKey);
      return store.delete(fullKey);
    },

    invalidateByTag(tag: string): number {
      let removed = 0;
      for (const [k, entry] of store.entries()) {
        if (entry.tags.includes(tag)) {
          store.delete(k);
          inFlight.delete(k);
          removed += 1;
        }
      }
      return removed;
    },

    pruneExpired(): number {
      const now = Date.now();
      let removed = 0;
      for (const [k, entry] of store.entries()) {
        if (now > entry.expiresAt) {
          store.delete(k);
          removed += 1;
        }
      }
      return removed;
    },

    clearProject(): void {
      store.clear();
      inFlight.clear();
    },

    stats() {
      return {
        entries: store.size,
        inFlightLoads: inFlight.size,
        hits,
        misses,
      };
    },
  };
}

export type OutboxItemStatus = 'pending' | 'delivered' | 'retrying' | 'dead-letter' | 'compensated';

export interface OutboxRecord {
  id: string;
  projectId: string;
  idempotencyKey: string;
  targetConnectionId: string;
  operation: string;
  payload: Record<string, unknown>;
  status: OutboxItemStatus;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Deterministic idempotent outbox ledger for cross-database synchronization workflows.
 * Explicitly avoids claiming distributed ACID transactions across independent engines:
 * callers register explicit handlers, optional compensations, and inspect dead-letter items.
 */
export class ProjectOutboxLedger {
  private readonly records = new Map<string, OutboxRecord>();
  private readonly byIdempotencyKey = new Map<string, string>();

  constructor(private readonly projectId: string) {}

  enqueue(input: {
    idempotencyKey: string;
    targetConnectionId: string;
    operation: string;
    payload: Record<string, unknown>;
    maxAttempts?: number;
  }): { record: OutboxRecord; duplicate: boolean } {
    const cleanKey = input.idempotencyKey.trim();
    const cleanOp = input.operation.trim();
    if (!cleanKey) {
      throw new Error('Outbox idempotencyKey must not be empty.');
    }
    if (!cleanOp) {
      throw new Error('Outbox operation must not be empty.');
    }
    const existingId = this.byIdempotencyKey.get(cleanKey);
    if (existingId) {
      return { record: this.records.get(existingId)!, duplicate: true };
    }
    const now = new Date().toISOString();
    const makeId = () =>
      typeof globalThis.crypto?.randomUUID === 'function'
        ? `obx-${globalThis.crypto.randomUUID()}`
        : `obx-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    let id = makeId();
    while (this.records.has(id)) {
      id = makeId();
    }
    const record: OutboxRecord = {
      id,
      projectId: this.projectId,
      idempotencyKey: cleanKey,
      targetConnectionId: input.targetConnectionId,
      operation: cleanOp,
      payload: { ...input.payload },
      status: 'pending',
      attempts: 0,
      maxAttempts: Math.max(1, Math.min(10, input.maxAttempts ?? 3)),
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(id, record);
    this.byIdempotencyKey.set(cleanKey, id);
    return { record, duplicate: false };
  }

  async dispatch(
    recordId: string,
    handler: (record: OutboxRecord) => Promise<void>,
    compensate?: (record: OutboxRecord, err: unknown) => Promise<void>
  ): Promise<OutboxRecord> {
    const record = this.records.get(recordId);
    if (!record) {
      throw new Error(`Outbox record "${recordId}" not found.`);
    }
    if (record.status === 'delivered' || record.status === 'compensated') {
      return record;
    }
    record.attempts += 1;
    record.updatedAt = new Date().toISOString();
    try {
      await handler(record);
      record.status = 'delivered';
      record.lastError = undefined;
      return record;
    } catch (err) {
      record.lastError = err instanceof Error ? err.message : String(err);
      if (record.attempts >= record.maxAttempts) {
        if (compensate) {
          await compensate(record, err).catch(() => undefined);
          record.status = 'compensated';
        } else {
          record.status = 'dead-letter';
        }
      } else {
        record.status = 'retrying';
      }
      return record;
    }
  }

  list(status?: OutboxItemStatus): OutboxRecord[] {
    const all = Array.from(this.records.values());
    return status ? all.filter((r) => r.status === status) : all;
  }
}
