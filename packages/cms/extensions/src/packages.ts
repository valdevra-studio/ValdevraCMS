import { z } from '@valdevra/core/zod-compat';
import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  isSemVerCompatible,
  type ValdevraExternalPluginPackage,
  type ValdevraExternalPluginSlotFeature,
  type ValdevraExternalThemePackage,
  type ValdevraPermission,
} from '@valdevra-cms/shared';
import {
  ExternalPluginPackageSchema,
  ExternalThemePackageSchema,
} from '@valdevra-cms/validation';
import {
  defineValdevraPlugin,
  defineValdevraTheme,
  type ValdevraPluginSlotBinding,
  type ValdevraStandardPlugin,
} from './standard.js';
import type {
  ValdevraBlockDefinition,
  ValdevraRouteConfig,
  ValdevraTheme,
  ValdevraThemeShellProps,
  ValdevraThemeTemplateProps,
} from './types.js';

export type ParsedExternalPackageResult =
  | {
      valid: true;
      kind: 'plugin';
      packageData: ValdevraExternalPluginPackage;
      warnings: string[];
    }
  | {
      valid: true;
      kind: 'theme';
      packageData: ValdevraExternalThemePackage;
      warnings: string[];
    }
  | {
      valid: false;
      errors: string[];
    };

function isSafeHref(raw: string | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function parseExternalExtensionPackage(input: unknown): ParsedExternalPackageResult {
  let rawObj: unknown = input;
  if (typeof input === 'string') {
    try {
      rawObj = JSON.parse(input);
    } catch (err) {
      return {
        valid: false,
        errors: [
          `Invalid JSON package syntax: ${err instanceof Error ? err.message : String(err)}`,
        ],
      };
    }
  }

  if (!rawObj || typeof rawObj !== 'object') {
    return {
      valid: false,
      errors: [
        'External package must be a JSON object with packageFormat set to "valdevra-external-plugin" or "valdevra-external-theme".',
      ],
    };
  }

  const fmt = (rawObj as Record<string, unknown>).packageFormat;
  if (fmt === 'valdevra-external-plugin') {
    const parsed = ExternalPluginPackageSchema.safeParse(rawObj);
    if (!parsed.success) {
      return {
        valid: false,
        errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
      };
    }
    const pkg = parsed.data as ValdevraExternalPluginPackage;
    if (!isSemVerCompatible(pkg.manifest.apiVersion, API_VERSION)) {
      return {
        valid: false,
        errors: [
          `manifest.apiVersion "${pkg.manifest.apiVersion}" is incompatible with host SDK v${API_VERSION} (requires same major version and minor <= ${API_VERSION.split('.')[1]}).`,
        ],
      };
    }

    const perms = new Set<ValdevraPermission>(pkg.manifest.permissions);
    const warnings: string[] = [];
    const errors: string[] = [];

    if (pkg.manifest.isCoreModule) {
      errors.push('External plugins cannot set manifest.isCoreModule = true.');
    }

    if (pkg.settings) {
      if (!perms.has('settings:read') || !perms.has('settings:write') || !perms.has('hooks:read')) {
        errors.push(
          'Settings schema requires "settings:read", "settings:write", and "hooks:read" in manifest.permissions.'
        );
      }
      for (const field of pkg.settings.fields) {
        if (field.type === 'select' && (!field.options || field.options.length === 0)) {
          errors.push(`Setting field "${field.key}" with type "select" must provide at least one option.`);
        }
      }
    }

    const declaredSlots: ValdevraExternalPluginSlotFeature[] = [
      ...(pkg.features?.slot ? [pkg.features.slot] : []),
      ...(pkg.features?.slots ?? []),
    ];
    if (declaredSlots.length > 0 && !perms.has('ui:slots')) {
      errors.push('Feature "features.slot" / "features.slots" requires "ui:slots" in manifest.permissions.');
    }
    for (const s of declaredSlots) {
      if (!isSafeHref(s.ctaHref)) {
        errors.push(`Slot "${s.slotName}" contains an unsafe ctaHref "${s.ctaHref}". Use relative paths or https:// URLs.`);
      }
    }

    if (pkg.features?.adminPage && (!perms.has('routes:admin') || !perms.has('ui:menus'))) {
      errors.push('Feature "features.adminPage" requires both "routes:admin" and "ui:menus" in manifest.permissions.');
    }
    if (pkg.features?.publicPage) {
      if (!perms.has('routes:public')) {
        errors.push('Feature "features.publicPage" requires "routes:public" in manifest.permissions.');
      }
      if (!isSafeHref(pkg.features.publicPage.ctaHref)) {
        errors.push(`Feature "features.publicPage" contains an unsafe ctaHref "${pkg.features.publicPage.ctaHref}".`);
      }
    }
    if (pkg.features?.block) {
      if (!perms.has('editor:blocks')) {
        errors.push('Feature "features.block" requires "editor:blocks" in manifest.permissions.');
      }
      if (!isSafeHref(pkg.features.block.defaultCtaHref)) {
        errors.push(`Feature "features.block" contains an unsafe defaultCtaHref "${pkg.features.block.defaultCtaHref}".`);
      }
    }
    if (pkg.features?.contentType && !perms.has('content:schema')) {
      errors.push('Feature "features.contentType" requires "content:schema" in manifest.permissions.');
    }
    if (pkg.features?.command && (!perms.has('commands:register') || !perms.has('ui:notify'))) {
      errors.push('Feature "features.command" requires both "commands:register" and "ui:notify" in manifest.permissions.');
    }
    if (pkg.features?.serviceKey && !perms.has('services:register')) {
      errors.push('Feature "features.serviceKey" requires "services:register" in manifest.permissions.');
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    if (perms.size === 0) {
      warnings.push('No permissions declared in manifest.permissions.');
    }

    return {
      valid: true,
      kind: 'plugin',
      packageData: pkg,
      warnings,
    };
  }

  if (fmt === 'valdevra-external-theme') {
    const parsed = ExternalThemePackageSchema.safeParse(rawObj);
    if (!parsed.success) {
      return {
        valid: false,
        errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
      };
    }
    const pkg = parsed.data as ValdevraExternalThemePackage;
    if (!isSemVerCompatible(pkg.manifest.apiVersion, API_VERSION)) {
      return {
        valid: false,
        errors: [
          `manifest.apiVersion "${pkg.manifest.apiVersion}" is incompatible with host SDK v${API_VERSION} (requires same major version and minor <= ${API_VERSION.split('.')[1]}).`,
        ],
      };
    }

    const declaredSlots = new Set(pkg.manifest.supports.widgetAreas);
    const missingSlots = MANDATORY_THEME_SLOTS.filter((s) => !declaredSlots.has(s));
    const warnings =
      missingSlots.length > 0
        ? [`Missing recommended mandatory widgetAreas (${missingSlots.join(', ')}); auto-populated by SDK.`]
        : [];

    return {
      valid: true,
      kind: 'theme',
      packageData: pkg,
      warnings,
    };
  }

  return {
    valid: false,
    errors: [
      `Unsupported or missing packageFormat "${String(fmt ?? '')}". Expected "valdevra-external-plugin" or "valdevra-external-theme".`,
    ],
  };
}

/**
 * Headless plugin builder from portable `.valdevra.json` package specification.
 * Registers settings, services, content types, blocks, slots, routes, menus, and commands
 * without requiring a React UI runtime.
 */
export function buildValdevraPluginFromPackage(
  pkg: ValdevraExternalPluginPackage
): ValdevraStandardPlugin<Record<string, unknown>> {
  const settingsShape: Record<string, z.ZodTypeAny> = {};
  const defaults: Record<string, unknown> = {};

  if (pkg.settings) {
    for (const field of pkg.settings.fields) {
      defaults[field.key] = field.defaultValue;
      if (field.type === 'boolean') {
        settingsShape[field.key] = z.boolean();
      } else if (field.type === 'number') {
        settingsShape[field.key] = z.number();
      } else if (field.type === 'select' && field.options && field.options.length > 0) {
        const vals = field.options.map((o) => o.value) as [string, ...string[]];
        settingsShape[field.key] = z.enum(vals);
      } else {
        settingsShape[field.key] = z.string();
      }
    }
  }

  const slotList: ValdevraExternalPluginSlotFeature[] = [
    ...(pkg.features?.slot ? [pkg.features.slot] : []),
    ...(pkg.features?.slots ?? []),
  ];

  return defineValdevraPlugin<Record<string, unknown>>({
    manifest: pkg.manifest,
    locales: pkg.locales,
    settings: pkg.settings
      ? {
          id: pkg.manifest.id,
          title: pkg.settings.title,
          description: pkg.settings.description,
          schema: z.object(settingsShape),
          defaults,
        }
      : undefined,
    services: pkg.features?.serviceKey
      ? (_api, ctx) => ({
          [pkg.features!.serviceKey!]: Object.freeze({
            pluginId: pkg.manifest.id,
            version: pkg.manifest.version,
            getSettings: () => ctx.getSettings(),
          }),
        })
      : undefined,
    contentTypes: pkg.features?.contentType
      ? [
          {
            id: pkg.features.contentType.id,
            name: pkg.features.contentType.name,
            singularName: pkg.features.contentType.singularName,
            slugPrefix: pkg.features.contentType.slugPrefix,
            description: pkg.features.contentType.description,
            supportsBlocks: pkg.features.contentType.supportsBlocks ?? true,
            supportsI18n: pkg.features.contentType.supportsI18n ?? true,
            fields: pkg.features.contentType.fields,
          },
        ]
      : undefined,
    blocks: pkg.features?.block
      ? (_api, ctx): Array<Omit<ValdevraBlockDefinition, 'registeredBy'>> => [
          {
            type: pkg.features!.block!.type,
            label: pkg.features!.block!.label,
            category: 'plugin',
            description: pkg.features!.block!.description,
            defaultData: {
              heading: pkg.features!.block!.defaultHeading,
              body: pkg.features!.block!.defaultBody,
              ctaLabel: pkg.features!.block!.defaultCtaLabel ?? '',
              ctaHref: pkg.features!.block!.defaultCtaHref ?? '',
            },
            EditorComponent: (props) => ({
              kind: 'valdevra-block-editor',
              pluginId: pkg.manifest.id,
              blockType: props.block.type,
              settings: ctx.getSettings(),
            }),
            RenderComponent: (props) => ({
              kind: 'valdevra-block-render',
              pluginId: pkg.manifest.id,
              blockType: props.block.type,
              data: props.block.data,
            }),
          },
        ]
      : undefined,
    slots:
      slotList.length > 0
        ? (_api, ctx): ValdevraPluginSlotBinding[] =>
            slotList.map((slot) => ({
              slotName: slot.slotName,
              priority: slot.priority ?? 25,
              Component: (props) => ({
                kind: 'valdevra-slot-widget',
                pluginId: props.pluginId,
                slotName: slot.slotName,
                heading: slot.heading,
                body: slot.body,
                settings: ctx.getSettings(),
              }),
            }))
        : undefined,
    adminRoutes: pkg.features?.adminPage
      ? (): Array<Omit<ValdevraRouteConfig, 'registeredBy'>> => [
          {
            id: `${pkg.manifest.id}-admin`,
            path: pkg.features!.adminPage!.route,
            title: pkg.features!.adminPage!.heading,
            Component: (props) => ({
              kind: 'valdevra-admin-page',
              pluginId: pkg.manifest.id,
              pathname: props.pathname,
              heading: pkg.features!.adminPage!.heading,
            }),
          },
        ]
      : undefined,
    publicRoutes: pkg.features?.publicPage
      ? (): Array<Omit<ValdevraRouteConfig, 'registeredBy'>> => [
          {
            id: `${pkg.manifest.id}-public`,
            path: pkg.features!.publicPage!.route,
            title: pkg.features!.publicPage!.title,
            Component: (props) => ({
              kind: 'valdevra-public-page',
              pluginId: pkg.manifest.id,
              pathname: props.pathname,
              heading: pkg.features!.publicPage!.heading,
            }),
          },
        ]
      : undefined,
    adminMenus: pkg.features?.adminPage
      ? [
          {
            id: `${pkg.manifest.id}-menu`,
            label: pkg.features.adminPage.menuLabel,
            path: pkg.features.adminPage.route,
            group: 'Extensions',
            order: 90,
          },
        ]
      : undefined,
    commands: pkg.features?.command
      ? (api) => [
          {
            id: pkg.features!.command!.id,
            label: pkg.features!.command!.label,
            group: 'Extensions',
            action: () => {
              api.ui.notify({
                title: pkg.manifest.name,
                description: pkg.features!.command!.message,
                variant: 'default',
              });
            },
          },
        ]
      : undefined,
  });
}

/**
 * Headless theme builder from portable `.valdevra.json` package specification.
 */
export function buildValdevraThemeFromPackage(pkg: ValdevraExternalThemePackage): ValdevraTheme {
  const customizerSchema = z.object({
    accentColor: z.string(),
    containerWidth: z.enum(['1040px', '1200px', '1280px']),
    showSidebar: z.boolean(),
    heroEyebrow: z.string().optional(),
    footerNote: z.string().optional(),
  });

  const makeTemplate =
    (templateName: string) =>
    (props: ValdevraThemeTemplateProps | ValdevraThemeShellProps) => ({
      kind: 'valdevra-theme-template',
      templateName,
      themeId: pkg.manifest.id,
      pathname: props.pathname,
      locale: props.locale,
    });

  return defineValdevraTheme({
    manifest: pkg.manifest,
    tokens: pkg.tokens,
    customizer: {
      schema: customizerSchema,
      defaults: pkg.customizerDefaults,
    },
    templates: {
      Shell: makeTemplate('Shell'),
      Home: makeTemplate('Home'),
      Single: makeTemplate('Single'),
      Page: makeTemplate('Page'),
      Archive: makeTemplate('Archive'),
      Search: makeTemplate('Search'),
      NotFound: makeTemplate('NotFound'),
    },
  });
}

export function createStarterExternalPluginPackage(options: {
  id: string;
  name: string;
  author?: string;
  version?: string;
  description?: string;
  rich?: boolean;
}): ValdevraExternalPluginPackage {
  const cleanId =
    options.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'valdevra-external-package';
  const name = options.name.trim() || 'External Portable Plugin';

  const basePermissions: ValdevraPermission[] = [
    'settings:read',
    'settings:write',
    'hooks:read',
    'ui:slots',
    'routes:admin',
    'ui:menus',
    'commands:register',
    'ui:notify',
    'services:register',
  ];

  if (options.rich) {
    return {
      packageFormat: 'valdevra-external-plugin',
      packageVersion: '1.1',
      category: 'External',
      tags: ['external', 'portable', 'pro-sdk', 'v1.1'],
      manifest: {
        id: cleanId,
        name,
        version: options.version?.trim() || '1.0.0',
        apiVersion: API_VERSION,
        author: options.author?.trim() || 'External Developer',
        description:
          options.description?.trim() ||
          'Full-featured ValdevraCMS Pro external plugin package with multi-slot UI, public page, editor block, and custom content type.',
        permissions: [...basePermissions, 'routes:public', 'editor:blocks', 'content:schema'],
      },
      locales: {
        en: {
          'slot.frontend.afterContent.heading': `${name} Spotlight`,
          'slot.frontend.afterContent.body': 'Rendered cleanly inside the active theme slot via @cmsvaldevra/sdk.',
        },
        fr: {
          'slot.frontend.afterContent.heading': `Mise en avant ${name}`,
          'slot.frontend.afterContent.body': 'Rendu proprement via le SDK officiel @cmsvaldevra/sdk.',
        },
      },
      settings: {
        title: `${name} Configuration`,
        description: 'Live settings auto-rendered inside the plugin settings drawer.',
        fields: [
          { key: 'enabled', label: 'Enable Slot Widgets', type: 'boolean', defaultValue: true },
          { key: 'headline', label: 'Primary Banner Headline', type: 'string', defaultValue: `${name} Active` },
          {
            key: 'tone',
            label: 'Banner Visual Tone',
            type: 'select',
            defaultValue: 'info',
            options: [
              { label: 'Neutral Slate', value: 'neutral' },
              { label: 'Info Sky', value: 'info' },
              { label: 'Success Emerald', value: 'success' },
              { label: 'Warning Amber', value: 'warning' },
            ],
          },
        ],
      },
      features: {
        slots: [
          {
            slotName: 'frontend.afterContent',
            heading: `${name} Spotlight`,
            body: 'Rendered cleanly via @cmsvaldevra/sdk ValdevraSlot boundary with zero core edits.',
            badge: 'External SDK',
            tone: 'info',
            ctaLabel: 'Explore Page',
            ctaHref: `/${cleanId}`,
            priority: 22,
          },
          {
            slotName: 'admin.dashboard.widgets',
            heading: `${name} Status`,
            body: 'External v1.1 package active with scoped settings, custom block, and public route.',
            badge: 'Live',
            tone: 'success',
            priority: 30,
          },
        ],
        adminPage: {
          route: `/admin/ext-${cleanId}`,
          menuLabel: name,
          heading: `${name} Workspace`,
          body: 'This admin view was registered dynamically from a user-supplied .valdevra.json package.',
          highlights: [
            '2 isolated UI slots (frontend + dashboard)',
            `Custom public route at /${cleanId}`,
            'Custom block + Content Engine schema registered',
          ],
        },
        publicPage: {
          route: `/${cleanId}`,
          title: name,
          eyebrow: 'External SDK Extension',
          heading: name,
          body: 'This public page is served inside the active ValdevraCMS Pro theme Shell directly from an imported user plugin package.',
          ctaLabel: 'Back to Home',
          ctaHref: '/',
        },
        block: {
          type: `${cleanId}-callout`,
          label: `${name} Callout`,
          category: 'External Plugins',
          defaultHeading: `${name} Highlight`,
          defaultBody: 'Reusable editor block contributed by an external user plugin package.',
          defaultCtaLabel: 'Learn more',
          defaultCtaHref: `/${cleanId}`,
        },
        contentType: {
          id: `${cleanId}-item`,
          name: `${name} Items`,
          singularName: `${name} Item`,
          slugPrefix: `/${cleanId}`,
          description: `Custom content type registered by external plugin ${cleanId}.`,
          supportsBlocks: true,
          supportsI18n: true,
          fields: [
            { key: 'summary', label: 'Summary', type: 'textarea', localizable: true },
            { key: 'featured', label: 'Featured', type: 'boolean', defaultValue: false },
          ],
        },
        command: {
          id: `cmd-${cleanId}`,
          label: `${name}: Verify Status`,
          message: `${name} is active and compliant with @cmsvaldevra/sdk v${API_VERSION}.`,
        },
        serviceKey: `${cleanId}:service`,
      },
    };
  }

  return {
    packageFormat: 'valdevra-external-plugin',
    packageVersion: '1.0',
    category: 'External',
    tags: ['external', 'portable', 'sdk'],
    manifest: {
      id: cleanId,
      name,
      version: options.version?.trim() || '1.0.0',
      apiVersion: API_VERSION,
      author: options.author?.trim() || 'External Developer',
      description:
        options.description?.trim() ||
        'Self-contained external plugin package ready for one-click ValdevraCMS Pro installation.',
      permissions: basePermissions,
    },
    settings: {
      title: `${name} Configuration`,
      description: 'Live settings auto-rendered inside Plugin Settings.',
      fields: [
        { key: 'enabled', label: 'Enable Frontend Notice', type: 'boolean', defaultValue: true },
        { key: 'headline', label: 'Banner Headline', type: 'string', defaultValue: `${name} Active` },
      ],
    },
    features: {
      slot: {
        slotName: 'frontend.afterContent',
        heading: `${name} Output`,
        body: 'Rendered cleanly via @cmsvaldevra/sdk ValdevraSlot boundary with zero core edits.',
        priority: 25,
      },
      adminPage: {
        route: `/admin/ext-${cleanId}`,
        menuLabel: name,
        heading: `${name} Workspace`,
        body: 'This admin view was registered dynamically from an imported external .valdevra.json package.',
      },
      command: {
        id: `cmd-${cleanId}`,
        label: `${name}: Verify Status`,
        message: `${name} is active and compliant with @cmsvaldevra/sdk v${API_VERSION}.`,
      },
      serviceKey: `${cleanId}:service`,
    },
  };
}

export function createStarterExternalThemePackage(options: {
  id: string;
  name: string;
  author?: string;
  version?: string;
  description?: string;
  darkMode?: boolean;
  variant?: 'editorial' | 'minimal' | 'magazine' | 'docs' | 'portfolio';
}): ValdevraExternalThemePackage {
  const cleanId =
    options.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'valdevra-external-theme-pkg';
  const name = options.name.trim() || 'External Portable Theme';
  const darkMode = Boolean(options.darkMode);
  const variant = options.variant ?? 'editorial';

  return {
    packageFormat: 'valdevra-external-theme',
    packageVersion: '1.1',
    category: 'Custom',
    tags: ['external', 'portable', '6-slots', variant],
    manifest: {
      id: cleanId,
      name,
      version: options.version?.trim() || '1.0.0',
      apiVersion: API_VERSION,
      author: options.author?.trim() || 'External Theme Studio',
      description:
        options.description?.trim() ||
        'Self-contained external theme package with mandatory 6 frontend slots, layout preset, locales, and customizer tokens.',
      supports: {
        darkMode,
        menus: ['primary', 'footer'],
        widgetAreas: [...MANDATORY_THEME_SLOTS],
      },
    },
    layout: {
      variant,
      headerStyle: variant === 'minimal' ? 'centered' : 'classic',
      cardColumns: variant === 'magazine' || variant === 'portfolio' ? 2 : 1,
      showSearch: true,
      showReadingTime: true,
    },
    locales: {
      en: {
        publishedEntries: 'Published Entries',
        readMore: 'Read more',
        returnHome: 'Return Home',
        searchLabel: 'Search',
        notFoundTitle: 'Page Not Found',
      },
      fr: {
        publishedEntries: 'Articles publiés',
        readMore: 'Lire la suite',
        returnHome: "Retour à l'accueil",
        searchLabel: 'Rechercher',
        notFoundTitle: 'Page introuvable',
      },
    },
    tokens: {
      colors: {
        background: darkMode ? '#0F172A' : '#FFFFFF',
        surface: darkMode ? '#1E293B' : '#F8FAFC',
        surfaceMuted: darkMode ? '#0B1220' : '#F1F5F9',
        text: darkMode ? '#F8FAFC' : '#0F172A',
        textMuted: darkMode ? '#94A3B8' : '#64748B',
        border: darkMode ? '#334155' : '#E2E8F0',
        accent: darkMode ? '#38BDF8' : '#1E3A8A',
        accentText: darkMode ? '#0F172A' : '#FFFFFF',
      },
      typography: {
        displayFont: 'var(--font-newsreader), Georgia, serif',
        bodyFont: 'var(--font-plus-jakarta), sans-serif',
        monoFont: 'var(--font-jetbrains-mono), monospace',
      },
      spacing: { containerMax: '1200px', sectionGap: '2.5rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizerDefaults: {
      accentColor: darkMode ? '#38BDF8' : '#1E3A8A',
      containerWidth: '1200px',
      showSidebar: variant !== 'minimal',
      heroEyebrow: name,
      footerNote: `${name} · External @cmsvaldevra/sdk Theme`,
    },
  };
}
