import { z } from '@valdevra/core/zod-compat';
import {
  isValidNpmPackageName,
  isValidNpmRangeString,
  type ValdevraPermission,
} from '@valdevra-cms/shared';

export const SemVerSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/, 'Must be valid SemVer (e.g., 1.0.0)');

export const ValdevraPermissionEnum: readonly ValdevraPermission[] = [
  'hooks:read',
  'hooks:write',
  'ui:slots',
  'ui:menus',
  'ui:notify',
  'commands:register',
  'routes:admin',
  'routes:public',
  'content:read',
  'content:write',
  'content:schema',
  'editor:blocks',
  'editor:fields',
  'settings:read',
  'settings:write',
  'services:register',
  'services:consume',
  'storage:read',
  'storage:write',
  'auth:read',
  'auth:manage',
  'media:read',
  'media:write',
  'menus:read',
  'menus:write',
];

export const PermissionZodSchema = z.enum(
  ValdevraPermissionEnum as [ValdevraPermission, ...ValdevraPermission[]]
);

export const ResponsiveViewportSchema = z.enum([
  'mobile',
  'tablet',
  'desktop',
  'ultrawide',
]);

export const ResponsiveContractSchema = z.object({
  supportedViewports: z.array(ResponsiveViewportSchema).min(1),
  fluidLayout: z.boolean(),
  mobileNavigation: z
    .enum(['drawer', 'bottom-tabs', 'stacked', 'scrollable-tabs', 'none'])
    .optional(),
  touchFriendly: z.boolean().optional(),
  containerQueries: z.boolean().optional(),
  minViewportPx: z.number().int().min(280).max(1920).optional(),
});

export const PluginManifestSchema = z.object({
  id: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Plugin id must be lowercase kebab-case'),
  name: z.string().min(2).max(100),
  version: SemVerSchema,
  apiVersion: SemVerSchema,
  author: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  permissions: z.array(PermissionZodSchema),
  dependencies: z.record(z.string(), z.string()).optional(),
  npmDependencies: z
    .record(
      z.string().refine(isValidNpmPackageName, 'Must be a valid npm package specifier (e.g. "zod", "motion/react", "@scope/pkg")'),
      z.string().refine(isValidNpmRangeString, 'Must be a valid SemVer range (e.g. "^4.0.0", ">=2.1.0", "*")')
    )
    .optional(),
  conflicts: z
    .record(
      z.string().min(2).max(64).regex(/^[a-z0-9-]+$/, 'Conflict target ID must be lowercase kebab-case'),
      z.string().min(1).max(300)
    )
    .optional(),
  exclusiveDomain: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'exclusiveDomain must be lowercase kebab-case')
    .optional(),
  responsive: ResponsiveContractSchema.optional(),
  isCoreModule: z.boolean().optional(),
  isCoreSdkPlugin: z.boolean().optional(),
  coreSubsystem: z.string().max(80).optional(),
});

export const ThemeManifestSchema = z.object({
  id: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Theme id must be lowercase kebab-case'),
  name: z.string().min(2).max(100),
  version: SemVerSchema,
  apiVersion: SemVerSchema,
  author: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  supports: z.object({
    darkMode: z.boolean(),
    menus: z.array(z.string()),
    widgetAreas: z.array(z.string()),
  }),
  responsive: ResponsiveContractSchema.optional(),
});

export const ThemeTokensSchema = z.object({
  colors: z.object({
    background: z.string().min(1),
    surface: z.string().min(1),
    surfaceMuted: z.string().min(1),
    text: z.string().min(1),
    textMuted: z.string().min(1),
    border: z.string().min(1),
    accent: z.string().min(1),
    accentText: z.string().min(1),
  }),
  typography: z.object({
    displayFont: z.string().min(1),
    bodyFont: z.string().min(1),
    monoFont: z.string().min(1),
  }),
  spacing: z.object({
    containerMax: z.string().min(1),
    sectionGap: z.string().min(1),
  }),
  radii: z.object({
    card: z.string().min(1),
    button: z.string().min(1),
  }),
});

export const FieldDefinitionSchema = z.object({
  key: z.string().min(1).regex(/^[a-zA-Z0-9_]+$/),
  label: z.string().min(1),
  type: z.string().min(1),
  required: z.boolean().optional(),
  description: z.string().optional(),
  options: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  defaultValue: z.unknown().optional(),
  localizable: z.boolean().optional(),
});

