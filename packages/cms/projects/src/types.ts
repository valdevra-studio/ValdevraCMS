export const DEFAULT_ROOT_PROJECT_ID = 'project-default';
export const DEFAULT_ROOT_PROJECT_SLUG = 'default-project';
export const DEFAULT_ROOT_PROJECT_NAME = 'Default Project';
export const DEFAULT_PRIMARY_DOMAIN = 'domain.com';

export const RESERVED_PLATFORM_PREFIXES = [
  '/admin',
  '/api',
  '/_valdevra',
  '/assets',
  '/robots.txt',
  '/sitemap.xml',
  '/@vite',
  '/@react-refresh',
  '/@fs',
  '/@id',
  '/src',
  '/node_modules',
] as const;

export const RESERVED_PROJECT_SLUGS = new Set([
  'admin',
  'api',
  'assets',
  'auth',
  'catalog',
  'core',
  'dashboard',
  'docs',
  'domains',
  'extensions',
  'health',
  'login',
  'media',
  'menus',
  'node_modules',
  'plugins',
  'projects',
  'robots.txt',
  'settings',
  'sitemap.xml',
  'src',
  'studio',
  'system',
  'themes',
  'users',
  '_valdevra',
]);

export type ProjectStatus = 'active' | 'initializing' | 'paused' | 'archived';

export type ProjectDomainStrategy = 'root' | 'subdomain' | 'path' | 'custom';

export type ProjectIsolationStrategy =
  | 'shared-db-tenant'
  | 'separate-schema'
  | 'dedicated-db'
  | 'dedicated-infra';

export type ProjectEnvironmentName = 'development' | 'staging' | 'production';

export type ProjectRoleId =
  | 'owner'
  | 'admin'
  | 'developer'
  | 'editor'
  | 'contributor'
  | 'viewer';

export type ProjectPermission =
  | 'projects:read'
  | 'projects:create'
  | 'projects:write'
  | 'projects:delete'
  | 'projects:root:manage'
  | 'projects:settings:read'
  | 'projects:settings:write'
  | 'projects:content:read'
  | 'projects:content:write'
  | 'projects:media:read'
  | 'projects:media:write'
  | 'projects:users:read'
  | 'projects:users:manage'
  | 'projects:themes:manage'
  | 'projects:plugins:manage'
  | 'projects:api:manage'
  | 'projects:domains:read'
  | 'projects:domains:manage'
  | 'projects:dns:manage'
  | 'projects:hosting:manage'
  | 'projects:deployments:manage'
  | 'projects:backups:manage';

export const PROJECT_ROLE_PERMISSIONS: Readonly<Record<ProjectRoleId, readonly ProjectPermission[]>> = {
  owner: [
    'projects:read',
    'projects:create',
    'projects:write',
    'projects:delete',
    'projects:root:manage',
    'projects:settings:read',
    'projects:settings:write',
    'projects:content:read',
    'projects:content:write',
    'projects:media:read',
    'projects:media:write',
    'projects:users:read',
    'projects:users:manage',
    'projects:themes:manage',
    'projects:plugins:manage',
    'projects:api:manage',
    'projects:domains:read',
    'projects:domains:manage',
    'projects:dns:manage',
    'projects:hosting:manage',
    'projects:deployments:manage',
    'projects:backups:manage',
  ],
  admin: [
    'projects:read',
    'projects:write',
    'projects:settings:read',
    'projects:settings:write',
    'projects:content:read',
    'projects:content:write',
    'projects:media:read',
    'projects:media:write',
    'projects:users:read',
    'projects:users:manage',
    'projects:themes:manage',
    'projects:plugins:manage',
    'projects:api:manage',
    'projects:domains:read',
    'projects:domains:manage',
    'projects:dns:manage',
    'projects:hosting:manage',
    'projects:deployments:manage',
    'projects:backups:manage',
  ],
  developer: [
    'projects:read',
    'projects:settings:read',
    'projects:settings:write',
    'projects:content:read',
    'projects:content:write',
    'projects:media:read',
    'projects:media:write',
    'projects:themes:manage',
    'projects:plugins:manage',
    'projects:api:manage',
    'projects:domains:read',
    'projects:deployments:manage',
    'projects:backups:manage',
  ],
  editor: [
    'projects:read',
    'projects:content:read',
    'projects:content:write',
    'projects:media:read',
    'projects:media:write',
    'projects:settings:read',
    'projects:domains:read',
  ],
  contributor: [
    'projects:read',
    'projects:content:read',
    'projects:content:write',
    'projects:media:read',
    'projects:domains:read',
  ],
  viewer: ['projects:read', 'projects:content:read', 'projects:media:read', 'projects:domains:read'],
};

