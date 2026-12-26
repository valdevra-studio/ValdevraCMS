import type { ComponentType, ReactNode } from 'react';
import type { API_VERSION } from '@valdevra-cms/shared';
import type {
  ValdevraApplicationBlueprint,
  ValdevraProject,
  ValdevraProjectApiKey,
  ValdevraProjectAuditEvent,
  ValdevraProjectBackup,
  ValdevraProjectContentState,
  ValdevraProjectDeployment,
  ValdevraProjectDnsRecord,
  ValdevraProjectMember,
} from '@valdevra-cms/projects';
import type { ValdevraPluginLibrariesAPI } from './npmLibraries';
import type { InferValdevraSettings, ValdevraSettingsSchema } from './schemaCompat';

export type ValdevraPermission =
  | 'hooks:read'
  | 'hooks:write'
  | 'ui:slots'
  | 'ui:menus'
  | 'ui:notify'
  | 'commands:register'
  | 'routes:admin'
  | 'routes:public'
  | 'content:read'
  | 'content:write'
  | 'content:schema'
  | 'editor:blocks'
  | 'editor:fields'
  | 'settings:read'
  | 'settings:write'
  | 'services:register'
  | 'services:consume'
  | 'storage:read'
  | 'storage:write'
  | 'auth:read'
  | 'auth:manage'
  | 'media:read'
  | 'media:write'
  | 'menus:read'
  | 'menus:write';

export type ValdevraSlotName =
  | 'frontend.head'
  | 'frontend.header'
  | 'frontend.beforeContent'
  | 'frontend.afterContent'
  | 'frontend.sidebar'
  | 'frontend.footer'
  | 'admin.sidebar.footer'
  | 'admin.topbar.actions'
  | 'admin.dashboard.widgets'
  | 'editor.sidebar'
  | 'editor.toolbar';

export type ValdevraContentStatus = 'draft' | 'published' | 'scheduled' | 'archived';

export type ValdevraLocale = 'en' | 'fr' | 'es' | 'de';

export interface ValdevraBlockInstance {
  id: string;
  type: string;
  data: Record<string, unknown>;
}

export interface ValdevraFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'richtext' | 'select' | 'boolean' | 'date' | 'media' | 'blocks' | string;
  required?: boolean;
  description?: string;
  options?: { label: string; value: string }[];
  defaultValue?: unknown;
  localizable?: boolean;
}

export interface ValdevraContentTypeSchema {
  id: string;
  name: string;
  singularName: string;
  slugPrefix: string;
  description?: string;
  icon?: string;
  supportsBlocks?: boolean;
  supportsI18n?: boolean;
  fields: ValdevraFieldDefinition[];
  registeredBy?: string;
}

export interface ValdevraContentRevision {
  id: string;
  entryId: string;
  version: number;
  title: string;
  slug: string;
  status: ValdevraContentStatus;
  fields: Record<string, unknown>;
  blocks: ValdevraBlockInstance[];
  i18n?: Record<string, { title?: string; fields?: Record<string, unknown>; blocks?: ValdevraBlockInstance[] }>;
  authorId: string;
  note?: string;
  createdAt: string;
}

export interface ValdevraContentEntry {
  id: string;
  typeId: string;
  title: string;
  slug: string;
  status: ValdevraContentStatus;
  scheduledAt?: string;
  publishedAt?: string;
  authorId: string;
  fields: Record<string, unknown>;
  blocks: ValdevraBlockInstance[];
  i18n: Record<string, { title?: string; fields?: Record<string, unknown>; blocks?: ValdevraBlockInstance[] }>;
  revisions: ValdevraContentRevision[];
  createdAt: string;
  updatedAt: string;
}

export interface ValdevraContentQueryFilter {
  status?: ValdevraContentStatus | 'all';
  slug?: string;
  search?: string;
  authorId?: string;
  limit?: number;
  offset?: number;
}

export type ValdevraContentSortField = 'updatedAt' | 'createdAt' | 'publishedAt' | 'title' | 'slug';

export interface ValdevraPaginatedQueryOptions extends Omit<ValdevraContentQueryFilter, 'limit' | 'offset'> {
  page?: number;
  pageSize?: number;
  sortBy?: ValdevraContentSortField;
  sortOrder?: 'asc' | 'desc';
}

export interface ValdevraPaginatedResult<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly hasNextPage: boolean;
  readonly hasPrevPage: boolean;
}

export interface ValdevraBlockEditorProps {
  block: ValdevraBlockInstance;
  onChange: (nextData: Record<string, unknown>) => void;
  media?: ValdevraMediaItem[];
}

export interface ValdevraBlockRenderProps {
  block: ValdevraBlockInstance;
  sanitizeHtml: (html: string) => string;
  sanitizeUrl: (url: string) => string;
}

export interface ValdevraBlockDefinition {
  type: string;
  label: string;
  category: 'text' | 'media' | 'layout' | 'code' | 'plugin';
  description?: string;
  icon?: string;
  defaultData: Record<string, unknown>;
  EditorComponent: ComponentType<ValdevraBlockEditorProps>;
  RenderComponent: ComponentType<ValdevraBlockRenderProps>;
  registeredBy?: string;
}

