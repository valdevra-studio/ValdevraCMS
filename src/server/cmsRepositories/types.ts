import type { ProjectDatabaseModuleId } from '../../plugins/valdevra-multi-database/core/contracts.ts';

export const CMS_REPOSITORY_MODULE_IDS: readonly ProjectDatabaseModuleId[] = Object.freeze([
  'cms:content',
  'cms:settings',
  'cms:members',
  'media:metadata',
]);

export type CmsRepositoryModuleId = (typeof CMS_REPOSITORY_MODULE_IDS)[number];

export const CMS_READ_MODES = ['studio-store', 'dual-read', 'database'] as const;
export type CmsReadMode = (typeof CMS_READ_MODES)[number];

export interface CmsModuleReadResult<T = unknown> {
  projectId: string;
  moduleId: CmsRepositoryModuleId;
  configuredMode: CmsReadMode;
  servedFrom: 'studio-store' | 'database';
  connectionId: string | null;
  providerId: string | null;
  parity: boolean | null;
  driftCount: number | null;
  fallbackReason: string | null;
  records: T[];
}

export interface CmsContentRecord {
  id: string;
  projectId: string;
  typeId: string;
  title: string;
  slug: string;
  status: 'draft' | 'published';
  excerpt?: string;
  updatedAt: string;
}

export interface CmsSettingsRecord {
  projectId: string;
  activeThemeId: string;
  enabledPlugins: string[];
  siteTitle: string;
  tagline: string;
  updatedAt: string;
}

export interface CmsMemberRecord {
  projectId: string;
  userId: string;
  roleId: string;
  addedAt: string;
}

export interface CmsMediaMetadataRecord {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText?: string;
  storagePath: string;
  updatedAt: string;
}

export interface ProjectCmsSnapshot {
  projectId: string;
  content: CmsContentRecord[];
  settings: CmsSettingsRecord | null;
  members: CmsMemberRecord[];
  media: CmsMediaMetadataRecord[];
}

export interface ProjectCmsRepository {
  readonly providerId: string;
  readonly projectId: string;
  ensureSchema(): Promise<void>;
  listContent(): Promise<CmsContentRecord[]>;
  upsertContent(record: CmsContentRecord): Promise<void>;
  deleteContent(id: string): Promise<void>;
  getSettings(): Promise<CmsSettingsRecord | null>;
  saveSettings(record: CmsSettingsRecord): Promise<void>;
  listMembers(): Promise<CmsMemberRecord[]>;
  upsertMember(record: CmsMemberRecord): Promise<void>;
  deleteMember(userId: string): Promise<void>;
  listMedia(): Promise<CmsMediaMetadataRecord[]>;
  upsertMedia(record: CmsMediaMetadataRecord): Promise<void>;
  deleteMedia(id: string): Promise<void>;
}

export interface CmsModuleSyncSummary {
  moduleId: CmsRepositoryModuleId;
  providerId: string | null;
  connectionId: string | null;
  connectionName: string | null;
  status: 'planned' | 'applied' | 'skipped-unassigned' | 'skipped-readonly' | 'error';
  sourceCount: number;
  targetCountBefore: number;
  targetCountAfter: number | null;
  toCreate: number;
  toUpdate: number;
  unchanged: number;
  dualReadVerified: boolean;
  message: string;
}

export interface CmsSyncReport {
  projectId: string;
  mode: 'dry-run' | 'apply';
  executedAt: string;
  overallStatus: 'ready' | 'applied' | 'partial' | 'blocked';
  dualReadVerified: boolean;
  modules: CmsModuleSyncSummary[];
  notes: string[];
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function hasForbiddenRepositoryKey(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some(hasForbiddenRepositoryKey);
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenRepositoryKey(obj[key])) return true;
  }
  return false;
}
