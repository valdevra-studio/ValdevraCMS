/**
 * Valdevra Runtime Hooks & Diagnostics — Native hook scheduler, context,
 * ordering validation, and component tree inspection complementing src/valdevra/view.ts.
 */
import type { ComponentContextToken } from './view.ts';

interface HookSlot {
  kind: string;
  value: unknown;
  deps?: readonly unknown[];
  cleanup?: () => void;
  debugLabel?: string;
}

export interface ComponentRuntimeInstance {
  readonly id: string;
  readonly name: string;
  readonly hooks: HookSlot[];
  renderCount: number;
  lastRenderMs: number;
  lastRenderedAt: number;
  parentId: string | null;
  mounted: boolean;
  onUpdate?: () => void;
}

export interface RuntimeWarningRecord {
  id: string;
  level: 'warn' | 'error';
  source: string;
  message: string;
  timestamp: string;
}

const instanceRegistry = new Map<string, ComponentRuntimeInstance>();
const warningLog: RuntimeWarningRecord[] = [];
const contextStacks = new Map<symbol, unknown[]>();

let activeInstance: ComponentRuntimeInstance | null = null;
let activeHookIndex = 0;
let pendingEffects: Array<() => void> = [];
let pendingLayoutEffects: Array<() => void> = [];
let idSeq = 0;

function shallowDepsEqual(prev?: readonly unknown[], next?: readonly unknown[]): boolean {
  if (!prev || !next) return false;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return false;
  }
  return true;
}

function requireActiveInstance(hookName: string): { inst: ComponentRuntimeInstance; idx: number } {
  if (!activeInstance) {
    throw new Error(`[Valdevra Runtime] ${hookName} must be called inside a component scope.`);
  }
  const idx = activeHookIndex;
  activeHookIndex += 1;
  const existing = activeInstance.hooks[idx];
  if (existing && existing.kind !== hookName) {
    const msg = `Hook order mismatch in "${activeInstance.name}": expected ${existing.kind} at index ${idx}, got ${hookName}.`;
    recordRuntimeWarning('warn', activeInstance.name, msg);
    throw new Error(`[Valdevra Runtime] ${msg}`);
  }
  return { inst: activeInstance, idx };
}

export function createComponentInstance(
  name: string,
  options: { id?: string; parentId?: string | null; onUpdate?: () => void } = {}
): ComponentRuntimeInstance {
  idSeq += 1;
  const id = options.id ?? `vcomp-${idSeq}`;
  const inst: ComponentRuntimeInstance = {
    id,
    name,
    hooks: [],
    renderCount: 0,
    lastRenderMs: 0,
    lastRenderedAt: Date.now(),
    parentId: options.parentId ?? activeInstance?.id ?? null,
    mounted: true,
    onUpdate: options.onUpdate,
  };
  instanceRegistry.set(id, inst);
  return inst;
}

export function unmountComponentInstance(instance: ComponentRuntimeInstance): void {
  instance.mounted = false;
  for (const slot of instance.hooks) {
    if (typeof slot.cleanup === 'function') {
      try {
        slot.cleanup();
      } catch (err) {
        recordRuntimeWarning(
          'error',
          instance.name,
          err instanceof Error ? err.message : 'Hook cleanup error'
        );
      }
      slot.cleanup = undefined;
    }
  }
  instanceRegistry.delete(instance.id);
}

/** Execute a component render pass within a tracked Valdevra hook scope. */
export function runWithComponentScope<T>(
  instance: ComponentRuntimeInstance,
  fn: () => T
): T {
  const prevInstance = activeInstance;
  const prevIndex = activeHookIndex;
  const prevEffects = pendingEffects;
  const prevLayoutEffects = pendingLayoutEffects;

  activeInstance = instance;
  activeHookIndex = 0;
  pendingEffects = [];
  pendingLayoutEffects = [];

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const result = fn();
    instance.renderCount += 1;
    instance.lastRenderedAt = Date.now();
    instance.lastRenderMs =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

    const layoutToRun = pendingLayoutEffects;
    const effectsToRun = pendingEffects;
    for (const run of layoutToRun) run();
    for (const run of effectsToRun) run();
    return result;
  } finally {
    activeInstance = prevInstance;
    activeHookIndex = prevIndex;
    pendingEffects = prevEffects;
    pendingLayoutEffects = prevLayoutEffects;
  }
}