export interface ValdevraFieldTypeProps {
  field: ValdevraFieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
}

export interface ValdevraFieldTypeDefinition {
  type: string;
  label: string;
  Component: ComponentType<ValdevraFieldTypeProps>;
  registeredBy?: string;
}

export interface ValdevraSlotContext {
  surface: 'frontend' | 'admin';
  pathname?: string;
  entry?: ValdevraContentEntry;
  contentType?: ValdevraContentTypeSchema;
  themeId?: string;
  locale?: ValdevraLocale;
  onUpdateEntry?: (patch: Partial<ValdevraContentEntry>) => void;
  metadata?: Record<string, unknown>;
}

export interface ValdevraSlotComponentProps {
  context: ValdevraSlotContext;
  pluginId: string;
}

export interface ValdevraSlotRegistration {
  id: string;
  slotName: ValdevraSlotName;
  pluginId: string;
  Component: ComponentType<ValdevraSlotComponentProps>;
  priority: number;
  permission?: string;
}

export interface ValdevraAdminMenuItem {
  id: string;
  label: string;
  path: string;
  group: 'Content' | 'Appearance' | 'System' | 'Extensions';
  parentId?: string;
  icon?: string;
  order?: number;
  permission?: string;
  registeredBy?: string;
}

export interface ValdevraRouteProps {
  pathname: string;
  params: Record<string, string>;
  query: Record<string, string>;
}

export interface ValdevraRouteConfig {
  id: string;
  path: string;
  title: string;
  priority?: number;
  permission?: string;
  Component: ComponentType<ValdevraRouteProps>;
  registeredBy?: string;
}

export interface ValdevraRouteCollision {
  path: string;
  surface: 'admin' | 'public';
  winnerId: string;
  winnerPlugin: string;
  shadowedIds: { routeId: string; pluginId: string; priority: number }[];
}

export interface ValdevraCommandConfig {
  id: string;
  label: string;
  group?: string;
  shortcut?: string;
  permission?: string;
  action: () => void | Promise<void>;
  registeredBy?: string;
}

export interface ValdevraToast {
  id?: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning' | 'error';
  durationMs?: number;
}

export interface ValdevraSettingsConfig<T extends ValdevraSettingsSchema = ValdevraSettingsSchema> {
  id: string;
  title: string;
  description?: string;
  schema: T;
  defaults: InferValdevraSettings<T>;
  registeredBy?: string;
}

export interface ValdevraMediaItem {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  alt: string;
  caption?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface ValdevraMenuItem {
  id: string;
  label: string;
  href: string;
  target?: '_self' | '_blank';
  order: number;
}

export interface ValdevraMenu {
  id: string;
  name: string;
  location: 'primary' | 'footer' | string;
  items: ValdevraMenuItem[];
  updatedAt: string;
}

export interface ValdevraRole {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem?: boolean;
}

export interface ValdevraUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  avatarUrl?: string;
  status: 'active' | 'disabled';
  createdAt: string;
}

export type ValdevraExternalApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ValdevraExternalApiConfig {
  id: string;
  name: string;
  baseUrl: string;
  allowedMethods: ValdevraExternalApiMethod[];
  description?: string;
  enabled: boolean;
  createdAt: string;
}

export interface ValdevraSiteSettings {
  siteTitle: string;
  tagline: string;
  defaultLocale: ValdevraLocale;
  postsPerPage: number;
  maintenanceMode: boolean;
  submenuLayout?: 'accordion' | 'external';
}

export interface ValdevraDiagnosticLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
  details?: string;
  timestamp: string;
}

export type ValdevraResponsiveViewport = 'mobile' | 'tablet' | 'desktop' | 'ultrawide';

export interface ValdevraResponsiveContract {
  supportedViewports: ValdevraResponsiveViewport[];
  fluidLayout: boolean;
  mobileNavigation?: 'drawer' | 'bottom-tabs' | 'stacked' | 'scrollable-tabs' | 'none';
  touchFriendly?: boolean;
  containerQueries?: boolean;
  minViewportPx?: number;
}

export interface ValdevraPluginManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: string;
  author: string;
  description: string;
  permissions: ValdevraPermission[];
  dependencies?: Record<string, string>;
  /** Verified local npm packages required by this plugin (e.g. `{ "zod": "^4.0.0", "clsx": "^2.1.0" }`). */
  npmDependencies?: Record<string, string>;
  /** Explicit incompatible plugin or core-module IDs mapped to the conflict reason. */
  conflicts?: Record<string, string>;
  /** Mutually exclusive domain slug; at most one module per domain may run concurrently. */
  exclusiveDomain?: string;
  /** Official responsive contract declaring supported viewports and fluid/touch behavior. */
  responsive?: ValdevraResponsiveContract;
  isCoreModule?: boolean;
  isCoreSdkPlugin?: boolean;
  coreSubsystem?: string;
}

export interface ValdevraPluginLogger {
  info: (message: string, details?: string) => void;
  warn: (message: string, details?: string) => void;
  error: (message: string, details?: string) => void;
}

export type ValdevraLocaleDictionary = Record<string, Record<string, string>>;

