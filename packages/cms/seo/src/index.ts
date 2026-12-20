import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_JOBS_DEFAULT_CONCURRENCY,
  PLUGIN_JOBS_MAX_QUEUED,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_STORAGE_MAX_BYTES,
  escapeHtml,
  type ValdevraContentEntry,
} from '@valdevra-cms/shared';

export interface PageMetaInput {
  entry?: ValdevraContentEntry | null;
  title?: string;
  description?: string;
  slug?: string;
  siteTitle: string;
  tagline?: string;
  baseUrl?: string;
  titleSuffix?: string;
  robots?: string;
}

export interface ComputedPageMeta {
  readonly title: string;
  readonly description: string;
  readonly canonicalUrl: string;
  readonly robots: string;
  readonly ogType: 'article' | 'website';
  readonly image?: string;
  readonly keywords?: string;
}

function normalizeBaseUrl(raw?: string): string {
  const clean = (raw ?? 'https://example.com').trim().replace(/\/+$/, '');
  return clean || 'https://example.com';
}

function resolveSafeJsonLdUrl(raw: unknown, baseUrl: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : undefined;
    } catch {
      return undefined;
    }
  }
  if (trimmed.startsWith('//') || trimmed.startsWith('\\') || trimmed.startsWith('/\\')) {
    return undefined;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return undefined;
  }
  return `${baseUrl}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

export function resolveEntryPublicPath(entry: Pick<ValdevraContentEntry, 'typeId' | 'slug'>): string {
  const rawSlug = String(entry.slug ?? '').trim();
  if (!rawSlug || rawSlug === '/') return '/';
  if (rawSlug.startsWith('/')) return rawSlug;
  if (entry.typeId === 'post') return `/blog/${rawSlug}`;
  return `/${rawSlug}`;
}

export function buildPageMeta(input: PageMetaInput): ComputedPageMeta {
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  const fields = input.entry?.fields ?? {};
  const seoTitle =
    typeof fields.seoTitle === 'string' && fields.seoTitle.trim()
      ? fields.seoTitle.trim()
      : input.title ?? input.entry?.title ?? input.siteTitle;
  const suffix = input.titleSuffix ?? '';
  const title = seoTitle === input.siteTitle ? seoTitle : `${seoTitle}${suffix}`;
  const description =
    (typeof fields.seoDescription === 'string' && fields.seoDescription.trim()) ||
    (typeof fields.excerpt === 'string' && fields.excerpt.trim()) ||
    input.description ||
    input.tagline ||
    '';
  const path = input.entry
    ? resolveEntryPublicPath(input.entry)
    : input.slug
      ? input.slug.startsWith('/')
        ? input.slug
        : `/${input.slug}`
      : '/';
  const canonicalUrl = `${baseUrl}${path === '/' ? '' : path}`;
  const image =
    typeof fields.featuredImage === 'string' && fields.featuredImage.trim()
      ? fields.featuredImage.trim()
      : undefined;
  const keywords =
    typeof fields.focusKeyword === 'string' && fields.focusKeyword.trim()
      ? fields.focusKeyword.trim()
      : undefined;

  return {
    title,
    description,
    canonicalUrl,
    robots: input.robots ?? 'index, follow',
    ogType: input.entry?.typeId === 'post' ? 'article' : 'website',
    ...(image ? { image } : {}),
    ...(keywords ? { keywords } : {}),
  };
}

export function buildArticleJsonLd(input: {
  entry: ValdevraContentEntry;
  siteName: string;
  baseUrl?: string;
  authorName?: string;
}): Record<string, unknown> {
  const base = normalizeBaseUrl(input.baseUrl);
  const url = `${base}${resolveEntryPublicPath(input.entry) === '/' ? '' : resolveEntryPublicPath(input.entry)}`;
  const fields = input.entry.fields ?? {};
  const description =
    (typeof fields.seoDescription === 'string' && fields.seoDescription) ||
    (typeof fields.excerpt === 'string' && fields.excerpt) ||
    '';
  const safeImageUrl = resolveSafeJsonLdUrl(fields.featuredImage, base);

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: input.entry.title,
    description,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    datePublished: input.entry.publishedAt ?? input.entry.createdAt,
    dateModified: input.entry.updatedAt,
    author: {
      '@type': 'Person',
      name: input.authorName ?? input.entry.authorId,
    },
    publisher: {
      '@type': 'Organization',
      name: input.siteName,
      url: base,
    },
    ...(safeImageUrl ? { image: safeImageUrl } : {}),
  };
}

export function buildReviewJsonLd(input: {
  entry: ValdevraContentEntry;
  siteName: string;
  baseUrl?: string;
  authorName?: string;
}): Record<string, unknown> {
  const fields = input.entry.fields ?? {};
  const rawScore = Number(fields.reviewScore ?? 8.5);
  const score = Number.isFinite(rawScore) ? Math.min(10, Math.max(0, rawScore)) : 8.5;
  const article = buildArticleJsonLd(input);
  return {
    ...article,
    '@type': 'Review',
    itemReviewed: {
      '@type': 'Thing',
      name: input.entry.title,
    },
    reviewRating: {
      '@type': 'Rating',
      ratingValue: score,
      bestRating: 10,
      worstRating: 0,
    },
    reviewBody:
      (typeof fields.reviewVerdictSummary === 'string' && fields.reviewVerdictSummary) ||
      article.description,
  };
}

export function buildOrganizationJsonLd(input: {
  name: string;
  url: string;
  description?: string;
  logoUrl?: string;
}): Record<string, unknown> {
  const baseUrl = normalizeBaseUrl(input.url);
  const safeLogoUrl = resolveSafeJsonLdUrl(input.logoUrl, baseUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: input.name,
    url: baseUrl,
    ...(input.description ? { description: input.description } : {}),
    ...(safeLogoUrl ? { logo: safeLogoUrl } : {}),
  };
}

export function buildSitemapXml(input: {
  baseUrl: string;
  entries: ReadonlyArray<ValdevraContentEntry>;
  additionalPaths?: ReadonlyArray<string>;
}): string {
  const base = normalizeBaseUrl(input.baseUrl);
  const urls: Array<{ loc: string; lastmod?: string }> = [];
  const seen = new Set<string>();

  for (const extra of input.additionalPaths ?? []) {
    const path = extra.startsWith('/') ? extra : `/${extra}`;
    const loc = `${base}${path === '/' ? '' : path}`;
    if (!seen.has(loc)) {
      seen.add(loc);
      urls.push({ loc });
    }
  }

  for (const entry of input.entries) {
    if (entry.status !== 'published') continue;
    const path = resolveEntryPublicPath(entry);
    const loc = `${base}${path === '/' ? '' : path}`;
    if (!seen.has(loc)) {
      seen.add(loc);
      urls.push({ loc, lastmod: entry.updatedAt });
    }
  }

  const items = urls
    .map((item) => {
      const mod = item.lastmod ? `\n    <lastmod>${escapeHtml(item.lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeHtml(item.loc)}</loc>${mod}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}

