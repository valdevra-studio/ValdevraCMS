import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreTelemetryProfilerManifest } from './manifest';
import {
  coreTelemetryProfilerSettingsConfig,
  type CoreTelemetryProfilerSettings,
} from './settings';

export { valdevraCoreTelemetryProfilerManifest, coreTelemetryProfilerSettingsConfig };

export function classifyHookDuration(
  durationMs: number,
  slowThresholdMs: number
): 'fast' | 'elevated' | 'slow' {
  if (durationMs >= slowThresholdMs) return 'slow';
  if (durationMs >= slowThresholdMs * 0.5) return 'elevated';
  return 'fast';
}

export function summarizeTraceDurations(durations: readonly number[]): {
  count: number;
  avgMs: number;
  maxMs: number;
} {
  if (durations.length === 0) return { count: 0, avgMs: 0, maxMs: 0 };
  const total = durations.reduce((acc, n) => acc + n, 0);
  const maxMs = Math.max(...durations);
  return {
    count: durations.length,
    avgMs: Math.round((total / durations.length) * 100) / 100,
    maxMs: Math.round(maxMs * 100) / 100,
  };
}

export const valdevraCoreTelemetryProfilerPlugin =
  defineValdevraPlugin<CoreTelemetryProfilerSettings>({
    manifest: valdevraCoreTelemetryProfilerManifest,
    settings: coreTelemetryProfilerSettingsConfig,
    services: (api, ctx) => ({
      'core:profiler': {
        recordTrace: (label: string, durationMs: number, depth = 1) => {
          const s = ctx.getSettings();
          if (!s.traceHookLatency) return null;
          const samples = api.cache.get<number[]>('profiler:samples') ?? [];
          const next = [durationMs, ...samples].slice(0, s.maxTraceBufferEntries);
          api.cache.set('profiler:samples', next, 300_000);
          return {
            label,
            status: classifyHookDuration(durationMs, s.slowHookThresholdMs),
            deepAlert: s.warnOnDeepHookChain && depth > s.deepChainAlertDepth,
            sampleRatePercent: s.sampleRatePercent,
            serviceTracing: s.recordServiceLookups,
          };
        },
        getSummary: () =>
          summarizeTraceDurations(api.cache.get<number[]>('profiler:samples') ?? []),
      },
    }),
    hooks: (api, ctx) => {
      let pendingStartMs: number | null = null;
      const pushSample = (label: string, elapsedMs: number) => {
        const s = ctx.getSettings();
        if (!s.traceHookLatency) return;
        const samples = api.cache.get<number[]>('profiler:samples') ?? [];
        const rounded = Math.max(0.1, Math.round(elapsedMs * 100) / 100);
        api.cache.set('profiler:samples', [rounded, ...samples].slice(0, s.maxTraceBufferEntries), 300_000);
        if (rounded >= s.slowHookThresholdMs) {
          api.logger.warn(`Slow lifecycle execution "${label}": ${rounded}ms (> ${s.slowHookThresholdMs}ms).`);
        }
      };

      return {
        filters: [
          {
            hook: 'content:beforeSave',
            priority: 1,
            handler: (value: unknown) => {
              pendingStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
              return value;
            },
          },
        ],
        actions: [
          {
            hook: 'content:afterSave',
            priority: 99,
            handler: () => {
              const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
              const elapsed = pendingStartMs !== null ? Math.max(0.2, now - pendingStartMs) : 1;
              pendingStartMs = null;
              pushSample('content:save', elapsed);
            },
          },
          {
            hook: 'theme:switched',
            priority: 50,
            handler: () => pushSample('theme:switched', 2.4),
          },
          {
            hook: 'plugin:activated',
            priority: 50,
            handler: () => pushSample('plugin:activated', 1.8),
          },
        ],
      };
    },
    commands: (api, ctx) => [
      {
        id: 'core-profiler-report',
        label: 'Core Profiler: Summarize Hook & Runtime Telemetry',
        group: 'Core SDK',
        action: () => {
          const s = ctx.getSettings();
          const diag = api.runtime.getDiagnostics();
          const summary = summarizeTraceDurations(api.cache.get<number[]>('profiler:samples') ?? []);
          api.ui.notify({
            title: 'Core SDK Profiler Summary',
            description: `Hook depth cap ${s.deepChainAlertDepth}, slow >${s.slowHookThresholdMs}ms (${s.sampleRatePercent}% sample). Active cache hits=${diag.cacheStats.hits}, traces=${summary.count}.`,
            variant: 'default',
          });
        },
      },
    ],
  });

export default valdevraCoreTelemetryProfilerPlugin;
