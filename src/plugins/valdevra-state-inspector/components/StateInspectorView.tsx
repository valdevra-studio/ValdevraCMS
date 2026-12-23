import React, { useEffect, useMemo, useState } from 'react';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import { createStore } from '@/src/valdevra/store';
import {
  clearStoreHistory,
  diffStateSnapshots,
  getStoreHistory,
  listInspectableStores,
  recordStoreHistory,
  redactSensitiveKeys,
  registerInspectableStore,
  subscribeStoreRegistry,
} from '@/src/valdevra/storeInspector';
import { cx } from '@/src/valdevra/classes';
import type { StateInspectorSettings } from '../settings';

const sandboxStore = createStore({
  name: 'inspector-sandbox',
  initialState: {
    count: 1,
    activePanel: 'overview',
    themeMode: 'light',
    apiToken: 'tok_redacted_example_secret',
  },
  actions: {
    increment: (state) => ({ count: state.count + 1 }),
    decrement: (state) => ({ count: state.count - 1 }),
    toggleTheme: (state) => ({ themeMode: state.themeMode === 'light' ? 'dark' : 'light' }),
    setPanel: (_state, panel: string) => ({ activePanel: panel }),
  },
  maxHistory: 30,
});

export function StateInspectorView({
  getSettings,
}: {
  getSettings: () => StateInspectorSettings;
}) {
  const settings = getSettings();
  const [tick, setTick] = useState(0);
  const [selectedStoreId, setSelectedStoreId] = useState('inspector-sandbox');
  const [savedSnapshot, setSavedSnapshot] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    const unregister = registerInspectableStore({
      id: 'inspector-sandbox',
      name: 'Inspector Sandbox Store (Test)',
      getState: () => sandboxStore.peek(),
      subscribe: (listener) => sandboxStore.subscribe(() => listener()),
      setState: (patch) => {
        sandboxStore.setState(patch);
        recordStoreHistory('inspector-sandbox', 'setState', sandboxStore.peek());
      },
      undo: () => {
        const ok = sandboxStore.undo();
        if (ok) recordStoreHistory('inspector-sandbox', 'undo', sandboxStore.peek());
        return ok;
      },
      redo: () => {
        const ok = sandboxStore.redo();
        if (ok) recordStoreHistory('inspector-sandbox', 'redo', sandboxStore.peek());
        return ok;
      },
      canUndo: () => sandboxStore.canUndo(),
      canRedo: () => sandboxStore.canRedo(),
      reset: () => {
        sandboxStore.reset();
        recordStoreHistory('inspector-sandbox', 'reset', sandboxStore.peek());
      },
    });
    const unsubRegistry = subscribeStoreRegistry(() => setTick((t) => t + 1));
    const unsubStore = sandboxStore.subscribe(() => setTick((t) => t + 1));
    return () => {
      unsubStore();
      unsubRegistry();
      unregister();
    };
  }, []);

  const stores = useMemo(() => {
    void tick;
    return listInspectableStores();
  }, [tick]);

  const activeStore = stores.find((s) => s.id === selectedStoreId) ?? stores[0] ?? null;
  const rawState = activeStore ? activeStore.getState() : {};
  const displayedState = settings.redactSensitiveFields ? redactSensitiveKeys(rawState) : rawState;
  const history = useMemo(() => {
    void tick;
    return activeStore ? getStoreHistory(activeStore.id) : [];
  }, [activeStore, tick]);

  const diffs = savedSnapshot && activeStore
    ? diffStateSnapshots(savedSnapshot, activeStore.getState())
    : [];

  const runSandboxAction = (name: string, fn: () => void) => {
    fn();
    recordStoreHistory('inspector-sandbox', name, sandboxStore.peek());
  };

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ValdevraIcon name="database" size={20} className="text-slate-700 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900">Valdevra State Inspector</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Inspect registered Valdevra Stores, action history, snapshot diffs, and undo/redo stacks with automatic secret redaction.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 self-start sm:self-auto">
          <ValdevraIcon name="shield-check" size={14} />
          {settings.redactSensitiveFields ? 'Secret Redaction ON' : 'Redaction OFF'}
        </span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        <aside className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-4 min-w-0">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Registered Stores ({stores.length})
            </h2>
            <div className="space-y-1.5">
              {stores.map((store) => (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => setSelectedStoreId(store.id)}
                  className={cx(
                    'w-full text-left rounded-md border px-3 py-2 text-xs transition',
                    activeStore?.id === store.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  )}
                >
                  <div className="font-semibold">{store.name}</div>
                  <div className={cx('font-mono text-[11px]', activeStore?.id === store.id ? 'text-slate-300' : 'text-slate-500')}>
                    {store.id}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {activeStore?.id === 'inspector-sandbox' && (
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Sandbox Actions
              </h3>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => runSandboxAction('increment', () => sandboxStore.actions.increment())} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50">+1 Count</button>
                <button type="button" onClick={() => runSandboxAction('decrement', () => sandboxStore.actions.decrement())} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50">-1 Count</button>
                <button type="button" onClick={() => runSandboxAction('toggleTheme', () => sandboxStore.actions.toggleTheme())} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50">Toggle Theme</button>
                <button type="button" onClick={() => runSandboxAction('setPanel', () => sandboxStore.actions.setPanel(sandboxStore.peek().activePanel === 'overview' ? 'settings' : 'overview'))} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50">Switch Panel</button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button type="button" disabled={!activeStore.canUndo?.()} onClick={() => activeStore.undo?.()} className="rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 disabled:opacity-40">Undo</button>
                <button type="button" disabled={!activeStore.canRedo?.()} onClick={() => activeStore.redo?.()} className="rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 disabled:opacity-40">Redo</button>
                <button type="button" onClick={() => activeStore.reset?.()} className="rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">Reset</button>
              </div>
            </div>
          )}
        </aside>

        <section className="lg:col-span-8 space-y-4 min-w-0">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Current State Tree</h2>
              <button
                type="button"
                onClick={() => activeStore && setSavedSnapshot(structuredClone(activeStore.getState()))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ValdevraIcon name="camera" size={13} />
                Capture Snapshot
              </button>
            </div>
            <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-xs font-mono text-slate-100 leading-relaxed">
              <code>{JSON.stringify(displayedState, null, 2)}</code>
            </pre>
          </div>

          {savedSnapshot && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Snapshot Comparison ({diffs.length} change{diffs.length === 1 ? '' : 's'})
              </h2>
              {diffs.length === 0 ? (
                <p className="text-xs text-slate-500">Current state matches the captured snapshot.</p>
              ) : (
                <ul className="space-y-1 text-xs font-mono">
                  {diffs.map((d) => (
                    <li key={d.path} className="rounded bg-slate-50 px-2.5 py-1.5 border border-slate-100">
                      <span className="font-semibold text-slate-900">{d.path}</span>{' '}
                      <span className="text-slate-500">({d.kind})</span>: {JSON.stringify(d.before)} →{' '}
                      <span className="text-emerald-700 font-semibold">{JSON.stringify(d.after)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Action History ({history.length})</h2>
              <button
                type="button"
                onClick={() => activeStore && clearStoreHistory(activeStore.id)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No recorded actions yet.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                {history.map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="font-semibold text-slate-800">{item.action}</span>
                    <span className="text-slate-500 truncate">{JSON.stringify(item.snapshot)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
