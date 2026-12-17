/**
 * Resilience, Dependency Graph Resolution, and Editorial Reading-Time Utilities
 * for @cmsvaldevra/sdk (zero CMS core dependencies).
 */

import {
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  isSemVerCompatible,
  type ValdevraBlockInstance,
  type ValdevraContentEntry,
  type ValdevraPluginManifest,
  type ValdevraRateLimitResult,
  type ValdevraRateLimiter,
  type ValdevraReadingTimeResult,
  type ValdevraRetryOptions,
} from './types';

/**
 * Creates an in-memory sliding-window rate limiter scoped per bucket key.
 * Useful for external plugins throttling webhook calls, form submissions, or commands.
 */
export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
  now?: () => number;
  source?: string;
}): ValdevraRateLimiter {
  const limit = Math.max(1, Math.min(10_000, Math.floor(options.maxRequests)));
  const windowMs = Math.max(10, Math.floor(options.windowMs));
  const nowFn = options.now ?? (() => Date.now());
  const buckets = new Map<string, number[]>();

  const prune = (key: string, now: number): number[] => {
    const cutoff = now - windowMs;
    const timestamps = buckets.get(key);
    if (!timestamps || timestamps.length === 0) return [];
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else if (active.length !== timestamps.length) {
      buckets.set(key, active);
    }
    return active;
  };

  const consume = (bucketKey = 'default'): ValdevraRateLimitResult => {
    const now = nowFn();
    const active = prune(bucketKey, now);
    if (active.length >= limit) {
      const oldest = active[0] ?? now;
      const resetInMs = Math.max(0, oldest + windowMs - now);
      return Object.freeze({
        allowed: false,
        remaining: 0,
        limit,
        resetInMs,
      });
    }
    const next = [...active, now];
    buckets.set(bucketKey, next);
    const oldest = next[0] ?? now;
    return Object.freeze({
      allowed: true,
      remaining: Math.max(0, limit - next.length),
      limit,
      resetInMs: Math.max(0, oldest + windowMs - now),
    });
  };

  const assert = (bucketKey = 'default'): ValdevraRateLimitResult => {
    const res = consume(bucketKey);
    if (!res.allowed) {
      throw new ValdevraError(
        `Rate limit exceeded for "${bucketKey}" (${limit} requests per ${windowMs}ms). Retry in ${res.resetInMs}ms.`,
        VALDEVRA_ERROR_CODES.RATE_LIMITED,
        options.source
      );
    }
    return res;
  };

  const remaining = (bucketKey = 'default'): number => {
    const active = prune(bucketKey, nowFn());
    return Math.max(0, limit - active.length);
  };

  const reset = (bucketKey = 'default'): void => {
    buckets.delete(bucketKey);
  };

  const clear = (): void => {
    buckets.clear();
  };

  return Object.freeze({
    consume,
    assert,
    remaining,
    reset,
    clear,
  });
}

