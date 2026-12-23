/**
 * Official @cmsvaldevra/sdk Plugin Testing Harness.
 *
 * Lets external plugin authors unit-test plugins outside ValdevraCMS Pro with zero
 * core imports. Enforces exact manifest permissions (ValdevraPermissionError),
 * isolated 2 MB storage quota, bounded TTL cache, hooks, typed events, content
 * CRUD/revisions, RBAC, and LIFO automatic resource disposal.
 */

import * as ZodNamespace from '@/src/valdevra/zodCompat';
import {
  BUILTIN_NPM_LIBRARIES_META,
  checkNpmDependenciesCompatibility,
  isBlockedNpmPackage,
  isNpmRangeSatisfied,
  type ValdevraNpmLibraryMeta,
} from './npmLibraries';
import { safeParseSettingsSchema } from './schemaCompat';
import { isSafeCssValue, isUrlAllowedByExternalApis } from './schemas';
import { validateExternalPlugin, type ExternalContractValidationResult } from './standard';
import {
  API_VERSION,
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_STORAGE_MAX_BYTES,
  SUPPORTED_LOCALES,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraPermissionError,
  ValdevraValidationError,
  isSemVerCompatible,
  type ValdevraAdminMenuItem,
  type ValdevraBlockDefinition,
  type ValdevraCommandConfig,
  type ValdevraContentEntry,
  type ValdevraContentRevision,
  type ValdevraContentTypeSchema,
  type ValdevraExternalApiConfig,
  type ValdevraFieldTypeDefinition,
  type ValdevraLocale,
  type ValdevraMediaItem,
  type ValdevraMenu,
  type ValdevraPermission,
  type ValdevraPlugin,
  type ValdevraPluginAPI,
  type ValdevraRole,
  type ValdevraRouteConfig,
  type ValdevraSettingsConfig,
  type ValdevraSiteSettings,
  type ValdevraSlotRegistration,
  type ValdevraToast,
  type ValdevraTypedHookToken,
  type ValdevraTypedServiceToken,
  type ValdevraTypedStorageKey,
  type ValdevraUser,
} from './types';
import { createScopedTaskQueue } from './jobs';
import { createRateLimiter } from './resilience';
import { signWebhookPayload, verifyWebhookSignature } from './signing';
import {
  createIsolatedEventBus,
  createScopedMemoryCache,
  createScopedScheduler,
  createTranslator,
  escapeHtml,
  paginateContentEntries,
  slugify,
} from './utils';

export interface MockPluginLogRecord {
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
  details?: string;
  timestamp: string;
}

export interface MockPluginApiOptions {
  pluginId?: string;
  permissions?: readonly ValdevraPermission[];
  activeThemeId?: string;
  activePluginIds?: readonly string[];
  siteSettings?: Partial<ValdevraSiteSettings>;
  themeCustomizerValues?: Record<string, unknown>;
  currentUser?: ValdevraUser | null;
  currentRole?: ValdevraRole | null;
  roles?: ValdevraRole[];
  users?: ValdevraUser[];
  initialContentTypes?: ValdevraContentTypeSchema[];
  initialEntries?: ValdevraContentEntry[];
  initialMedia?: ValdevraMediaItem[];
  initialMenus?: ValdevraMenu[];
  initialSettings?: Record<string, Record<string, unknown>>;
  initialStorage?: { schemaVersion?: number; data?: Record<string, unknown> };
  initialServices?: Record<string, unknown>;
  allowedExternalApis?: readonly ValdevraExternalApiConfig[];
  declaredNpmDependencies?: Record<string, string>;
  npmLibraries?: Record<string, { version?: string; module: unknown }>;
  requireDeclaredNpmDependencies?: boolean;
  storageMaxBytes?: number;
  cacheMaxEntries?: number;
}

export interface MockPluginApiState {
  readonly slots: ValdevraSlotRegistration[];
  readonly adminMenus: ValdevraAdminMenuItem[];
  readonly adminRoutes: ValdevraRouteConfig[];
  readonly publicRoutes: ValdevraRouteConfig[];
  readonly commands: ValdevraCommandConfig[];
  readonly blocks: ValdevraBlockDefinition[];
  readonly fieldTypes: ValdevraFieldTypeDefinition[];
  readonly contentTypes: ValdevraContentTypeSchema[];
  readonly entries: ValdevraContentEntry[];
  readonly media: ValdevraMediaItem[];
  readonly menus: ValdevraMenu[];
  readonly settingsSchemas: ValdevraSettingsConfig[];
  readonly settingsValues: Record<string, Record<string, unknown>>;
  readonly customPermissions: Array<{ key: string; description: string; registeredBy: string }>;
  readonly services: Map<string, unknown>;
  readonly notifications: ValdevraToast[];
  readonly navigations: string[];
  readonly logs: MockPluginLogRecord[];
  readonly storage: { schemaVersion: number; data: Record<string, unknown> };
  disposedCount: number;
}

export interface MockPluginApiHarness {
  readonly api: ValdevraPluginAPI;
  readonly state: MockPluginApiState;
  readonly activeDisposableCount: () => number;
  readonly disposeAll: () => number;
  readonly triggerAction: (name: string, payload?: unknown) => Promise<void>;
  readonly runFilter: <T>(name: string, value: T, context?: Record<string, unknown>) => T;
  readonly runFilterAsync: <T>(
    name: string,
    value: T,
    context?: Record<string, unknown>
  ) => Promise<T>;
  readonly emitEvent: <T>(event: string, payload?: T) => Promise<void>;
}

const textEncoder = new TextEncoder();

function decodeTestEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n');
}

function isDangerousTestUri(raw: string): boolean {
  const norm = decodeTestEntities(raw).replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  return (
    norm.startsWith('javascript:') ||
    norm.startsWith('vbscript:') ||
    norm.startsWith('data:text/html') ||
    norm.startsWith('data:image/svg+xml')
  );
}

