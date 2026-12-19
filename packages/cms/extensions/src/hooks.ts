export interface HookRegistration<TFn> {
  id: string;
  pluginId: string;
  name: string;
  priority: number;
  fn: TFn;
}

export type HookDiagnosticSink = (
  level: 'warn' | 'error',
  source: string,
  message: string,
  details?: string
) => void;

type ActionFn = (payload: unknown) => void | Promise<void>;
type FilterFn = (value: unknown, context?: Record<string, unknown>) => unknown;

export interface HookChannelDetail {
  name: string;
  handlers: { id: string; pluginId: string; priority: number }[];
}

function compareHookRegistrations<TFn>(
  a: HookRegistration<TFn>,
  b: HookRegistration<TFn>
): number {
  return (
    a.priority - b.priority ||
    a.pluginId.localeCompare(b.pluginId) ||
    a.id.localeCompare(b.id)
  );
}

export class IsolatedHookEngine {
  private actions = new Map<string, HookRegistration<ActionFn>[]>();
  private filters = new Map<string, HookRegistration<FilterFn>[]>();
  private depthMap = new Map<string, number>();
  private seq = 0;
  private maxDepth: number;
  private readonly onDiagnostic?: HookDiagnosticSink;

  constructor(options?: { maxDepth?: number; onDiagnostic?: HookDiagnosticSink }) {
    this.maxDepth = options?.maxDepth ?? 12;
    this.onDiagnostic = options?.onDiagnostic;
  }

  setMaxDepth(depth: number): void {
    if (!Number.isFinite(depth)) return;
    this.maxDepth = Math.max(4, Math.min(32, Math.trunc(depth)));
  }

  getMaxDepth(): number {
    return this.maxDepth;
  }

  addAction(pluginId: string, name: string, fn: ActionFn, priority = 10): () => void {
    const id = `action:${pluginId}:${name}:${++this.seq}`;
    const list = this.actions.get(name) ?? [];
    list.push({ id, pluginId, name, priority, fn });
    list.sort(compareHookRegistrations);
    this.actions.set(name, list);

    return () => {
      const current = this.actions.get(name);
      if (!current) return;
      const next = current.filter((item) => item.id !== id);
      if (next.length === 0) {
        this.actions.delete(name);
      } else {
        this.actions.set(name, next);
      }
    };
  }

  async doAction(name: string, payload?: unknown): Promise<void> {
    const currentDepth = this.depthMap.get(`action:${name}`) ?? 0;
    if (currentDepth >= this.maxDepth) {
      this.onDiagnostic?.(
        'error',
        'hook-engine',
        `Max recursion depth (${this.maxDepth}) exceeded on action "${name}".`,
        'Execution halted to prevent an infinite hook loop.'
      );
      return;
    }

    const list = [...(this.actions.get(name) ?? [])];
    if (list.length === 0) return;

    this.depthMap.set(`action:${name}`, currentDepth + 1);
    try {
      for (const reg of list) {
        try {
          await reg.fn(payload);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.onDiagnostic?.(
            'error',
            reg.pluginId,
            `Action handler "${name}" threw an isolated error.`,
            message
          );
        }
      }
    } finally {
      if (currentDepth === 0) {
        this.depthMap.delete(`action:${name}`);
      } else {
        this.depthMap.set(`action:${name}`, currentDepth);
      }
    }
  }

  addFilter<T = unknown>(
    pluginId: string,
    name: string,
    fn: (value: T, context?: Record<string, unknown>) => T | Promise<T>,
    priority = 10
  ): () => void {
    const id = `filter:${pluginId}:${name}:${++this.seq}`;
    const list = this.filters.get(name) ?? [];
    list.push({ id, pluginId, name, priority, fn: fn as FilterFn });
    list.sort(compareHookRegistrations);
    this.filters.set(name, list);

    return () => {
      const current = this.filters.get(name);
      if (!current) return;
      const next = current.filter((item) => item.id !== id);
      if (next.length === 0) {
        this.filters.delete(name);
      } else {
        this.filters.set(name, next);
      }
    };
  }

