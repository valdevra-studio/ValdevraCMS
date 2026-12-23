import type { ComponentType } from 'react';
import {
  PluginManifestSchema,
  SafeThemeTokensSchema,
  ThemeManifestSchema,
} from './schemas';
import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  isSemVerCompatible,
  type ValdevraAdminMenuItem,
  type ValdevraBlockDefinition,
  type ValdevraCommandConfig,
  type ValdevraContentTypeSchema,
  type ValdevraFieldTypeDefinition,
  type ValdevraLocaleDictionary,
  type ValdevraPlugin,
  type ValdevraPluginAPI,
  type ValdevraPluginManifest,
  type ValdevraRouteConfig,
  type ValdevraSettingsConfig,
  type ValdevraSlotComponentProps,
  type ValdevraSlotName,
  type ValdevraTheme,
  type ValdevraThemeManifest,
  type ValdevraThemeTemplates,
  type ValdevraThemeTokens,
  type ValdevraTranslatorFn,
  type ValdevraTypedHookToken,
  type ValdevraTypedServiceToken,
  type ValdevraTypedStorageKey,
} from './types';
import {
  safeParseSettingsSchema,
  type InferValdevraSettings,
  type ValdevraSettingsSchema,
} from './schemaCompat';
import { createTranslator } from './utils';

export interface ValdevraPluginSettingsDefinition<
  T extends ValdevraSettingsSchema<Record<string, unknown>> = ValdevraSettingsSchema<Record<string, unknown>>,
> {
  id?: string;
  title: string;
  description?: string;
  schema: T;
  defaults: InferValdevraSettings<T>;
}

export interface ValdevraPluginSlotBinding {
  slotName: ValdevraSlotName;
  Component: ComponentType<ValdevraSlotComponentProps>;
  priority?: number;
  permission?: string;
}

export interface ValdevraPluginHookBindings {
  actions?: Array<{
    hook: string;
    priority?: number;
    handler: (payload: unknown) => void | Promise<void>;
  }>;
  filters?: Array<{
    hook: string;
    priority?: number;
    handler: (value: unknown, context?: Record<string, unknown>) => unknown;
  }>;
}

export interface ValdevraStandardPluginContext<TSettings extends Record<string, unknown>> {
  api: ValdevraPluginAPI;
  getSettings: () => TSettings;
  updateSettings: (patch: Partial<TSettings>) => Promise<void>;
  t: ValdevraTranslatorFn;
}

export interface ValdevraStandardPluginDefinition<
  TSettings extends Record<string, unknown> = Record<string, unknown>,
> {
  manifest: Omit<ValdevraPluginManifest, 'apiVersion'> & { apiVersion?: string };
  locales?: ValdevraLocaleDictionary;
  settings?: ValdevraPluginSettingsDefinition<ValdevraSettingsSchema<TSettings>>;
  services?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => Record<string, unknown>;
  contentTypes?: Array<Omit<ValdevraContentTypeSchema, 'registeredBy'>>;
  fieldTypes?: Array<Omit<ValdevraFieldTypeDefinition, 'registeredBy'>>;
  blocks?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => Array<Omit<ValdevraBlockDefinition, 'registeredBy'>>;
  slots?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => ValdevraPluginSlotBinding[];
  adminRoutes?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => Array<Omit<ValdevraRouteConfig, 'registeredBy'>>;
  publicRoutes?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => Array<Omit<ValdevraRouteConfig, 'registeredBy'>>;
  adminMenus?: Array<Omit<ValdevraAdminMenuItem, 'registeredBy'>>;
  commands?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => Array<Omit<ValdevraCommandConfig, 'registeredBy'>>;
  hooks?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => ValdevraPluginHookBindings;
  onInstall?: (api: ValdevraPluginAPI) => void | Promise<void>;
  onActivate?: (
    api: ValdevraPluginAPI,
    ctx: ValdevraStandardPluginContext<TSettings>
  ) => void | Promise<void>;
  onUpdate?: (api: ValdevraPluginAPI, previousVersion: string) => void | Promise<void>;
  onDeactivate?: (api: ValdevraPluginAPI) => void | Promise<void>;
  onUninstall?: (api: ValdevraPluginAPI) => void | Promise<void>;
}

export interface ValdevraStandardPlugin<
  TSettings extends Record<string, unknown> = Record<string, unknown>,