export type ValdevraTranslatorFn = (
  key: string,
  vars?: Record<string, string | number | boolean | null | undefined>,
  locale?: ValdevraLocale | string
) => string;

export interface ValdevraCacheStats {
  readonly size: number;
  readonly maxEntries: number;
  readonly hits: number;
  readonly misses: number;
}

export interface ValdevraScopedCacheAPI {
  get: <T = unknown>(key: string) => T | null;
  set: <T = unknown>(key: string, value: T, ttlMs?: number) => void;
  has: (key: string) => boolean;
  delete: (key: string) => boolean;
  clear: () => void;
  getOrSet: <T = unknown>(key: string, factory: () => T | Promise<T>, ttlMs?: number) => Promise<T>;
  stats: () => ValdevraCacheStats;
}

export interface ValdevraEventBusAPI {
  on: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => () => void;
  once: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => () => void;
  emit: <T = unknown>(event: string, payload?: T) => Promise<void>;
  onToken: <T>(
    token: ValdevraTypedHookToken<T>,
    handler: (payload: T) => void | Promise<void>
  ) => () => void;
  onceToken: <T>(
    token: ValdevraTypedHookToken<T>,
    handler: (payload: T) => void | Promise<void>
  ) => () => void;
  emitToken: <T>(token: ValdevraTypedHookToken<T>, payload: T) => Promise<void>;
}

export interface ValdevraSchedulerAPI {
  readonly maxTimers: number;
  readonly minIntervalMs: number;
  setTimeout: (fn: () => void | Promise<void>, delayMs: number, label?: string) => () => void;
  setInterval: (fn: () => void | Promise<void>, intervalMs: number, label?: string) => () => void;
  activeCount: () => number;
  clearAll: () => void;
}

export interface ValdevraDisposablesAPI {
  add: (cleanup: () => void, label?: string) => () => void;
}

export interface ValdevraTypedServiceToken<T> {
  readonly key: string;
  readonly __brand?: T;
}

export interface ValdevraTypedHookToken<TPayload> {
  readonly name: string;
  readonly __brand?: TPayload;
}

export interface ValdevraTypedStorageKey<T> {
  readonly key: string;
  readonly schema: ValdevraSettingsSchema<T>;
  readonly defaultValue: T;
  readonly description?: string;
}

export type ValdevraJobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface ValdevraJobRecord {
  readonly id: string;
  readonly label: string;
  readonly status: ValdevraJobStatus;
  readonly attempts: number;
  readonly createdAt: string;
  readonly finishedAt?: string;
  readonly error?: string;
}

export interface ValdevraJobEnqueueOptions {
  label?: string;
  maxAttempts?: number;
  baseDelayMs?: number;
}

export interface ValdevraJobQueueStats {
  readonly concurrency: number;
  readonly maxQueued: number;
  readonly queued: number;
  readonly running: number;
  readonly completed: number;
  readonly failed: number;
  readonly cancelled: number;
}

export interface ValdevraJobHandle<T = unknown> {
  readonly id: string;
  readonly promise: Promise<T>;
  readonly cancel: () => boolean;
}

export interface ValdevraJobQueueAPI {
  readonly maxQueued: number;
  readonly concurrency: number;
  enqueue: <T>(
    task: (context: { signal: AbortSignal; attempt: number; jobId: string }) => Promise<T> | T,
    options?: ValdevraJobEnqueueOptions
  ) => ValdevraJobHandle<T>;
  list: () => readonly ValdevraJobRecord[];
  cancel: (jobId: string) => boolean;
  cancelAll: () => number;
  stats: () => ValdevraJobQueueStats;
}

export interface ValdevraWebhookSignatureResult {
  readonly timestamp: number;
  readonly signature: string;
  readonly header: string;
}

export interface ValdevraWebhookVerifyResult {
  readonly valid: boolean;
  readonly timestamp?: number;
  readonly reason?: string;
}

export interface ValdevraPublisherSignatureEnvelope {
  readonly algorithm: 'hmac-sha256';
  readonly publisherId: string;
  readonly keyId: string;
  readonly signedAt: string;
  readonly digest: string;
  readonly signature: string;
}

export interface ValdevraPackageSignatureVerifyResult {
  readonly valid: boolean;
  readonly digestMatches: boolean;
  readonly signatureMatches: boolean;
  readonly expectedDigest: string;
  readonly actualDigest: string;
  readonly reason?: string;
}

export interface ValdevraPluginDiagnostics {
  readonly pluginId: string;
  readonly apiVersion: typeof API_VERSION;
  readonly activeThemeId: string;
  readonly activePluginCount: number;
  readonly grantedPermissions: readonly ValdevraPermission[];
  readonly storageUsedBytes: number | null;
  readonly storageMaxBytes: number;
  readonly cacheStats: ValdevraCacheStats;
  readonly activeTimerCount: number;
  readonly jobStats: ValdevraJobQueueStats;
}

export interface ValdevraRateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly limit: number;
  readonly resetInMs: number;
}

export interface ValdevraRateLimiter {
  consume: (bucketKey?: string) => ValdevraRateLimitResult;
  assert: (bucketKey?: string) => ValdevraRateLimitResult;
  remaining: (bucketKey?: string) => number;
  reset: (bucketKey?: string) => void;
  clear: () => void;
}