export const ContentTypeSchemaZod = z.object({
  id: z.string().min(2).regex(/^[a-z0-9-]+$/),
  name: z.string().min(2),
  singularName: z.string().min(2),
  slugPrefix: z.string().regex(/^\/[a-z0-9-/]*$/),
  description: z.string().optional(),
  icon: z.string().optional(),
  supportsBlocks: z.boolean().optional(),
  supportsI18n: z.boolean().optional(),
  fields: z.array(FieldDefinitionSchema),
  registeredBy: z.string().optional(),
});

export const BlockInstanceSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
});

export const ContentStatusSchema = z.enum(['draft', 'published', 'scheduled', 'archived']);

export const ContentRevisionSchema = z.object({
  id: z.string().min(1),
  entryId: z.string().min(1),
  version: z.number().int().positive(),
  title: z.string(),
  slug: z.string(),
  status: ContentStatusSchema,
  fields: z.record(z.string(), z.unknown()),
  blocks: z.array(BlockInstanceSchema),
  i18n: z
    .record(
      z.string(),
      z.object({
        title: z.string().optional(),
        fields: z.record(z.string(), z.unknown()).optional(),
        blocks: z.array(BlockInstanceSchema).optional(),
      })
    )
    .optional(),
  authorId: z.string(),
  note: z.string().optional(),
  createdAt: z.string(),
});