> extends ValdevraPlugin {
  readonly settingsConfig?: Omit<ValdevraSettingsConfig<ValdevraSettingsSchema<TSettings>>, 'registeredBy'>;
}

/**
 * Standard Manifest Builders (Plugin & Theme)
 */
export function definePluginManifest(
  manifest: Omit<ValdevraPluginManifest, 'apiVersion'> & { apiVersion?: string }
): ValdevraPluginManifest {
  return Object.freeze({
    ...manifest,
    apiVersion: manifest.apiVersion ?? API_VERSION,
    permissions: [...manifest.permissions],
    ...(manifest.dependencies ? { dependencies: { ...manifest.dependencies } } : {}),
  });
}

export function defineThemeManifest(
  manifest: Omit<ValdevraThemeManifest, 'apiVersion' | 'supports'> & {
    apiVersion?: string;
    supports: {
      darkMode: boolean;
      menus?: string[];
      widgetAreas?: string[];
    };
  }
): ValdevraThemeManifest {
  const widgetAreas =
    manifest.supports.widgetAreas && manifest.supports.widgetAreas.length > 0
      ? Array.from(new Set([...MANDATORY_THEME_SLOTS, ...manifest.supports.widgetAreas]))
      : [...MANDATORY_THEME_SLOTS];

  return Object.freeze({
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    apiVersion: manifest.apiVersion ?? API_VERSION,
    author: manifest.author,
    description: manifest.description,
    supports: Object.freeze({
      darkMode: manifest.supports.darkMode,
      menus: manifest.supports.menus ?? ['primary', 'footer'],
      widgetAreas,
    }),
  });
}

export function definePluginSettings<T extends ValdevraSettingsSchema<Record<string, unknown>>>(config: {
  id: string;
  title: string;
  description?: string;
  schema: T;
  defaults: InferValdevraSettings<T>;
}): Omit<ValdevraSettingsConfig<T>, 'registeredBy'> {
  return Object.freeze({ ...config });
}

export function defineThemeCustomizer<T extends ValdevraSettingsSchema>(config: {
  schema: T;
  defaults: InferValdevraSettings<T>;
}): { schema: T; defaults: InferValdevraSettings<T> } {
  return Object.freeze({ ...config });
}

export interface ExternalContractValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function defineTypedService<T>(key: string): ValdevraTypedServiceToken<T> {
  const clean = key.trim();
  if (!clean) {
    throw new Error('defineTypedService requires a non-empty namespaced service key (e.g. "acme:seo").');
  }
  return Object.freeze({ key: clean });
}

export function defineTypedHook<TPayload>(name: string): ValdevraTypedHookToken<TPayload> {
  const clean = name.trim();
  if (!clean) {
    throw new Error('defineTypedHook requires a non-empty hook/event name (e.g. "acme:synced").');
  }
  return Object.freeze({ name: clean });
}

export function defineTypedStorageKey<T>(
  key: string,
  schema: ValdevraSettingsSchema<T>,
  defaultValue: T,
  description?: string
): ValdevraTypedStorageKey<T> {
  const clean = key.trim();
  if (!clean) {
    throw new Error('defineTypedStorageKey requires a non-empty storage key (e.g. "sync_cursor").');
  }
  return Object.freeze({
    key: clean,
    schema,
    defaultValue: structuredClone(defaultValue),
    ...(description ? { description } : {}),
  });
}

export function definePluginBlock(
  block: Omit<ValdevraBlockDefinition, 'registeredBy'>
): Omit<ValdevraBlockDefinition, 'registeredBy'> {
  return Object.freeze({ ...block });
}