export interface ValdevraRetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  backoffFactor?: number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  signal?: AbortSignal;
}

export interface ValdevraReadingTimeResult {
  readonly words: number;
  readonly minutes: number;
  readonly label: string;
  readonly excerpt: string;
}

export interface ValdevraPluginAPI {
  readonly pluginId: string;
  readonly apiVersion: typeof API_VERSION;
  readonly hooks: {
    addAction: (name: string, fn: (payload: unknown) => void | Promise<void>, priority?: number) => () => void;
    doAction: (name: string, payload?: unknown) => Promise<void>;
    addFilter: <T = unknown>(
      name: string,
      fn: (value: T, context?: Record<string, unknown>) => T | Promise<T>,
      priority?: number
    ) => () => void;
    applyFilters: <T = unknown>(name: string, value: T, context?: Record<string, unknown>) => T;
    applyFiltersAsync: <T = unknown>(name: string, value: T, context?: Record<string, unknown>) => Promise<T>;
  };
  readonly events: ValdevraEventBusAPI;
  readonly ui: {
    registerSlot: (
      slotName: ValdevraSlotName,
      Component: ComponentType<ValdevraSlotComponentProps>,
      options?: { priority?: number; permission?: string }
    ) => () => void;
    registerAdminMenuItem: (config: Omit<ValdevraAdminMenuItem, 'registeredBy'>) => () => void;
    notify: (toast: ValdevraToast) => void;
  };
  readonly commands: {
    registerCommand: (config: Omit<ValdevraCommandConfig, 'registeredBy'>) => () => void;
  };
  readonly routes: {
    registerAdminRoute: (config: Omit<ValdevraRouteConfig, 'registeredBy'>) => () => void;
    registerPublicRoute: (config: Omit<ValdevraRouteConfig, 'registeredBy'>) => () => void;
    navigate: (href: string) => void;
  };
  readonly content: {
    registerContentType: (schema: Omit<ValdevraContentTypeSchema, 'registeredBy'>) => () => void;
    listContentTypes: () => ValdevraContentTypeSchema[];
    query: (typeId: string, filter?: ValdevraContentQueryFilter) => Promise<ValdevraContentEntry[]>;
    queryPaginated: (
      typeId: string,
      options?: ValdevraPaginatedQueryOptions
    ) => Promise<ValdevraPaginatedResult<ValdevraContentEntry>>;
    count: (typeId: string, filter?: ValdevraContentQueryFilter) => Promise<number>;
    getById: (entryId: string) => Promise<ValdevraContentEntry | null>;
    getBySlug: (typeId: string, slug: string) => Promise<ValdevraContentEntry | null>;
    save: (entry: Partial<ValdevraContentEntry> & { typeId: string; title: string; slug: string }) => Promise<ValdevraContentEntry>;
    batchSave: (
      entries: Array<Partial<ValdevraContentEntry> & { typeId: string; title: string; slug: string }>
    ) => Promise<ValdevraContentEntry[]>;
    duplicate: (
      entryId: string,
      overrides?: { title?: string; slug?: string }
    ) => Promise<ValdevraContentEntry>;
    publish: (entryId: string) => Promise<ValdevraContentEntry>;
    unpublish: (entryId: string) => Promise<ValdevraContentEntry>;
    listRevisions: (entryId: string) => Promise<ValdevraContentRevision[]>;
    restoreRevision: (entryId: string, revisionId: string) => Promise<ValdevraContentEntry>;
    delete: (entryId: string) => Promise<void>;
  };
  readonly editor: {
    registerBlock: (blockDef: Omit<ValdevraBlockDefinition, 'registeredBy'>) => () => void;
    registerFieldType: (fieldDef: Omit<ValdevraFieldTypeDefinition, 'registeredBy'>) => () => void;
  };
  readonly settings: {
    registerSettingsSchema: <T extends ValdevraSettingsSchema>(config: Omit<ValdevraSettingsConfig<T>, 'registeredBy'>) => () => void;
    get: <T = Record<string, unknown>>(schemaId?: string) => Promise<T>;
    update: (patch: Record<string, unknown>, schemaId?: string) => Promise<void>;
    watch: <T = Record<string, unknown>>(
      callback: (nextSettings: T) => void | Promise<void>,
      schemaId?: string
    ) => () => void;
    getSiteSettings: () => ValdevraSiteSettings;
    getThemeConfig: () => { themeId: string; name: string; values: Record<string, unknown> };
    getAllowedExternalApis: () => readonly ValdevraExternalApiConfig[];
  };
  readonly services: {
    register: <T = unknown>(serviceKey: string, impl: T) => () => void;
    registerToken: <T>(token: ValdevraTypedServiceToken<T>, impl: T) => () => void;
    get: <T = unknown>(serviceKey: string) => T | undefined;
    getToken: <T>(token: ValdevraTypedServiceToken<T>) => T | undefined;
    requireToken: <T>(token: ValdevraTypedServiceToken<T>) => T;
    has: (serviceKey: string) => boolean;
    listKeys: () => string[];
  };
  readonly storage: {
    readonly schemaVersion: number;
    readonly maxBytes: number;
    getSchemaVersion: () => number;
    getUsageBytes: () => number;
    has: (key: string) => Promise<boolean>;
    get: <T = unknown>(key: string) => Promise<T | null>;
    getTyped: <T>(token: ValdevraTypedStorageKey<T>) => Promise<T>;
    getAll: () => Promise<Record<string, unknown>>;
    set: <T = unknown>(key: string, value: T, schemaVersion?: number) => Promise<void>;
    setTyped: <T>(token: ValdevraTypedStorageKey<T>, value: T, schemaVersion?: number) => Promise<T>;
    update: <T = unknown>(
      key: string,
      updater: (current: T | null) => T | Promise<T>,
      defaultValue?: T
    ) => Promise<T>;
    remove: (key: string) => Promise<void>;
    keys: () => Promise<string[]>;
    clear: () => Promise<void>;
    migrate: <T extends Record<string, unknown> = Record<string, unknown>>(
      targetVersion: number,
      migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
    ) => Promise<T>;
  };
  readonly cache: ValdevraScopedCacheAPI;
  readonly scheduler: ValdevraSchedulerAPI;
  readonly jobs: ValdevraJobQueueAPI;
  readonly disposables: ValdevraDisposablesAPI;
  readonly auth: {
    registerPermission: (key: string, description: string) => () => void;
    can: (permission: string) => boolean;
    requirePermission: (permission: string) => void;
    getCurrentUser: () => ValdevraUser | null;
    getCurrentRole: () => ValdevraRole | null;
    getRoles: () => ValdevraRole[];
    listUsers: () => ValdevraUser[];
  };
  readonly i18n: {
    getDefaultLocale: () => ValdevraLocale;
    getSupportedLocales: () => readonly ValdevraLocale[];
    getLocalizedContent: (
      entry: ValdevraContentEntry,
      locale?: ValdevraLocale
    ) => { title: string; fields: Record<string, unknown>; blocks: ValdevraBlockInstance[] };
    createTranslator: (catalog: ValdevraLocaleDictionary, defaultLocale?: ValdevraLocale) => ValdevraTranslatorFn;
  };
  readonly runtime: {
    getActiveThemeId: () => string;
    isPluginActive: (pluginId: string) => boolean;
    listActivePluginIds: () => string[];
    isApiCompatible: (targetApiVersion: string) => boolean;
    hasPermission: (permission: ValdevraPermission) => boolean;
    getPermissions: () => readonly ValdevraPermission[];
    getDiagnostics: () => ValdevraPluginDiagnostics;
  };
  readonly media: {
    list: () => Promise<ValdevraMediaItem[]>;
    add: (item: Omit<ValdevraMediaItem, 'id' | 'createdAt'>) => Promise<ValdevraMediaItem>;
    remove: (mediaId: string) => Promise<void>;
  };
  readonly menus: {
    list: () => Promise<ValdevraMenu[]>;
    save: (menu: ValdevraMenu) => Promise<void>;
  };
  readonly security: {
    sanitizeHtml: (html: string) => string;
    sanitizeUrl: (url: string) => string;
    isSafeCssValue: (value: string) => boolean;
    isExternalApiAllowed: (url: string) => boolean;
    escapeHtml: (input: string) => string;
    slugify: (input: string, options?: { leadingSlash?: boolean; maxLength?: number }) => string;
    createRateLimiter: (options: { maxRequests: number; windowMs: number }) => ValdevraRateLimiter;
    signWebhookPayload: (
      payload: string | Record<string, unknown>,
      secret: string,
      options?: { timestamp?: number }
    ) => Promise<ValdevraWebhookSignatureResult>;
    verifyWebhookSignature: (
      payload: string | Record<string, unknown>,
      headerOrSignature: string,
      secret: string,
      options?: { toleranceSeconds?: number; nowSeconds?: number }
    ) => Promise<ValdevraWebhookVerifyResult>;
  };
  /** Verified local npm library runtime bridge provided by ValdevraCMS Core Pro. */
  readonly libs: ValdevraPluginLibrariesAPI;
  readonly logger: ValdevraPluginLogger;
}