export const ContentEntrySchemaZod = z.object({
  id: z.string().min(1),
  typeId: z.string().min(1),
  title: z.string().min(1),
  slug: z.string().min(1),
  status: ContentStatusSchema,
  scheduledAt: z.string().optional(),
  publishedAt: z.string().optional(),
  authorId: z.string().min(1),
  fields: z.record(z.string(), z.unknown()),
  blocks: z.array(BlockInstanceSchema),
  i18n: z.record(
    z.string(),
    z.object({
      title: z.string().optional(),
      fields: z.record(z.string(), z.unknown()).optional(),
      blocks: z.array(BlockInstanceSchema).optional(),
    })
  ),
  revisions: z.array(ContentRevisionSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SiteSettingsSchemaZod = z.object({
  siteTitle: z.string().min(1).max(120),
  tagline: z.string().max(240),
  defaultLocale: z.enum(['en', 'fr', 'es', 'de']),
  postsPerPage: z.number().int().min(1).max(100),
  maintenanceMode: z.boolean(),
  submenuLayout: z.enum(['accordion', 'external']).default('accordion'),
});

const UNSAFE_CSS_PATTERN =
  /[;{}<>]|@import|expression\s*\(|javascript:|vbscript:|url\s*\(\s*['"]?\s*(?:javascript|data):/i;

export function isSafeCssValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160) return false;
  return !UNSAFE_CSS_PATTERN.test(trimmed);
}

const SafeCssTokenString = z
  .string()
  .min(1)
  .max(160)
  .refine(isSafeCssValue, 'Contains disallowed CSS injection characters or unsafe url() scheme');

export const SafeThemeTokensSchema = z.object({
  colors: z.object({
    background: SafeCssTokenString,
    surface: SafeCssTokenString,
    surfaceMuted: SafeCssTokenString,
    text: SafeCssTokenString,
    textMuted: SafeCssTokenString,
    border: SafeCssTokenString,
    accent: SafeCssTokenString,
    accentText: SafeCssTokenString,
  }),
  typography: z.object({
    displayFont: SafeCssTokenString,
    bodyFont: SafeCssTokenString,
    monoFont: SafeCssTokenString,
  }),
  spacing: z.object({
    containerMax: SafeCssTokenString,
    sectionGap: SafeCssTokenString,
  }),
  radii: z.object({
    card: SafeCssTokenString,
    button: SafeCssTokenString,
  }),
});

export const ExternalPluginSlotNameSchema = z.enum([
  'frontend.head',
  'frontend.header',
  'frontend.beforeContent',
  'frontend.afterContent',
  'frontend.sidebar',
  'frontend.footer',
  'admin.sidebar.footer',
  'admin.topbar.actions',
  'admin.dashboard.widgets',
  'editor.sidebar',
  'editor.toolbar',
]);

export const ExternalPluginSlotFeatureSchema = z.object({
  slotName: ExternalPluginSlotNameSchema,
  heading: z.string().min(1).max(120),
  body: z.string().min(1).max(500),
  badge: z.string().min(1).max(40).optional(),
  tone: z.enum(['neutral', 'info', 'success', 'warning']).optional(),
  ctaLabel: z.string().min(1).max(60).optional(),
  ctaHref: z.string().min(1).max(300).optional(),
  priority: z.number().int().min(1).max(100).optional(),
});

export const ExternalPluginBlockFeatureSchema = z.object({
  type: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Block type must be lowercase kebab-case'),
  label: z.string().min(2).max(60),
  category: z.string().min(1).max(40).optional(),
  description: z.string().max(240).optional(),
  defaultHeading: z.string().min(1).max(120),
  defaultBody: z.string().min(1).max(600),
  defaultCtaLabel: z.string().max(60).optional(),
  defaultCtaHref: z.string().max(300).optional(),
});

export const ExternalLocalesMapSchema = z.record(
  z.string().min(2).max(10),
  z.record(z.string().min(1).max(80), z.string().max(500))
);

export const ExternalPluginSettingFieldSchema = z.object({
  key: z.string().min(1).regex(/^[a-zA-Z0-9_]+$/),
  label: z.string().min(1).max(80),
  type: z.enum(['boolean', 'string', 'number', 'select']),
  defaultValue: z.union([z.boolean(), z.string(), z.number()]),
  options: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })).optional(),
  description: z.string().max(240).optional(),
});

export const ExternalPluginPackageSchema = z.object({
  packageFormat: z.literal('valdevra-external-plugin'),
  packageVersion: z.enum(['1.0', '1.1']).optional(),
  category: z.string().min(1).max(60).optional(),
  tags: z.array(z.string()).max(16).optional(),
  manifest: PluginManifestSchema,
  locales: ExternalLocalesMapSchema.optional(),
  settings: z
    .object({
      title: z.string().min(1).max(100),
      description: z.string().max(300).optional(),
      fields: z.array(ExternalPluginSettingFieldSchema).min(1).max(32),
    })
    .optional(),
  features: z
    .object({
      slot: ExternalPluginSlotFeatureSchema.optional(),
      slots: z.array(ExternalPluginSlotFeatureSchema).max(8).optional(),
      adminPage: z
        .object({
          route: z.string().regex(/^\/admin\/[a-z0-9-/]+$/, 'Admin route must start with /admin/'),
          menuLabel: z.string().min(1).max(60),
          heading: z.string().min(1).max(120),
          body: z.string().min(1).max(800),
          highlights: z.array(z.string().min(1).max(180)).max(8).optional(),
        })
        .optional(),
      publicPage: z
        .object({
          route: z
            .string()
            .regex(/^\/[a-z0-9][a-z0-9-/]*$/, 'Public route must start with / and use lowercase kebab-case')
            .refine((r) => !r.startsWith('/admin') && !r.startsWith('/api'), 'Public route cannot collide with /admin or /api'),
          title: z.string().min(1).max(100),
          eyebrow: z.string().max(60).optional(),
          heading: z.string().min(1).max(120),
          body: z.string().min(1).max(1200),
          ctaLabel: z.string().max(60).optional(),
          ctaHref: z.string().max(300).optional(),
        })
        .optional(),
      block: ExternalPluginBlockFeatureSchema.optional(),
      contentType: ContentTypeSchemaZod.optional(),
      command: z
        .object({
          id: z.string().min(2).max(64),
          label: z.string().min(2).max(80),
          message: z.string().min(1).max(200),
        })
        .optional(),
      serviceKey: z.string().min(2).max(80).optional(),
    })
    .optional(),
});

export const ExternalThemeLayoutSchema = z.object({
  variant: z.enum(['editorial', 'minimal', 'magazine', 'docs', 'portfolio']).optional(),
  headerStyle: z.enum(['classic', 'centered', 'split']).optional(),
  cardColumns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  showSearch: z.boolean().optional(),
  showReadingTime: z.boolean().optional(),
});

export const ExternalThemePackageSchema = z.object({
  packageFormat: z.literal('valdevra-external-theme'),
  packageVersion: z.enum(['1.0', '1.1']).optional(),
  category: z.string().min(1).max(60).optional(),
  tags: z.array(z.string()).max(16).optional(),
  manifest: ThemeManifestSchema,
  tokens: SafeThemeTokensSchema,
  layout: ExternalThemeLayoutSchema.optional(),
  locales: ExternalLocalesMapSchema.optional(),
  customizerDefaults: z.object({
    accentColor: SafeCssTokenString,
    containerWidth: z.enum(['1040px', '1200px', '1280px']),
    showSidebar: z.boolean(),
    heroEyebrow: z.string().max(80).optional(),
    footerNote: z.string().max(200).optional(),
  }),
});

export const SiteBackupSchemaZod = z.object({
  backupVersion: z.number().int().positive(),
  exportedAt: z.string(),
  cmsVersion: z.string(),
  activeThemeId: z.string().min(1),
  enabledPlugins: z.array(z.string()),
  enabledCorePlugins: z.array(z.string()).optional(),
  coreLinkedModules: z.array(z.string()).optional(),
  siteSettings: SiteSettingsSchemaZod,
  contentTypes: z.array(ContentTypeSchemaZod),
  entries: z.array(ContentEntrySchemaZod),
  media: z.array(
    z.object({
      id: z.string(),
      filename: z.string(),
      url: z.string(),
      mimeType: z.string(),
      sizeBytes: z.number(),
      width: z.number().optional(),
      height: z.number().optional(),
      alt: z.string(),
      caption: z.string().optional(),
      uploadedBy: z.string(),
      createdAt: z.string(),
    })
  ),
  menus: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      location: z.string(),
      items: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          href: z.string(),
          target: z.enum(['_self', '_blank']).optional(),
          order: z.number(),
        })
      ),
      updatedAt: z.string(),
    })
  ),
  roles: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      permissions: z.array(z.string()),
      isSystem: z.boolean().optional(),
    })
  ),
  users: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      roleId: z.string(),
      avatarUrl: z.string().optional(),
      status: z.enum(['active', 'disabled']),
      createdAt: z.string(),
    })
  ),
  pluginSettings: z.record(z.string(), z.record(z.string(), z.unknown())),
  themeCustomizers: z.record(z.string(), z.record(z.string(), z.unknown())),
  themeLinkedPlugins: z.record(z.string(), z.array(z.string())).optional(),
  activeDashboardThemeId: z.string().min(1).max(120).optional(),
  previousDashboardThemeId: z.string().min(1).max(120).optional(),
  userPluginLibrary: z.record(z.string(), z.array(z.string())).optional(),
  userHiddenPlugins: z.record(z.string(), z.array(z.string())).optional(),
  userThemeLibrary: z.record(z.string(), z.array(z.string())).optional(),
  userDashboardThemeLibrary: z.record(z.string(), z.array(z.string())).optional(),
  dashboardThemeConfigs: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
  dashboardThemeLinkedPlugins: z.record(z.string(), z.array(z.string())).optional(),
  dashboardPreferences: z
    .record(
      z.string(),
      z.object({
        activePreset: z.enum(['balanced', 'governance', 'editorial', 'analytics', 'console']),
        widgetOrder: z.array(
          z.object({
            id: z.string().min(1).max(120),
            visible: z.boolean(),
            size: z.enum(['half', 'full']),
          })
        ),
      })
    )
    .optional(),
  externalPluginPackages: z.array(ExternalPluginPackageSchema).optional(),
  externalThemePackages: z.array(ExternalThemePackageSchema).optional(),
  externalApis: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        name: z.string().min(2).max(80),
        baseUrl: z
          .string()
          .min(10)
          .max(500)
          .refine((val) => isSafeExternalApiUrl(val), {
            message:
              'External API URL must use HTTPS, contain no embedded credentials, and target a public host.',
          }),
        allowedMethods: z
          .array(z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']))
          .min(1)
          .max(5),
        description: z.string().max(240).optional(),
        enabled: z.boolean(),
        createdAt: z.string(),
      })
    )
    .max(50)
    .optional(),
});

function isPrivateOrLocalHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.lan') ||
    host.endsWith('.home')
  ) {
    return true;
  }

  if (host.includes(':')) {
    if (
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
    return false;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    const c = Number(ipv4Match[3]);
    const d = Number(ipv4Match[4]);
    if (a > 255 || b > 255 || c > 255 || d > 255) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (!host.includes('.')) return true;
  return false;
}

export function isSafeExternalApiUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/[\u0000-\u001f\s]/.test(trimmed)) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (isPrivateOrLocalHostname(parsed.hostname)) return false;
  return true;
}

export function normalizeExternalApiBaseUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}

export function isUrlAllowedByExternalApis(
  rawUrl: string,
  allowlist: ReadonlyArray<{ baseUrl: string; enabled: boolean }> | undefined
): boolean {
  if (!allowlist || allowlist.length === 0) return false;
  if (!isSafeExternalApiUrl(rawUrl)) return false;

  let target: URL;
  try {
    target = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  for (const entry of allowlist) {
    if (!entry.enabled || !isSafeExternalApiUrl(entry.baseUrl)) continue;
    let allowed: URL;
    try {
      allowed = new URL(entry.baseUrl.trim());
    } catch {
      continue;
    }
    if (target.origin !== allowed.origin) continue;
    const basePath = allowed.pathname.replace(/\/+$/, '');
    const targetPath = target.pathname;
    if (!basePath || targetPath === basePath || targetPath.startsWith(`${basePath}/`)) {
      return true;
    }
  }
  return false;
}

export const ExternalApiMethodSchemaZod = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

export const ExternalApiConfigSchemaZod = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(2, 'API name must be at least 2 characters.').max(80),
  baseUrl: z
    .string()
    .trim()
    .min(10, 'Enter a full HTTPS URL (e.g. https://api.example.com/v1).')
    .max(500)
    .refine((val) => isSafeExternalApiUrl(val), {
      message:
        'Only public HTTPS URLs without embedded credentials are allowed (localhost and private networks are blocked).',
    }),
  allowedMethods: z
    .array(ExternalApiMethodSchemaZod)
    .min(1, 'Select at least one HTTP method.')
    .max(5),
  description: z.string().trim().max(240).optional(),
  enabled: z.boolean(),
  createdAt: z.string(),
});

