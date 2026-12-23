import {
  API_VERSION,
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_STORAGE_MAX_BYTES,
  SUPPORTED_LOCALES,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraPermissionError,
  ValdevraValidationError,
  createRateLimiter,
  createScopedMemoryCache,
  createScopedScheduler,
  createScopedTaskQueue,
  createTranslator,
  escapeHtml,
  getLocalizedContent,
  isSafeCssValue,
  isSemVerCompatible,
  isUrlAllowedByExternalApis,
  navigateValdevra,
  paginateContentEntries,
  safeParseSettingsSchema,
  signWebhookPayload,
  slugify,
  verifyWebhookSignature,
} from '@cmsvaldevra/sdk';
import type {
  EventBusInstance,
  ValdevraAdminMenuItem,
  ValdevraBlockDefinition,
  ValdevraCommandConfig,
  ValdevraContentEntry,
  ValdevraContentQueryFilter,
  ValdevraContentRevision,
  ValdevraContentTypeSchema,
  ValdevraExternalApiConfig,
  ValdevraFieldTypeDefinition,
  ValdevraLocale,
  ValdevraMediaItem,
  ValdevraMenu,
  ValdevraPermission,
  ValdevraSettingsSchema,
  ValdevraPluginAPI,
  ValdevraPluginLibrariesAPI,
  ValdevraRole,
  ValdevraRouteConfig,
  ValdevraSettingsConfig,
  ValdevraSiteSettings,
  ValdevraSlotComponentProps,
  ValdevraSlotName,
  ValdevraToast,
  ValdevraTypedHookToken,
  ValdevraTypedServiceToken,
  ValdevraTypedStorageKey,
  ValdevraUser,
} from '@cmsvaldevra/sdk';
import type { ComponentType } from 'react';
import type { CacheAdapter } from '@valdevra/core';
import type { DisposalRegistry } from './disposal';
import type { IsolatedHookEngine } from './hooks';
import { sanitizeHtml, sanitizeUrl } from './security/sanitizer';