export interface ValdevraPlugin {
  readonly manifest: ValdevraPluginManifest;
  onInstall?: (api: ValdevraPluginAPI) => void | Promise<void>;
  onActivate: (api: ValdevraPluginAPI) => void | Promise<void>;
  onUpdate?: (api: ValdevraPluginAPI, previousVersion: string) => void | Promise<void>;
  onDeactivate?: (api: ValdevraPluginAPI) => void | Promise<void>;
  onUninstall?: (api: ValdevraPluginAPI) => void | Promise<void>;
}

export type ValdevraLazyPluginLoader = () => Promise<{ default: ValdevraPlugin } | ValdevraPlugin>;

export interface ValdevraThemeManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: string;
  author: string;
  description: string;
  supports: {
    darkMode: boolean;
    menus: string[];
    widgetAreas: string[];
  };
  /** Official responsive theme contract declaring supported viewports and fluid/touch behavior. */
  responsive?: ValdevraResponsiveContract;
}

export interface ValdevraThemeTokens {
  colors: {
    background: string;
    surface: string;
    surfaceMuted: string;
    text: string;
    textMuted: string;
    border: string;
    accent: string;
    accentText: string;
  };
  typography: {
    displayFont: string;
    bodyFont: string;
    monoFont: string;
  };
  spacing: {
    containerMax: string;
    sectionGap: string;
  };
  radii: {
    card: string;
    button: string;
  };
}

