import type { DatabaseProviderManifest } from '../../valdevra/database.ts';
import type {
  ModuleRoutingRule,
  ProjectDatabaseConnectionRecord,
} from '../../plugins/valdevra-multi-database/core/contracts.ts';
import { resolveModuleConnection } from '../../plugins/valdevra-multi-database/core/routingEngine.ts';
import {
  CMS_REPOSITORY_MODULE_IDS,
  type CmsModuleReadResult,
  type CmsModuleSyncSummary,
  type CmsReadMode,
  type CmsRepositoryModuleId,
  type CmsSyncReport,
  type ProjectCmsRepository,
  type ProjectCmsSnapshot,
} from './types.ts';

export interface CmsModuleRoutingStatus {
  moduleId: CmsRepositoryModuleId;
  persistence: 'routed-database' | 'legacy-studio-json';
  readMode: CmsReadMode;
  providerId: string | null;
  connectionId: string | null;
  connectionName: string | null;
  readOnly: boolean | null;
  resolvedVia: string | null;
  note: string;
}

export function inspectProjectCmsRouting(params: {
  rules: readonly ModuleRoutingRule[];
  connections: readonly ProjectDatabaseConnectionRecord[];
  manifests: ReadonlyMap<string, DatabaseProviderManifest>;
  readModes?: Partial<Record<CmsRepositoryModuleId, CmsReadMode>>;
}): CmsModuleRoutingStatus[] {
  return CMS_REPOSITORY_MODULE_IDS.map((moduleId) => {
    const readMode: CmsReadMode = params.readModes?.[moduleId] ?? 'studio-store';
    try {
      const resolved = resolveModuleConnection({
        moduleId,
        operation: 'write',
        rules: params.rules,
        connections: params.connections,
        manifests: params.manifests,
      });
      return {
        moduleId,
        persistence: 'routed-database',
        readMode,
        providerId: resolved.connection.providerId,
        connectionId: resolved.connection.id,
        connectionName: resolved.connection.name,
        readOnly: resolved.connection.readOnly,
        resolvedVia: resolved.resolvedVia,
        note: resolved.connection.readOnly
          ? 'Target connection is read-only; switch to a writable connection before running sync apply.'
          : readMode === 'database'
            ? 'Cut over: reads are served directly from this routed database.'
            : readMode === 'dual-read'
              ? 'Dual-read active: reads compare Studio JSON with this routed database.'
              : 'Ready for dry-run inspection and idempotent sync.',
      };
    } catch {
      return {
        moduleId,
        persistence: 'legacy-studio-json',
        readMode,
        providerId: null,
        connectionId: null,
        connectionName: null,
        readOnly: null,
        resolvedVia: null,
        note: 'No writable routed database assigned yet; project data remains in Valdevra Studio JSON persistence.',
      };
    }
  });
}

function diffByKey<T>(
  sourceItems: readonly T[],
  targetItems: readonly T[],
  keyFn: (item: T) => string,
  versionFn: (item: T) => string
): { toCreate: number; toUpdate: number; unchanged: number } {
  const targetMap = new Map(targetItems.map((item) => [keyFn(item), versionFn(item)]));
  let toCreate = 0;
  let toUpdate = 0;
  let unchanged = 0;
  for (const item of sourceItems) {
    const key = keyFn(item);
    const existing = targetMap.get(key);
    if (existing === undefined) {
      toCreate += 1;
    } else if (existing !== versionFn(item)) {
      toUpdate += 1;
    } else {
      unchanged += 1;
    }
  }
  return { toCreate, toUpdate, unchanged };
}