/**
 * Executes an async operation with deterministic bounded exponential backoff retries.
 * Respects `AbortSignal` and optional `shouldRetry(error, attempt)` predicates.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T> | T,
  options: ValdevraRetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(10, Math.floor(options.maxAttempts ?? 3)));
  const baseDelayMs = Math.max(0, Math.min(30_000, Math.floor(options.baseDelayMs ?? 100)));
  const maxDelayMs = Math.max(baseDelayMs, Math.min(60_000, Math.floor(options.maxDelayMs ?? 5_000)));
  const backoffFactor = Math.max(1, options.backoffFactor ?? 2);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      throw new ValdevraError('Retry operation was aborted.', VALDEVRA_ERROR_CODES.GENERIC);
    }
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const canRetry = attempt < maxAttempts && (options.shouldRetry ? options.shouldRetry(err, attempt) : true);
      if (!canRetry) {
        throw err;
      }
      const delay = Math.min(maxDelayMs, Math.floor(baseDelayMs * Math.pow(backoffFactor, attempt - 1)));
      if (delay > 0) {
        await new Promise<void>((resolve, reject) => {
          const onAbort = () => {
            globalThis.clearTimeout(timer);
            reject(new ValdevraError('Retry operation was aborted.', VALDEVRA_ERROR_CODES.GENERIC));
          };
          const timer = globalThis.setTimeout(() => {
            options.signal?.removeEventListener('abort', onAbort);
            resolve();
          }, delay);
          if (options.signal) {
            if (options.signal.aborted) {
              onAbort();
              return;
            }
            options.signal.addEventListener('abort', onAbort, { once: true });
          }
        });
      }
    }
  }
  throw lastError;
}

export interface PluginDependencyIssue {
  readonly code: 'DEPENDENCY_MISSING' | 'INCOMPATIBLE_API_VERSION' | 'VALDEVRA_CIRCULAR_DEPENDENCY';
  readonly pluginId: string;
  readonly dependencyId?: string;
  readonly message: string;
}

export interface PluginLoadOrderReport {
  readonly valid: boolean;
  readonly order: readonly string[];
  readonly cycles: readonly (readonly string[])[];
  readonly issues: readonly PluginDependencyIssue[];
}

function normalizeMinVersionRange(rawRange: string): string {
  return rawRange.trim().replace(/^[\^~>=<\s]+/, '');
}

/**
 * Resolves deterministic topological activation order across a suite of plugin manifests.
 * Detects missing dependencies, SemVer incompatibilities, and circular dependency cycles.
 */
export function resolvePluginLoadOrder(
  manifests: readonly Pick<ValdevraPluginManifest, 'id' | 'version' | 'dependencies'>[]
): PluginLoadOrderReport {
  const byId = new Map<string, Pick<ValdevraPluginManifest, 'id' | 'version' | 'dependencies'>>();
  for (const m of manifests) {
    byId.set(m.id, m);
  }

  const issues: PluginDependencyIssue[] = [];
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const m of manifests) {
    inDegree.set(m.id, 0);
    dependents.set(m.id, []);
  }

  for (const m of manifests) {
    const deps = m.dependencies ?? {};
    for (const [depId, requiredRange] of Object.entries(deps)) {
      if (depId === m.id) {
        issues.push({
          code: VALDEVRA_ERROR_CODES.CIRCULAR_DEPENDENCY,
          pluginId: m.id,
          dependencyId: depId,
          message: `Plugin "${m.id}" cannot depend on itself.`,
        });
        inDegree.set(m.id, (inDegree.get(m.id) ?? 0) + 1);
        dependents.get(m.id)!.push(m.id);
        continue;
      }
      const target = byId.get(depId);
      if (!target) {
        issues.push({
          code: VALDEVRA_ERROR_CODES.DEPENDENCY_MISSING,
          pluginId: m.id,
          dependencyId: depId,
          message: `Plugin "${m.id}" requires missing dependency "${depId}" (${requiredRange}).`,
        });
        continue;
      }
      const minVer = normalizeMinVersionRange(requiredRange);
      if (requiredRange.trim() !== '*' && !isSemVerCompatible(minVer, target.version)) {
        issues.push({
          code: VALDEVRA_ERROR_CODES.INCOMPATIBLE_API_VERSION,
          pluginId: m.id,
          dependencyId: depId,
          message: `Plugin "${m.id}" requires "${depId}" compatible with "${requiredRange}", but found v${target.version}.`,
        });
      }
      inDegree.set(m.id, (inDegree.get(m.id) ?? 0) + 1);
      dependents.get(depId)!.push(m.id);
    }
  }

  // Kahn's algorithm with deterministic lexicographical tie-breaking
  const queue = Array.from(inDegree.entries())
    .filter(([, deg]) => deg === 0)
    .map(([id]) => id)
    .sort();
  const order: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    const nextNodes = (dependents.get(current) ?? []).sort();
    for (const dep of nextNodes) {
      const nextDeg = (inDegree.get(dep) ?? 1) - 1;
      inDegree.set(dep, nextDeg);
      if (nextDeg === 0) {
        queue.push(dep);
        queue.sort();
      }
    }
  }

  const cycles: string[][] = [];
  if (order.length < byId.size) {
    const remaining = Array.from(byId.keys())
      .filter((id) => !order.includes(id))
      .sort();
    cycles.push(remaining);
    if (!issues.some((i) => i.code === VALDEVRA_ERROR_CODES.CIRCULAR_DEPENDENCY)) {
      issues.push({
        code: VALDEVRA_ERROR_CODES.CIRCULAR_DEPENDENCY,
        pluginId: remaining[0]!,
        message: `Circular dependency detected among: ${remaining.join(' -> ')}.`,
      });
    }
  }

  return Object.freeze({
    valid: issues.length === 0 && cycles.length === 0,
    order: Object.freeze(order),
    cycles: Object.freeze(cycles.map((c) => Object.freeze(c))),
    issues: Object.freeze(issues),
  });
}

