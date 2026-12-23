/**
 * Valdevra Store Inspector Bridge — Global store registry, shallow equality,
 * snapshot diffing, and sensitive-key redaction extending src/valdevra/store.ts.
 */

export interface RegisteredStoreEntry {
  readonly id: string;
  readonly name: string;
  readonly persistKey?: string;
  readonly createdAt: string;
  getState: () => Record<string, unknown>;
  subscribe: (listener: () => void) => () => void;
  setState?: (patch: Record<string, unknown>) => void;
  undo?: () => boolean;
  redo?: () => boolean;
  canUndo?: () => boolean;
  canRedo?: () => boolean;
  reset?: () => void;
}

export interface StoreActionHistoryEntry {
  id: string;
  storeId: string;
  action: string;
  timestamp: string;
  snapshot: Record<string, unknown>;
}

export interface StateDiffEntry {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  before: unknown;
  after: unknown;
}

const SENSITIVE_KEY_PATTERN = /(password|secret|token|apikey|api_key|credential|authorization|cookie|privatekey)/i;

/** Recursively redact sensitive keys before devtools inspection or persistence export. */
export function redactSensitiveKeys(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveKeys(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redactSensitiveKeys(v, depth + 1);
    }
  }
  return out;
}

/** Shallow equality comparator for selective store subscriptions. */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  const keysA = Object.keys(a as Record<string, unknown>);
  const keysB = Object.keys(b as Record<string, unknown>);
  if (keysA.length !== keysB.length) return false;
  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  for (let i = 0; i < keysA.length; i += 1) {
    const key = keysA[i]!;
    if (!Object.prototype.hasOwnProperty.call(recB, key) || !Object.is(recA[key], recB[key])) {
      return false;
    }
  }
  return true;
}

/** Compute structural diffs between two state snapshots. */
export function diffStateSnapshots(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  prefix = ''
): StateDiffEntry[] {
  const diffs: StateDiffEntry[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const hasBefore = Object.prototype.hasOwnProperty.call(before, key);
    const hasAfter = Object.prototype.hasOwnProperty.call(after, key);
    const valB = before[key];
    const valA = after[key];

    const isSensitive = SENSITIVE_KEY_PATTERN.test(key);
    const safeBefore = isSensitive ? '[REDACTED]' : redactSensitiveKeys(valB);
    const safeAfter = isSensitive ? '[REDACTED]' : redactSensitiveKeys(valA);

    if (!hasBefore && hasAfter) {
      diffs.push({ path, kind: 'added', before: undefined, after: safeAfter });
    } else if (hasBefore && !hasAfter) {
      diffs.push({ path, kind: 'removed', before: safeBefore, after: undefined });
    } else if (
      valB &&
      valA &&
      typeof valB === 'object' &&
      typeof valA === 'object' &&
      !Array.isArray(valB) &&
      !Array.isArray(valA)
    ) {
      diffs.push(
        ...diffStateSnapshots(
          valB as Record<string, unknown>,
          valA as Record<string, unknown>,
          path
        )
      );
    } else if (!Object.is(valB, valA)) {
      diffs.push({
        path,
        kind: 'changed',
        before: safeBefore,
        after: safeAfter,
      });
    }
  }
  return diffs;
}

const stores = new Map<string, RegisteredStoreEntry>();
const history: StoreActionHistoryEntry[] = [];
const listeners = new Set<() => void>();
let historySeq = 0;

function emit() {
  listeners.forEach((fn) => fn());
}

export function registerInspectableStore(entry: Omit<RegisteredStoreEntry, 'createdAt'>): () => void {
  const record: RegisteredStoreEntry = {
    ...entry,
    createdAt: new Date().toISOString(),
  };
  stores.set(record.id, record);
  recordStoreHistory(record.id, 'register', record.getState());
  emit();
  return () => {
    stores.delete(record.id);
    emit();
  };
}

export function recordStoreHistory(
  storeId: string,
  action: string,
  snapshot: Record<string, unknown>
): void {
  historySeq += 1;
  history.unshift({
    id: `shist-${historySeq}`,
    storeId,
    action,
    timestamp: new Date().toISOString(),
    snapshot: redactSensitiveKeys(snapshot) as Record<string, unknown>,
  });
  if (history.length > 120) history.pop();
  emit();
}

export function listInspectableStores(): RegisteredStoreEntry[] {
  return Array.from(stores.values());
}

export function getStoreHistory(storeId?: string): StoreActionHistoryEntry[] {
  if (!storeId) return [...history];
  return history.filter((entry) => entry.storeId === storeId);
}

export function clearStoreHistory(storeId?: string): void {
  if (!storeId) {
    history.length = 0;
  } else {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (history[i]!.storeId === storeId) history.splice(i, 1);
    }
  }
  emit();
}

export function subscribeStoreRegistry(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Memoized derived selector with shallow equality caching.
 * Recomputes only when the input state reference changes or the derived slice fails equalityFn.
 */
export function createComputedSelector<TState, TResult>(
  selector: (state: TState) => TResult,
  equalityFn: (a: TResult, b: TResult) => boolean = shallowEqual
): (state: TState) => TResult {
  let hasPrev = false;
  let prevState: TState;
  let prevResult: TResult;

  return (state: TState): TResult => {
    if (hasPrev && Object.is(state, prevState)) {
      return prevResult;
    }
    const nextResult = selector(state);
    if (hasPrev && equalityFn(prevResult, nextResult)) {
      prevState = state;
      return prevResult;
    }
    hasPrev = true;
    prevState = state;
    prevResult = nextResult;
    return nextResult;
  };
}

export interface MigratingStorageOptions<TState> {
  key: string;
  version: number;
  migrate?: (persistedState: unknown, fromVersion: number) => TState;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/**
 * Versioned JSON persistence adapter with safe parsing, schema migration hooks,
 * and automatic fallback in non-browser/SSR environments.
 */
export function createMigratingStorageAdapter<TState>(options: MigratingStorageOptions<TState>) {
  const resolveStorage = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null => {
    if (options.storage) return options.storage;
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    return null;
  };

  return {
    load(): TState | null {
      const store = resolveStorage();
      if (!store) return null;
      try {
        const raw = store.getItem(options.key);
        if (!raw) return null;
        const envelope = JSON.parse(raw) as { version?: number; state?: unknown };
        const fromVersion = typeof envelope?.version === 'number' ? envelope.version : 0;
        const payload = envelope && 'state' in envelope ? envelope.state : envelope;
        if (fromVersion !== options.version) {
          if (typeof options.migrate === 'function') {
            return options.migrate(payload, fromVersion);
          }
          return null;
        }
        return payload as TState;
      } catch {
        return null;
      }
    },
    save(state: TState): boolean {
      const store = resolveStorage();
      if (!store) return false;
      try {
        const envelope = JSON.stringify({ version: options.version, state });
        store.setItem(options.key, envelope);
        return true;
      } catch {
        return false;
      }
    },
    clear(): void {
      const store = resolveStorage();
      if (!store) return;
      try {
        store.removeItem(options.key);
      } catch {
        // Ignore storage errors in sandboxed contexts
      }
    },
  };
}

