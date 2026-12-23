import {
  ValdevraDatabaseError,
  type DatabaseProviderManifest,
} from '@/src/valdevra/database';
import type {
  DataOwnershipRecord,
  ModuleRoutingRule,
  PortabilityAnalysisResult,
  PortabilityWarning,
  ProjectDatabaseConnectionRecord,
  ProjectDatabaseModuleId,
} from './contracts';

export const DEFAULT_MODULE_ROUTING_RULES: readonly ModuleRoutingRule[] = Object.freeze([
  {
    moduleId: 'cms:content',
    label: 'Content (Pages, Posts, Articles)',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'use-primary',
    requiredCapabilities: ['crud', 'query'],
  },
  {
    moduleId: 'cms:settings',
    label: 'Project Settings & Schemas',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'use-primary',
    requiredCapabilities: ['crud'],
  },
  {
    moduleId: 'cms:members',
    label: 'Project Members & Roles',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'fail-closed',
    requiredCapabilities: ['crud', 'transactions'],
  },
  {
    moduleId: 'media:metadata',
    label: 'Media Library Metadata',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'use-primary',
    requiredCapabilities: ['crud', 'query'],
  },
  {
    moduleId: 'analytics',
    label: 'Analytics & Reporting',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'fail-closed',
    requiredCapabilities: ['query'],
  },
  {
    moduleId: 'realtime',
    label: 'Realtime State & Subscriptions',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'fail-closed',
    requiredCapabilities: ['crud', 'realtimeSubscriptions'],
  },
  {
    moduleId: 'cache',
    label: 'Ephemeral Cache & Rate Limits',
    connectionId: null,
    readReplicaConnectionId: null,
    fallbackPolicy: 'fail-closed',
    requiredCapabilities: ['crud'],
  },
]);

export function createDefaultDataOwnership(nowIso = new Date().toISOString()): DataOwnershipRecord[] {
  const groups: ReadonlyArray<{ moduleId: ProjectDatabaseModuleId; entityGroup: string; notes: string }> = [
    { moduleId: 'cms:content', entityGroup: 'Pages, Posts, Articles, Revisions', notes: 'Single authoritative primary store per project.' },
    { moduleId: 'cms:settings', entityGroup: 'Site settings, Menus, SEO configs', notes: 'Scoped strictly to this project context.' },
    { moduleId: 'cms:members', entityGroup: 'Users, Roles, Project Permissions', notes: 'Requires transactional consistency.' },
    { moduleId: 'media:metadata', entityGroup: 'Asset records, Alt text, Folders', notes: 'Binary blobs stay in object storage; metadata routes here.' },
    { moduleId: 'analytics', entityGroup: 'Events, Rollups, Telemetry', notes: 'Prefer read-replica or dedicated analytics store.' },
    { moduleId: 'realtime', entityGroup: 'Presence, Live collaboration state', notes: 'Best served by document/realtime providers such as Firestore.' },
    { moduleId: 'cache', entityGroup: 'Hot reads, Sessions, Queue locks', notes: 'Ephemeral only — never the source of truth.' },
  ];
  return groups.map((g) => ({
    moduleId: g.moduleId,
    entityGroup: g.entityGroup,
    primaryOwnerConnectionId: null,
    sourceOfTruth: g.moduleId === 'cache' ? 'cache-ephemeral' : 'unassigned',
    notes: g.notes,
    updatedAt: nowIso,
  }));
}

export interface RouteResolutionResult {
  connection: ProjectDatabaseConnectionRecord;
  resolvedVia: 'explicit-rule' | 'read-replica' | 'project-primary';
}

export function resolveModuleConnection(params: {
  moduleId: ProjectDatabaseModuleId;
  operation: 'read' | 'write';
  rules: readonly ModuleRoutingRule[];
  connections: readonly ProjectDatabaseConnectionRecord[];
  manifests: ReadonlyMap<string, DatabaseProviderManifest>;
}): RouteResolutionResult {
  const { moduleId, operation, rules, connections, manifests } = params;
  const rule = rules.find((r) => r.moduleId === moduleId);
  const byId = new Map(connections.map((c) => [c.id, c]));

  let selected: ProjectDatabaseConnectionRecord | undefined;
  let resolvedVia: RouteResolutionResult['resolvedVia'] = 'explicit-rule';

  if (operation === 'read' && rule?.readReplicaConnectionId) {
    const replica = byId.get(rule.readReplicaConnectionId);
    if (replica && replica.health.status !== 'unhealthy' && replica.health.status !== 'disconnected') {
      selected = replica;
      resolvedVia = 'read-replica';
    }
  }

  if (!selected && rule?.connectionId) {
    selected = byId.get(rule.connectionId);
    resolvedVia = 'explicit-rule';
  }

  if (!selected && (!rule || rule.fallbackPolicy === 'use-primary')) {
    selected = connections.find((c) => c.isPrimary);
    resolvedVia = 'project-primary';
  }

  if (!selected) {
    throw new ValdevraDatabaseError(
      'PROVIDER_UNAVAILABLE',
      `No eligible database connection is routed for module "${moduleId}".`
    );
  }

  if (operation === 'write' && selected.readOnly) {
    throw new ValdevraDatabaseError(
      'READ_ONLY_VIOLATION',
      `Write blocked for module "${moduleId}": routed connection "${selected.name}" is read-only.`,
      { providerId: selected.providerId }
    );
  }

  const manifest = manifests.get(selected.providerId);
  if (manifest && rule) {
    for (const cap of rule.requiredCapabilities) {
      if (!manifest.capabilities[cap]) {
        throw new ValdevraDatabaseError(
          'UNSUPPORTED_CAPABILITY',
          `Provider "${manifest.name}" does not support required capability "${cap}" for module "${moduleId}".`,
          { providerId: selected.providerId }
        );
      }
    }
  }

  return { connection: selected, resolvedVia };
}