function stripTagsPlain(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collectStrings(value: unknown, acc: string[]): void {
  if (typeof value === 'string') {
    const cleaned = stripTagsPlain(value);
    if (cleaned) acc.push(cleaned);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, acc);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'url' || key === 'href' || key === 'src' || key === 'id' || key === 'type') {
        continue;
      }
      collectStrings(val, acc);
    }
  }
}

/**
 * Extracts clean plain text from an array of CMS blocks for excerpts, search indexing, and SEO descriptions.
 */
export function extractPlainTextFromBlocks(
  blocks: readonly ValdevraBlockInstance[],
  maxLength?: number
): string {
  const parts: string[] = [];
  for (const block of blocks ?? []) {
    collectStrings(block.data, parts);
  }
  const combined = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (maxLength !== undefined && maxLength > 3 && combined.length > maxLength) {
    return `${combined.slice(0, Math.floor(maxLength) - 1).trimEnd()}…`;
  }
  return combined;
}

/**
 * Computes word count, estimated reading minutes, human label, and clean excerpt
 * from a content entry, block array, or plain/HTML string.
 */
export function computeReadingTime(
  input: Pick<ValdevraContentEntry, 'title' | 'fields' | 'blocks'> | readonly ValdevraBlockInstance[] | string,
  options?: { wordsPerMinute?: number; excerptLength?: number }
): ValdevraReadingTimeResult {
  const wpm = Math.max(60, Math.min(600, Math.floor(options?.wordsPerMinute ?? 220)));
  const excerptLen = Math.max(24, Math.min(400, Math.floor(options?.excerptLength ?? 160)));

  let plain = '';
  if (typeof input === 'string') {
    plain = stripTagsPlain(input);
  } else if (Array.isArray(input)) {
    plain = extractPlainTextFromBlocks(input);
  } else {
    const entry = input as Pick<ValdevraContentEntry, 'title' | 'fields' | 'blocks'>;
    const chunks: string[] = [];
    if (entry.title) chunks.push(stripTagsPlain(entry.title));
    if (typeof entry.fields?.excerpt === 'string') chunks.push(stripTagsPlain(entry.fields.excerpt));
    if (typeof entry.fields?.body === 'string') chunks.push(stripTagsPlain(entry.fields.body));
    const blockText = extractPlainTextFromBlocks(entry.blocks ?? []);
    if (blockText) chunks.push(blockText);
    plain = chunks.join(' ').replace(/\s+/g, ' ').trim();
  }

  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const minutes = words === 0 ? 1 : Math.max(1, Math.ceil(words / wpm));
  const excerpt =
    plain.length > excerptLen
      ? `${plain.slice(0, excerptLen - 1).trimEnd()}…`
      : plain;

  return Object.freeze({
    words,
    minutes,
    label: `${minutes} min read`,
    excerpt,
  });
}