function mockSanitizeUrl(rawUrl: string): string {
  const trimmed = String(rawUrl ?? '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!trimmed) return '#';
  if (isDangerousTestUri(trimmed)) return '#';
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('\\')) return '#';
  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

function mockSanitizeHtml(rawHtml: string): string {
  let clean = String(rawHtml ?? '');
  const tagPattern =
    /<\s*(script|iframe|object|embed|applet|base|form|input|button|textarea|select|meta|link|style|svg|math|foreignobject|noscript|template)\b[^>]*>[\s\S]*?<\/\s*\1\s*>|<\s*(script|iframe|object|embed|applet|base|form|input|button|textarea|select|meta|link|style|svg|math|foreignobject|noscript|template)\b[^>]*\/?>/gi;
  for (let i = 0; i < 10; i++) {
    const prev = clean;
    clean = clean
      .replace(tagPattern, '')
      .replace(/(?:^|[\s/])on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(?:^|[\s/])srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    if (clean === prev) break;
  }
  return clean.replace(
    /((?:^|[\s/])(?:href|src|xlink:href|formaction|poster|action)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (full, prefix: string, dq?: string, sq?: string, uq?: string) => {
      const value = dq ?? sq ?? uq ?? '';
      return isDangerousTestUri(value) ? `${prefix}"#"` : full;
    }
  );
}

function mockLocalizedContent(entry: ValdevraContentEntry, locale: ValdevraLocale | string) {
  const loc = entry.i18n?.[locale];
  return {
    title: loc?.title?.trim() || entry.title,
    fields: { ...entry.fields, ...(loc?.fields ?? {}) },
    blocks: loc?.blocks && loc.blocks.length > 0 ? loc.blocks : entry.blocks,
  };
}

/**
 * Builds an isolated, frozen, permission-enforcing ValdevraPluginAPI mock harness
 * for fast unit tests and interactive sandboxing with zero CMS core imports.
 */
export function createMockPluginAPI(options: MockPluginApiOptions = {}): MockPluginApiHarness {
  const pluginId = options.pluginId ?? 'test-external-plugin';
  const permSet = new Set<ValdevraPermission>(options.permissions ?? []);
  const storageMaxBytes = options.storageMaxBytes ?? PLUGIN_STORAGE_MAX_BYTES;
  const activeThemeId = options.activeThemeId ?? 'valdevra-editorial-pro';
  const activePluginIds = options.activePluginIds
    ? [...options.activePluginIds]
    : [pluginId];

  const siteSettings: ValdevraSiteSettings = {
    siteTitle: 'ValdevraCMS Pro Sandbox',
    tagline: 'Editorial CMS Powered by @cmsvaldevra/sdk',
    defaultLocale: 'en',
    postsPerPage: 10,
    maintenanceMode: false,
    submenuLayout: 'accordion',
    ...options.siteSettings,
  };

  const defaultRole: ValdevraRole = {
    id: 'role-superadmin',
    name: 'SuperAdmin',
    description: 'Full sandbox administrator access.',
    permissions: ['*'],
    isSystem: true,
  };

  const defaultUser: ValdevraUser = {
    id: 'user-sandbox-admin',
    name: 'Sandbox Admin',
    email: 'admin@example.test',
    roleId: defaultRole.id,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const roles: ValdevraRole[] = options.roles ? structuredClone(options.roles) : [defaultRole];
  const users: ValdevraUser[] = options.users ? structuredClone(options.users) : [defaultUser];
  const currentUser = options.currentUser === undefined ? defaultUser : options.currentUser;
  const currentRole =
    options.currentRole === undefined
      ? roles.find((r) => r.id === currentUser?.roleId) ?? null
      : options.currentRole;

  const state: MockPluginApiState = {
    slots: [],
    adminMenus: [],
    adminRoutes: [],
    publicRoutes: [],
    commands: [],
    blocks: [],
    fieldTypes: [],
    contentTypes: structuredClone(options.initialContentTypes ?? []),
    entries: structuredClone(options.initialEntries ?? []),
    media: structuredClone(options.initialMedia ?? []),
    menus: structuredClone(options.initialMenus ?? []),
    settingsSchemas: [],
    settingsValues: structuredClone(options.initialSettings ?? {}),
    customPermissions: [],
    services: new Map<string, unknown>(Object.entries(options.initialServices ?? {})),
    notifications: [],
    navigations: [],
    logs: [],
    storage: {
      schemaVersion: options.initialStorage?.schemaVersion ?? 1,
      data: structuredClone(options.initialStorage?.data ?? {}),
    },
    disposedCount: 0,
  };

  const actionHooks = new Map<
    string,
    Array<{ id: number; priority: number; fn: (payload: unknown) => void | Promise<void> }>
  >();
  const filterHooks = new Map<
    string,
    Array<{
      id: number;
      priority: number;
      fn: (value: unknown, context?: Record<string, unknown>) => unknown;
    }>
  >();
  let seq = 0;

  const disposers: Array<{ id: number; fn: () => void }> = [];
  const track = (rawDispose: () => void): (() => void) => {
    const id = ++seq;
    let done = false;
    const entry = {
      id,
      fn: () => {
        if (done) return;
        done = true;
        rawDispose();
      },
    };
    disposers.push(entry);
    return () => {
      if (done) return;
      entry.fn();
      const idx = disposers.findIndex((d) => d.id === id);
      if (idx >= 0) disposers.splice(idx, 1);
    };
  };

  const cache = createScopedMemoryCache(options.cacheMaxEntries ?? PLUGIN_CACHE_MAX_ENTRIES);
  const schedulerHandle = createScopedScheduler({
    pluginId,
    onError: (label, err) => {
      state.logs.push({
        level: 'error',
        source: pluginId,
        message: `Unhandled error in scheduled timer "${label}"`,
        details: err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      });
    },
  });
  const jobQueueHandle = createScopedTaskQueue({
    pluginId,
    onError: (label, err) => {
      state.logs.push({
        level: 'error',
        source: pluginId,
        message: `Unhandled error in background job "${label}"`,
        details: err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      });
    },
  });
  const eventBus = createIsolatedEventBus({
    onError: (src, ev, err) => {
      state.logs.push({
        level: 'error',
        source: src,
        message: `Unhandled error in event listener "${ev}"`,
        details: err instanceof Error ? err.message : String(err),
        timestamp: new Date().toISOString(),
      });
    },
  });

  const requirePerm = (permission: ValdevraPermission, action: string): void => {
    if (!permSet.has(permission)) {
      throw new ValdevraPermissionError(pluginId, permission, action);
    }
  };

  const requireAnyPerm = (permissions: readonly ValdevraPermission[], action: string): void => {
    if (!permissions.some((p) => permSet.has(p))) {
      throw new ValdevraPermissionError(pluginId, permissions[0]!, action);
    }
  };

  const roleCan = (permission: string): boolean => {
    if (!currentRole) return false;
    return (
      currentRole.permissions.includes('*') || currentRole.permissions.includes(permission)
    );
  };

  const triggerAction = async (name: string, payload?: unknown): Promise<void> => {
    const list = [...(actionHooks.get(name) ?? [])].sort((a, b) => a.priority - b.priority);
    for (const item of list) {
      try {
        await item.fn(payload);
      } catch (err) {
        state.logs.push({
          level: 'error',
          source: pluginId,
          message: `Action hook "${name}" failed`,
          details: err instanceof Error ? err.message : String(err),
          timestamp: new Date().toISOString(),
        });
      }
    }
  };

  const runFilter = <T>(name: string, value: T, context?: Record<string, unknown>): T => {
    const list = [...(filterHooks.get(name) ?? [])].sort((a, b) => a.priority - b.priority);
    let acc: unknown = value;
    for (const item of list) {
      const next = item.fn(acc, context);
      if (next !== undefined && !(next instanceof Promise)) {
        acc = next;
      }
    }
    return acc as T;
  };

  const runFilterAsync = async <T>(
    name: string,
    value: T,
    context?: Record<string, unknown>
  ): Promise<T> => {
    const list = [...(filterHooks.get(name) ?? [])].sort((a, b) => a.priority - b.priority);
    let acc: unknown = value;
    for (const item of list) {
      const next = await item.fn(acc, context);
      if (next !== undefined) {
        acc = next;
      }
    }
    return acc as T;
  };

  const getStorageBytes = (bucket = state.storage): number =>
    textEncoder.encode(JSON.stringify(bucket)).length;

  const saveEntryInternal = async (
    input: Partial<ValdevraContentEntry> & { typeId: string; title: string; slug: string }
  ): Promise<ValdevraContentEntry> => {
    const now = new Date().toISOString();
    const existingIdx = input.id ? state.entries.findIndex((e) => e.id === input.id) : -1;
    if (existingIdx >= 0) {
      const prev = state.entries[existingIdx]!;
      const rev: ValdevraContentRevision = {
        id: `rev-${++seq}`,
        entryId: prev.id,
        version: (prev.revisions?.length ?? 0) + 1,
        title: prev.title,
        slug: prev.slug,
        status: prev.status,
        fields: structuredClone(prev.fields),
        blocks: structuredClone(prev.blocks),
        i18n: structuredClone(prev.i18n),
        authorId: currentUser?.id ?? 'system',
        note: 'Snapshot before update',
        createdAt: now,
      };
      const updated: ValdevraContentEntry = {
        ...prev,
        ...input,
        id: prev.id,
        slug: input.slug.trim().toLowerCase().replace(/\s+/g, '-'),
        fields: input.fields ?? prev.fields,
        blocks: input.blocks ?? prev.blocks,
        i18n: input.i18n ? structuredClone(input.i18n) : prev.i18n,
        revisions: [...(prev.revisions ?? []), rev],
        updatedAt: now,
      };
      state.entries[existingIdx] = updated;
      await triggerAction('content:afterSave', { entry: updated, isNew: false });
      return structuredClone(updated);
    }

    const created: ValdevraContentEntry = {
      id: input.id ?? `entry-${++seq}`,
      typeId: input.typeId,
      title: input.title,
      slug: input.slug.trim().toLowerCase().replace(/\s+/g, '-'),
      status: input.status ?? 'draft',
      authorId: input.authorId ?? currentUser?.id ?? 'system',
      fields: structuredClone(input.fields ?? {}),
      blocks: structuredClone(input.blocks ?? []),
      i18n: structuredClone(input.i18n ?? {}),
      revisions: [],
      createdAt: now,
      updatedAt: now,
      ...(input.status === 'published' ? { publishedAt: input.publishedAt ?? now } : {}),
    };
    state.entries.push(created);
    await triggerAction('content:afterSave', { entry: created, isNew: true });
    return structuredClone(created);
  };

  const queryEntriesInternal = (
    typeId: string,
    filter?: {
      status?: string;
      slug?: string;
      search?: string;
      authorId?: string;
      limit?: number;
      offset?: number;
    }
  ): ValdevraContentEntry[] => {
    let items = state.entries.filter((e) => e.typeId === typeId);
    if (filter?.status && filter.status !== 'all') {
      items = items.filter((e) => e.status === filter.status);
    }
    if (filter?.slug) {
      const targetSlug = filter.slug.trim().toLowerCase();
      items = items.filter((e) => e.slug.trim().toLowerCase() === targetSlug);
    }
    if (filter?.authorId) {
      items = items.filter((e) => e.authorId === filter.authorId);
    }
    if (filter?.search) {
      const q = filter.search.trim().toLowerCase();
      items = items.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.slug.toLowerCase().includes(q) ||
          JSON.stringify(e.fields).toLowerCase().includes(q)
      );
    }
    const offset = filter?.offset ?? 0;
    const limit = filter?.limit;
    const sliced = limit !== undefined ? items.slice(offset, offset + limit) : items.slice(offset);
    return structuredClone(sliced);
  };

  const api: ValdevraPluginAPI = {
    pluginId,
    apiVersion: API_VERSION,
    hooks: Object.freeze({
      addAction: (name, fn, priority = 10) => {
        requirePerm('hooks:read', `hooks.addAction(${name})`);
        const id = ++seq;
        const list = actionHooks.get(name) ?? [];
        list.push({ id, priority, fn });
        actionHooks.set(name, list);
        return track(() => {
          const cur = actionHooks.get(name);
          if (cur) {
            actionHooks.set(
              name,
              cur.filter((item) => item.id !== id)
            );
          }
        });
      },
      doAction: async (name, payload) => {
        requirePerm('hooks:write', `hooks.doAction(${name})`);
        await triggerAction(name, payload);
      },
      addFilter: <T = unknown>(
        name: string,
        fn: (value: T, context?: Record<string, unknown>) => T | Promise<T>,
        priority = 10
      ) => {
        requirePerm('hooks:read', `hooks.addFilter(${name})`);
        const id = ++seq;
        const list = filterHooks.get(name) ?? [];
        list.push({
          id,
          priority,
          fn: fn as (value: unknown, context?: Record<string, unknown>) => unknown,
        });
        filterHooks.set(name, list);
        return track(() => {
          const cur = filterHooks.get(name);
          if (cur) {
            filterHooks.set(
              name,
              cur.filter((item) => item.id !== id)
            );
          }
        });
      },
      applyFilters: (name, value, context) => {
        requirePerm('hooks:read', `hooks.applyFilters(${name})`);
        return runFilter(name, value, context);
      },
      applyFiltersAsync: async (name, value, context) => {
        requirePerm('hooks:read', `hooks.applyFiltersAsync(${name})`);
        return runFilterAsync(name, value, context);
      },
    }),
    events: Object.freeze({
      on: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => {
        requirePerm('hooks:read', `events.on(${event})`);
        return track(eventBus.on<T>(pluginId, event, handler));
      },
      once: <T = unknown>(event: string, handler: (payload: T) => void | Promise<void>) => {
        requirePerm('hooks:read', `events.once(${event})`);
        return track(eventBus.once<T>(pluginId, event, handler));
      },
      emit: async <T = unknown>(event: string, payload?: T) => {
        requirePerm('hooks:write', `events.emit(${event})`);
        await eventBus.emit(event, payload as T);
      },
      onToken: <T>(
        token: ValdevraTypedHookToken<T>,
        handler: (payload: T) => void | Promise<void>
      ) => {
        requirePerm('hooks:read', `events.onToken(${token.name})`);
        return track(eventBus.on<T>(pluginId, token.name, handler));
      },
      onceToken: <T>(
        token: ValdevraTypedHookToken<T>,
        handler: (payload: T) => void | Promise<void>
      ) => {
        requirePerm('hooks:read', `events.onceToken(${token.name})`);
        return track(eventBus.once<T>(pluginId, token.name, handler));
      },
      emitToken: async <T>(token: ValdevraTypedHookToken<T>, payload: T) => {
        requirePerm('hooks:write', `events.emitToken(${token.name})`);
        await eventBus.emit(token.name, payload);
      },
    }),
    ui: Object.freeze({
      registerSlot: (slotName, Component, slotOpts) => {
        requirePerm('ui:slots', `ui.registerSlot(${slotName})`);
        const id = `slot-${++seq}`;
        state.slots.push({
          id,
          slotName,
          pluginId,
          Component,
          priority: slotOpts?.priority ?? 50,
          permission: slotOpts?.permission,
        });
        return track(() => {
          const idx = state.slots.findIndex((s) => s.id === id);
          if (idx >= 0) state.slots.splice(idx, 1);
        });
      },
      registerAdminMenuItem: (config) => {
        requirePerm('ui:menus', `ui.registerAdminMenuItem(${config.id})`);
        state.adminMenus.push({ ...config, registeredBy: pluginId });
        return track(() => {
          const idx = state.adminMenus.findIndex((m) => m.id === config.id);
          if (idx >= 0) state.adminMenus.splice(idx, 1);
        });
      },
      notify: (toast) => {
        requirePerm('ui:notify', 'ui.notify');
        state.notifications.push({ ...toast });
      },
    }),
    commands: Object.freeze({
      registerCommand: (config) => {
        requirePerm('commands:register', `commands.registerCommand(${config.id})`);
        state.commands.push({ ...config, registeredBy: pluginId });
        return track(() => {
          const idx = state.commands.findIndex((c) => c.id === config.id);
          if (idx >= 0) state.commands.splice(idx, 1);
        });
      },
    }),
    routes: Object.freeze({
      registerAdminRoute: (config) => {
        requirePerm('routes:admin', `routes.registerAdminRoute(${config.path})`);
        state.adminRoutes.push({ ...config, registeredBy: pluginId });
        return track(() => {
          const idx = state.adminRoutes.findIndex((r) => r.id === config.id);
          if (idx >= 0) state.adminRoutes.splice(idx, 1);
        });
      },
      registerPublicRoute: (config) => {
        requirePerm('routes:public', `routes.registerPublicRoute(${config.path})`);
        state.publicRoutes.push({ ...config, registeredBy: pluginId });
        return track(() => {
          const idx = state.publicRoutes.findIndex((r) => r.id === config.id);
          if (idx >= 0) state.publicRoutes.splice(idx, 1);
        });
      },
      navigate: (href) => {
        const safe = mockSanitizeUrl(href);
        if (!safe || safe === '#') return;
        state.navigations.push(safe);
      },
    }),
    content: Object.freeze({
      registerContentType: (schema) => {
        requirePerm('content:schema', `content.registerContentType(${schema.id})`);
        state.contentTypes.push({ ...schema, registeredBy: pluginId });
        return track(() => {
          const idx = state.contentTypes.findIndex((c) => c.id === schema.id);
          if (idx >= 0) state.contentTypes.splice(idx, 1);
        });
      },
      listContentTypes: () => {
        requirePerm('content:read', 'content.listContentTypes');
        return structuredClone(state.contentTypes);
      },
      query: async (typeId, filter) => {
        requirePerm('content:read', `content.query(${typeId})`);
        return queryEntriesInternal(typeId, filter);
      },
      queryPaginated: async (typeId, queryOpts) => {
        requirePerm('content:read', `content.queryPaginated(${typeId})`);
        const all = queryEntriesInternal(typeId, {
          status: queryOpts?.status,
          slug: queryOpts?.slug,
          search: queryOpts?.search,
          authorId: queryOpts?.authorId,
        });
        return paginateContentEntries(all, queryOpts);
      },
      count: async (typeId, filter) => {
        requirePerm('content:read', `content.count(${typeId})`);
        return queryEntriesInternal(typeId, filter).length;
      },
      getById: async (entryId) => {
        requirePerm('content:read', `content.getById(${entryId})`);
        const found = state.entries.find((e) => e.id === entryId);
        return found ? structuredClone(found) : null;
      },
      getBySlug: async (typeId, slug) => {
        requirePerm('content:read', `content.getBySlug(${typeId}, ${slug})`);
        const target = slug.trim().toLowerCase();
        const found = state.entries.find(
          (e) => e.typeId === typeId && e.slug.trim().toLowerCase() === target
        );
        return found ? structuredClone(found) : null;
      },
      save: async (entry) => {
        requirePerm('content:write', `content.save(${entry.typeId})`);
        return saveEntryInternal(entry);
      },
      batchSave: async (entries) => {
        requirePerm('content:write', 'content.batchSave');
        const results: ValdevraContentEntry[] = [];
        for (const item of entries) {
          results.push(await saveEntryInternal(item));
        }
        return results;
      },
      duplicate: async (entryId, overrides) => {
        requirePerm('content:read', `content.duplicate(${entryId})`);
        requirePerm('content:write', `content.duplicate(${entryId})`);
        const source = state.entries.find((e) => e.id === entryId);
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
        return saveEntryInternal({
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
        requirePerm('content:write', `content.publish(${entryId})`);
        const existing = state.entries.find((e) => e.id === entryId);
        if (!existing) {
          throw new ValdevraError(
            `Content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        const saved = await saveEntryInternal({
          ...existing,
          status: 'published',
          publishedAt: existing.publishedAt ?? new Date().toISOString(),
        });
        await triggerAction('content:afterPublish', { entry: saved });
        return saved;
      },
      unpublish: async (entryId) => {
        requirePerm('content:write', `content.unpublish(${entryId})`);
        const existing = state.entries.find((e) => e.id === entryId);
        if (!existing) {
          throw new ValdevraError(
            `Content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        return saveEntryInternal({
          ...existing,
          status: 'draft',
        });
      },
      listRevisions: async (entryId) => {
        requirePerm('content:read', `content.listRevisions(${entryId})`);
        const existing = state.entries.find((e) => e.id === entryId);
        return structuredClone(existing?.revisions ?? []);
      },
      restoreRevision: async (entryId, revisionId) => {
        requirePerm('content:write', `content.restoreRevision(${entryId})`);
        const existing = state.entries.find((e) => e.id === entryId);
        const target = existing?.revisions.find((r) => r.id === revisionId);
        if (!existing || !target) {
          throw new ValdevraError(
            `Revision "${revisionId}" on content entry "${entryId}" not found.`,
            VALDEVRA_ERROR_CODES.NOT_FOUND,
            pluginId
          );
        }
        return saveEntryInternal({
          ...existing,
          title: target.title,
          slug: target.slug,
          status: target.status,
          fields: structuredClone(target.fields),
          blocks: structuredClone(target.blocks),
          i18n: structuredClone(target.i18n ?? {}),
        });
      },
      delete: async (entryId) => {
        requirePerm('content:write', `content.delete(${entryId})`);
        const idx = state.entries.findIndex((e) => e.id === entryId);
        if (idx >= 0) {
          state.entries.splice(idx, 1);
          await triggerAction('content:afterDelete', { entryId });
        }
      },
    }),
    editor: Object.freeze({
      registerBlock: (blockDef) => {
        requirePerm('editor:blocks', `editor.registerBlock(${blockDef.type})`);
        state.blocks.push({ ...blockDef, registeredBy: pluginId });
        return track(() => {
          const idx = state.blocks.findIndex((b) => b.type === blockDef.type);
          if (idx >= 0) state.blocks.splice(idx, 1);
        });
      },
      registerFieldType: (fieldDef) => {
        requirePerm('editor:fields', `editor.registerFieldType(${fieldDef.type})`);
        state.fieldTypes.push({ ...fieldDef, registeredBy: pluginId });
        return track(() => {
          const idx = state.fieldTypes.findIndex((f) => f.type === fieldDef.type);
          if (idx >= 0) state.fieldTypes.splice(idx, 1);
        });
      },
    }),
    settings: Object.freeze({
      registerSettingsSchema: (config) => {
        requirePerm('settings:write', `settings.registerSettingsSchema(${config.id})`);
        state.settingsSchemas.push({
          ...(config as ValdevraSettingsConfig),
          registeredBy: pluginId,
        });
        state.settingsValues[config.id] = {
          ...(config.defaults as Record<string, unknown>),
          ...(state.settingsValues[config.id] ?? {}),
        };
        return track(() => {
          const idx = state.settingsSchemas.findIndex((s) => s.id === config.id);
          if (idx >= 0) state.settingsSchemas.splice(idx, 1);
        });
      },
      get: async <T = Record<string, unknown>>(schemaId = pluginId) => {
        requirePerm('settings:read', `settings.get(${schemaId})`);
        return structuredClone(state.settingsValues[schemaId] ?? {}) as T;
      },
      update: async (patch, schemaId = pluginId) => {
        requirePerm('settings:write', `settings.update(${schemaId})`);
        const next = {
          ...(state.settingsValues[schemaId] ?? {}),
          ...patch,
        };
        state.settingsValues[schemaId] = next;
        await triggerAction('settings:updated', { schemaId, settings: structuredClone(next) });
      },
      watch: <T = Record<string, unknown>>(
        callback: (nextSettings: T) => void | Promise<void>,
        schemaId = pluginId
      ) => {
        requirePerm('settings:read', `settings.watch(${schemaId})`);
        requirePerm('hooks:read', `settings.watch(${schemaId})`);
        const id = ++seq;
        const list = actionHooks.get('settings:updated') ?? [];
        list.push({
          id,
          priority: 10,
          fn: async (payload) => {
            const data = payload as { schemaId?: string; settings?: T } | undefined;
            if (data?.schemaId === schemaId && data.settings !== undefined) {
              await callback(structuredClone(data.settings));
            }
          },
        });
        actionHooks.set('settings:updated', list);
        return track(() => {
          const cur = actionHooks.get('settings:updated');
          if (cur) {
            actionHooks.set(
              'settings:updated',
              cur.filter((item) => item.id !== id)
            );
          }
        });
      },
      getSiteSettings: () => {
        requirePerm('settings:read', 'settings.getSiteSettings');
        return structuredClone(siteSettings);
      },
      getThemeConfig: () => {
        requirePerm('settings:read', 'settings.getThemeConfig');
        return {
          themeId: activeThemeId,
          name: activeThemeId,
          values: structuredClone(options.themeCustomizerValues ?? {}),
        };
      },
      getAllowedExternalApis: () => {
        requirePerm('settings:read', 'settings.getAllowedExternalApis');
        const enabled = (options.allowedExternalApis ?? []).filter((item) => item.enabled);
        return Object.freeze(structuredClone(enabled));
      },
    }),
    services: Object.freeze({
      register: <T = unknown>(serviceKey: string, impl: T) => {
        requirePerm('services:register', `services.register(${serviceKey})`);
        state.services.set(serviceKey, impl);
        return track(() => {
          state.services.delete(serviceKey);
        });
      },
      registerToken: <T>(token: ValdevraTypedServiceToken<T>, impl: T) => {
        requirePerm('services:register', `services.registerToken(${token.key})`);
        state.services.set(token.key, impl);
        return track(() => {
          state.services.delete(token.key);
        });
      },
      get: <T = unknown>(serviceKey: string) => {
        requirePerm('services:consume', `services.get(${serviceKey})`);
        return state.services.get(serviceKey) as T | undefined;
      },
      getToken: <T>(token: ValdevraTypedServiceToken<T>) => {
        requirePerm('services:consume', `services.getToken(${token.key})`);
        return state.services.get(token.key) as T | undefined;
      },
      requireToken: <T>(token: ValdevraTypedServiceToken<T>): T => {
        requirePerm('services:consume', `services.requireToken(${token.key})`);
        const svc = state.services.get(token.key) as T | undefined;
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
        requireAnyPerm(['services:consume', 'services:register'], `services.has(${serviceKey})`);
        return state.services.has(serviceKey);
      },
      listKeys: () => {
        requireAnyPerm(['services:consume', 'services:register'], 'services.listKeys');
        return Array.from(state.services.keys());
      },
    }),
    storage: Object.freeze({
      schemaVersion: 1,
      maxBytes: storageMaxBytes,
      getSchemaVersion: () => {
        requirePerm('storage:read', 'storage.getSchemaVersion');
        return state.storage.schemaVersion;
      },
      getUsageBytes: () => {
        requirePerm('storage:read', 'storage.getUsageBytes');
        return getStorageBytes();
      },
      has: async (key: string) => {
        requirePerm('storage:read', `storage.has(${key})`);
        return key in state.storage.data;
      },
      get: async <T = unknown>(key: string) => {
        requirePerm('storage:read', `storage.get(${key})`);
        if (!(key in state.storage.data)) return null;
        return structuredClone(state.storage.data[key]) as T;
      },
      getTyped: async <T>(token: ValdevraTypedStorageKey<T>): Promise<T> => {
        requirePerm('storage:read', `storage.getTyped(${token.key})`);
        if (!(token.key in state.storage.data)) {
          return structuredClone(token.defaultValue);
        }
        const parsed = safeParseSettingsSchema(token.schema, state.storage.data[token.key]);
        if (!parsed.success) {
          state.logs.push({
            level: 'warn',
            source: pluginId,
            message: `Typed storage key "${token.key}" failed schema check; returning defaultValue.`,
            details: parsed.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; '),
            timestamp: new Date().toISOString(),
          });
          return structuredClone(token.defaultValue);
        }
        return structuredClone(parsed.data);
      },
      getAll: async () => {
        requirePerm('storage:read', 'storage.getAll');
        return structuredClone(state.storage.data);
      },
      set: async <T = unknown>(key: string, value: T, schemaVersion = state.storage.schemaVersion) => {
        requirePerm('storage:write', `storage.set(${key})`);
        const nextBucket = {
          schemaVersion,
          data: { ...state.storage.data, [key]: structuredClone(value) },
        };
        const byteSize = getStorageBytes(nextBucket);
        if (byteSize > storageMaxBytes) {
          throw new ValdevraError(
            `Plugin "${pluginId}" storage bucket (${byteSize} bytes) exceeded the ${storageMaxBytes} byte isolated quota.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pluginId
          );
        }
        state.storage.schemaVersion = nextBucket.schemaVersion;
        state.storage.data = nextBucket.data;
      },
      setTyped: async <T>(
        token: ValdevraTypedStorageKey<T>,
        value: T,
        schemaVersion = state.storage.schemaVersion
      ): Promise<T> => {
        requirePerm('storage:write', `storage.setTyped(${token.key})`);
        const parsed = safeParseSettingsSchema(token.schema, value);
        if (!parsed.success) {
          throw new ValdevraValidationError(
            `Invalid value for typed storage key "${token.key}".`,
            parsed.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`),
            pluginId
          );
        }
        const nextBucket = {
          schemaVersion,
          data: { ...state.storage.data, [token.key]: structuredClone(parsed.data) },
        };
        const byteSize = getStorageBytes(nextBucket);
        if (byteSize > storageMaxBytes) {
          throw new ValdevraError(
            `Plugin "${pluginId}" storage bucket (${byteSize} bytes) exceeded the ${storageMaxBytes} byte isolated quota.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pluginId
          );
        }
        state.storage.schemaVersion = nextBucket.schemaVersion;
        state.storage.data = nextBucket.data;
        return structuredClone(parsed.data);
      },
      update: async <T = unknown>(
        key: string,
        updater: (current: T | null) => T | Promise<T>,
        defaultValue?: T
      ): Promise<T> => {
        requirePerm('storage:read', `storage.update(${key})`);
        requirePerm('storage:write', `storage.update(${key})`);
        const current =
          key in state.storage.data
            ? (structuredClone(state.storage.data[key]) as T)
            : defaultValue !== undefined
              ? structuredClone(defaultValue)
              : null;
        const next = await updater(current);
        const nextBucket = {
          schemaVersion: state.storage.schemaVersion,
          data: { ...state.storage.data, [key]: structuredClone(next) },
        };
        const byteSize = getStorageBytes(nextBucket);
        if (byteSize > storageMaxBytes) {
          throw new ValdevraError(
            `Plugin "${pluginId}" storage bucket (${byteSize} bytes) exceeded the ${storageMaxBytes} byte isolated quota.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pluginId
          );
        }
        state.storage.data = nextBucket.data;
        return structuredClone(next);
      },
      remove: async (key: string) => {
        requirePerm('storage:write', `storage.remove(${key})`);
        delete state.storage.data[key];
      },
      keys: async () => {
        requirePerm('storage:read', 'storage.keys');
        return Object.keys(state.storage.data);
      },
      clear: async () => {
        requirePerm('storage:write', 'storage.clear');
        state.storage.data = {};
      },
      migrate: async <T extends Record<string, unknown> = Record<string, unknown>>(
        targetVersion: number,
        migrator: (data: Record<string, unknown>, fromVersion: number) => T | Promise<T>
      ) => {
        requirePerm('storage:read', 'storage.migrate');
        requirePerm('storage:write', 'storage.migrate');
        if (state.storage.schemaVersion >= targetVersion) {
          return structuredClone(state.storage.data) as T;
        }
        const migrated = await migrator(
          structuredClone(state.storage.data),
          state.storage.schemaVersion
        );
        const nextBucket = {
          schemaVersion: targetVersion,
          data: structuredClone(migrated),
        };
        const byteSize = getStorageBytes(nextBucket);
        if (byteSize > storageMaxBytes) {
          throw new ValdevraError(
            `Plugin "${pluginId}" migrated storage bucket exceeded the ${storageMaxBytes} byte quota.`,
            VALDEVRA_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
            pluginId
          );
        }
        state.storage.schemaVersion = nextBucket.schemaVersion;
        state.storage.data = nextBucket.data;
        return migrated;
      },
    }),
    cache,
    scheduler: schedulerHandle.api,
    jobs: jobQueueHandle.api,
    disposables: Object.freeze({
      add: (cleanup: () => void) => track(cleanup),
    }),
    auth: Object.freeze({
      registerPermission: (key, description) => {
        requirePerm('auth:manage', `auth.registerPermission(${key})`);
        state.customPermissions.push({ key, description, registeredBy: pluginId });
        return track(() => {
          const idx = state.customPermissions.findIndex((p) => p.key === key);
          if (idx >= 0) state.customPermissions.splice(idx, 1);
        });
      },
      can: roleCan,
      requirePermission: (permission) => {
        if (!roleCan(permission)) {
          throw new ValdevraError(
            `Active user lacks required role permission "${permission}".`,
            VALDEVRA_ERROR_CODES.FORBIDDEN,
            pluginId
          );
        }
      },
      getCurrentUser: () => (currentUser ? structuredClone(currentUser) : null),
      getCurrentRole: () => (currentRole ? structuredClone(currentRole) : null),
      getRoles: () => {
        requireAnyPerm(['auth:read', 'auth:manage'], 'auth.getRoles');
        return structuredClone(roles);
      },
      listUsers: () => {
        requireAnyPerm(['auth:read', 'auth:manage'], 'auth.listUsers');
        return structuredClone(users);
      },
    }),
    i18n: Object.freeze({
      getDefaultLocale: () => siteSettings.defaultLocale,
      getSupportedLocales: () => SUPPORTED_LOCALES,
      getLocalizedContent: (entry, locale) =>
        mockLocalizedContent(entry, locale ?? siteSettings.defaultLocale),
      createTranslator: (catalog, defaultLocale) =>
        createTranslator(catalog, defaultLocale ?? siteSettings.defaultLocale),
    }),
    runtime: Object.freeze({
      getActiveThemeId: () => activeThemeId,
      isPluginActive: (targetId) => activePluginIds.includes(targetId),
      listActivePluginIds: () => [...activePluginIds],
      isApiCompatible: (targetApiVersion) => isSemVerCompatible(targetApiVersion, API_VERSION),
      hasPermission: (permission: ValdevraPermission) => permSet.has(permission),
      getPermissions: () => Object.freeze(Array.from(permSet)),
      getDiagnostics: () =>
        Object.freeze({
          pluginId,
          apiVersion: API_VERSION,
          activeThemeId,
          activePluginCount: activePluginIds.length,
          grantedPermissions: Object.freeze(Array.from(permSet)),
          storageUsedBytes: permSet.has('storage:read') ? getStorageBytes() : null,
          storageMaxBytes,
          cacheStats: cache.stats(),
          activeTimerCount: schedulerHandle.api.activeCount(),
          jobStats: jobQueueHandle.api.stats(),
        }),
    }),
    media: Object.freeze({
      list: async () => {
        requirePerm('media:read', 'media.list');
        return structuredClone(state.media);
      },
      add: async (item) => {
        requirePerm('media:write', `media.add(${item.filename})`);
        const created: ValdevraMediaItem = {
          ...item,
          id: `media-${++seq}`,
          createdAt: new Date().toISOString(),
        };
        state.media.push(created);
        return structuredClone(created);
      },
      remove: async (mediaId) => {
        requirePerm('media:write', `media.remove(${mediaId})`);
        const idx = state.media.findIndex((m) => m.id === mediaId);
        if (idx >= 0) state.media.splice(idx, 1);
      },
    }),
    menus: Object.freeze({
      list: async () => {
        requirePerm('menus:read', 'menus.list');
        return structuredClone(state.menus);
      },
      save: async (menu) => {
        requirePerm('menus:write', `menus.save(${menu.id})`);
        const idx = state.menus.findIndex((m) => m.id === menu.id);
        if (idx >= 0) state.menus[idx] = structuredClone(menu);
        else state.menus.push(structuredClone(menu));
      },
    }),
    security: Object.freeze({
      sanitizeHtml: mockSanitizeHtml,
      sanitizeUrl: mockSanitizeUrl,
      isSafeCssValue,
      isExternalApiAllowed: (url: string) =>
        isUrlAllowedByExternalApis(url, options.allowedExternalApis ?? []),
      escapeHtml,
      slugify,
      createRateLimiter: (opts) => createRateLimiter({ ...opts, source: pluginId }),
      signWebhookPayload,
      verifyWebhookSignature,
    }),
    libs: (() => {
      const mockDeclared = options.declaredNpmDependencies ?? {};
      const mockStore = new Map<string, { meta: ValdevraNpmLibraryMeta; mod: unknown }>();
      const zodMeta = BUILTIN_NPM_LIBRARIES_META.find((m) => m.name === 'zod');
      if (zodMeta) {
        mockStore.set('zod', { meta: zodMeta, mod: ZodNamespace });
      }
      if (options.npmLibraries) {
        for (const [pkgName, entry] of Object.entries(options.npmLibraries)) {
          const base = BUILTIN_NPM_LIBRARIES_META.find((m) => m.name === pkgName);
          mockStore.set(pkgName, {
            meta: base
              ? { ...base, version: entry.version ?? base.version }
              : {
                  name: pkgName,
                  version: entry.version ?? '1.0.0',
                  category: 'custom',
                  summary: `Mock npm package (${pkgName}).`,
                  license: 'MIT',
                  source: 'host-registered',
                  networkFree: true,
                  exportsPreview: [],
                  exampleSnippet: `const lib = api.libs.require('${pkgName}');`,
                },
            mod: entry.module,
          });
        }
      }
      const resolveMockLib = (rawName: string) => {
        const name = rawName.trim();
        const block = isBlockedNpmPackage(name);
        if (block.blocked) {
          throw new ValdevraError(
            `Blocked npm library "${name}": ${block.reason ?? 'restricted'}`,
            VALDEVRA_ERROR_CODES.NPM_LIBRARY_BLOCKED,
            pluginId
          );
        }
        const hit = mockStore.get(name);
        if (!hit) {
          throw new ValdevraError(
            `npm library "${name}" is not provided in mock harness. Pass it via createMockPluginAPI({ npmLibraries: { "${name}": { module } } }).`,
            VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNAVAILABLE,
            pluginId
          );
        }
        const range = mockDeclared[name];
        if (options.requireDeclaredNpmDependencies && !range) {
          throw new ValdevraError(
            `Plugin "${pluginId}" must declare "${name}" in manifest.npmDependencies.`,
            VALDEVRA_ERROR_CODES.NPM_LIBRARY_UNDECLARED,
            pluginId
          );
        }
        if (range && !isNpmRangeSatisfied(hit.meta.version, range)) {
          throw new ValdevraError(
            `Plugin "${pluginId}" requires "${name}" ${range}, got v${hit.meta.version}.`,
            VALDEVRA_ERROR_CODES.NPM_LIBRARY_VERSION_MISMATCH,
            pluginId
          );
        }
        return hit.mod;
      };
      const allMeta = () => Array.from(mockStore.values()).map((v) => v.meta);
      return Object.freeze({
        has: (name: string) => {
          try {
            resolveMockLib(name);
            return true;
          } catch {
            return false;
          }
        },
        isDeclared: (name: string) =>
          Object.prototype.hasOwnProperty.call(mockDeclared, name.trim()),
        get: <T = unknown>(name: string): T | undefined => {
          try {
            return resolveMockLib(name) as T;
          } catch {
            return undefined;
          }
        },
        require: <T = unknown>(name: string): T => resolveMockLib(name) as T,
        load: async <T = unknown>(name: string): Promise<T> => resolveMockLib(name) as T,
        list: () => Object.freeze(allMeta()),
        getMeta: (name: string) => mockStore.get(name.trim())?.meta ?? null,
        checkCompatibility: (reqs: Record<string, string>) =>
          checkNpmDependenciesCompatibility(reqs, allMeta()),
      });
    })(),
    logger: Object.freeze({
      info: (message: string, details?: string) => {
        state.logs.push({ level: 'info', source: pluginId, message, details, timestamp: new Date().toISOString() });
      },
      warn: (message: string, details?: string) => {
        state.logs.push({ level: 'warn', source: pluginId, message, details, timestamp: new Date().toISOString() });
      },
      error: (message: string, details?: string) => {
        state.logs.push({ level: 'error', source: pluginId, message, details, timestamp: new Date().toISOString() });
      },
    }),
  };
  Object.freeze(api);

  const disposeAll = (): number => {
    const snapshot = [...disposers].reverse();
    disposers.length = 0;
    let count = 0;
    for (const d of snapshot) {
      try {
        d.fn();
      } catch {
        // Isolated disposal: errors never prevent remaining cleanups
      }
      count += 1;
    }
    const clearedTimers = schedulerHandle.clearAll();
    const cancelledJobs = jobQueueHandle.cancelAll();
    cache.clear();
    state.disposedCount += count + clearedTimers + cancelledJobs;
    return count + clearedTimers + cancelledJobs;
  };

  return {
    api,
    state,
    activeDisposableCount: () => disposers.length,
    disposeAll,
    triggerAction,
    runFilter,
    runFilterAsync,
    emitEvent: async (event, payload) => eventBus.emit(event, payload),
  };
}

export interface PluginTestSession extends MockPluginApiHarness {
  readonly validation: ExternalContractValidationResult;
  readonly runUpdate: (previousVersion: string) => Promise<void>;
  readonly deactivate: () => Promise<number>;
  readonly uninstall: () => Promise<void>;
}

/**
 * High-level lifecycle test runner for external ValdevraCMS Pro plugins.
 * Validates the plugin contract, executes optional `onInstall` + `onActivate`,
 * and returns helpers to assert state, run `onUpdate`, `deactivate`, and `uninstall`.
 */
export async function testValdevraPlugin(
  plugin: ValdevraPlugin,
  options: Omit<MockPluginApiOptions, 'pluginId' | 'permissions'> & {
    permissionsOverride?: readonly ValdevraPermission[];
    runInstall?: boolean;
    allowCoreModule?: boolean;
  } = {}
): Promise<PluginTestSession> {
  const validation = validateExternalPlugin(plugin, {
    allowCoreModule: options.allowCoreModule,
  });

  const harness = createMockPluginAPI({
    ...options,
    pluginId: plugin.manifest.id,
    permissions: options.permissionsOverride ?? plugin.manifest.permissions,
    declaredNpmDependencies:
      options.declaredNpmDependencies ?? plugin.manifest.npmDependencies,
  });

  if (options.runInstall && plugin.onInstall) {
    await plugin.onInstall(harness.api);
  }
  await plugin.onActivate(harness.api);

  return {
    ...harness,
    validation,
    runUpdate: async (previousVersion: string) => {
      if (plugin.onUpdate) {
        await plugin.onUpdate(harness.api, previousVersion);
      }
    },
    deactivate: async () => {
      if (plugin.onDeactivate) {
        await plugin.onDeactivate(harness.api);
      }
      return harness.disposeAll();
    },
    uninstall: async () => {
      if (plugin.onUninstall) {
        await plugin.onUninstall(harness.api);
      }
      harness.disposeAll();
    },
  };
}