export type DnsProviderId = 'manual' | 'cloudflare' | 'route53' | 'digitalocean';
export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'NS' | 'CAA' | 'SRV';
export type HostingProviderId = 'valdevra-cloud' | 'vps' | 'container' | 'edge';

export interface ValdevraProjectDomain {
  id: string;
  projectId: string;
  hostname: string;
  strategy: ProjectDomainStrategy;
  pathPrefix?: string;
  isPrimary: boolean;
  isRootMapping: boolean;
  verified: boolean;
  sslStatus: 'active' | 'pending' | 'none';
  dnsProvider: DnsProviderId;
  verificationToken: string;
  lastCheckedAt?: string;
  verificationError?: string;
  lastTlsCheckAt?: string;
  tlsExpiresAt?: string;
  tlsDaysRemaining?: number;
  tlsIssuer?: string;
  tlsError?: string;
  createdAt: string;
}

export interface ValdevraProjectDnsRecord {
  id: string;
  projectId: string;
  domainId: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
  proxied?: boolean;
  status: 'propagated' | 'pending' | 'unverified';
  updatedAt: string;
}

export interface ValdevraProjectEnvironment {
  name: ProjectEnvironmentName;
  domain: string;
  status: 'healthy' | 'deploying' | 'inactive' | 'degraded';
  databaseTarget: string;
  storageBucket: string;
  publicVars: Record<string, string>;
  /** Names only — secret values are never exposed in client state or API responses. */
  secretKeys: string[];
  lastDeployedAt?: string;
}

export interface ValdevraProjectMember {
  id: string;
  projectId: string;
  userId: string;
  roleId: ProjectRoleId;
  customPermissions?: ProjectPermission[];
  addedAt: string;
}

