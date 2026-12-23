import type { z } from '@valdevra/core/zod-compat';
import type {
  API_VERSION,
  ValdevraAdminMenuItem,
  ValdevraBlockInstance,
  ValdevraCommandConfig,
  ValdevraComponentRef,
  ValdevraContentEntry,
  ValdevraContentQueryFilter,
  ValdevraContentRevision,
  ValdevraContentTypeSchema,
  ValdevraDisposablesAPI,
  ValdevraEventBusAPI,
  ValdevraExternalApiConfig,
  ValdevraFieldDefinition,
  ValdevraJobQueueAPI,
  ValdevraLocale,
  ValdevraLocaleDictionary,
  ValdevraMediaItem,
  ValdevraMenu,
  ValdevraNodeRef,
  ValdevraPaginatedQueryOptions,
  ValdevraPaginatedResult,
  ValdevraPermission,
  ValdevraPluginDiagnostics,
  ValdevraPluginLibrariesAPI,
  ValdevraPluginLogger,
  ValdevraPluginManifest,
  ValdevraRateLimiter,
  ValdevraRole,
  ValdevraRouteCollision,
  ValdevraRouteProps,
  ValdevraScopedCacheAPI,
  ValdevraSchedulerAPI,
  ValdevraSiteSettings,
  ValdevraSlotName,
  ValdevraThemeManifest,
  ValdevraThemeTokens,
  ValdevraToast,
  ValdevraTranslatorFn,
  ValdevraTypedHookToken,
  ValdevraTypedServiceToken,
  ValdevraTypedStorageKey,
  ValdevraUser,
  ValdevraWebhookSignatureResult,
  ValdevraWebhookVerifyResult,
} from '@valdevra-cms/shared';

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
  EditorComponent: ValdevraComponentRef<ValdevraBlockEditorProps>;
  RenderComponent: ValdevraComponentRef<ValdevraBlockRenderProps>;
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
  Component: ValdevraComponentRef<ValdevraFieldTypeProps>;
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
  Component: ValdevraComponentRef<ValdevraSlotComponentProps>;
  priority: number;
  permission?: string;
}

export interface ValdevraRouteConfig {
  id: string;
  path: string;
  title: string;
  priority?: number;
  permission?: string;
  Component: ValdevraComponentRef<ValdevraRouteProps>;
  registeredBy?: string;
}

export interface ValdevraSettingsConfig<T extends z.ZodTypeAny = z.ZodTypeAny> {
  id: string;
  title: string;
  description?: string;
  schema: T;
  defaults: z.infer<T>;
  registeredBy?: string;
}

export interface ValdevraPluginAPI {
  readonly pluginId: string;
  readonly apiVersion: typeof API_VERSION;
  readonly hooks: {
    addAction: (
      name: string,
      fn: (payload: unknown) => void | Promise<void>,
      priority?: number
    ) => () => void;
    doAction: (name: string, payload?: unknown) => Promise<void>;
    addFilter: <T = unknown>(
      name: string,
      fn: (value: T, context?: Record<string, unknown>) => T | Promise<T>,
      priority?: number
    ) => () => void;
    applyFilters: <T = unknown>(name: string, value: T, context?: Record<string, unknown>) => T;
    applyFiltersAsync: <T = unknown>(
      name: string,
      value: T,
      context?: Record<string, unknown>
    ) => Promise<T>;
  };
  readonly events: ValdevraEventBusAPI;
  readonly ui: {
    registerSlot: (
      slotName: ValdevraSlotName,
      Component: ValdevraComponentRef<ValdevraSlotComponentProps>,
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
    save: (
      entry: Partial<ValdevraContentEntry> & { typeId: string; title: string; slug: string }
    ) => Promise<ValdevraContentEntry>;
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
    registerSettingsSchema: <T extends z.ZodTypeAny>(
      config: Omit<ValdevraSettingsConfig<T>, 'registeredBy'>
    ) => () => void;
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
    setTyped: <T>(
      token: ValdevraTypedStorageKey<T>,
      value: T,
      schemaVersion?: number
    ) => Promise<T>;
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
    createTranslator: (
      catalog: ValdevraLocaleDictionary,
      defaultLocale?: ValdevraLocale
    ) => ValdevraTranslatorFn;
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
  children: ValdevraNodeRef;
}

export interface ValdevraThemeTemplates {
  Shell: ValdevraComponentRef<ValdevraThemeShellProps>;
  Home: ValdevraComponentRef<ValdevraThemeTemplateProps>;
  Single: ValdevraComponentRef<ValdevraThemeTemplateProps>;
  Page: ValdevraComponentRef<ValdevraThemeTemplateProps>;
  Archive: ValdevraComponentRef<ValdevraThemeTemplateProps>;
  Search?: ValdevraComponentRef<ValdevraThemeTemplateProps>;
  NotFound: ValdevraComponentRef<ValdevraThemeTemplateProps>;
}

export interface ValdevraTheme<T extends z.ZodTypeAny = z.ZodTypeAny> {
  readonly manifest: ValdevraThemeManifest;
  readonly tokens: ValdevraThemeTokens;
  readonly customizerSchema: T;
  readonly customizerDefaults: z.infer<T>;
  readonly templates: ValdevraThemeTemplates;
}

export type ValdevraLazyThemeLoader = () => Promise<{ default: ValdevraTheme } | ValdevraTheme>;

export type { ValdevraRouteCollision };
