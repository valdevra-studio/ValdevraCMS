import React, { useState } from 'react';
import { z } from '@/src/valdevra/zodCompat';
import {
  ExternalPluginPackageSchema,
  ExternalThemePackageSchema,
} from './schemas';
import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  isSemVerCompatible,
  type ValdevraExternalPluginPackage,
  type ValdevraExternalPluginSlotFeature,
  type ValdevraExternalThemePackage,
  type ValdevraPermission,
  type ValdevraTheme,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
} from './types';
import {
  defineValdevraPlugin,
  defineValdevraTheme,
  type ValdevraStandardPlugin,
} from './standard';
import {
  ThemeBlockRenderer,
  buildThemeSlotContext,
  getLocalizedContent,
} from './helpers';
import { ValdevraSlot } from './ValdevraSlot';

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
        errors: parsed.error.issues.map(
          (i) => `${i.path.join('.') || 'root'}: ${i.message}`
        ),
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
        errors.push(
          `Feature "features.publicPage" contains an unsafe ctaHref "${pkg.features.publicPage.ctaHref}".`
        );
      }
    }
    if (pkg.features?.block) {
      if (!perms.has('editor:blocks')) {
        errors.push('Feature "features.block" requires "editor:blocks" in manifest.permissions.');
      }
      if (!isSafeHref(pkg.features.block.defaultCtaHref)) {
        errors.push(
          `Feature "features.block" contains an unsafe defaultCtaHref "${pkg.features.block.defaultCtaHref}".`
        );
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
        errors: parsed.error.issues.map(
          (i) => `${i.path.join('.') || 'root'}: ${i.message}`
        ),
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

const SLOT_TONE_CLASSES: Record<'neutral' | 'info' | 'success' | 'warning', string> = {
  neutral: 'border-slate-200 bg-slate-50 text-slate-800',
  info: 'border-sky-200 bg-sky-50 text-sky-950',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  warning: 'border-amber-200 bg-amber-50 text-amber-950',
};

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

  const allSlots: ValdevraExternalPluginSlotFeature[] = [
    ...(pkg.features?.slot ? [pkg.features.slot] : []),
    ...(pkg.features?.slots ?? []),
  ];
  const adminPageFeature = pkg.features?.adminPage;
  const publicPageFeature = pkg.features?.publicPage;
  const blockFeature = pkg.features?.block;
  const contentTypeFeature = pkg.features?.contentType;
  const commandFeature = pkg.features?.command;
  const serviceKey = pkg.features?.serviceKey;

  const translate = (key: string, fallback: string, locale = 'en'): string =>
    pkg.locales?.[locale]?.[key] ?? pkg.locales?.en?.[key] ?? fallback;

  return defineValdevraPlugin<Record<string, unknown>>({
    manifest: pkg.manifest,
    ...(pkg.settings
      ? {
          settings: {
            id: pkg.manifest.id,
            title: pkg.settings.title,
            description: pkg.settings.description,
            schema: z.object(settingsShape) as z.ZodType<Record<string, unknown>>,
            defaults,
          },
        }
      : {}),
    ...(serviceKey
      ? {
          services: (_api, ctx) => ({
            [serviceKey]: {
              getManifest: () => pkg.manifest,
              getSettings: () => ctx.getSettings(),
              t: (key: string, locale = 'en') => translate(key, key, locale),
            },
          }),
        }
      : {}),
    ...(allSlots.length > 0
      ? {
          slots: (api, ctx) =>
            allSlots.map((slotFeature, idx) => ({
              slotName: slotFeature.slotName,
              priority: slotFeature.priority ?? 20 + idx,
              Component: ({ context }) => {
                const s = ctx.getSettings();
                const isEnabled = typeof s.enabled === 'boolean' ? s.enabled : true;
                if (!isEnabled) return null;
                const locale = typeof context.locale === 'string' ? context.locale : 'en';
                const headingText =
                  idx === 0 && typeof s.headline === 'string' && s.headline.trim().length > 0
                    ? s.headline
                    : translate(`slot.${slotFeature.slotName}.heading`, slotFeature.heading, locale);
                const bodyText = translate(
                  `slot.${slotFeature.slotName}.body`,
                  slotFeature.body,
                  locale
                );
                const toneKey =
                  typeof s.tone === 'string' && s.tone in SLOT_TONE_CLASSES
                    ? (s.tone as keyof typeof SLOT_TONE_CLASSES)
                    : (slotFeature.tone ?? 'neutral');
                const safeCta = slotFeature.ctaHref
                  ? api.security.sanitizeUrl(slotFeature.ctaHref)
                  : '';

                return (
                  <aside
                    aria-label={headingText}
                    className={`my-3 rounded-lg border px-4 py-3 text-xs ${SLOT_TONE_CLASSES[toneKey]}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{headingText}</p>
                      {slotFeature.badge ? (
                        <span className="font-mono text-[10px] uppercase tracking-wider opacity-75">
                          {slotFeature.badge}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 opacity-85">{bodyText}</p>
                    {slotFeature.ctaLabel && safeCta && safeCta !== '#' ? (
                      <div className="mt-2.5">
                        {safeCta.startsWith('/') ? (
                          <button
                            type="button"
                            onClick={() => api.routes.navigate(safeCta)}
                            className="inline-flex items-center rounded border border-current/25 bg-white/70 px-2.5 py-1 text-[11px] font-semibold hover:bg-white"
                          >
                            {slotFeature.ctaLabel}
                          </button>
                        ) : (
                          <a
                            href={safeCta}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center rounded border border-current/25 bg-white/70 px-2.5 py-1 text-[11px] font-semibold hover:bg-white"
                          >
                            {slotFeature.ctaLabel}
                          </a>
                        )}
                      </div>
                    ) : null}
                    <p className="mt-1.5 font-mono text-[10px] opacity-55">
                      {pkg.manifest.id} · v{pkg.manifest.version} · surface:{context.surface}
                    </p>
                  </aside>
                );
              },
            })),
        }
      : {}),
    ...(adminPageFeature
      ? {
          adminMenus: [
            {
              id: `ext-pkg-menu-${pkg.manifest.id}`,
              label: adminPageFeature.menuLabel,
              path: adminPageFeature.route,
              group: 'Extensions',
              parentId: 'menu-plugins',
              icon: 'Package',
              order: 88,
            },
          ],
          adminRoutes: (api, ctx) => [
            {
              id: `ext-pkg-route-${pkg.manifest.id}`,
              path: adminPageFeature.route,
              title: adminPageFeature.heading,
              priority: 25,
              Component: () => (
                <div className="space-y-6">
                  <div className="border-b border-slate-200 pb-4">
                    <p className="font-mono text-xs text-slate-500">
                      {pkg.manifest.id} · v{pkg.manifest.version} · External SDK Plugin Route
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                      {adminPageFeature.heading}
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-600">{adminPageFeature.body}</p>
                  </div>
                  {adminPageFeature.highlights && adminPageFeature.highlights.length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {adminPageFeature.highlights.map((item) => (
                        <div
                          key={item}
                          className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs font-medium text-slate-800"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {publicPageFeature ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between text-xs">
                      <span className="text-slate-700">
                        Public route registered at{' '}
                        <code className="font-mono font-semibold text-slate-900">
                          {publicPageFeature.route}
                        </code>
                      </span>
                      <button
                        type="button"
                        onClick={() => api.routes.navigate(publicPageFeature.route)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        Open Public Page
                      </button>
                    </div>
                  ) : null}
                  <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2 text-xs">
                    <h2 className="font-semibold text-slate-900">Live Plugin Settings Snapshot</h2>
                    <pre className="overflow-x-auto rounded bg-slate-950 p-3 font-mono text-slate-100">
                      {JSON.stringify(ctx.getSettings(), null, 2)}
                    </pre>
                  </div>
                </div>
              ),
            },
          ],
        }
      : {}),
    ...(publicPageFeature
      ? {
          publicRoutes: (api) => [
            {
              id: `ext-pkg-public-${pkg.manifest.id}`,
              path: publicPageFeature.route,
              title: publicPageFeature.title,
              priority: 25,
              Component: () => {
                const safeCta = publicPageFeature.ctaHref
                  ? api.security.sanitizeUrl(publicPageFeature.ctaHref)
                  : '';
                return (
                  <section className="space-y-6 py-4">
                    <header className="space-y-2 border-b pb-6" style={{ borderColor: 'var(--valdevra-border)' }}>
                      {publicPageFeature.eyebrow ? (
                        <p
                          className="font-mono text-xs uppercase tracking-wider"
                          style={{ color: 'var(--valdevra-accent)' }}
                        >
                          {publicPageFeature.eyebrow}
                        </p>
                      ) : null}
                      <h1
                        className="text-3xl font-bold tracking-tight"
                        style={{ fontFamily: 'var(--valdevra-font-display)' }}
                      >
                        {publicPageFeature.heading}
                      </h1>
                    </header>
                    <p className="text-base leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                      {publicPageFeature.body}
                    </p>
                    {publicPageFeature.ctaLabel && safeCta && safeCta !== '#' ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => api.routes.navigate(safeCta)}
                          className="px-4 py-2 text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--valdevra-accent)',
                            color: 'var(--valdevra-accent-text)',
                            borderRadius: 'var(--valdevra-radius-button)',
                          }}
                        >
                          {publicPageFeature.ctaLabel}
                        </button>
                      </div>
                    ) : null}
                  </section>
                );
              },
            },
          ],
        }
      : {}),
    ...(blockFeature
      ? {
          blocks: () => {
            const validCategories = ['text', 'media', 'layout', 'code', 'plugin'] as const;
            const resolvedCategory = validCategories.includes(
              blockFeature.category as (typeof validCategories)[number]
            )
              ? (blockFeature.category as (typeof validCategories)[number])
              : 'plugin';
            return [
              {
                type: blockFeature.type,
                label: blockFeature.label,
                category: resolvedCategory,
                defaultData: {
                  heading: blockFeature.defaultHeading,
                  body: blockFeature.defaultBody,
                  ctaLabel: blockFeature.defaultCtaLabel ?? '',
                  ctaHref: blockFeature.defaultCtaHref ?? '',
                },
                EditorComponent: ({ block, onChange }) => (
                  <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                      {blockFeature.label} ({pkg.manifest.id})
                    </p>
                    <input
                      type="text"
                      aria-label={`${blockFeature.label} heading`}
                      value={String(block.data.heading ?? '')}
                      onChange={(e) => onChange({ ...block.data, heading: e.target.value })}
                      placeholder="Heading"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                    />
                    <textarea
                      rows={2}
                      aria-label={`${blockFeature.label} body`}
                      value={String(block.data.body ?? '')}
                      onChange={(e) => onChange({ ...block.data, body: e.target.value })}
                      placeholder="Body text"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                    />
                  </div>
                ),
                RenderComponent: ({ block, sanitizeUrl }) => {
                  const heading = String(block.data.heading ?? blockFeature.defaultHeading);
                  const body = String(block.data.body ?? blockFeature.defaultBody);
                  const ctaLabel = String(block.data.ctaLabel ?? '');
                  const rawHref = String(block.data.ctaHref ?? '');
                  const safeHref = rawHref ? sanitizeUrl(rawHref) : '';
                  return (
                    <div
                      className="my-5 border p-5 space-y-2"
                      style={{
                        borderColor: 'var(--valdevra-border)',
                        backgroundColor: 'var(--valdevra-surface)',
                        borderRadius: 'var(--valdevra-radius-card)',
                      }}
                    >
                      <h3 className="text-base font-semibold">{heading}</h3>
                      <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
                        {body}
                      </p>
                      {ctaLabel && safeHref && safeHref !== '#' ? (
                        <a
                          href={safeHref}
                          rel={safeHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                          className="inline-block pt-1 text-xs font-semibold underline"
                          style={{ color: 'var(--valdevra-accent)' }}
                        >
                          {ctaLabel}
                        </a>
                      ) : null}
                    </div>
                  );
                },
              },
            ];
          },
        }
      : {}),
    ...(contentTypeFeature
      ? {
          onActivate(api) {
            api.content.registerContentType({
              ...contentTypeFeature,
            });
          },
        }
      : {}),
    ...(commandFeature
      ? {
          commands: (api) => [
            {
              id: commandFeature.id,
              label: commandFeature.label,
              action: () => {
                api.ui.notify({
                  title: pkg.manifest.name,
                  description: commandFeature.message,
                  variant: 'default',
                });
              },
            },
          ],
        }
      : {}),
  });
}

export function buildValdevraThemeFromPackage(
  pkg: ValdevraExternalThemePackage
): ValdevraTheme {
  const layout = pkg.layout ?? {};
  const variant = layout.variant ?? 'editorial';
  const headerStyle = layout.headerStyle ?? 'classic';
  const cardColumns = layout.cardColumns ?? (variant === 'magazine' || variant === 'portfolio' ? 2 : 1);
  const showSearch = layout.showSearch !== false;

  const t = (locale: string, key: string, fallback: string): string =>
    pkg.locales?.[locale]?.[key] ?? pkg.locales?.en?.[key] ?? fallback;

  const customizerSchema = z.object({
    accentColor: z.string().min(4),
    containerWidth: z.enum(['1040px', '1200px', '1280px']),
    showSidebar: z.boolean(),
    heroEyebrow: z.string().max(80).optional(),
    footerNote: z.string().max(200).optional(),
  });

  function PackageShell(props: ValdevraThemeShellProps) {
    const slotCtx = buildThemeSlotContext(props);
    const primaryMenu = props.menus.find((m) => m.location === 'primary');
    const footerMenu = props.menus.find((m) => m.location === 'footer');
    const showSidebar = props.customizer.showSidebar !== false && variant !== 'minimal';
    const footerNote =
      typeof props.customizer.footerNote === 'string' && props.customizer.footerNote.trim()
        ? props.customizer.footerNote
        : `${props.siteSettings.siteTitle} · Powered by ${pkg.manifest.name}`;

    const headerInnerClass =
      headerStyle === 'centered'
        ? 'mx-auto flex flex-col items-center gap-3 px-6 py-6 text-center'
        : 'mx-auto flex flex-wrap items-center justify-between gap-4 px-6 py-4';

    return (
      <div
        className="min-h-screen flex flex-col"
        data-theme-variant={variant}
        style={{
          backgroundColor: 'var(--valdevra-bg)',
          color: 'var(--valdevra-text)',
          fontFamily: 'var(--valdevra-font-body)',
        }}
      >
        <ValdevraSlot name="frontend.head" context={slotCtx} />

        <header
          className="border-b"
          style={{ borderColor: 'var(--valdevra-border)', backgroundColor: 'var(--valdevra-surface)' }}
        >
          <div className={headerInnerClass} style={{ maxWidth: 'var(--valdevra-container-max)' }}>
            <button
              type="button"
              onClick={() => props.onNavigate('/')}
              className="text-lg font-bold tracking-tight"
              style={{ fontFamily: 'var(--valdevra-font-display)' }}
            >
              {props.siteSettings.siteTitle}
            </button>

            <nav className="flex flex-wrap items-center gap-4 text-sm">
              {(primaryMenu?.items ?? []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => props.onNavigate(item.href)}
                  className="hover:underline"
                  style={{
                    color:
                      props.pathname === item.href
                        ? 'var(--valdevra-accent)'
                        : 'var(--valdevra-text-muted)',
                  }}
                >
                  {item.label}
                </button>
              ))}
              {showSearch ? (
                <button
                  type="button"
                  onClick={() => props.onNavigate('/search')}
                  className="rounded border px-2.5 py-1 text-xs font-medium hover:opacity-80"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    color: 'var(--valdevra-text-muted)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {t(props.locale, 'searchLabel', 'Search')}
                </button>
              ) : null}
            </nav>
          </div>
          <div className="mx-auto px-6 pb-2" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
            <ValdevraSlot name="frontend.header" context={slotCtx} />
          </div>
        </header>

        <main
          className="mx-auto w-full flex-1 px-6 py-10"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <ValdevraSlot name="frontend.beforeContent" context={slotCtx} />
          <div className="mt-4 grid gap-10 lg:grid-cols-12">
            {showSidebar && variant === 'docs' ? (
              <aside className="lg:col-span-3 space-y-5">
                <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
              </aside>
            ) : null}
            <div
              className={
                showSidebar
                  ? variant === 'docs'
                    ? 'lg:col-span-9 min-w-0'
                    : 'lg:col-span-8 min-w-0'
                  : 'lg:col-span-12 min-w-0'
              }
            >
              {props.children}
            </div>
            {showSidebar && variant !== 'docs' ? (
              <aside className="lg:col-span-4 space-y-5">
                <ValdevraSlot name="frontend.sidebar" context={slotCtx} />
              </aside>
            ) : null}
          </div>
          <div className="mt-8">
            <ValdevraSlot name="frontend.afterContent" context={slotCtx} />
          </div>
        </main>

        <footer
          className="border-t py-8"
          style={{ borderColor: 'var(--valdevra-border)', backgroundColor: 'var(--valdevra-surface)' }}
        >
          <div
            className="mx-auto flex flex-col gap-4 px-6 sm:flex-row sm:items-center sm:justify-between text-xs"
            style={{ maxWidth: 'var(--valdevra-container-max)', color: 'var(--valdevra-text-muted)' }}
          >
            <p>{footerNote}</p>
            <div className="flex flex-wrap gap-3">
              {(footerMenu?.items ?? []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => props.onNavigate(item.href)}
                  className="hover:underline"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mx-auto px-6 pt-3" style={{ maxWidth: 'var(--valdevra-container-max)' }}>
            <ValdevraSlot name="frontend.footer" context={slotCtx} />
          </div>
        </footer>
      </div>
    );
  }

  function PackageHomeOrPage(props: ValdevraThemeTemplateProps) {
    const target = props.entry ?? props.entries[0];
    const loc = target ? getLocalizedContent(target, props.locale) : null;
    const eyebrow =
      typeof props.customizer.heroEyebrow === 'string' && props.customizer.heroEyebrow.trim()
        ? props.customizer.heroEyebrow
        : pkg.manifest.name;

    return (
      <div className="space-y-8">
        <header className="space-y-2 border-b pb-6" style={{ borderColor: 'var(--valdevra-border)' }}>
          <p
            className="font-mono text-xs uppercase tracking-wider"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            {eyebrow}
          </p>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            {loc?.title ?? props.siteSettings.siteTitle}
          </h1>
          <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
            {props.siteSettings.tagline}
          </p>
        </header>

        {loc ? (
          <ThemeBlockRenderer
            blocks={loc.blocks}
            definitions={props.blocks}
            sanitizeHtml={props.sanitizeHtml}
            sanitizeUrl={props.sanitizeUrl}
          />
        ) : null}
      </div>
    );
  }

  function PackageArchiveOrSearch(props: ValdevraThemeTemplateProps) {
    const isSearchView =
      props.pathname === '/search' || props.searchQuery !== undefined;
    const [query, setQuery] = useState(props.searchQuery ?? '');
    const archiveSegment = props.pathname.startsWith('/archive')
      ? props.pathname.replace(/^\/archive\/?/, '').split('/').filter(Boolean)[0]
      : undefined;

    const publishedEntries = props.entries.filter((item) => item.status === 'published');
    const filteredEntries = isSearchView
      ? query.trim()
        ? publishedEntries.filter((item) => {
            const loc = getLocalizedContent(item, props.locale);
            const haystack = `${loc.title} ${item.slug} ${JSON.stringify(loc.fields)}`.toLowerCase();
            return haystack.includes(query.trim().toLowerCase());
          })
        : publishedEntries
      : archiveSegment
        ? publishedEntries.filter((item) => item.typeId === archiveSegment)
        : publishedEntries.filter((item) => item.typeId !== 'page');

    const gridClass =
      cardColumns === 3
        ? 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
        : cardColumns === 2
          ? 'grid gap-5 sm:grid-cols-2'
          : 'space-y-4';

    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
          {isSearchView
            ? query.trim()
              ? `${t(props.locale, 'searchLabel', 'Search')}: ${query.trim()}`
              : t(props.locale, 'searchLabel', 'Search')
            : archiveSegment
              ? `${archiveSegment} · ${t(props.locale, 'publishedEntries', 'Published Entries')}`
              : t(props.locale, 'publishedEntries', 'Published Entries')}
        </h1>
        {isSearchView ? (
          <div>
            <input
              type="search"
              aria-label={t(props.locale, 'searchLabel', 'Search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`${t(props.locale, 'searchLabel', 'Search')}...`}
              className="w-full border px-3.5 py-2 text-sm"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            />
          </div>
        ) : null}
        {filteredEntries.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
            {t(props.locale, 'noMatchingEntries', 'No matching published entries found.')}
          </p>
        ) : (
          <div className={gridClass}>
            {filteredEntries.map((item) => {
              const loc = getLocalizedContent(item, props.locale);
              return (
                <article
                  key={item.id}
                  className="border p-5 space-y-2 flex flex-col justify-between"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    backgroundColor: 'var(--valdevra-surface)',
                    borderRadius: 'var(--valdevra-radius-card)',
                  }}
                >
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => props.onNavigate(item.slug)}
                      className="text-lg font-semibold hover:underline text-left"
                    >
                      {loc.title}
                    </button>
                    {typeof loc.fields.excerpt === 'string' ? (
                      <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
                        {loc.fields.excerpt}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => props.onNavigate(item.slug)}
                    className="pt-2 text-xs font-semibold hover:underline self-start"
                    style={{ color: 'var(--valdevra-accent)' }}
                  >
                    {t(props.locale, 'readMore', 'Read more')} →
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function PackageNotFound(props: ValdevraThemeTemplateProps) {
    return (
      <div className="py-12 space-y-4">
        <h1 className="text-3xl font-bold">
          {t(props.locale, 'notFoundTitle', 'Page Not Found')}
        </h1>
        <button
          type="button"
          onClick={() => props.onNavigate('/')}
          className="px-4 py-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--valdevra-accent)',
            color: 'var(--valdevra-accent-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          {t(props.locale, 'returnHome', 'Return Home')}
        </button>
      </div>
    );
  }

  return defineValdevraTheme({
    manifest: pkg.manifest,
    tokens: pkg.tokens,
    customizer: {
      schema: customizerSchema,
      defaults: pkg.customizerDefaults,
    },
    templates: {
      Shell: PackageShell,
      Home: PackageHomeOrPage,
      Single: PackageHomeOrPage,
      Page: PackageHomeOrPage,
      Archive: PackageArchiveOrSearch,
      Search: PackageArchiveOrSearch,
      NotFound: PackageNotFound,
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