export async function runProjectCmsSync(params: {
  mode: 'dry-run' | 'apply';
  snapshot: ProjectCmsSnapshot;
  rules: readonly ModuleRoutingRule[];
  connections: readonly ProjectDatabaseConnectionRecord[];
  manifests: ReadonlyMap<string, DatabaseProviderManifest>;
  createRepository: (conn: ProjectDatabaseConnectionRecord) => Promise<ProjectCmsRepository>;
}): Promise<CmsSyncReport> {
  const { mode, snapshot, rules, connections, manifests, createRepository } = params;
  const repoCache = new Map<string, ProjectCmsRepository>();
  const summaries: CmsModuleSyncSummary[] = [];

  const getRepo = async (conn: ProjectDatabaseConnectionRecord) => {
    const existing = repoCache.get(conn.id);
    if (existing) return existing;
    const repo = await createRepository(conn);
    repoCache.set(conn.id, repo);
    return repo;
  };

  for (const moduleId of CMS_REPOSITORY_MODULE_IDS) {
    const sourceCount =
      moduleId === 'cms:content'
        ? snapshot.content.length
        : moduleId === 'cms:settings'
          ? snapshot.settings
            ? 1
            : 0
          : moduleId === 'cms:members'
            ? snapshot.members.length
            : snapshot.media.length;

    let resolvedConn: ProjectDatabaseConnectionRecord;
    try {
      const resolved = resolveModuleConnection({
        moduleId,
        operation: mode === 'apply' ? 'write' : 'read',
        rules,
        connections,
        manifests,
      });
      resolvedConn = resolved.connection;
    } catch (err) {
      summaries.push({
        moduleId,
        providerId: null,
        connectionId: null,
        connectionName: null,
        status: 'skipped-unassigned',
        sourceCount,
        targetCountBefore: 0,
        targetCountAfter: null,
        toCreate: 0,
        toUpdate: 0,
        unchanged: 0,
        dualReadVerified: false,
        message: err instanceof Error ? err.message : 'No routed database connection assigned.',
      });
      continue;
    }

    if (mode === 'apply' && resolvedConn.readOnly) {
      summaries.push({
        moduleId,
        providerId: resolvedConn.providerId,
        connectionId: resolvedConn.id,
        connectionName: resolvedConn.name,
        status: 'skipped-readonly',
        sourceCount,
        targetCountBefore: 0,
        targetCountAfter: null,
        toCreate: 0,
        toUpdate: 0,
        unchanged: 0,
        dualReadVerified: false,
        message: 'Target connection is read-only; apply aborted for this module.',
      });
      continue;
    }

    try {
      const repo = await getRepo(resolvedConn);
      if (mode === 'apply') {
        await repo.ensureSchema();
      }

      if (moduleId === 'cms:content') {
        const before = await repo.listContent();
        const diff = diffByKey(
          snapshot.content,
          before,
          (c) => c.id,
          (c) => `${c.title}|${c.slug}|${c.status}|${c.updatedAt}`
        );
        if (mode === 'dry-run') {
          summaries.push({
            moduleId,
            providerId: resolvedConn.providerId,
            connectionId: resolvedConn.id,
            connectionName: resolvedConn.name,
            status: 'planned',
            sourceCount,
            targetCountBefore: before.length,
            targetCountAfter: null,
            ...diff,
            dualReadVerified: false,
            message: `Dry-run complete: ${diff.toCreate} to create, ${diff.toUpdate} to update, ${diff.unchanged} unchanged.`,
          });
          continue;
        }
        for (const item of snapshot.content) {
          await repo.upsertContent(item);
        }
        const after = await repo.listContent();
        const afterIds = new Set(after.map((c) => c.id));
        const verified = snapshot.content.every((c) => afterIds.has(c.id));
        summaries.push({
          moduleId,
          providerId: resolvedConn.providerId,
          connectionId: resolvedConn.id,
          connectionName: resolvedConn.name,
          status: verified ? 'applied' : 'error',
          sourceCount,
          targetCountBefore: before.length,
          targetCountAfter: after.length,
          ...diff,
          dualReadVerified: verified,
          message: verified
            ? `Synced ${snapshot.content.length} content item(s); dual-read verified.`
            : 'Dual-read check failed: target missing synced content IDs.',
        });
      } else if (moduleId === 'cms:settings') {
        const before = await repo.getSettings();
        const src = snapshot.settings;
        const srcSig = src
          ? `${src.activeThemeId}|${src.siteTitle}|${src.tagline}|${src.enabledPlugins.join(',')}`
          : '';
        const tgtSig = before
          ? `${before.activeThemeId}|${before.siteTitle}|${before.tagline}|${before.enabledPlugins.join(',')}`
          : '';
        const diff = {
          toCreate: src && !before ? 1 : 0,
          toUpdate: src && before && srcSig !== tgtSig ? 1 : 0,
          unchanged: src && before && srcSig === tgtSig ? 1 : 0,
        };
        if (mode === 'dry-run') {
          summaries.push({
            moduleId,
            providerId: resolvedConn.providerId,
            connectionId: resolvedConn.id,
            connectionName: resolvedConn.name,
            status: 'planned',
            sourceCount,
            targetCountBefore: before ? 1 : 0,
            targetCountAfter: null,
            ...diff,
            dualReadVerified: false,
            message: `Dry-run complete: ${diff.toCreate} to create, ${diff.toUpdate} to update, ${diff.unchanged} unchanged.`,
          });
          continue;
        }
        if (src) {
          await repo.saveSettings(src);
        }
        const after = await repo.getSettings();
        const verified = !src || Boolean(after && after.activeThemeId === src.activeThemeId);
        summaries.push({
          moduleId,
          providerId: resolvedConn.providerId,
          connectionId: resolvedConn.id,
          connectionName: resolvedConn.name,
          status: verified ? 'applied' : 'error',
          sourceCount,
          targetCountBefore: before ? 1 : 0,
          targetCountAfter: after ? 1 : 0,
          ...diff,
          dualReadVerified: verified,
          message: verified
            ? 'Synced project settings; dual-read verified.'
            : 'Dual-read check failed: target settings did not match.',
        });
      } else if (moduleId === 'cms:members') {
        const before = await repo.listMembers();
        const diff = diffByKey(
          snapshot.members,
          before,
          (m) => m.userId,
          (m) => `${m.roleId}|${m.addedAt}`
        );
        if (mode === 'dry-run') {
          summaries.push({
            moduleId,
            providerId: resolvedConn.providerId,
            connectionId: resolvedConn.id,
            connectionName: resolvedConn.name,
            status: 'planned',
            sourceCount,
            targetCountBefore: before.length,
            targetCountAfter: null,
            ...diff,
            dualReadVerified: false,
            message: `Dry-run complete: ${diff.toCreate} to create, ${diff.toUpdate} to update, ${diff.unchanged} unchanged.`,
          });
          continue;
        }
        for (const member of snapshot.members) {
          await repo.upsertMember(member);
        }
        const after = await repo.listMembers();
        const afterIds = new Set(after.map((m) => m.userId));
        const verified = snapshot.members.every((m) => afterIds.has(m.userId));
        summaries.push({
          moduleId,
          providerId: resolvedConn.providerId,
          connectionId: resolvedConn.id,
          connectionName: resolvedConn.name,
          status: verified ? 'applied' : 'error',
          sourceCount,
          targetCountBefore: before.length,
          targetCountAfter: after.length,
          ...diff,
          dualReadVerified: verified,
          message: verified
            ? `Synced ${snapshot.members.length} member(s); dual-read verified.`
            : 'Dual-read check failed: target missing synced member IDs.',
        });
      } else {
        const before = await repo.listMedia();
        const diff = diffByKey(
          snapshot.media,
          before,
          (m) => m.id,
          (m) => `${m.filename}|${m.storagePath}|${m.sizeBytes}|${m.updatedAt}`
        );
        if (mode === 'dry-run') {
          summaries.push({
            moduleId,
            providerId: resolvedConn.providerId,
            connectionId: resolvedConn.id,
            connectionName: resolvedConn.name,
            status: 'planned',
            sourceCount,
            targetCountBefore: before.length,
            targetCountAfter: null,
            ...diff,
            dualReadVerified: false,
            message: `Dry-run complete: ${diff.toCreate} to create, ${diff.toUpdate} to update, ${diff.unchanged} unchanged.`,
          });
          continue;
        }
        for (const mediaItem of snapshot.media) {
          await repo.upsertMedia(mediaItem);
        }
        const after = await repo.listMedia();
        const afterIds = new Set(after.map((m) => m.id));
        const verified = snapshot.media.every((m) => afterIds.has(m.id));
        summaries.push({
          moduleId,
          providerId: resolvedConn.providerId,
          connectionId: resolvedConn.id,
          connectionName: resolvedConn.name,
          status: verified ? 'applied' : 'error',
          sourceCount,
          targetCountBefore: before.length,
          targetCountAfter: after.length,
          ...diff,
          dualReadVerified: verified,
          message: verified
            ? `Synced ${snapshot.media.length} media metadata item(s); dual-read verified.`
            : 'Dual-read check failed: target missing synced media IDs.',
        });
      }
    } catch (err) {
      summaries.push({
        moduleId,
        providerId: resolvedConn.providerId,
        connectionId: resolvedConn.id,
        connectionName: resolvedConn.name,
        status: 'error',
        sourceCount,
        targetCountBefore: 0,
        targetCountAfter: null,
        toCreate: 0,
        toUpdate: 0,
        unchanged: 0,
        dualReadVerified: false,
        message: err instanceof Error ? err.message : 'Repository sync error.',
      });
    }
  }

  const anyError = summaries.some((s) => s.status === 'error');
  const anyApplied = summaries.some((s) => s.status === 'applied');
  const anyPlanned = summaries.some((s) => s.status === 'planned');
  const allAppliedVerified =
    anyApplied && summaries.filter((s) => s.status === 'applied').every((s) => s.dualReadVerified);

  return {
    projectId: snapshot.projectId,
    mode,
    executedAt: new Date().toISOString(),
    overallStatus: anyError
      ? 'partial'
      : mode === 'apply'
        ? anyApplied
          ? 'applied'
          : 'blocked'
        : anyPlanned
          ? 'ready'
          : 'blocked',
    dualReadVerified: mode === 'apply' ? allAppliedVerified && !anyError : false,
    modules: summaries,
    notes: [
      'Valdevra Studio platform persistence (projects, auth, DB registry) remains independent from project databases.',
      mode === 'dry-run'
        ? 'Dry-run mode executed read-only diffs; zero records were written.'
        : 'Legacy Studio JSON data is preserved until you explicitly cut over reads.',
    ],
  };
}