export function analyzeDatabasePortability(
  source: DatabaseProviderManifest,
  target: DatabaseProviderManifest
): PortabilityAnalysisResult {
  const warnings: PortabilityWarning[] = [];
  const steps: string[] = [];
  let score = 100;

  let mode: PortabilityAnalysisResult['mode'] = 'cross-engine';
  if (source.id === target.id || source.engineKind === target.engineKind) {
    mode = 'homogeneous';
  } else if (source.engineKind === 'relational' && target.engineKind === 'document') {
    mode = 'relational-to-document';
  } else if (source.engineKind === 'document' && target.engineKind === 'relational') {
    mode = 'document-to-relational';
  }

  if (source.capabilities.joins && !target.capabilities.joins) {
    score -= 22;
    warnings.push({
      severity: 'breaking',
      area: 'Relational Joins & Foreign Keys',
      message: `${source.name} supports SQL joins and foreign key constraints, but ${target.name} does not.`,
      remediation: 'Denormalize joined relations into embedded sub-documents or application-level references before cutover.',
    });
  }

  if (source.capabilities.parameterizedSql && !target.capabilities.parameterizedSql) {
    score -= 18;
    warnings.push({
      severity: 'breaking',
      area: 'Query Language (SQL DDL/DML)',
      message: `${target.name} does not execute SQL queries or DDL migrations.`,
      remediation: 'Rewrite SQL queries to repository/collection API calls and convert SQL migrations to document transforms.',
    });
  }

  if (source.capabilities.schemaManagement && !target.capabilities.schemaManagement) {
    score -= 10;
    warnings.push({
      severity: 'warning',
      area: 'Schema Enforcement',
      message: `${source.name} enforces strict column schemas; ${target.name} is schemaless at the storage layer.`,
      remediation: 'Add runtime Valdevra Schema validation before writing documents to preserve data integrity.',
    });
  }

  if (source.capabilities.savepoints && !target.capabilities.savepoints) {
    score -= 6;
    warnings.push({
      severity: 'warning',
      area: 'Nested Transactions / Savepoints',
      message: `${target.name} does not support SQL savepoints inside transactions.`,
      remediation: 'Flatten nested transactions into idempotent atomic batch operations.',
    });
  }

  if (source.capabilities.realtimeSubscriptions && !target.capabilities.realtimeSubscriptions) {
    score -= 10;
    warnings.push({
      severity: 'warning',
      area: 'Realtime Subscriptions',
      message: `${source.name} provides native realtime listeners, while ${target.name} requires polling or external pub/sub.`,
      remediation: 'Pair the target relational store with an event bus or retain Firestore strictly for realtime modules.',
    });
  }

  if (source.capabilities.fullTextSearch && !target.capabilities.fullTextSearch) {
    score -= 8;
    warnings.push({
      severity: 'warning',
      area: 'Full-Text Search',
      message: `${target.name} does not include native full-text search indexing.`,
      remediation: 'Delegate search indexing to a dedicated search provider or normalized keyword tokens.',
    });
  }

  if (source.capabilities.pagination === 'both' && target.capabilities.pagination === 'cursor') {
    score -= 6;
    warnings.push({
      severity: 'info',
      area: 'Pagination Semantics',
      message: `${target.name} supports cursor pagination only (no arbitrary SQL OFFSET).`,
      remediation: 'Update admin tables and API consumers to use nextCursor pagination tokens.',
    });
  }

  if (target.engineKind === 'key-value') {
    score = Math.min(score, 25);
    warnings.push({
      severity: 'breaking',
      area: 'Non-Primary Engine Warning',
      message: `${target.name} is intended for caching, queues, and ephemeral state — not as a primary CMS database.`,
      remediation: 'Keep durable content and member records on PostgreSQL or Firestore and route only cache workloads here.',
    });
  }

  if (mode === 'homogeneous') {
    steps.push('1. Create a verified backup of the source connection.');
    steps.push('2. Run schema/migration dry-run against the destination connection.');
    steps.push('3. Copy records in bounded batches and verify row/document counts and checksums.');
    steps.push('4. Switch module routing rules after live health check passes.');
  } else {
    steps.push('1. Export a verified snapshot from the source connection with integrity hash.');
    steps.push('2. Map entity structures (normalize or denormalize fields according to warnings above).');
    steps.push('3. Run a staging dry-run transform and verify field-level validation.');
    steps.push('4. Perform dual-read verification and update routing rules per module progressively.');
  }

  return {
    sourceProviderId: source.id,
    targetProviderId: target.id,
    sourceKind: source.engineKind,
    targetKind: target.engineKind,
    compatibilityScore: Math.max(0, Math.min(100, score)),
    mode,
    requiresTransformation: mode !== 'homogeneous' || warnings.some((w) => w.severity === 'breaking'),
    warnings,
    steps,
    generatedAt: new Date().toISOString(),
  };
}