  applyFilters<T = unknown>(name: string, value: T, context?: Record<string, unknown>): T {
    const currentDepth = this.depthMap.get(`filter:${name}`) ?? 0;
    if (currentDepth >= this.maxDepth) {
      this.onDiagnostic?.(
        'error',
        'hook-engine',
        `Max recursion depth (${this.maxDepth}) exceeded on filter "${name}".`
      );
      return value;
    }

    const list = [...(this.filters.get(name) ?? [])];
    if (list.length === 0) return value;

    this.depthMap.set(`filter:${name}`, currentDepth + 1);
    let acc: unknown = value;
    try {
      for (const reg of list) {
        try {
          const next = reg.fn(acc, context);
          if (next instanceof Promise) {
            this.onDiagnostic?.(
              'warn',
              reg.pluginId,
              `Async filter registered on synchronous applyFilters("${name}"). Use applyFiltersAsync instead.`
            );
          } else {
            acc = next;
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.onDiagnostic?.(
            'error',
            reg.pluginId,
            `Filter handler "${name}" threw an isolated error; keeping prior value.`,
            message
          );
        }
      }
    } finally {
      if (currentDepth === 0) {
        this.depthMap.delete(`filter:${name}`);
      } else {
        this.depthMap.set(`filter:${name}`, currentDepth);
      }
    }

    return acc as T;
  }

  async applyFiltersAsync<T = unknown>(
    name: string,
    value: T,
    context?: Record<string, unknown>
  ): Promise<T> {
    const currentDepth = this.depthMap.get(`filterAsync:${name}`) ?? 0;
    if (currentDepth >= this.maxDepth) {
      this.onDiagnostic?.(
        'error',
        'hook-engine',
        `Max recursion depth (${this.maxDepth}) exceeded on async filter "${name}".`
      );
      return value;
    }

    const list = [...(this.filters.get(name) ?? [])];
    if (list.length === 0) return value;

    this.depthMap.set(`filterAsync:${name}`, currentDepth + 1);
    let acc: unknown = value;
    try {
      for (const reg of list) {
        try {
          acc = await reg.fn(acc, context);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.onDiagnostic?.(
            'error',
            reg.pluginId,
            `Async filter "${name}" threw an isolated error; keeping prior value.`,
            message
          );
        }
      }
    } finally {
      if (currentDepth === 0) {
        this.depthMap.delete(`filterAsync:${name}`);
      } else {
        this.depthMap.set(`filterAsync:${name}`, currentDepth);
      }
    }

    return acc as T;
  }

  getStats(): { actionCount: number; filterCount: number } {
    let actionCount = 0;
    let filterCount = 0;
    for (const list of this.actions.values()) actionCount += list.length;
    for (const list of this.filters.values()) filterCount += list.length;
    return { actionCount, filterCount };
  }

  getChannelSummary(): {
    actions: { name: string; count: number }[];
    filters: { name: string; count: number }[];
  } {
    return {
      actions: Array.from(this.actions.entries()).map(([name, list]) => ({
        name,
        count: list.length,
      })),
      filters: Array.from(this.filters.entries()).map(([name, list]) => ({
        name,
        count: list.length,
      })),
    };
  }

  getDetailedChannelSummary(): {
    actions: HookChannelDetail[];
    filters: HookChannelDetail[];
  } {
    const mapEntries = <TFn,>(
      source: Map<string, HookRegistration<TFn>[]>
    ): HookChannelDetail[] =>
      Array.from(source.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, list]) => ({
          name,
          handlers: list.map((reg) => ({
            id: reg.id,
            pluginId: reg.pluginId,
            priority: reg.priority,
          })),
        }));

    return {
      actions: mapEntries(this.actions),
      filters: mapEntries(this.filters),
    };
  }

  clear(): void {
    this.actions.clear();
    this.filters.clear();
    this.depthMap.clear();
  }
}