export function buildRobotsTxt(input: {
  baseUrl: string;
  sitemapPath?: string;
  disallowPaths?: ReadonlyArray<string>;
}): string {
  const base = normalizeBaseUrl(input.baseUrl);
  const sitemapPath = input.sitemapPath ?? '/sitemap.xml';
  const disallow = input.disallowPaths ?? ['/admin', '/api'];
  const lines = ['User-agent: *', 'Allow: /'];
  for (const p of disallow) {
    lines.push(`Disallow: ${p}`);
  }
  lines.push(`Sitemap: ${base}${sitemapPath.startsWith('/') ? sitemapPath : `/${sitemapPath}`}`);
  return `${lines.join('\n')}\n`;
}

export function buildSdkOpenApiSpec(): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'ValdevraCMS Pro Local Internal SDK Contract',
      version: API_VERSION,
      summary:
        'Local-only internal microkernel SDK specification for user-built ValdevraCMS Pro plugins and themes (zero external backend HTTP APIs).',
      description:
        'ValdevraCMS Pro ships with zero built-in backend HTTP API endpoints. Build plugins and themes strictly against the local @cmsvaldevra/sdk bridge. Optional external HTTPS endpoints are blocked by default unless explicitly added visually inside Admin -> Settings -> External API Connections. Every package undergoes mandatory 6-gate local security and error verification before installation.',
    },
    servers: [],
    paths: {},
    'x-valdevra-architecture': {
      mode: 'local-only-internal-sdk',
      backendHttpApiRoutes: [],
      externalApiPolicy: 'deny-by-default-visual-settings-allowlist-only',
      preInstallVerification: {
        mandatory: true,
        rollbackOnActivationError: true,
        gates: [
          'schema-manifest',
          'security-payload',
          'source-audit',
          'deps-or-theme',
          'sandbox-dry-run',
          'integrity',
        ],
      },
      localSdkHelpers: [
        'verifyExtensionBeforeInstall',
        'scanPayloadSecurity',
        'certifyExternalExtension',
        'auditPluginSourceCode',
        'auditThemeTokens',
        'validateExtensionFolderFiles',
        'isSafeExternalApiUrl',
        'isUrlAllowedByExternalApis',
        'buildExternalPluginPackageJsonSchema',
        'buildExternalThemePackageJsonSchema',
      ],
    },
  };
}