export function useValdevraState<T>(
  initial: T | (() => T)
): [T, (next: T | ((prev: T) => T)) => void] {
  const { inst, idx } = requireActiveInstance('useValdevraState');
  if (!inst.hooks[idx]) {
    inst.hooks[idx] = {
      kind: 'useValdevraState',
      value: typeof initial === 'function' ? (initial as () => T)() : initial,
    };
  }
  const slot = inst.hooks[idx]!;
  const setState = (next: T | ((prev: T) => T)) => {
    const prev = slot.value as T;
    const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
    if (Object.is(prev, resolved)) return;
    slot.value = resolved;
    if (inst.mounted) inst.onUpdate?.();
  };
  return [slot.value as T, setState];
}

export function useValdevraReducer<TState, TAction>(
  reducer: (state: TState, action: TAction) => TState,
  initialState: TState
): [TState, (action: TAction) => void] {
  const { inst, idx } = requireActiveInstance('useValdevraReducer');
  if (!inst.hooks[idx]) {
    inst.hooks[idx] = { kind: 'useValdevraReducer', value: initialState };
  }
  const slot = inst.hooks[idx]!;
  const dispatch = (action: TAction) => {
    const prev = slot.value as TState;
    const next = reducer(prev, action);
    if (Object.is(prev, next)) return;
    slot.value = next;
    if (inst.mounted) inst.onUpdate?.();
  };
  return [slot.value as TState, dispatch];
}

export function useValdevraRef<T>(initialValue: T): { current: T } {
  const { inst, idx } = requireActiveInstance('useValdevraRef');
  if (!inst.hooks[idx]) {
    inst.hooks[idx] = { kind: 'useValdevraRef', value: { current: initialValue } };
  }
  return inst.hooks[idx]!.value as { current: T };
}

export function useValdevraMemo<T>(factory: () => T, deps: readonly unknown[]): T {
  const { inst, idx } = requireActiveInstance('useValdevraMemo');
  const existing = inst.hooks[idx];
  if (!existing || !shallowDepsEqual(existing.deps, deps)) {
    inst.hooks[idx] = {
      kind: 'useValdevraMemo',
      value: factory(),
      deps: [...deps],
    };
  }
  return inst.hooks[idx]!.value as T;
}

export function useValdevraCallback<T extends (...args: never[]) => unknown>(
  callback: T,
  deps: readonly unknown[]
): T {
  return useValdevraMemo(() => callback, deps);
}

export function useValdevraEffect(
  effectFn: () => void | (() => void),
  deps?: readonly unknown[]
): void {
  const { inst, idx } = requireActiveInstance('useValdevraEffect');
  const existing = inst.hooks[idx];
  const shouldRun = !existing || !deps || !shallowDepsEqual(existing.deps, deps);
  if (!existing) {
    inst.hooks[idx] = { kind: 'useValdevraEffect', value: null, deps: deps ? [...deps] : undefined };
  } else {
    existing.deps = deps ? [...deps] : undefined;
  }
  if (shouldRun) {
    const slot = inst.hooks[idx]!;
    pendingEffects.push(() => {
      if (typeof slot.cleanup === 'function') {
        slot.cleanup();
        slot.cleanup = undefined;
      }
      const cleanup = effectFn();
      if (typeof cleanup === 'function') {
        slot.cleanup = cleanup;
      }
    });
  }
}

export function useValdevraLayoutEffect(
  effectFn: () => void | (() => void),
  deps?: readonly unknown[]
): void {
  const { inst, idx } = requireActiveInstance('useValdevraLayoutEffect');
  const existing = inst.hooks[idx];
  const shouldRun = !existing || !deps || !shallowDepsEqual(existing.deps, deps);
  if (!existing) {
    inst.hooks[idx] = { kind: 'useValdevraLayoutEffect', value: null, deps: deps ? [...deps] : undefined };
  } else {
    existing.deps = deps ? [...deps] : undefined;
  }
  if (shouldRun) {
    const slot = inst.hooks[idx]!;
    pendingLayoutEffects.push(() => {
      if (typeof slot.cleanup === 'function') {
        slot.cleanup();
        slot.cleanup = undefined;
      }
      const cleanup = effectFn();
      if (typeof cleanup === 'function') {
        slot.cleanup = cleanup;
      }
    });
  }
}

export function useValdevraId(prefix = 'vid'): string {
  const { inst, idx } = requireActiveInstance('useValdevraId');
  if (!inst.hooks[idx]) {
    inst.hooks[idx] = { kind: 'useValdevraId', value: `${prefix}-${inst.id}-${idx}` };
  }
  return inst.hooks[idx]!.value as string;
}

