import React, { Suspense, lazy } from 'react';
import { VwfErrorBoundary } from '@valdevra/react';
import { ValdevraRuntimeProvider } from './components/ValdevraRuntimeProvider';
import { FrontendRenderer } from './components/frontend/FrontendRenderer';
import { navigateWithValdevra, useValdevraPathname } from './core/navigation';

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
      <Suspense fallback={<AdminLoadingFallback />}>
        <AdminRouter />
      </Suspense>
    );
  }
  return <FrontendRenderer />;
}

function RootRuntimeFallback({ onReset }: { onReset: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50 px-6 text-center text-slate-900">
      <div className="max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="font-mono text-xs uppercase tracking-widest text-slate-500">
          Valdevra.js Recovery
        </p>
        <h1 className="text-xl font-bold">An unexpected rendering error occurred</h1>
        <p className="text-sm text-slate-600">
          You can return safely to the storefront or open Admin Safe Mode with non-core plugins paused.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              onReset();
              navigateWithValdevra('/');
            }}
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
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
  return (
    <ValdevraRuntimeProvider>
      <VwfErrorBoundary fallback={(_err, reset) => <RootRuntimeFallback onReset={reset} />}>
        <ValdevraAppRouter />
      </VwfErrorBoundary>
    </ValdevraRuntimeProvider>
  );
}

export default App;
