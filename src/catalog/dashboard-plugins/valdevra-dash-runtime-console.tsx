import React, { useState } from 'react';
import { RefreshCw, Terminal } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  showCacheStats: z.boolean(),
  showJobStats: z.boolean(),
});

export type RuntimeConsoleSettings = z.infer<typeof settingsSchema>;

const runtimeConsoleSettings = definePluginSettings({
  id: 'valdevra-dash-runtime-console',
  title: 'Runtime Diagnostics Console',
  description: 'Display live SDK diagnostics, cache utilization, active timers, and job queue stats.',
  schema: settingsSchema,
  defaults: {
    showCacheStats: true,
    showJobStats: true,
  },
});

function createRuntimeConsoleWidget(api: ValdevraPluginAPI) {
  return function RuntimeConsoleWidget() {
    const [, setTick] = useState(0);
    const diag = api.runtime.getDiagnostics();
    const usedKb =
      diag.storageUsedBytes !== null ? (diag.storageUsedBytes / 1024).toFixed(1) : 'n/a';
    const maxMb = (diag.storageMaxBytes / (1024 * 1024)).toFixed(1);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              Runtime Console
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            aria-label="Refresh runtime diagnostics"
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 shrink-0"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
          <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
            <p className="font-sans text-[11px] text-slate-500">SDK API</p>
            <p className="mt-0.5 font-semibold text-slate-900">v{diag.apiVersion}</p>
          </div>
          <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
            <p className="font-sans text-[11px] text-slate-500">Active Plugins</p>
            <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
              {diag.activePluginCount}
            </p>
          </div>
          <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
            <p className="font-sans text-[11px] text-slate-500">Storage Quota</p>
            <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
              {usedKb} KB / {maxMb} MB
            </p>
          </div>
          <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
            <p className="font-sans text-[11px] text-slate-500">Cache Hits / Miss</p>
            <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
              {diag.cacheStats.hits} / {diag.cacheStats.misses}
            </p>
          </div>
          <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
            <p className="font-sans text-[11px] text-slate-500">Active Timers</p>
            <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
              {diag.activeTimerCount}
            </p>
          </div>
          <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
            <p className="font-sans text-[11px] text-slate-500">Job Queue</p>
            <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
              {diag.jobStats.running} run · {diag.jobStats.queued} q
            </p>
          </div>
        </div>
      </div>
    );
  };
}

export const valdevraDashRuntimeConsolePlugin = defineValdevraPlugin<RuntimeConsoleSettings>({
  manifest: {
    id: 'valdevra-dash-runtime-console',
    name: 'Runtime Diagnostics Console',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Reports live ValdevraCMS SDK runtime diagnostics including cache stats, storage quota, active timers, and job queue counters.',
    permissions: ['settings:read', 'settings:write', 'ui:slots', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'none',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: runtimeConsoleSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 22,
      permission: 'settings:read',
      Component: createRuntimeConsoleWidget(api),
    },
  ],
});

export default valdevraDashRuntimeConsolePlugin;