export const DashboardNavStyleSchema = z.enum([
  'sidebar-classic',
  'sidebar-compact',
  'dual-rail',
  'top-nav',
  'command-console',
]);

export const DashboardDensitySchema = z.enum(['compact', 'comfortable', 'spacious']);

export const DashboardAppearanceSchema = z.enum(['light', 'dark']);

export const DashboardHomePresetSchema = z.enum([
  'balanced',
  'governance',
  'editorial',
  'analytics',
  'console',
]);

export const DashboardThemeConfigSchema = z.object({
  accentColor: z
    .string()
    .min(3)
    .max(40)
    .refine((val) => isSafeCssValue(val), { message: 'Unsafe CSS color value.' }),
  appearanceOverride: z.enum(['default', 'light', 'dark']),
  densityOverride: z.enum(['default', 'compact', 'comfortable', 'spacious']),
  navStyleOverride: z.enum([
    'default',
    'sidebar-classic',
    'sidebar-compact',
    'dual-rail',
    'top-nav',
    'command-console',
  ]),
  cornerRadius: z.enum(['sharp', 'rounded', 'soft']),
  showBreadcrumbs: z.boolean(),
  showQuickStats: z.boolean(),
  showRecoveryBanner: z.boolean(),
  welcomeMessage: z.string().max(180),
});

export const DashboardWidgetLayoutItemSchema = z.object({
  id: z.string().min(1).max(120),
  visible: z.boolean(),
  size: z.enum(['half', 'full']),
});

export const DashboardPreferencesSchema = z.object({
  activePreset: DashboardHomePresetSchema,
  widgetOrder: z.array(DashboardWidgetLayoutItemSchema),
});

export const DashboardThemeManifestSchema = z.object({
  id: z.string().min(2).max(120),
  name: z.string().min(2).max(120),
  version: SemVerSchema,
  apiVersion: SemVerSchema,
  author: z.string().min(1).max(120),
  description: z.string().min(2).max(400),
  category: z.string().min(2).max(80),
  tags: z.array(z.string()),
  navStyle: DashboardNavStyleSchema,
  density: DashboardDensitySchema,
  appearance: DashboardAppearanceSchema,
  homePreset: DashboardHomePresetSchema,
  headerStyle: z.enum(['clean', 'bordered', 'ribbon', 'console']),
  supports: z.object({
    lightMode: z.boolean(),
    darkMode: z.boolean(),
    topNav: z.boolean(),
    compactRail: z.boolean(),
    widgetGrid: z.boolean(),
  }),
  responsive: ResponsiveContractSchema,
  dependencies: z.array(
    z.object({
      pluginId: z.string().min(2).max(120),
      required: z.boolean(),
      reason: z.string().max(240),
    })
  ),
  isCoreFallback: z.boolean().optional(),
});
