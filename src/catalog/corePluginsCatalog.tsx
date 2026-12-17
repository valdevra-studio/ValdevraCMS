import {
  validateExternalPlugin,
  type ValdevraCatalogPluginEntry,
  type ValdevraStandardPlugin,
} from '@cmsvaldevra/sdk';
import { valdevraCoreI18nProPlugin } from '@/src/core-plugins/valdevra-core-i18n-pro';
import { valdevraCoreSearchProPlugin } from '@/src/core-plugins/valdevra-core-search-pro';
import { valdevraCoreRevisionsProPlugin } from '@/src/core-plugins/valdevra-core-revisions-pro';
import { valdevraCoreSchemaArchitectPlugin } from '@/src/core-plugins/valdevra-core-schema-architect';
import { valdevraCoreMediaProPlugin } from '@/src/core-plugins/valdevra-core-media-pro';
import { valdevraCoreSchedulerProPlugin } from '@/src/core-plugins/valdevra-core-scheduler-pro';
import { valdevraCoreCacheProPlugin } from '@/src/core-plugins/valdevra-core-cache-pro';
import { valdevraCoreBackupSnapshotsPlugin } from '@/src/core-plugins/valdevra-core-backup-snapshots';
import { valdevraCoreRbacAuditProPlugin } from '@/src/core-plugins/valdevra-core-rbac-audit-pro';
import { valdevraCoreContentShieldPlugin } from '@/src/core-plugins/valdevra-core-content-shield';
import { valdevraCoreRateShieldPlugin } from '@/src/core-plugins/valdevra-core-rate-shield';
import { valdevraCoreWebhooksProPlugin } from '@/src/core-plugins/valdevra-core-webhooks-pro';
import { valdevraCoreTelemetryProfilerPlugin } from '@/src/core-plugins/valdevra-core-telemetry-profiler';
import { valdevraCoreWorkflowStagesPlugin } from '@/src/core-plugins/valdevra-core-workflow-stages';
import { valdevraCoreThemeTokenBridgePlugin } from '@/src/core-plugins/valdevra-core-theme-token-bridge';
import { valdevraCoreCliSyncPlugin } from '@/src/core-plugins/valdevra-core-cli-sync';

export {
  valdevraCoreI18nProPlugin,
  valdevraCoreSearchProPlugin,
  valdevraCoreRevisionsProPlugin,
  valdevraCoreSchemaArchitectPlugin,
  valdevraCoreMediaProPlugin,
  valdevraCoreSchedulerProPlugin,
  valdevraCoreCacheProPlugin,
  valdevraCoreBackupSnapshotsPlugin,
  valdevraCoreRbacAuditProPlugin,
  valdevraCoreContentShieldPlugin,
  valdevraCoreRateShieldPlugin,
  valdevraCoreWebhooksProPlugin,
  valdevraCoreTelemetryProfilerPlugin,
  valdevraCoreWorkflowStagesPlugin,
  valdevraCoreThemeTokenBridgePlugin,
  valdevraCoreCliSyncPlugin,
};

function assertValidCorePlugin(plugin: ValdevraStandardPlugin): ValdevraStandardPlugin {
  const report = validateExternalPlugin(plugin);
  if (!report.valid) {
    throw new Error(
      `Invalid Core SDK Pro plugin "${plugin.manifest.id}": ${report.errors.join('; ')}`
    );
  }
  return plugin;
}

export interface CorePluginBundle {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  readonly description: string;
  readonly pluginIds: readonly string[];
}

export const CORE_PLUGIN_BUNDLES: readonly CorePluginBundle[] = Object.freeze([
  {
    id: 'editorial-search-core',
    name: 'Editorial, i18n & Search Core',
    tagline: 'Multilingual routing, weighted search & schema integrity',
    description:
      'Equips Core SDK with translation fallback matrices, weighted inverted-index search, revision diffs, and strict content schema validation.',
    pluginIds: [
      valdevraCoreI18nProPlugin.manifest.id,
      valdevraCoreSearchProPlugin.manifest.id,
      valdevraCoreRevisionsProPlugin.manifest.id,
      valdevraCoreSchemaArchitectPlugin.manifest.id,
    ],
  },
  {
    id: 'performance-jobs-core',
    name: 'Media, Scheduler, Cache & Snapshots',
    tagline: 'Asset optimization, cron sweeps & hot cache recovery',
    description:
      'Activates focal-point media audits, concurrent background job queues, TTL edge caching, and portable core checkpointing.',
    pluginIds: [
      valdevraCoreMediaProPlugin.manifest.id,
      valdevraCoreSchedulerProPlugin.manifest.id,
      valdevraCoreCacheProPlugin.manifest.id,
      valdevraCoreBackupSnapshotsPlugin.manifest.id,
    ],
  },
  {
    id: 'security-shield-core',
    name: 'RBAC, Shield, Rate Guard & Webhooks',
    tagline: 'Zero-trust permissions, sanitizer & signed event bus',
    description:
      'Adds least-privilege role scanning, strict outbound embed sanitization, sliding-window write throttling, and HMAC local event dispatch.',
    pluginIds: [
      valdevraCoreRbacAuditProPlugin.manifest.id,
      valdevraCoreContentShieldPlugin.manifest.id,
      valdevraCoreRateShieldPlugin.manifest.id,
      valdevraCoreWebhooksProPlugin.manifest.id,
    ],
  },
  {
    id: 'developer-mesh-core',
    name: 'Profiler, Staging, Tokens & CLI Sync',
    tagline: 'Hook telemetry, staged publish gates & theme token bridge',
    description:
      'Unlocks live hook execution timing, pre-publish staging workflows, WCAG theme token auditing, and portable extension bundle manifests.',
    pluginIds: [
      valdevraCoreTelemetryProfilerPlugin.manifest.id,
      valdevraCoreWorkflowStagesPlugin.manifest.id,
      valdevraCoreThemeTokenBridgePlugin.manifest.id,
      valdevraCoreCliSyncPlugin.manifest.id,
    ],
  },
]);