export function buildSdkLlmsTxt(): string {
  return [
    `# ValdevraCMS Pro SDK (@cmsvaldevra/sdk v${API_VERSION})`,
    '',
    '> Zero-core, local-only, permission-sandboxed microkernel extension SDK for user-built plugins and themes. Zero external backend HTTP APIs.',
    '',
    '## Hard Architectural & Security Rules',
    '- Import ONLY from "@cmsvaldevra/sdk" (and React / Zod / Lucide). NEVER import from @valdevra/core, src/core/*, src/modules/*, or sibling extensions.',
    '- ValdevraCMS Pro has ZERO external backend HTTP API routes. Do NOT call /api/* or external servers directly.',
    '- Direct fetch(), XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon(), and axios calls are flagged as security errors during pre-install auditing.',
    '- Optional external HTTPS APIs are blocked by default and may ONLY be added visually by an administrator in Admin -> Settings -> External API Connections (inspectable via api.settings.getAllowedExternalApis() and api.security.isExternalApiAllowed(url)).',
    '- Set manifest.apiVersion to match host major version ("1.x") with minor <= host minor ("' + API_VERSION + '").',
    '- Declare every capability strictly in manifest.permissions; missing permissions throw ValdevraPermissionError.',
    '- Never set manifest.isCoreModule = true on external extensions.',
    '- Never use eval(), new Function(), .innerHTML =, document.cookie, or inline <script> payloads.',
    `- Themes must define all 6 mandatory widgetAreas: ${MANDATORY_THEME_SLOTS.join(', ')}.`,
    '',
    '## Mandatory Pre-Install Verification (6 Local Gates)',
    '1. Schema, Manifest & Core Protection (Zod, SemVer, API compatibility, blocks core ID overwrites)',
    '2. Payload Security & External API Allowlist Scan (blocks XSS, prototype pollution, unapproved API URLs)',
    '3. Folder Structure & Source Code Audit (blocks core/sibling imports, missing permissions, raw network calls)',
    '4. Plugin Dependency Graph or Theme Tokens & WCAG 2.1 Contrast Audit',
    '5. Isolated Sandbox Runtime Error Dry-Run (activates & disposes cleanly before install)',
    '6. Canonical SHA-256 Integrity Digest & Optional Publisher Signature (+ automatic rollback on live activation error)',
    '',
    '## Runtime Limits & Isolation Guarantees',
    `- Isolated IndexedDB plugin storage bucket: ${Math.round(PLUGIN_STORAGE_MAX_BYTES / (1024 * 1024))} MB max per plugin (schema versioned + migrate()).`,
    `- Scoped TTL LRU memory cache (api.cache): ${PLUGIN_CACHE_MAX_ENTRIES} entries max, auto-cleared on deactivation.`,
    `- Scoped scheduler (api.scheduler): ${PLUGIN_SCHEDULER_MAX_TIMERS} concurrent timers max, error-contained, auto-cancelled on deactivation.`,
    `- Scoped background job queue (api.jobs): ${PLUGIN_JOBS_MAX_QUEUED} queued/active jobs max, concurrency ${PLUGIN_JOBS_DEFAULT_CONCURRENCY}, built-in exponential retry, AbortSignal & auto-cancel on deactivation.`,
    '- All registrations (hooks, events, slots, routes, menus, commands, blocks, services, timers, jobs, disposables) roll back automatically in LIFO order.',
    '',
    '## Canonical Folder Layout',
    '- Plugin: src/plugins/<kebab-id>/{manifest.ts, index.tsx, settings.ts?, types.ts?, components/*, locales/*, assets/*, README.md}',
    '- Theme:  src/themes/<kebab-id>/{manifest.ts, tokens.ts, customizer.ts, templates/index.tsx, index.tsx, components/*, assets/*, README.md}',
    '',
    '## Core Factories & Helpers',
    '- Plugins: defineValdevraPlugin, definePluginManifest, definePluginSettings, definePluginBlock, defineTypedService, defineTypedHook, defineTypedStorageKey',
    '- Themes:  defineValdevraTheme, defineThemeManifest, defineThemeCustomizer, ThemeBlockRenderer, ValdevraSlot, themeTokensToCssVars, formatThemeTokensCssBlock',
    '- Runtime: api.settings.getAllowedExternalApis, api.security.isExternalApiAllowed, api.storage.getTyped/setTyped/update/has, api.jobs.enqueue/list/cancel/cancelAll/stats, api.runtime.hasPermission/getPermissions/getDiagnostics',
    '- Signing: signWebhookPayload, verifyWebhookSignature, signExtensionPackage, verifyExtensionPackageSignature, timingSafeEqualHex (Web Crypto HMAC-SHA256, constant-time)',
    '- Utils:   isSafeExternalApiUrl, isUrlAllowedByExternalApis, createScopedTaskQueue, createRateLimiter, withRetry, resolvePluginLoadOrder, computeReadingTime, extractPlainTextFromBlocks, slugify',
    '- Testing: createMockPluginAPI, testValdevraPlugin (zero-core unit tests)',
    '- Quality: verifyExtensionBeforeInstall, scanPayloadSecurity, certifyExternalExtension, buildGithubActionsCiWorkflow, validateExternalPlugin, validateExternalTheme, auditPluginSourceCode, auditThemeTokens, getContrastRatio, validateExtensionFolderFiles, computePackageIntegrity, verifyPackageIntegrity',
    '',
    '## Local Offline Contract Exports (Admin -> Developer API -> SDK Types & Runtime)',
    '- Export JSON Spec, SDK Handbook (.md), TypeScript Declarations (.d.ts), Draft 2020-12 Plugin/Theme JSON Schemas, and llms.txt directly from the browser with zero HTTP backend dependencies.',
  ].join('\n');
}
