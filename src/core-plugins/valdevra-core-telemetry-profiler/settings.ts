import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreTelemetryProfilerManifest } from './manifest';

export const coreTelemetryProfilerSettingsSchema = z.object({
  traceHookLatency: z.boolean(),
  slowHookThresholdMs: z.number().int().min(5).max(500),
  sampleRatePercent: z.number().int().min(10).max(100),
  recordServiceLookups: z.boolean(),
  maxTraceBufferEntries: z.number().int().min(20).max(300),
  warnOnDeepHookChain: z.boolean(),
  deepChainAlertDepth: z.number().int().min(3).max(16),
});

export type CoreTelemetryProfilerSettings = z.infer<typeof coreTelemetryProfilerSettingsSchema>;

export const coreTelemetryProfilerSettingsDefaults: CoreTelemetryProfilerSettings = {
  traceHookLatency: true,
  slowHookThresholdMs: 35,
  sampleRatePercent: 100,
  recordServiceLookups: true,
  maxTraceBufferEntries: 120,
  warnOnDeepHookChain: true,
  deepChainAlertDepth: 8,
};

export const coreTelemetryProfilerSettingsConfig = {
  id: valdevraCoreTelemetryProfilerManifest.id,
  title: 'Core SDK Profiler & Hook Tracer Settings',
  description:
    'Configure hook duration sampling, slow-hook alerts, recursion depth thresholds, and trace buffer caps.',
  schema: coreTelemetryProfilerSettingsSchema,
  defaults: coreTelemetryProfilerSettingsDefaults,
};