export const CORE_PLUGIN_CATALOG_DATABASE: readonly ValdevraCatalogPluginEntry[] = Object.freeze([
  {
    id: valdevraCoreI18nProPlugin.manifest.id,
    category: 'Localization & Multi-Site',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Subsystems · api.i18n Matrix',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'i18n', 'rtl', 'locales', 'fallback'],
    plugin: assertValidCorePlugin(valdevraCoreI18nProPlugin),
  },
  {
    id: valdevraCoreSearchProPlugin.manifest.id,
    category: 'Search & Indexing',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Subsystems · Search Engine',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'search', 'ranking', 'index', 'stemming'],
    plugin: assertValidCorePlugin(valdevraCoreSearchProPlugin),
  },
  {
    id: valdevraCoreRevisionsProPlugin.manifest.id,
    category: 'Governance & Content',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Subsystems · Revision Vault',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'revisions', 'diff', 'history', 'audit'],
    plugin: assertValidCorePlugin(valdevraCoreRevisionsProPlugin),
  },
  {
    id: valdevraCoreSchemaArchitectPlugin.manifest.id,
    category: 'Governance & Content',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Subsystems · Schema Architect',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'schema', 'slugs', 'relations', 'validation'],
    plugin: assertValidCorePlugin(valdevraCoreSchemaArchitectPlugin),
  },
  {
    id: valdevraCoreMediaProPlugin.manifest.id,
    category: 'Media & Assets',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Subsystems · Media Pipeline',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'media', 'focal-point', 'alt-text', 'srcset'],
    plugin: assertValidCorePlugin(valdevraCoreMediaProPlugin),
  },
  {
    id: valdevraCoreSchedulerProPlugin.manifest.id,
    category: 'Scheduling & Jobs',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · Scheduler & Jobs',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'scheduler', 'cron', 'jobs', 'queue'],
    plugin: assertValidCorePlugin(valdevraCoreSchedulerProPlugin),
  },
  {
    id: valdevraCoreCacheProPlugin.manifest.id,
    category: 'Performance & Cache',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · Edge Cache',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'cache', 'ttl', 'swr', 'performance'],
    plugin: assertValidCorePlugin(valdevraCoreCacheProPlugin),
  },
  {
    id: valdevraCoreBackupSnapshotsPlugin.manifest.id,
    category: 'Performance & Cache',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · Snapshot Engine',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'backup', 'snapshots', 'checkpoints', 'json'],
    plugin: assertValidCorePlugin(valdevraCoreBackupSnapshotsPlugin),
  },
  {
    id: valdevraCoreRbacAuditProPlugin.manifest.id,
    category: 'Security & Audit',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · RBAC Guard',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'rbac', 'permissions', 'security', 'audit'],
    plugin: assertValidCorePlugin(valdevraCoreRbacAuditProPlugin),
  },
  {
    id: valdevraCoreContentShieldPlugin.manifest.id,
    category: 'Security & Audit',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · Content Shield',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'xss', 'sanitizer', 'embeds', 'security'],
    plugin: assertValidCorePlugin(valdevraCoreContentShieldPlugin),
  },
  {
    id: valdevraCoreRateShieldPlugin.manifest.id,
    category: 'Security & Audit',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · Rate Limiter',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'rate-limit', 'quota', 'throttle', 'protection'],
    plugin: assertValidCorePlugin(valdevraCoreRateShieldPlugin),
  },
  {
    id: valdevraCoreWebhooksProPlugin.manifest.id,
    category: 'Developer & Mesh',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Platform · Webhook Bus',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'webhooks', 'hmac', 'events', 'dispatch'],
    plugin: assertValidCorePlugin(valdevraCoreWebhooksProPlugin),
  },
  {
    id: valdevraCoreTelemetryProfilerPlugin.manifest.id,
    category: 'Developer & Mesh',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Developer · Hook Profiler',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'telemetry', 'profiler', 'hooks', 'latency'],
    plugin: assertValidCorePlugin(valdevraCoreTelemetryProfilerPlugin),
  },
  {
    id: valdevraCoreWorkflowStagesPlugin.manifest.id,
    category: 'Governance & Content',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Subsystems · Workflow Stages',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'workflow', 'staging', 'review', 'approval'],
    plugin: assertValidCorePlugin(valdevraCoreWorkflowStagesPlugin),
  },
  {
    id: valdevraCoreThemeTokenBridgePlugin.manifest.id,
    category: 'Developer & Mesh',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Developer · Token Bridge',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'tokens', 'wcag', 'css-vars', 'themes'],
    plugin: assertValidCorePlugin(valdevraCoreThemeTokenBridgePlugin),
  },
  {
    id: valdevraCoreCliSyncPlugin.manifest.id,
    category: 'Developer & Mesh',
    isCore: false,
    isCoreSdkPlugin: true,
    coreSubsystem: 'Developer · Bundle CLI',
    defaultEnabled: false,
    tags: ['core-sdk-pro', 'cli', 'manifest', 'bundle', 'export'],
    plugin: assertValidCorePlugin(valdevraCoreCliSyncPlugin),
  },
]);