function snapshotRecordsForModule(snapshot: ProjectCmsSnapshot, moduleId: CmsRepositoryModuleId): unknown[] {
  if (moduleId === 'cms:content') return snapshot.content;
  if (moduleId === 'cms:settings') return snapshot.settings ? [snapshot.settings] : [];
  if (moduleId === 'cms:members') return snapshot.members;
  return snapshot.media;
}

async function readRepositoryRecordsForModule(
  repo: ProjectCmsRepository,
  moduleId: CmsRepositoryModuleId
): Promise<unknown[]> {
  if (moduleId === 'cms:content') return repo.listContent();
  if (moduleId === 'cms:settings') {
    const s = await repo.getSettings();
    return s ? [s] : [];
  }
  if (moduleId === 'cms:members') return repo.listMembers();
  return repo.listMedia();
}

function signatureMapForModule(records: readonly unknown[], moduleId: CmsRepositoryModuleId): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of records) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    if (moduleId === 'cms:content') {
      map.set(String(r.id ?? ''), `${String(r.title ?? '')}|${String(r.slug ?? '')}|${String(r.status ?? '')}|${String(r.updatedAt ?? '')}`);
    } else if (moduleId === 'cms:settings') {
      const plugins = Array.isArray(r.enabledPlugins) ? r.enabledPlugins.join(',') : '';
      map.set(
        String(r.projectId ?? ''),
        `${String(r.activeThemeId ?? '')}|${String(r.siteTitle ?? '')}|${String(r.tagline ?? '')}|${plugins}`
      );
    } else if (moduleId === 'cms:members') {
      map.set(String(r.userId ?? ''), `${String(r.roleId ?? '')}|${String(r.addedAt ?? '')}`);
    } else {
      map.set(
        String(r.id ?? ''),
        `${String(r.filename ?? '')}|${String(r.storagePath ?? '')}|${String(r.sizeBytes ?? '')}|${String(r.updatedAt ?? '')}`
      );
    }
  }
  return map;
}