export interface KernelApiContext {
  disposal: DisposalRegistry;
  hooks: IsolatedHookEngine;
  eventBus: EventBusInstance;
  cache?: CacheAdapter;
  registerSlot: (
    pluginId: string,
    slotName: ValdevraSlotName,
    Component: ComponentType<ValdevraSlotComponentProps>,
    options?: { priority?: number; permission?: string }
  ) => () => void;
  registerAdminMenuItem: (pluginId: string, item: Omit<ValdevraAdminMenuItem, 'registeredBy'>) => () => void;
  notify: (toast: ValdevraToast) => void;
  registerCommand: (pluginId: string, config: Omit<ValdevraCommandConfig, 'registeredBy'>) => () => void;
  registerAdminRoute: (pluginId: string, config: Omit<ValdevraRouteConfig, 'registeredBy'>) => () => void;
  registerPublicRoute: (pluginId: string, config: Omit<ValdevraRouteConfig, 'registeredBy'>) => () => void;
  registerContentType: (pluginId: string, schema: Omit<ValdevraContentTypeSchema, 'registeredBy'>) => () => void;
  listContentTypes: () => ValdevraContentTypeSchema[];
  queryContent: (typeId: string, filter?: ValdevraContentQueryFilter) => Promise<ValdevraContentEntry[]>;
  getContentById: (entryId: string) => Promise<ValdevraContentEntry | null>;
  getContentBySlug: (typeId: string, slug: string) => Promise<ValdevraContentEntry | null>;
  saveContent: (entry: Partial<ValdevraContentEntry> & { typeId: string; title: string; slug: string }) => Promise<ValdevraContentEntry>;
  listContentRevisions: (entryId: string) => Promise<ValdevraContentRevision[]>;
  restoreContentRevision: (entryId: string, revisionId: string) => Promise<ValdevraContentEntry | null>;
  deleteContent: (entryId: string) => Promise<void>;
  registerBlock: (pluginId: string, blockDef: Omit<ValdevraBlockDefinition, 'registeredBy'>) => () => void;
  registerFieldType: (pluginId: string, fieldDef: Omit<ValdevraFieldTypeDefinition, 'registeredBy'>) => () => void;
  registerSettingsSchema: <T extends ValdevraSettingsSchema>(
    pluginId: string,
    config: Omit<ValdevraSettingsConfig<T>, 'registeredBy'>
  ) => () => void;
  getSettings: <T = Record<string, unknown>>(schemaId: string) => Promise<T>;
  updateSettings: (schemaId: string, patch: Record<string, unknown>) => Promise<void>;
  getSiteSettings: () => ValdevraSiteSettings;
  getThemeConfig: () => { themeId: string; name: string; values: Record<string, unknown> };
  getAllowedExternalApis: () => ValdevraExternalApiConfig[];
  getActiveThemeId: () => string;
  isPluginActive: (pluginId: string) => boolean;
  listActivePluginIds: () => string[];
  getDefaultLocale: () => ValdevraLocale;
  registerService: <T = unknown>(pluginId: string, key: string, impl: T) => () => void;
  getService: <T = unknown>(key: string) => T | undefined;
  hasService: (key: string) => boolean;
  listServiceKeys: () => string[];
  getPluginStorageSchemaVersion: (pluginId: string) => number;
  getPluginStorageUsageBytes: (pluginId: string) => number;
  getPluginStorageMaxBytes?: () => number;
  readPluginStorage: <T = unknown>(pluginId: string, key: string) => Promise<T | null>;
  readAllPluginStorage: (pluginId: string) => Promise<Record<string, unknown>>;
  writePluginStorage: <T = unknown>(
    pluginId: string,
    key: string,
    value: T,
    schemaVersion?: number
  ) => Promise<void>;
  removePluginStorage: (pluginId: string, key: string) => Promise<void>;
  listPluginStorageKeys: (pluginId: string) => Promise<string[]>;
  clearPluginStorage: (pluginId: string) => Promise<void>;
  migratePluginStorage: <T extends Record<string, unknown> = Record<string, unknown>>(
    pluginId: string,
    targetVersion: number,
    migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
  ) => Promise<T>;
  registerPermission: (pluginId: string, key: string, description: string) => () => void;
  can: (permission: string) => boolean;
  getCurrentUser: () => ValdevraUser | null;
  getCurrentRole: () => ValdevraRole | null;
  getRoles: () => ValdevraRole[];
  listUsers: () => ValdevraUser[];
  listMedia: () => Promise<ValdevraMediaItem[]>;
  addMedia: (item: Omit<ValdevraMediaItem, 'id' | 'createdAt'>) => Promise<ValdevraMediaItem>;
  removeMedia: (mediaId: string) => Promise<void>;
  listMenus: () => Promise<ValdevraMenu[]>;
  saveMenu: (menu: ValdevraMenu) => Promise<void>;
  libs: ValdevraPluginLibrariesAPI;
  log: (level: 'info' | 'warn' | 'error', source: string, message: string, details?: string) => void;
}

export function deepFreeze<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const value = (obj as Record<string, unknown>)[key];
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      deepFreeze(value);
    }
  }
  return obj;
}