export interface ValdevraThemeTemplateProps {
  theme: ValdevraTheme;
  customizer: Record<string, unknown>;
  siteSettings: ValdevraSiteSettings;
  menus: ValdevraMenu[];
  entries: ValdevraContentEntry[];
  entry?: ValdevraContentEntry;
  contentTypes: ValdevraContentTypeSchema[];
  media: ValdevraMediaItem[];
  blocks: ValdevraBlockDefinition[];
  pathname: string;
  searchQuery?: string;
  locale: ValdevraLocale;
  onNavigate: (href: string) => void;
  onChangeLocale: (locale: ValdevraLocale) => void;
  sanitizeHtml: (html: string) => string;
  sanitizeUrl: (url: string) => string;
  renderHeadMeta?: { title: string; description: string; tags: { name: string; content: string }[] };
}

export interface ValdevraThemeShellProps extends ValdevraThemeTemplateProps {
  children: ReactNode;
}

export interface ValdevraThemeTemplates {
  Shell: ComponentType<ValdevraThemeShellProps>;
  Home: ComponentType<ValdevraThemeTemplateProps>;
  Single: ComponentType<ValdevraThemeTemplateProps>;
  Page: ComponentType<ValdevraThemeTemplateProps>;
  Archive: ComponentType<ValdevraThemeTemplateProps>;
  Search?: ComponentType<ValdevraThemeTemplateProps>;
  NotFound: ComponentType<ValdevraThemeTemplateProps>;
}

export interface ValdevraTheme<T extends ValdevraSettingsSchema = ValdevraSettingsSchema> {
  readonly manifest: ValdevraThemeManifest;
  readonly tokens: ValdevraThemeTokens;
  readonly customizerSchema: T;
  readonly customizerDefaults: InferValdevraSettings<T>;
  readonly templates: ValdevraThemeTemplates;
}

export type ValdevraLazyThemeLoader = () => Promise<{ default: ValdevraTheme } | ValdevraTheme>;

export interface ValdevraExternalPluginSettingField {
  key: string;
  label: string;
  type: 'boolean' | 'string' | 'number' | 'select';
  defaultValue: boolean | string | number;
  options?: { label: string; value: string }[];
  description?: string;
}

export interface ValdevraExternalPluginSlotFeature {
  slotName: ValdevraSlotName;
  heading: string;
  body: string;
  badge?: string;
  tone?: 'neutral' | 'info' | 'success' | 'warning';
  ctaLabel?: string;
  ctaHref?: string;
  priority?: number;
}

export interface ValdevraExternalPluginBlockFeature {
  type: string;
  label: string;
  category?: string;
  description?: string;
  defaultHeading: string;
  defaultBody: string;
  defaultCtaLabel?: string;
  defaultCtaHref?: string;
}

export interface ValdevraExternalPluginPackage {
  packageFormat: 'valdevra-external-plugin';
  packageVersion?: '1.0' | '1.1';
  category?: string;
  tags?: string[];
  manifest: ValdevraPluginManifest;
  locales?: Record<string, Record<string, string>>;
  settings?: {
    title: string;
    description?: string;
    fields: ValdevraExternalPluginSettingField[];
  };
  features?: {
    slot?: ValdevraExternalPluginSlotFeature;
    slots?: ValdevraExternalPluginSlotFeature[];
    adminPage?: {
      route: string;
      menuLabel: string;
      heading: string;
      body: string;
      highlights?: string[];
    };
    publicPage?: {
      route: string;
      title: string;
      eyebrow?: string;
      heading: string;
      body: string;
      ctaLabel?: string;
      ctaHref?: string;
    };
    block?: ValdevraExternalPluginBlockFeature;
    contentType?: {
      id: string;
      name: string;
      singularName: string;
      slugPrefix: string;
      description?: string;
      supportsBlocks?: boolean;
      supportsI18n?: boolean;
      fields: ValdevraFieldDefinition[];
    };
    command?: {
      id: string;
      label: string;
      message: string;
    };
    serviceKey?: string;
  };
}

export interface ValdevraExternalThemeLayoutConfig {
  variant?: 'editorial' | 'minimal' | 'magazine' | 'docs' | 'portfolio';
  headerStyle?: 'classic' | 'centered' | 'split';
  cardColumns?: 1 | 2 | 3;
  showSearch?: boolean;
  showReadingTime?: boolean;
}

export interface ValdevraExternalThemePackage {
  packageFormat: 'valdevra-external-theme';
  packageVersion?: '1.0' | '1.1';
  category?: string;
  tags?: string[];
  manifest: ValdevraThemeManifest;
  tokens: ValdevraThemeTokens;
  layout?: ValdevraExternalThemeLayoutConfig;
  locales?: Record<string, Record<string, string>>;
  customizerDefaults: {
    accentColor: string;
    containerWidth: '1040px' | '1200px' | '1280px';
    showSidebar: boolean;
    heroEyebrow?: string;
    footerNote?: string;
  };
}