export interface ValdevraProjectApiKey {
  id: string;
  projectId: string;
  name: string;
  prefix: string;
  scopes: ProjectPermission[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

export interface ValdevraProjectDeployment {
  id: string;
  projectId: string;
  environment: ProjectEnvironmentName;
  version: string;
  status: 'succeeded' | 'failed' | 'rolled-back' | 'pending-external';
  executionMode?: 'local-runtime' | 'external-unconfigured';
  triggeredBy: string;
  provider: HostingProviderId;
  durationMs: number;
  steps: { label: string; status: 'ok' | 'skipped' | 'error'; detail?: string }[];
  createdAt: string;
}

export interface ValdevraProjectBackup {
  id: string;
  projectId: string;
  label: string;
  scope: 'full' | 'content' | 'config' | 'media';
  sizeBytes: number;
  entryCount: number;
  mediaCount: number;
  createdBy: string;
  createdAt: string;
  snapshotJson: string;
}

export interface ValdevraProjectAuditEvent {
  id: string;
  action:
    | 'project-initialized'
    | 'project-created'
    | 'project-updated'
    | 'project-archived'
    | 'project-deleted'
    | 'root-assigned'
    | 'root-reassigned'
    | 'root-reassignment-failed'
    | 'root-deletion-blocked'
    | 'root-archive-blocked'
    | 'root-content-migrated'
    | 'project-domain-updated'
    | 'project-deployment'
    | 'project-backup'
    | 'project-member-updated'
    | 'project-api-key-updated'
    | 'project-blueprint-saved'
    | 'project-extension-updated'
    | 'project-env-updated'
    | 'project-secret-updated';
  projectId: string;
  targetProjectId?: string;
  actorId: string;
  summary: string;
  details?: string;
  timestamp: string;
}

export interface ValdevraProject {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  category: string;
  blueprintId: string;
  status: ProjectStatus;
  ownerId: string;
  isRootProject: boolean;
  isAccountDefault?: boolean;
  protectedRoot: boolean;
  domainStrategy: ProjectDomainStrategy;
  primaryDomain: string;
  domains: ValdevraProjectDomain[];
  isolationStrategy: ProjectIsolationStrategy;
  hostingProvider: HostingProviderId;
  dnsProvider: DnsProviderId;
  environments: ValdevraProjectEnvironment[];
  favorite?: boolean;
  health: 'healthy' | 'warning' | 'degraded';
  lastDeployedAt?: string;
  lastAccessedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ProjectRetentionPolicy = 'archive-backup' | 'purge';

export interface ValdevraProjectPluginStorageBucket {
  schemaVersion: number;
  data: Record<string, unknown>;
}

export interface ValdevraProjectContentState<
  TSiteSettings = Record<string, unknown>,
  TContentType = unknown,
  TEntry = unknown,
  TMedia = unknown,
  TMenu = unknown,
> {
  activeThemeId: string;
  installedThemes?: string[];
  enabledPlugins: string[];
  installedPlugins: string[];
  siteSettings: TSiteSettings;
  contentTypes: TContentType[];
  entries: TEntry[];
  media: TMedia[];
  menus: TMenu[];
  pluginSettings: Record<string, Record<string, unknown>>;
  pluginStorage?: Record<string, ValdevraProjectPluginStorageBucket>;
  themeCustomizers: Record<string, Record<string, unknown>>;
  themeLinkedPlugins: Record<string, string[]>;
  activeDashboardThemeId?: string;
  previousDashboardThemeId?: string;
  dashboardThemeConfigs?: Record<string, Record<string, unknown>>;
  dashboardThemeLinkedPlugins?: Record<string, string[]>;
}

export interface ValdevraApplicationBlueprint {
  id: string;
  name: string;
  category: string;
  description: string;
  icon: string;
  recommendedThemeId: string;
  requiredPluginIds: string[];
  optionalPluginIds: string[];
  version: string;
  defaultSiteTagline: string;
  defaultPages: { title: string; slug: string; excerpt: string; body: string }[];
  defaultMenus: { location: string; label: string; href: string }[];
  defaultIsolation: ProjectIsolationStrategy;
  requiredCapabilities: ProjectPermission[];
  tags: string[];
}

export interface CreateProjectInput {
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  category?: string;
  ownerId: string;
  initialAdminIds?: string[];
  isAccountDefault?: boolean;
  blueprintId: string;
  themeId?: string;
  pluginIds?: string[];
  domainStrategy?: ProjectDomainStrategy;
  hostname?: string;
  isolationStrategy?: ProjectIsolationStrategy;
  hostingProvider?: HostingProviderId;
  dnsProvider?: DnsProviderId;
}

export interface ProjectRouteResolution {
  kind:
    | 'reserved-admin'
    | 'reserved-api'
    | 'domain-match'
    | 'root-project'
    | 'path-project'
    | 'not-found';
  projectId: string | null;
  projectSlug: string | null;
  /** Stripped pathname relative to the resolved project root (always starts with '/'). */
  projectPath: string;
  matchedHostname?: string;
  matchedStrategy?: ProjectDomainStrategy;
}

export interface RootReassignmentCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface RootReassignmentResult {
  ok: boolean;
  error?: string;
  previousRootProjectId: string | null;
  newRootProjectId: string | null;
  checks: RootReassignmentCheck[];
  projects: ValdevraProject[];
  auditEvent: ValdevraProjectAuditEvent;
}

export interface ProjectLifecycleResult {
  ok: boolean;
  error?: string;
  code?:
    | 'ROOT_PROTECTED'
    | 'NOT_FOUND'
    | 'INVALID_STATE'
    | 'RESERVED_SLUG'
    | 'DOMAIN_CONFLICT'
    | 'UNAUTHORIZED';
  auditEvent?: ValdevraProjectAuditEvent;
}

export interface DnsAdapterDescriptor {
  id: DnsProviderId;
  name: string;
  description: string;
  supportedRecords: DnsRecordType[];
  supportsAutoVerification: boolean;
}

export interface HostingAdapterDescriptor {
  id: HostingProviderId;
  name: string;
  description: string;
  supportsRollback: boolean;
  supportsZeroDowntime: boolean;
}