function computeDriftCount(
  sourceRecords: readonly unknown[],
  targetRecords: readonly unknown[],
  moduleId: CmsRepositoryModuleId
): number {
  const srcMap = signatureMapForModule(sourceRecords, moduleId);
  const tgtMap = signatureMapForModule(targetRecords, moduleId);
  let drift = 0;
  for (const [k, v] of srcMap.entries()) {
    if (tgtMap.get(k) !== v) drift += 1;
  }
  for (const k of tgtMap.keys()) {
    if (!srcMap.has(k)) drift += 1;
  }
  return drift;
}

export async function readProjectCmsModule(params: {
  moduleId: CmsRepositoryModuleId;
  configuredMode: CmsReadMode;
  snapshot: ProjectCmsSnapshot;
  rules: readonly ModuleRoutingRule[];
  connections: readonly ProjectDatabaseConnectionRecord[];
  manifests: ReadonlyMap<string, DatabaseProviderManifest>;
  createRepository: (conn: ProjectDatabaseConnectionRecord) => Promise<ProjectCmsRepository>;
}): Promise<CmsModuleReadResult> {
  const { moduleId, configuredMode, snapshot, rules, connections, manifests, createRepository } = params;
  const studioRecords = snapshotRecordsForModule(snapshot, moduleId);

  if (configuredMode === 'studio-store') {
    return {
      projectId: snapshot.projectId,
      moduleId,
      configuredMode,
      servedFrom: 'studio-store',
      connectionId: null,
      providerId: null,
      parity: null,
      driftCount: null,
      fallbackReason: null,
      records: studioRecords,
    };
  }

  let resolvedConn: ProjectDatabaseConnectionRecord;
  try {
    const resolved = resolveModuleConnection({
      moduleId,
      operation: 'read',
      rules,
      connections,
      manifests,
    });
    resolvedConn = resolved.connection;
  } catch (err) {
    if (configuredMode === 'database') {
      throw err;
    }
    return {
      projectId: snapshot.projectId,
      moduleId,
      configuredMode,
      servedFrom: 'studio-store',
      connectionId: null,
      providerId: null,
      parity: false,
      driftCount: null,
      fallbackReason: err instanceof Error ? err.message : 'No read-capable connection assigned.',
      records: studioRecords,
    };
  }

  if (configuredMode === 'database') {
    const repo = await createRepository(resolvedConn);
    const dbRecords = await readRepositoryRecordsForModule(repo, moduleId);
    return {
      projectId: snapshot.projectId,
      moduleId,
      configuredMode,
      servedFrom: 'database',
      connectionId: resolvedConn.id,
      providerId: resolvedConn.providerId,
      parity: null,
      driftCount: null,
      fallbackReason: null,
      records: dbRecords,
    };
  }

  // dual-read: return authoritative Studio JSON records while measuring live DB parity honestly
  try {
    const repo = await createRepository(resolvedConn);
    const dbRecords = await readRepositoryRecordsForModule(repo, moduleId);
    const driftCount = computeDriftCount(studioRecords, dbRecords, moduleId);
    return {
      projectId: snapshot.projectId,
      moduleId,
      configuredMode,
      servedFrom: 'studio-store',
      connectionId: resolvedConn.id,
      providerId: resolvedConn.providerId,
      parity: driftCount === 0,
      driftCount,
      fallbackReason: null,
      records: studioRecords,
    };
  } catch (err) {
    return {
      projectId: snapshot.projectId,
      moduleId,
      configuredMode,
      servedFrom: 'studio-store',
      connectionId: resolvedConn.id,
      providerId: resolvedConn.providerId,
      parity: false,
      driftCount: null,
      fallbackReason: err instanceof Error ? err.message : 'Dual-read database check failed.',
      records: studioRecords,
    };
  }
}