export function withContextValue<T, R>(
  token: ComponentContextToken<T>,
  value: T,
  fn: () => R
): R {
  const key = token.id;
  let stack = contextStacks.get(key);
  if (!stack) {
    stack = [];
    contextStacks.set(key, stack);
  }
  stack.push(value);
  try {
    return fn();
  } finally {
    stack.pop();
  }
}

export function useValdevraContext<T>(token: ComponentContextToken<T>): T {
  requireActiveInstance('useValdevraContext');
  const stack = contextStacks.get(token.id);
  if (stack && stack.length > 0) {
    return stack[stack.length - 1] as T;
  }
  return token.defaultValue;
}

export function useValdevraImperativeHandle<T>(
  ref: { current: T | null } | null | undefined,
  createHandle: () => T,
  deps: readonly unknown[]
): void {
  const { inst, idx } = requireActiveInstance('useValdevraImperativeHandle');
  const existing = inst.hooks[idx];
  if (!existing || !shallowDepsEqual(existing.deps, deps)) {
    const handle = createHandle();
    inst.hooks[idx] = { kind: 'useValdevraImperativeHandle', value: handle, deps: [...deps] };
    if (ref) ref.current = handle;
  }
}

export function useValdevraSyncExternalStore<T>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => T
): T {
  const { inst, idx } = requireActiveInstance('useValdevraSyncExternalStore');
  const value = getSnapshot();
  if (!inst.hooks[idx]) {
    const unsub = subscribe(() => {
      if (inst.mounted) inst.onUpdate?.();
    });
    inst.hooks[idx] = {
      kind: 'useValdevraSyncExternalStore',
      value,
      cleanup: unsub,
    };
  } else {
    inst.hooks[idx]!.value = value;
  }
  return value;
}

export function useValdevraTransition(): [boolean, (callback: () => void) => void] {
  const { inst, idx } = requireActiveInstance('useValdevraTransition');
  if (!inst.hooks[idx]) {
    inst.hooks[idx] = { kind: 'useValdevraTransition', value: false };
  }
  const slot = inst.hooks[idx]!;
  const startTransition = (callback: () => void) => {
    slot.value = true;
    try {
      callback();
    } finally {
      slot.value = false;
    }
  };
  return [Boolean(slot.value), startTransition];
}

export function useValdevraDeferredValue<T>(value: T): T {
  const { inst, idx } = requireActiveInstance('useValdevraDeferredValue');
  if (!inst.hooks[idx]) {
    inst.hooks[idx] = { kind: 'useValdevraDeferredValue', value };
  }
  const prev = inst.hooks[idx]!.value as T;
  inst.hooks[idx]!.value = value;
  return prev === undefined ? value : value;
}

export function useValdevraDebugValue<T>(value: T, format?: (value: T) => unknown): void {
  const { inst, idx } = requireActiveInstance('useValdevraDebugValue');
  inst.hooks[idx] = {
    kind: 'useValdevraDebugValue',
    value: format ? format(value) : value,
    debugLabel: String(format ? format(value) : value),
  };
}

export function recordRuntimeWarning(
  level: 'warn' | 'error',
  source: string,
  message: string
): void {
  idSeq += 1;
  warningLog.unshift({
    id: `vwarn-${idSeq}`,
    level,
    source,
    message,
    timestamp: new Date().toISOString(),
  });
  if (warningLog.length > 100) warningLog.pop();
}

export function clearRuntimeWarnings(): void {
  warningLog.length = 0;
}

export function getComponentTreeSnapshot() {
  return Array.from(instanceRegistry.values()).map((inst) => ({
    id: inst.id,
    name: inst.name,
    parentId: inst.parentId,
    renderCount: inst.renderCount,
    lastRenderMs: Number(inst.lastRenderMs.toFixed(3)),
    lastRenderedAt: inst.lastRenderedAt,
    hookCount: inst.hooks.length,
    hooks: inst.hooks.map((h, index) => ({
      index,
      kind: h.kind,
      debugLabel: h.debugLabel,
    })),
  }));
}

export function getRuntimeDiagnostics() {
  const instances = getComponentTreeSnapshot();
  const totalRenders = instances.reduce((sum, i) => sum + i.renderCount, 0);
  const totalHooks = instances.reduce((sum, i) => sum + i.hookCount, 0);
  return {
    activeComponents: instances.length,
    totalRenders,
    totalHooks,
    warnings: [...warningLog],
    components: instances,
  };
}
