export const API_VERSION = '1.0.0' as const;

export type ValdevraComponentRef<P = Record<string, unknown>> = (props: P) => unknown;
export type ValdevraNodeRef = unknown;

export interface ValdevraSchemaValidator<T = unknown> {
  safeParse: (input: unknown) =>
    | { success: true; data: T }
    | { success: false; error: { issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }> } };
}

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

export const MANDATORY_THEME_SLOTS: readonly ValdevraSlotName[] = [
  'frontend.head',
  'frontend.header',
  'frontend.beforeContent',
  'frontend.afterContent',
  'frontend.sidebar',
  'frontend.footer',
] as const;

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
  npmDependencies?: Record<string, string>;
  conflicts?: Record<string, string>;
  exclusiveDomain?: string;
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
  readonly schema: ValdevraSchemaValidator<T>;
  readonly defaultValue: T;
  readonly description?: string;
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
  themeLinkedPlugins?: Record<string, string[]>;
  dashboardThemeConfigs?: Record<string, Record<string, unknown>>;
  dashboardThemeLinkedPlugins?: Record<string, string[]>;
  dashboardPreferences?: Record<string, ValdevraDashboardPreferences>;
  pluginStorage: Record<string, { schemaVersion: number; data: Record<string, unknown> }>;
  pluginVersions?: Record<string, string>;
  externalPluginPackages?: ValdevraExternalPluginPackage[];
  externalThemePackages?: ValdevraExternalThemePackage[];
  externalApis?: ValdevraExternalApiConfig[];
}

export interface IValdevraDataAdapter {
  readonly name: string;
  readonly schemaVersion: number;
  loadState(): Promise<ValdevraPersistedState | null>;
  saveState(state: ValdevraPersistedState): Promise<void>;
  clearState(): Promise<void>;
}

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

export type ValdevraNpmLibraryCategory =
  | 'ui'
  | 'icons'
  | 'validation'
  | 'styling'
  | 'state'
  | 'animation'
  | 'utilities'
  | 'data'
  | 'custom';

export interface ValdevraNpmLibraryMeta {
  readonly name: string;
  readonly version: string;
  readonly category: ValdevraNpmLibraryCategory;
  readonly summary: string;
  readonly license: string;
  readonly source: 'core-bundled' | 'host-registered';
  readonly locked?: boolean;
  readonly networkFree: boolean;
  readonly exportsPreview: readonly string[];
  readonly exampleSnippet: string;
}

export const SUPPORTED_LOCALES: readonly ValdevraLocale[] = Object.freeze(['en', 'fr', 'es', 'de']);

export const PLUGIN_STORAGE_MAX_BYTES = 2 * 1024 * 1024;
export const PLUGIN_CACHE_MAX_ENTRIES = 250;
export const PLUGIN_SCHEDULER_MAX_TIMERS = 25;
export const PLUGIN_SCHEDULER_MIN_INTERVAL_MS = 100;
export const PLUGIN_SCHEDULER_MAX_DELAY_MS = 24 * 60 * 60 * 1000;
export const PLUGIN_JOBS_MAX_QUEUED = 50;
export const PLUGIN_JOBS_DEFAULT_CONCURRENCY = 2;
export const PLUGIN_JOBS_MAX_CONCURRENCY = 10;

export const VALDEVRA_ERROR_CODES = Object.freeze({
  GENERIC: 'VALDEVRA_ERROR',
  PERMISSION_DENIED: 'VALDEVRA_PERMISSION_DENIED',
  FORBIDDEN: 'VALDEVRA_FORBIDDEN',
  VALIDATION_ERROR: 'VALDEVRA_VALIDATION_ERROR',
  INVALID_MANIFEST: 'INVALID_MANIFEST',
  INVALID_SETTINGS: 'INVALID_SETTINGS',
  INCOMPATIBLE_API_VERSION: 'INCOMPATIBLE_API_VERSION',
  DEPENDENCY_MISSING: 'DEPENDENCY_MISSING',
  STORAGE_QUOTA_EXCEEDED: 'STORAGE_QUOTA_EXCEEDED',
  STORAGE_MIGRATION_ERROR: 'STORAGE_MIGRATION_ERROR',
  SCHEDULER_LIMIT_EXCEEDED: 'VALDEVRA_SCHEDULER_LIMIT_EXCEEDED',
  RATE_LIMITED: 'VALDEVRA_RATE_LIMITED',
  CIRCULAR_DEPENDENCY: 'VALDEVRA_CIRCULAR_DEPENDENCY',
  JOB_QUEUE_FULL: 'VALDEVRA_JOB_QUEUE_FULL',
  JOB_CANCELLED: 'VALDEVRA_JOB_CANCELLED',
  INVALID_SIGNATURE: 'VALDEVRA_INVALID_SIGNATURE',
  EXTERNAL_API_BLOCKED: 'VALDEVRA_EXTERNAL_API_BLOCKED',
  INSTALL_VERIFICATION_FAILED: 'VALDEVRA_INSTALL_VERIFICATION_FAILED',
  NPM_LIBRARY_BLOCKED: 'VALDEVRA_NPM_LIBRARY_BLOCKED',
  NPM_LIBRARY_UNAVAILABLE: 'VALDEVRA_NPM_LIBRARY_UNAVAILABLE',
  NPM_LIBRARY_UNDECLARED: 'VALDEVRA_NPM_LIBRARY_UNDECLARED',
  NPM_LIBRARY_VERSION_MISMATCH: 'VALDEVRA_NPM_LIBRARY_VERSION_MISMATCH',
  NOT_FOUND: 'NOT_FOUND',
  ROUTE_COLLISION: 'ROUTE_COLLISION',
} as const);

export type ValdevraErrorCode = (typeof VALDEVRA_ERROR_CODES)[keyof typeof VALDEVRA_ERROR_CODES];

export function isSemVerCompatible(
  targetApiVersion: string,
  hostApiVersion: string = API_VERSION
): boolean {
  const semverPattern = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;
  const targetMatch = targetApiVersion.trim().match(semverPattern);
  const hostMatch = hostApiVersion.trim().match(semverPattern);
  if (!targetMatch || !hostMatch) return false;
  const targetMajor = Number(targetMatch[1]);
  const targetMinor = Number(targetMatch[2]);
  const hostMajor = Number(hostMatch[1]);
  const hostMinor = Number(hostMatch[2]);
  return targetMajor === hostMajor && targetMinor <= hostMinor;
}

export class ValdevraError extends Error {
  readonly code: string;
  readonly source?: string;

  constructor(message: string, code = 'VALDEVRA_ERROR', source?: string) {
    super(message);
    this.name = 'ValdevraError';
    this.code = code;
    this.source = source;
  }
}

export class ValdevraPermissionError extends ValdevraError {
  readonly pluginId: string;
  readonly requiredPermission: ValdevraPermission;
  readonly action: string;

  constructor(pluginId: string, requiredPermission: ValdevraPermission, action: string) {
    super(
      `Plugin "${pluginId}" attempted "${action}" without declaring permission "${requiredPermission}" in manifest.permissions.`,
      'VALDEVRA_PERMISSION_DENIED',
      pluginId
    );
    this.name = 'ValdevraPermissionError';
    this.pluginId = pluginId;
    this.requiredPermission = requiredPermission;
    this.action = action;
  }
}

export class ValdevraValidationError extends ValdevraError {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[] = [], source?: string) {
    super(message, VALDEVRA_ERROR_CODES.VALIDATION_ERROR, source);
    this.name = 'ValdevraValidationError';
    this.issues = Object.freeze([...issues]);
  }
}