export type ValdevraDashboardNavStyle =
  | 'sidebar-classic'
  | 'sidebar-compact'
  | 'dual-rail'
  | 'top-nav'
  | 'command-console';

export type ValdevraDashboardDensity = 'compact' | 'comfortable' | 'spacious';

export type ValdevraDashboardAppearance = 'light' | 'dark';

export type ValdevraDashboardHomePreset =
  | 'balanced'
  | 'governance'
  | 'editorial'
  | 'analytics'
  | 'console';

export type ValdevraDashboardHeaderStyle = 'clean' | 'bordered' | 'ribbon' | 'console';

export interface ValdevraDashboardPluginDependency {
  pluginId: string;
  required: boolean;
  reason: string;
}

export interface ValdevraDashboardThemeTokens {
  colors: {
    background: string;
    surface: string;
    surfaceMuted: string;
    surfaceHover: string;
    text: string;
    textMuted: string;
    border: string;
    borderStrong: string;
    accent: string;
    accentText: string;
    navBg: string;
    navText: string;
    navMuted: string;
    navActiveBg: string;
    navActiveText: string;
    navBorder: string;
    headerBg: string;
  };
  typography: {
    displayFont: string;
    bodyFont: string;
    monoFont: string;
  };
  radii: {
    card: string;
    control: string;
  };
}

export interface ValdevraDashboardThemeConfig {
  accentColor: string;
  appearanceOverride: 'default' | ValdevraDashboardAppearance;
  densityOverride: 'default' | ValdevraDashboardDensity;
  navStyleOverride: 'default' | ValdevraDashboardNavStyle;
  cornerRadius: 'sharp' | 'rounded' | 'soft';
  showBreadcrumbs: boolean;
  showQuickStats: boolean;
  showRecoveryBanner: boolean;
  welcomeMessage: string;
}

export interface ValdevraDashboardWidgetLayoutItem {
  id: string;
  visible: boolean;
  size: 'half' | 'full';
}

export interface ValdevraDashboardPreferences {
  activePreset: ValdevraDashboardHomePreset;
  widgetOrder: ValdevraDashboardWidgetLayoutItem[];
}

export interface ValdevraDashboardThemeManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: string;
  author: string;
  description: string;
  category: string;
  tags: string[];
  navStyle: ValdevraDashboardNavStyle;
  density: ValdevraDashboardDensity;
  appearance: ValdevraDashboardAppearance;
  homePreset: ValdevraDashboardHomePreset;
  headerStyle: ValdevraDashboardHeaderStyle;
  supports: {
    lightMode: boolean;
    darkMode: boolean;
    topNav: boolean;
    compactRail: boolean;
    widgetGrid: boolean;
  };
  responsive: ValdevraResponsiveContract;
  dependencies: ValdevraDashboardPluginDependency[];
  isCoreFallback?: boolean;
}

export interface ValdevraDashboardTheme {
  readonly manifest: ValdevraDashboardThemeManifest;
  readonly tokens: ValdevraDashboardThemeTokens;
  readonly configDefaults: ValdevraDashboardThemeConfig;
  readonly defaultWidgets: readonly ValdevraDashboardWidgetLayoutItem[];
  readonly previewSwatches: readonly [string, string, string];
}

export interface ValdevraCatalogDashboardThemeEntry {
  readonly id: string;
  readonly category: string;
  readonly tags: readonly string[];
  readonly isCoreFallback?: boolean;
  readonly theme: ValdevraDashboardTheme;
}

export interface ValdevraDashboardPluginMeta {
  readonly pluginId: string;
  readonly category: string;
  readonly compatibleDashboardTypes: readonly ValdevraDashboardHomePreset[];
  readonly targetSlots: readonly ValdevraSlotName[];
  readonly tags: readonly string[];
  readonly summary: string;
}

export interface ValdevraSiteBackup {
  backupVersion: number;
  exportedAt: string;
  cmsVersion: string;
  activeThemeId: string;
  activeDashboardThemeId?: string;
  previousDashboardThemeId?: string;
  enabledPlugins: string[];
  enabledCorePlugins?: string[];
  coreLinkedModules?: string[];
  siteSettings: ValdevraSiteSettings;
  contentTypes: ValdevraContentTypeSchema[];
  entries: ValdevraContentEntry[];
  media: ValdevraMediaItem[];
  menus: ValdevraMenu[];
  roles: ValdevraRole[];
  users: ValdevraUser[];
  pluginSettings: Record<string, Record<string, unknown>>;
  themeCustomizers: Record<string, Record<string, unknown>>;
  themeLinkedPlugins?: Record<string, string[]>;
  userPluginLibrary?: Record<string, string[]>;
  userHiddenPlugins?: Record<string, string[]>;
  userThemeLibrary?: Record<string, string[]>;
  userDashboardThemeLibrary?: Record<string, string[]>;
  dashboardThemeConfigs?: Record<string, Record<string, unknown>>;
  dashboardThemeLinkedPlugins?: Record<string, string[]>;
  dashboardPreferences?: Record<string, ValdevraDashboardPreferences>;
  externalPluginPackages?: ValdevraExternalPluginPackage[];
  externalThemePackages?: ValdevraExternalThemePackage[];
  externalApis?: ValdevraExternalApiConfig[];
}

