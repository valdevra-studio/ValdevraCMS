/**
 * Valdevra Store Compatibility Bridge — Native replacement for `zustand`.
 * Exposes `createStore`, `create`, and `useStore` backed directly by Valdevra.Store.
 */
import { useSyncExternalStore } from 'react';
import { signal, type Signal } from './signals';

export type SetStateFn<T> = (
  partial: Partial<T> | T | ((state: T) => Partial<T> | T),
  replace?: boolean
) => void;

export type GetStateFn<T> = () => T;

export type SubscribeFn<T> = (listener: (state: T, prevState: T) => void) => () => void;

export interface NativeStoreApi<T> {
  getState: GetStateFn<T>;
  getInitialState: GetStateFn<T>;
  setState: SetStateFn<T>;
  subscribe: SubscribeFn<T>;
}

export type StateCreator<T> = (
  set: SetStateFn<T>,
  get: GetStateFn<T>,
  api: NativeStoreApi<T>
) => T;

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Creates a vanilla reactive store with `getState`, `setState`, `getInitialState`, and `subscribe`.
 * Powered by Valdevra Signals (`src/valdevra/signals.ts`) with shallow partial merging matching Zustand v5 semantics.
 */
export function createStore<T>(initializer: StateCreator<T>): NativeStoreApi<T> {
  let stateSignal: Signal<T> | null = null;
  let initialState: T;
  let currentState: T;
  const listeners = new Set<(state: T, prevState: T) => void>();

  const getState: GetStateFn<T> = () => (stateSignal ? stateSignal.peek() : currentState);
  const getInitialState: GetStateFn<T> = () => initialState;

  const setState: SetStateFn<T> = (partial, replace = false) => {
    const prev = getState();
    const resolved =
      typeof partial === 'function'
        ? (partial as (state: T) => Partial<T> | T)(prev)
        : partial;

    if (Object.is(resolved, prev)) return;

    const next: T =
      replace || !isPlainRecord(prev) || !isPlainRecord(resolved)
        ? (resolved as T)
        : ({ ...prev, ...resolved } as T);

    currentState = next;
    if (stateSignal) {
      stateSignal.set(next);
    }
    for (const listener of listeners) {
      listener(next, prev);
    }
  };

  const subscribe: SubscribeFn<T> = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const api: NativeStoreApi<T> = {
    getState,
    getInitialState,
    setState,
    subscribe,
  };

  initialState = initializer(setState, getState, api);
  currentState = initialState;
  stateSignal = signal<T>(initialState, { name: 'storeCompat.state' });

  return api;
}

/** React hook binding to any NativeStoreApi instance with optional selector. */
export function useStore<T, U = T>(
  api: NativeStoreApi<T>,
  selector?: (state: T) => U
): U {
  const select = selector ?? ((state: T) => state as unknown as U);
  return useSyncExternalStore(
    (onChange) => api.subscribe(() => onChange()),
    () => select(api.getState()),
    () => select(api.getInitialState())
  );
}

export interface UseBoundStore<T> extends NativeStoreApi<T> {
  (): T;
  <U>(selector: (state: T) => U): U;
}

/** Creates a hook-bound reactive store matching Zustand's `create()` API. */
export function create<T>(initializer: StateCreator<T>): UseBoundStore<T> {
  const api = createStore(initializer);
  const useBound = (<U = T>(selector?: (state: T) => U) =>
    useStore(api, selector)) as UseBoundStore<T>;
  Object.assign(useBound, api);
  return useBound;
}

export default create;
