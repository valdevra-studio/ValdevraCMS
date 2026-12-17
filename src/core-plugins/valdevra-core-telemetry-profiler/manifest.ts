import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreTelemetryProfilerManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-telemetry-profiler',
  name: 'Core SDK Profiler & Hook Tracer Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Profiles hook latencies, service lookup performance, slow-hook alerts, and bounded runtime trace buffers inside Core SDK.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Developer & Mesh',
  exclusiveDomain: 'core-telemetry-profiler',
  permissions: [
    'services:register',
    'commands:register',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