export function validateExternalPlugin(
  plugin: Partial<ValdevraPlugin>,
  options?: { allowCoreModule?: boolean }
): ExternalContractValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = PluginManifestSchema.safeParse(plugin.manifest);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`manifest.${issue.path.join('.') || 'root'}: ${issue.message}`);
    }
  } else {
    if (!isSemVerCompatible(parsed.data.apiVersion, API_VERSION)) {
      errors.push(
        `manifest.apiVersion "${parsed.data.apiVersion}" is incompatible with host SDK "${API_VERSION}".`
      );
    }
    if (parsed.data.isCoreModule && !options?.allowCoreModule) {
      errors.push('External plugins cannot set manifest.isCoreModule to true.');
    }
    if (parsed.data.permissions.length === 0) {
      warnings.push('No permissions declared; all guarded ValdevraPluginAPI calls will throw ValdevraPermissionError.');
    }
  }

  if (typeof plugin.onActivate !== 'function') {
    errors.push('Missing required lifecycle function onActivate(api).');
  }
  if (plugin.onInstall !== undefined && typeof plugin.onInstall !== 'function') {
    errors.push('Optional lifecycle hook onInstall must be a function when defined.');
  }
  if (plugin.onUpdate !== undefined && typeof plugin.onUpdate !== 'function') {
    errors.push('Optional lifecycle hook onUpdate must be a function when defined.');
  }
  if (plugin.onDeactivate !== undefined && typeof plugin.onDeactivate !== 'function') {
    errors.push('Optional lifecycle hook onDeactivate must be a function when defined.');
  }
  if (plugin.onUninstall !== undefined && typeof plugin.onUninstall !== 'function') {
    errors.push('Optional lifecycle hook onUninstall must be a function when defined.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateExternalTheme(theme: Partial<ValdevraTheme>): ExternalContractValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const manifestParsed = ThemeManifestSchema.safeParse(theme.manifest);
  if (!manifestParsed.success) {
    for (const issue of manifestParsed.error.issues) {
      errors.push(`manifest.${issue.path.join('.') || 'root'}: ${issue.message}`);
    }
  } else {
    if (!isSemVerCompatible(manifestParsed.data.apiVersion, API_VERSION)) {
      errors.push(
        `manifest.apiVersion "${manifestParsed.data.apiVersion}" is incompatible with host SDK "${API_VERSION}".`
      );
    }
    const declared = new Set(manifestParsed.data.supports.widgetAreas);
    const missingSlots = MANDATORY_THEME_SLOTS.filter((slot) => !declared.has(slot));
    if (missingSlots.length > 0) {
      warnings.push(`Missing recommended mandatory widgetAreas: ${missingSlots.join(', ')}.`);
    }
  }

  const tokensParsed = SafeThemeTokensSchema.safeParse(theme.tokens);
  if (!tokensParsed.success) {
    for (const issue of tokensParsed.error.issues) {
      errors.push(`tokens.${issue.path.join('.') || 'root'}: ${issue.message}`);
    }
  }

  const requiredTemplates = ['Shell', 'Home', 'Single', 'Page', 'Archive', 'NotFound'] as const;
  for (const tplKey of requiredTemplates) {
    if (typeof theme.templates?.[tplKey] !== 'function') {
      errors.push(`templates.${tplKey} component is required.`);
    }
  }
  if (typeof theme.templates?.Search !== 'function') {
    warnings.push('Optional templates.Search component is recommended for full catalog search parity.');
  }

  if (!theme.customizerSchema || typeof theme.customizerSchema.safeParse !== 'function') {
    errors.push('Missing valid Zod customizerSchema.');
  } else if (!safeParseSettingsSchema(theme.customizerSchema, theme.customizerDefaults).success) {
    errors.push('customizerDefaults does not validate against customizerSchema.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Standard Plugin Definition Factory.
 * Automatically binds API_VERSION, registers and live-syncs Zod settings schemas,
 * registers declarative services, blocks, slots, routes, menus, commands, and hooks,
 * and invokes optional custom onActivate logic.
 */
export function defineValdevraPlugin<
  TSettings extends Record<string, unknown> = Record<string, unknown>,
>(definition: ValdevraStandardPluginDefinition<TSettings>): ValdevraStandardPlugin<TSettings> {
  const manifest = definePluginManifest(definition.manifest);

  const settingsConfig: Omit<ValdevraSettingsConfig<ValdevraSettingsSchema<TSettings>>, 'registeredBy'> | undefined =
    definition.settings
      ? {
          id: definition.settings.id ?? manifest.id,
          title: definition.settings.title,
          description: definition.settings.description,
          schema: definition.settings.schema,
          defaults: definition.settings.defaults,
        }
      : undefined;

  return {
    manifest,
    settingsConfig,
    onInstall: definition.onInstall,
    onUpdate: definition.onUpdate,
    onDeactivate: definition.onDeactivate,
    onUninstall: definition.onUninstall,
    async onActivate(api) {
      let currentSettings: TSettings = (settingsConfig
        ? { ...settingsConfig.defaults }
        : {}) as TSettings;

      if (settingsConfig) {
        api.settings.registerSettingsSchema(settingsConfig);
        const loaded = await api.settings.get<Partial<TSettings>>(settingsConfig.id);
        if (loaded && typeof loaded === 'object') {
          const parsed = safeParseSettingsSchema(settingsConfig.schema, {
            ...settingsConfig.defaults,
            ...loaded,
          });
          currentSettings = parsed.success
            ? parsed.data
            : ({ ...settingsConfig.defaults, ...loaded } as TSettings);
        }

        api.hooks.addAction('settings:updated', (payload) => {
          const data = payload as { schemaId?: string; settings?: Partial<TSettings> } | undefined;
          if (data?.schemaId === settingsConfig.id && data.settings) {
            const parsed = safeParseSettingsSchema(settingsConfig.schema, {
              ...settingsConfig.defaults,
              ...data.settings,
            });
            currentSettings = parsed.success
              ? parsed.data
              : ({ ...settingsConfig.defaults, ...data.settings } as TSettings);
          }
        });
      }

      const translator = createTranslator(
        definition.locales ?? {},
        api.i18n.getDefaultLocale()
      );

      const ctx: ValdevraStandardPluginContext<TSettings> = {
        api,
        getSettings: () => currentSettings,
        updateSettings: async (patch) => {
          if (!settingsConfig) return;
          await api.settings.update(patch, settingsConfig.id);
        },
        t: translator,
      };

      if (definition.services) {
        const svcMap = definition.services(api, ctx);
        for (const [serviceKey, impl] of Object.entries(svcMap)) {
          api.services.register(serviceKey, impl);
        }
      }

      if (definition.contentTypes) {
        for (const ct of definition.contentTypes) {
          api.content.registerContentType(ct);
        }
      }

      if (definition.fieldTypes) {
        for (const ft of definition.fieldTypes) {
          api.editor.registerFieldType(ft);
        }
      }

      if (definition.blocks) {
        for (const blk of definition.blocks(api, ctx)) {
          api.editor.registerBlock(blk);
        }
      }

      if (definition.slots) {
        for (const slot of definition.slots(api, ctx)) {
          api.ui.registerSlot(slot.slotName, slot.Component, {
            priority: slot.priority,
            permission: slot.permission,
          });
        }
      }

      if (definition.adminRoutes) {
        for (const route of definition.adminRoutes(api, ctx)) {
          api.routes.registerAdminRoute(route);
        }
      }

      if (definition.publicRoutes) {
        for (const route of definition.publicRoutes(api, ctx)) {
          api.routes.registerPublicRoute(route);
        }
      }

      if (definition.adminMenus) {
        for (const menu of definition.adminMenus) {
          api.ui.registerAdminMenuItem(menu);
        }
      }

      if (definition.commands) {
        for (const cmd of definition.commands(api, ctx)) {
          api.commands.registerCommand(cmd);
        }
      }

      if (definition.hooks) {
        const hookBindings = definition.hooks(api, ctx);
        for (const act of hookBindings.actions ?? []) {
          api.hooks.addAction(act.hook, act.handler, act.priority);
        }
        for (const flt of hookBindings.filters ?? []) {
          api.hooks.addFilter(flt.hook, flt.handler, flt.priority);
        }
      }

      if (definition.onActivate) {
        await definition.onActivate(api, ctx);
      }
    },
  };
}

export interface ValdevraStandardThemeDefinition<T extends ValdevraSettingsSchema = ValdevraSettingsSchema> {
  manifest: Omit<ValdevraThemeManifest, 'apiVersion' | 'supports'> & {
    apiVersion?: string;
    supports: {
      darkMode: boolean;
      menus?: string[];
      widgetAreas?: string[];
    };
  };
  tokens: ValdevraThemeTokens;
  customizer: {
    schema: T;
    defaults: InferValdevraSettings<T>;
  };
  templates: ValdevraThemeTemplates;
}

/**
 * Standard Theme Definition Factory.
 * Guarantees API_VERSION alignment, full mandatory 6-slot frontend widget areas,
 * schema-validated customizer configuration, and all standard page templates.
 */
export function defineValdevraTheme<T extends ValdevraSettingsSchema = ValdevraSettingsSchema>(
  definition: ValdevraStandardThemeDefinition<T>
): ValdevraTheme<T> {
  const manifest = defineThemeManifest(definition.manifest);

  return Object.freeze({
    manifest,
    tokens: definition.tokens,
    customizerSchema: definition.customizer.schema,
    customizerDefaults: definition.customizer.defaults,
    templates: definition.templates,
  });
}