export interface ValdevraPersistedState {
  schemaVersion: number;
  seeded: boolean;
  activeThemeId: string;
  activeDashboardThemeId?: string;
  previousDashboardThemeId?: string;
  activeUserId: string;
  enabledPlugins: string[];
  enabledCorePlugins?: string[];
  /**
   * List of Core SDK module IDs explicitly installed/linked FROM INSIDE
   * ValdevraCMS Core Pro so their settings and controls appear inside Core Pro's
   * unified vertical menu. Modules activated only from the global Core Catalog
   * run in Core SDK without adding Core Pro settings tabs unless linked.
   */
  coreLinkedModules?: string[];
  installedPlugins: string[];
  userPluginLibrary?: Record<string, string[]>;
  userHiddenPlugins?: Record<string, string[]>;
  userThemeLibrary?: Record<string, string[]>;
  userDashboardThemeLibrary?: Record<string, string[]>;
  siteSettings: ValdevraSiteSettings;
  contentTypes: ValdevraContentTypeSchema[];
  entries: ValdevraContentEntry[];
  media: ValdevraMediaItem[];
  menus: ValdevraMenu[];
  roles: ValdevraRole[];
  users: ValdevraUser[];
  pluginSettings: Record<string, Record<string, unknown>>;
  themeCustomizers: Record<string, Record<string, unknown>>;
  /**
   * Maps themeId -> pluginId[] for plugins explicitly activated FROM INSIDE
   * that theme's Settings/Plugin Hub. Plugins activated from the Plugins page
   * are NOT added here so their settings remain strictly inside Plugin Settings.
   */
  themeLinkedPlugins?: Record<string, string[]>;
  dashboardThemeConfigs?: Record<string, Record<string, unknown>>;
  dashboardThemeLinkedPlugins?: Record<string, string[]>;
  dashboardPreferences?: Record<string, ValdevraDashboardPreferences>;
  pluginStorage: Record<string, { schemaVersion: number; data: Record<string, unknown> }>;
  pluginVersions?: Record<string, string>;
  externalPluginPackages?: ValdevraExternalPluginPackage[];
  externalThemePackages?: ValdevraExternalThemePackage[];
  externalApis?: ValdevraExternalApiConfig[];
  primaryRootDomain?: string;
  rootProjectId?: string;
  /** Tracks which project last wrote top-level working state (null = Studio / root). */
  workingContextProjectId?: string | null;
  studioRootContentMigrated?: boolean;
  projects?: ValdevraProject[];
  projectData?: Record<
    string,
    ValdevraProjectContentState<
      ValdevraSiteSettings,
      ValdevraContentTypeSchema,
      ValdevraContentEntry,
      ValdevraMediaItem,
      ValdevraMenu
    >
  >;
  projectMembers?: ValdevraProjectMember[];
  projectAuditLog?: ValdevraProjectAuditEvent[];
  projectDeployments?: Record<string, ValdevraProjectDeployment[]>;
  projectBackups?: Record<string, ValdevraProjectBackup[]>;
  projectApiKeys?: Record<string, ValdevraProjectApiKey[]>;
  projectDnsRecords?: Record<string, ValdevraProjectDnsRecord[]>;
  customBlueprints?: ValdevraApplicationBlueprint[];
}

export interface IValdevraDataAdapter {
  readonly name: string;
  readonly schemaVersion: number;
  loadState(): Promise<ValdevraPersistedState | null>;
  saveState(state: ValdevraPersistedState): Promise<void>;
  clearState(): Promise<void>;
}

export {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_JOBS_DEFAULT_CONCURRENCY,
  PLUGIN_JOBS_MAX_CONCURRENCY,
  PLUGIN_JOBS_MAX_QUEUED,
  PLUGIN_SCHEDULER_MAX_DELAY_MS,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_SCHEDULER_MIN_INTERVAL_MS,
  PLUGIN_STORAGE_MAX_BYTES,
  SUPPORTED_LOCALES,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraPermissionError,
  ValdevraValidationError,
  isSemVerCompatible,
  type ValdevraErrorCode,
} from '@valdevra-cms/shared';

export interface ValdevraComplianceCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface ValdevraComplianceReport {
  targetId: string;
  targetType: 'plugin' | 'theme';
  valid: boolean;
  checkedAt: string;
  items: ValdevraComplianceCheckItem[];
}

export interface ValdevraCatalogPluginEntry {
  readonly id: string;
  readonly category: string;
  readonly tags: readonly string[];
  readonly isCore?: boolean;
  readonly isCoreSdkPlugin?: boolean;
  readonly coreSubsystem?: string;
  readonly settingsConfig?: Omit<ValdevraSettingsConfig, 'registeredBy'>;
  readonly plugin: ValdevraPlugin;
}

export interface ValdevraCatalogThemeEntry {
  readonly id: string;
  readonly category: string;
  readonly tags: readonly string[];
  readonly isCore?: boolean;
  readonly theme: ValdevraTheme;
}
