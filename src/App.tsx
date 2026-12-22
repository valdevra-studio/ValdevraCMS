import React, { lazy, useEffect, useRef } from 'react';
import { VwfErrorBoundary, VwfSuspenseBoundary } from '@valdevra/react';
import { ValdevraRuntimeProvider } from './components/ValdevraRuntimeProvider';
import { FrontendRenderer } from './components/frontend/FrontendRenderer';
import { navigateWithValdevra, useValdevraPathname } from './core/navigation';

const RECOVERY_RELOAD_KEY = 'valdevra_recovery_reload_at';
const RECOVERY_RELOAD_COOLDOWN_MS = 15_000;

const AdminRouter = lazy(() =>
  import('./components/admin/AdminRouter').then((mod) => ({ default: mod.AdminRouter }))
);

function AdminLoadingFallback() {
  return (
    <div
      data-valdevra-surface="admin"
      className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600"
    >
      Loading ValdevraCMS Admin Studio...
    </div>
  );
}

function ValdevraAppRouter() {
  const pathname = useValdevraPathname();
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  if (isAdmin) {
    return (
      <VwfSuspenseBoundary fallback={<AdminLoadingFallback />}>
        <AdminRouter />
      </VwfSuspenseBoundary>
    );
  }
  return <FrontendRenderer />;
}

function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false;
  const msg = `${error.name} ${error.message}`;
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
    msg
  );
}

function isHookDispatcherError(error: Error | null): boolean {
  if (!error) return false;
  const msg = `${error.name} ${error.message}`;
  return /Cannot read properties of null \(reading ['"]use[A-Z]\w*['"]\)|Invalid hook call|Rendered more hooks|Rendered fewer hooks/i.test(
    msg
  );
}

function tryOneShotRecoveryReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_RELOAD_KEY);
    const last = raw ? Number(raw) : 0;
    const now = Date.now();
    if (Number.isFinite(last) && now - last < RECOVERY_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RECOVERY_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

function RootRuntimeFallback({
  error,
  componentStack,
  onReset,
}: {
  error: Error | null;
  componentStack?: string;
  onReset: () => void;
}) {
  const chunkError = isChunkLoadError(error);
  const hookError = isHookDispatcherError(error);
  const requiresReload = chunkError || hookError;

  useEffect(() => {
    if (requiresReload) {
      tryOneShotRecoveryReload();
    }
  }, [requiresReload]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50 px-6 text-center text-slate-900">
      <div className="max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="font-mono text-xs uppercase tracking-widest text-slate-500">
          Valdevra.js Recovery
        </p>
        <h1 className="text-xl font-bold">
          {chunkError
            ? 'Application assets were updated'
            : hookError
              ? 'Runtime module cache was refreshed'
              : 'An unexpected rendering error occurred'}
        </h1>
        <p className="text-sm text-slate-600">
          {chunkError
            ? 'A newer version of ValdevraCMS is ready. Reload the page to fetch the latest bundle.'
            : hookError
              ? 'A stale cached script caused a React runtime mismatch. Reload the page to synchronize all modules.'
              : 'You can retry rendering, return safely to the storefront, or open Admin Safe Mode with non-core plugins paused.'}
        </p>
        {error?.message ? (
          <details className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700">
            <summary className="cursor-pointer font-medium text-slate-800">
              Diagnostic details
            </summary>
            <p className="mt-1.5 break-words font-mono text-[11px] text-slate-600">
              {error.message}
            </p>
            {componentStack ? (
              <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap rounded border border-slate-200 bg-white p-2 font-mono text-[10px] leading-snug text-slate-500">
                {componentStack.trim()}
              </pre>
            ) : null}
          </details>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {requiresReload ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Reload App
            </button>
          ) : (
            <button
              type="button"
              onClick={onReset}
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Retry View
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onReset();
              navigateWithValdevra('/');
            }}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Return Home
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/admin?safeMode=true';
            }}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Open Safe Mode
          </button>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const componentStackRef = useRef<string>('');
  return (
    <ValdevraRuntimeProvider>
      <VwfErrorBoundary
        onError={(err, info) => {
          componentStackRef.current = info?.componentStack ?? '';
          console.error('[Valdevra.js Recovery]', err, info?.componentStack);
        }}
        fallback={(err, reset) => (
          <RootRuntimeFallback
            error={err}
            componentStack={componentStackRef.current}
            onReset={reset}
          />
        )}
      >
        <ValdevraAppRouter />
      </VwfErrorBoundary>
    </ValdevraRuntimeProvider>
  );
}

export default App;