export function createFrozenPluginAPI(
  pluginId: string,
  declaredPermissions: readonly ValdevraPermission[],
  ctx: KernelApiContext
): ValdevraPluginAPI {
  const permSet = new Set<ValdevraPermission>(declaredPermissions);

  const requirePermission = (permission: ValdevraPermission, action: string): void => {
    if (!permSet.has(permission)) {
      throw new ValdevraPermissionError(pluginId, permission, action);
    }
  };

  const requireAnyPermission = (permissions: readonly ValdevraPermission[], action: string): void => {
    if (!permissions.some((p) => permSet.has(p))) {
      throw new ValdevraPermissionError(pluginId, permissions[0]!, action);
    }
  };

  const rawCache = createScopedMemoryCache(PLUGIN_CACHE_MAX_ENTRIES, {
    backingCache: ctx.cache,
    namespace: `plugin:${pluginId}:`,
  });
  let cacheDisposerTracked = false;
  const ensureCacheTracked = () => {
    if (!cacheDisposerTracked) {
      cacheDisposerTracked = true;
      ctx.disposal.track(pluginId, 'cache', 'scoped-cache', () => {
        rawCache.clear();
        cacheDisposerTracked = false;
      });
    }
  };

  const rawScheduler = createScopedScheduler({
    pluginId,
    onError: (label, err) => {
      ctx.log(
        'error',
        pluginId,
        `Unhandled error in scheduled timer "${label}"`,
        err instanceof Error ? err.message : String(err)
      );
    },
  });
  let schedulerDisposerTracked = false;
  const ensureSchedulerTracked = () => {
    if (!schedulerDisposerTracked) {
      schedulerDisposerTracked = true;
      ctx.disposal.track(pluginId, 'timer', 'scoped-scheduler', () => {
        rawScheduler.clearAll();
        schedulerDisposerTracked = false;
      });
    }
  };

  const rawJobQueue = createScopedTaskQueue({
    pluginId,
    onError: (label, err) => {
      ctx.log(
        'error',
        pluginId,
        `Unhandled error in background job "${label}"`,
        err instanceof Error ? err.message : String(err)
      );
    },
  });
  let jobQueueDisposerTracked = false;
  const ensureJobQueueTracked = () => {
    if (!jobQueueDisposerTracked) {
      jobQueueDisposerTracked = true;
      ctx.disposal.track(pluginId, 'job', 'scoped-job-queue', () => {
        rawJobQueue.cancelAll();
        jobQueueDisposerTracked = false;
      });
    }
  };

  const api: ValdevraPluginAPI = {
    pluginId,
    apiVersion: API_VERSION,
    hooks: Object.freeze({
      addAction: (name, fn, priority) => {
        requirePermission('hooks:read', `hooks.addAction(${name})`);
        const rawDispose = ctx.hooks.addAction(pluginId, name, fn, priority);
        return ctx.disposal.track(pluginId, 'hook', name, rawDispose);
      },
      doAction: async (name, payload) => {
        requirePermission('hooks:write', `hooks.doAction(${name})`);
        await ctx.hooks.doAction(name, payload);
      },
      addFilter: (name, fn, priority) => {
        requirePermission('hooks:read', `hooks.addFilter(${name})`);
        const rawDispose = ctx.hooks.addFilter(pluginId, name, fn, priority);
        return ctx.disposal.track(pluginId, 'filter', name, rawDispose);
      },
      applyFilters: (name, value, context) => {
        requirePermission('hooks:read', `hooks.applyFilters(${name})`);
        return ctx.hooks.applyFilters(name, value, context);
      },
      applyFiltersAsync: async (name, value, context) => {
        requirePermission('hooks:read', `hooks.applyFiltersAsync(${name})`);
        return ctx.hooks.applyFiltersAsync(name, value, context);
      },
    }),
    events: Object.freeze({
      on: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => {
        requirePermission('hooks:read', `events.on(${event})`);
        const rawDispose = ctx.eventBus.on<T>(pluginId, event, handler);
        return ctx.disposal.track(pluginId, 'event', event, rawDispose);
      },
      once: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => {
        requirePermission('hooks:read', `events.once(${event})`);
        const rawDispose = ctx.eventBus.once<T>(pluginId, event, handler);
        return ctx.disposal.track(pluginId, 'event', event, rawDispose);
      },
      emit: async <T = unknown>(event: string, payload?: T) => {
        requirePermission('hooks:write', `events.emit(${event})`);
        await ctx.eventBus.emit(event, payload as T);
      },
      onToken: <T>(
        token: ValdevraTypedHookToken<T>,
        handler: (payload: T) => void | Promise<void>
      ) => {
        requirePermission('hooks:read', `events.onToken(${token.name})`);
        const rawDispose = ctx.eventBus.on<T>(pluginId, token.name, handler);
        return ctx.disposal.track(pluginId, 'event', token.name, rawDispose);
      },
      onceToken: <T>(
        token: ValdevraTypedHookToken<T>,
        handler: (payload: T) => void | Promise<void>
      ) => {
        requirePermission('hooks:read', `events.onceToken(${token.name})`);
        const rawDispose = ctx.eventBus.once<T>(pluginId, token.name, handler);
        return ctx.disposal.track(pluginId, 'event', token.name, rawDispose);
      },
      emitToken: async <T>(token: ValdevraTypedHookToken<T>, payload: T) => {
        requirePermission('hooks:write', `events.emitToken(${token.name})`);
        await ctx.eventBus.emit(token.name, payload);
      },
    }),
    ui: Object.freeze({
      registerSlot: (slotName, Component, options) => {
        requirePermission('ui:slots', `ui.registerSlot(${slotName})`);
        const rawDispose = ctx.registerSlot(pluginId, slotName, Component, options);
        return ctx.disposal.track(pluginId, 'slot', slotName, rawDispose);
      },
      registerAdminMenuItem: (config) => {
        requirePermission('ui:menus', `ui.registerAdminMenuItem(${config.id})`);
        const rawDispose = ctx.registerAdminMenuItem(pluginId, config);
        return ctx.disposal.track(pluginId, 'adminMenu', config.id, rawDispose);
      },
      notify: (toast) => {
        requirePermission('ui:notify', 'ui.notify');
        ctx.notify(toast);
      },
    }),
    commands: Object.freeze({
      registerCommand: (config) => {
        requirePermission('commands:register', `commands.registerCommand(${config.id})`);
        const rawDispose = ctx.registerCommand(pluginId, config);
        return ctx.disposal.track(pluginId, 'command', config.id, rawDispose);
      },
    }),
    routes: Object.freeze({
      registerAdminRoute: (config) => {
        requirePermission('routes:admin', `routes.registerAdminRoute(${config.path})`);
        const rawDispose = ctx.registerAdminRoute(pluginId, config);
        return ctx.disposal.track(pluginId, 'adminRoute', config.path, rawDispose);
      },
      registerPublicRoute: (config) => {
        requirePermission('routes:public', `routes.registerPublicRoute(${config.path})`);
        const rawDispose = ctx.registerPublicRoute(pluginId, config);
        return ctx.disposal.track(pluginId, 'publicRoute', config.path, rawDispose);
      },
      navigate: (href) => {
        const safe = sanitizeUrl(href);
        if (!safe || safe === '#') return;
        navigateValdevra(safe);
      },
    }),
    content: Object.freeze({
      registerContentType: (schema) => {
        requirePermission('content:schema', `content.registerContentType(${schema.id})`);
        const rawDispose = ctx.registerContentType(pluginId, schema);
        return ctx.disposal.track(pluginId, 'contentType', schema.id, rawDispose);
      },
      listContentTypes: () => {
        requirePermission('content:read', 'content.listContentTypes');
        return ctx.listContentTypes();
      },
      query: async (typeId, filter) => {
        requirePermission('content:read', `content.query(${typeId})`);
        return ctx.queryContent(typeId, filter);
      },
      queryPaginated: async (typeId, options) => {
        requirePermission('content:read', `content.queryPaginated(${typeId})`);
        const all = await ctx.queryContent(typeId, {
          status: options?.status,
          slug: options?.slug,
          search: options?.search,
          authorId: options?.authorId,
        });
        return paginateContentEntries(all, options);
      },
      count: async (typeId, filter) => {
        requirePermission('content:read', `content.count(${typeId})`);
        const items = await ctx.queryContent(typeId, filter);
        return items.length;
      },
      getById: async (entryId) => {
        requirePermission('content:read', `content.getById(${entryId})`);
        return ctx.getContentById(entryId);
      },
      getBySlug: async (typeId, slug) => {
        requirePermission('content:read', `content.getBySlug(${typeId}, ${slug})`);
        return ctx.getContentBySlug(typeId, slug);
      },
      save: async (entry) => {
        requirePermission('content:write', `content.save(${entry.typeId})`);
        return ctx.saveContent(entry);
      },
      batchSave: async (entries) => {
        requirePermission('content:write', 'content.batchSave');
        const saved: ValdevraContentEntry[] = [];
        for (const item of entries) {
          saved.push(await ctx.saveContent(item));
        }
        return saved;
      },
      duplicate: async (entryId, overrides) => {
        requirePermission('content:read', `content.duplicate(${entryId})`);
        requirePermission('content:write', `content.duplicate(${entryId})`);
        const source = await ctx.getContentById(entryId);
        if (!source) {
          throw new ValdevraError(
            `Content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        const nextTitle = overrides?.title?.trim() || `${source.title} (Copy)`;
        const hasLeadingSlash = source.slug.startsWith('/');
        const baseSlug = overrides?.slug?.trim()
          ? overrides.slug.trim()
          : `${source.slug.replace(/\/+$/, '')}-copy`;
        const nextSlug = hasLeadingSlash && !baseSlug.startsWith('/') ? `/${baseSlug}` : baseSlug;
        return ctx.saveContent({
          typeId: source.typeId,
          title: nextTitle,
          slug: nextSlug,
          status: 'draft',
          fields: structuredClone(source.fields),
          blocks: structuredClone(source.blocks),
          i18n: structuredClone(source.i18n),
        });
      },
      publish: async (entryId) => {
        requirePermission('content:write', `content.publish(${entryId})`);
        const existing = await ctx.getContentById(entryId);
        if (!existing) {
          throw new ValdevraError(
            `Content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        return ctx.saveContent({
          ...existing,
          status: 'published',
          publishedAt: existing.publishedAt ?? new Date().toISOString(),
        });
      },
      unpublish: async (entryId) => {
        requirePermission('content:write', `content.unpublish(${entryId})`);
        const existing = await ctx.getContentById(entryId);
        if (!existing) {
          throw new ValdevraError(
            `Content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        return ctx.saveContent({
          ...existing,
          status: 'draft',
        });
      },
      listRevisions: async (entryId) => {
        requirePermission('content:read', `content.listRevisions(${entryId})`);
        return ctx.listContentRevisions(entryId);
      },
      restoreRevision: async (entryId, revisionId) => {
        requirePermission('content:write', `content.restoreRevision(${entryId})`);
        const restored = await ctx.restoreContentRevision(entryId, revisionId);
        if (!restored) {
          throw new ValdevraError(
            `Revision "${revisionId}" on content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        return restored;
      },
      delete: async (entryId) => {
        requirePermission('content:write', `content.delete(${entryId})`);
        await ctx.deleteContent(entryId);
      },
    }),
    editor: Object.freeze({
      registerBlock: (blockDef) => {
        requirePermission('editor:blocks', `editor.registerBlock(${blockDef.type})`);
        const rawDispose = ctx.registerBlock(pluginId, blockDef);
        return ctx.disposal.track(pluginId, 'block', blockDef.type, rawDispose);
      },
      registerFieldType: (fieldDef) => {
        requirePermission('editor:fields', `editor.registerFieldType(${fieldDef.type})`);
        const rawDispose = ctx.registerFieldType(pluginId, fieldDef);
        return ctx.disposal.track(pluginId, 'fieldType', fieldDef.type, rawDispose);
      },
    }),
    settings: Object.freeze({
      registerSettingsSchema: (config) => {
        requirePermission('settings:write', `settings.registerSettingsSchema(${config.id})`);
        const rawDispose = ctx.registerSettingsSchema(pluginId, config);
        return ctx.disposal.track(pluginId, 'settingsSchema', config.id, rawDispose);
      },
      get: async <T = Record<string, unknown>>(schemaId = pluginId) => {
        requirePermission('settings:read', `settings.get(${schemaId})`);
        return ctx.getSettings<T>(schemaId);
      },
      update: async (patch, schemaId = pluginId) => {
        requirePermission('settings:write', `settings.update(${schemaId})`);
        await ctx.updateSettings(schemaId, patch);
      },
      watch: <T = Record<string, unknown>>(
        callback: (nextSettings: T) => void | Promise<void>,
        schemaId = pluginId
      ) => {
        requirePermission('settings:read', `settings.watch(${schemaId})`);
        requirePermission('hooks:read', `settings.watch(${schemaId})`);
        const rawDispose = ctx.hooks.addAction(pluginId, 'settings:updated', async (payload) => {
          const data = payload as { schemaId?: string; settings?: T } | undefined;
          if (data?.schemaId === schemaId && data.settings !== undefined) {
            await callback(structuredClone(data.settings));
          }
        });
        return ctx.disposal.track(pluginId, 'hook', `settings.watch:${schemaId}`, rawDispose);
      },
      getSiteSettings: () => {
        requirePermission('settings:read', 'settings.getSiteSettings');
        return deepFreeze(ctx.getSiteSettings());
      },
      getThemeConfig: () => {
        requirePermission('settings:read', 'settings.getThemeConfig');
        return deepFreeze(ctx.getThemeConfig());
      },
      getAllowedExternalApis: () => {
        requirePermission('settings:read', 'settings.getAllowedExternalApis');
        return deepFreeze(structuredClone(ctx.getAllowedExternalApis()));
      },
    }),
    services: Object.freeze({
      register: <T = unknown>(serviceKey: string, impl: T) => {
        requirePermission('services:register', `services.register(${serviceKey})`);
        const rawDispose = ctx.registerService(pluginId, serviceKey, impl);
        return ctx.disposal.track(pluginId, 'service', serviceKey, rawDispose);
      },
      registerToken: <T>(token: ValdevraTypedServiceToken<T>, impl: T) => {
        requirePermission('services:register', `services.registerToken(${token.key})`);
        const rawDispose = ctx.registerService(pluginId, token.key, impl);
        return ctx.disposal.track(pluginId, 'service', token.key, rawDispose);
      },
      get: <T = unknown>(serviceKey: string) => {
        requirePermission('services:consume', `services.get(${serviceKey})`);
        return ctx.getService<T>(serviceKey);
      },
      getToken: <T>(token: ValdevraTypedServiceToken<T>) => {
        requirePermission('services:consume', `services.getToken(${token.key})`);
        return ctx.getService<T>(token.key);
      },
      requireToken: <T>(token: ValdevraTypedServiceToken<T>): T => {
        requirePermission('services:consume', `services.requireToken(${token.key})`);
        const svc = ctx.getService<T>(token.key);
        if (svc === undefined) {
          throw new ValdevraError(
            `Required service "${token.key}" is not registered.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        return svc;
      },
      has: (serviceKey: string) => {
        requireAnyPermission(['services:consume', 'services:register'], `services.has(${serviceKey})`);
        return ctx.hasService(serviceKey);
      },
      listKeys: () => {
        requireAnyPermission(['services:consume', 'services:register'], 'services.listKeys');
        return ctx.listServiceKeys();
      },
    }),
    storage: Object.freeze({
      schemaVersion: 1,
      get maxBytes() {
        return ctx.getPluginStorageMaxBytes?.() ?? PLUGIN_STORAGE_MAX_BYTES;
      },
      getSchemaVersion: () => {
        requirePermission('storage:read', 'storage.getSchemaVersion');
        return ctx.getPluginStorageSchemaVersion(pluginId);
      },
      getUsageBytes: () => {
        requirePermission('storage:read', 'storage.getUsageBytes');
        return ctx.getPluginStorageUsageBytes(pluginId);
      },
      has: async (key: string) => {
        requirePermission('storage:read', `storage.has(${key})`);
        const keys = await ctx.listPluginStorageKeys(pluginId);
        return keys.includes(key);
      },
      get: async <T = unknown>(key: string) => {
        requirePermission('storage:read', `storage.get(${key})`);
        return ctx.readPluginStorage<T>(pluginId, key);
      },
      getTyped: async <T>(token: ValdevraTypedStorageKey<T>): Promise<T> => {
        requirePermission('storage:read', `storage.getTyped(${token.key})`);
        const keys = await ctx.listPluginStorageKeys(pluginId);
        if (!keys.includes(token.key)) {
          return structuredClone(token.defaultValue);
        }
        const raw = await ctx.readPluginStorage<unknown>(pluginId, token.key);
        const parsed = safeParseSettingsSchema(token.schema, raw);
        if (!parsed.success) {
          ctx.log(
            'warn',
            pluginId,
            `Typed storage key "${token.key}" failed schema check; returning defaultValue.`,
            parsed.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ')
          );
          return structuredClone(token.defaultValue);
        }
        return structuredClone(parsed.data);
      },
      getAll: async () => {
        requirePermission('storage:read', 'storage.getAll');
        return ctx.readAllPluginStorage(pluginId);
      },
      set: async <T = unknown>(key: string, value: T, schemaVersion = 1) => {
        requirePermission('storage:write', `storage.set(${key})`);
        await ctx.writePluginStorage(pluginId, key, value, schemaVersion);
      },
      setTyped: async <T>(token: ValdevraTypedStorageKey<T>, value: T, schemaVersion = 1): Promise<T> => {
        requirePermission('storage:write', `storage.setTyped(${token.key})`);
        const parsed = safeParseSettingsSchema(token.schema, value);
        if (!parsed.success) {
          throw new ValdevraValidationError(
            `Invalid value for typed storage key "${token.key}".`,
            parsed.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`),
            pluginId
          );
        }
        await ctx.writePluginStorage(pluginId, token.key, parsed.data, schemaVersion);
        return structuredClone(parsed.data);
      },
      update: async <T = unknown>(
        key: string,
        updater: (current: T | null) => T | Promise<T>,
        defaultValue?: T
      ): Promise<T> => {
        requirePermission('storage:read', `storage.update(${key})`);
        requirePermission('storage:write', `storage.update(${key})`);
        const keys = await ctx.listPluginStorageKeys(pluginId);
        const current = keys.includes(key)
          ? await ctx.readPluginStorage<T>(pluginId, key)
          : defaultValue !== undefined
            ? structuredClone(defaultValue)
            : null;
        const next = await updater(current);
        const currentVer = ctx.getPluginStorageSchemaVersion(pluginId);
        await ctx.writePluginStorage(pluginId, key, next, currentVer);
        return structuredClone(next);
      },
      remove: async (key: string) => {
        requirePermission('storage:write', `storage.remove(${key})`);
        await ctx.removePluginStorage(pluginId, key);
      },
      keys: async () => {
        requirePermission('storage:read', 'storage.keys');
        return ctx.listPluginStorageKeys(pluginId);
      },
      clear: async () => {
        requirePermission('storage:write', 'storage.clear');
        await ctx.clearPluginStorage(pluginId);
      },
      migrate: async <T extends Record<string, unknown> = Record<string, unknown>>(
        targetVersion: number,
        migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
      ) => {
        requirePermission('storage:read', 'storage.migrate');
        requirePermission('storage:write', 'storage.migrate');
        return ctx.migratePluginStorage<T>(pluginId, targetVersion, migrator);
      },
    }),
    cache: Object.freeze({
      get: <T = unknown>(key: string) => rawCache.get<T>(key),
      set: <T = unknown>(key: string, value: T, ttlMs?: number) => {
        ensureCacheTracked();
        rawCache.set(key, value, ttlMs);
      },
      has: (key: string) => rawCache.has(key),
      delete: (key: string) => rawCache.delete(key),
      clear: () => rawCache.clear(),
      getOrSet: async <T = unknown>(key: string, factory: () => T | Promise<T>, ttlMs?: number) => {
        ensureCacheTracked();
        return rawCache.getOrSet(key, factory, ttlMs);
      },
      stats: () => rawCache.stats(),
    }),
    scheduler: Object.freeze({
      maxTimers: rawScheduler.api.maxTimers,
      minIntervalMs: rawScheduler.api.minIntervalMs,
      setTimeout: (fn: () => void | Promise<void>, delayMs: number, label?: string) => {
        ensureSchedulerTracked();
        return rawScheduler.api.setTimeout(fn, delayMs, label);
      },
      setInterval: (fn: () => void | Promise<void>, intervalMs: number, label?: string) => {
        ensureSchedulerTracked();
        return rawScheduler.api.setInterval(fn, intervalMs, label);
      },
      activeCount: () => rawScheduler.api.activeCount(),
      clearAll: () => rawScheduler.api.clearAll(),
    }),
    jobs: Object.freeze({
      maxQueued: rawJobQueue.api.maxQueued,
      concurrency: rawJobQueue.api.concurrency,
      enqueue: <T>(
        task: (jobCtx: { signal: AbortSignal; attempt: number; jobId: string }) => Promise<T> | T,
        options?: Parameters<ValdevraPluginAPI['jobs']['enqueue']>[1]
      ) => {
        ensureJobQueueTracked();
        return rawJobQueue.api.enqueue(task, options);
      },
      list: () => rawJobQueue.api.list(),
      cancel: (jobId: string) => rawJobQueue.api.cancel(jobId),
      cancelAll: () => rawJobQueue.api.cancelAll(),
      stats: () => rawJobQueue.api.stats(),
    }),
    disposables: Object.freeze({
      add: (cleanup: () => void, label = 'custom') =>
        ctx.disposal.track(pluginId, 'disposable', label, cleanup),
    }),
    auth: Object.freeze({
      registerPermission: (key, description) => {
        requirePermission('auth:manage', `auth.registerPermission(${key})`);
        const rawDispose = ctx.registerPermission(pluginId, key, description);
        return ctx.disposal.track(pluginId, 'permission', key, rawDispose);
      },
      can: (permission) => ctx.can(permission),
      requirePermission: (permission) => {
        if (!ctx.can(permission)) {
          throw new ValdevraError(
            `Active user lacks required role permission "${permission}".`,
            VALDEVRA_ERROR_CODES.FORBIDDEN,
            pluginId
          );
        }
      },
      getCurrentUser: () => ctx.getCurrentUser(),
      getCurrentRole: () => ctx.getCurrentRole(),
      getRoles: () => {
        requireAnyPermission(['auth:read', 'auth:manage'], 'auth.getRoles');
        return ctx.getRoles();
      },
      listUsers: () => {
        requireAnyPermission(['auth:read', 'auth:manage'], 'auth.listUsers');
        return ctx.listUsers();
      },
    }),
    i18n: Object.freeze({
      getDefaultLocale: () => ctx.getDefaultLocale(),
      getSupportedLocales: () => SUPPORTED_LOCALES,
      getLocalizedContent: (entry, locale) =>
        getLocalizedContent(entry, locale ?? ctx.getDefaultLocale()),
      createTranslator: (catalog, defaultLocale) =>
        createTranslator(catalog, defaultLocale ?? ctx.getDefaultLocale()),
    }),
    runtime: Object.freeze({
      getActiveThemeId: () => ctx.getActiveThemeId(),
      isPluginActive: (targetId) => ctx.isPluginActive(targetId),
      listActivePluginIds: () => ctx.listActivePluginIds(),
      isApiCompatible: (targetApiVersion) => isSemVerCompatible(targetApiVersion, API_VERSION),
      hasPermission: (permission: ValdevraPermission) => permSet.has(permission),
      getPermissions: () => Object.freeze([...declaredPermissions]),
      getDiagnostics: () =>
        Object.freeze({
          pluginId,
          apiVersion: API_VERSION,
          activeThemeId: ctx.getActiveThemeId(),
          activePluginCount: ctx.listActivePluginIds().length,
          grantedPermissions: Object.freeze([...declaredPermissions]),
          storageUsedBytes: permSet.has('storage:read')
            ? ctx.getPluginStorageUsageBytes(pluginId)
            : null,
          storageMaxBytes: ctx.getPluginStorageMaxBytes?.() ?? PLUGIN_STORAGE_MAX_BYTES,
          cacheStats: rawCache.stats(),
          activeTimerCount: rawScheduler.api.activeCount(),
          jobStats: rawJobQueue.api.stats(),
        }),
    }),
    media: Object.freeze({
      list: async () => {
        requirePermission('media:read', 'media.list');
        return ctx.listMedia();
      },
      add: async (item) => {
        requirePermission('media:write', `media.add(${item.filename})`);
        return ctx.addMedia(item);
      },
      remove: async (mediaId) => {
        requirePermission('media:write', `media.remove(${mediaId})`);
        await ctx.removeMedia(mediaId);
      },
    }),
    menus: Object.freeze({
      list: async () => {
        requirePermission('menus:read', 'menus.list');
        return ctx.listMenus();
      },
      save: async (menu) => {
        requirePermission('menus:write', `menus.save(${menu.id})`);
        await ctx.saveMenu(menu);
      },
    }),
    security: Object.freeze({
      sanitizeHtml,
      sanitizeUrl,
      isSafeCssValue,
      isExternalApiAllowed: (url: string) =>
        isUrlAllowedByExternalApis(url, ctx.getAllowedExternalApis()),
      escapeHtml,
      slugify,
      createRateLimiter: (options) => createRateLimiter({ ...options, source: pluginId }),
      signWebhookPayload,
      verifyWebhookSignature,
    }),
    libs: ctx.libs,
    logger: Object.freeze({
      info: (message: string, details?: string) => ctx.log('info', pluginId, message, details),
      warn: (message: string, details?: string) => ctx.log('warn', pluginId, message, details),
      error: (message: string, details?: string) => ctx.log('error', pluginId, message, details),
    }),
  };

  return Object.freeze(api);
}
