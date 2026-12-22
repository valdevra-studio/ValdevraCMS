import {
  VALDEVRA_RELEASE,
  VALDEVRA_SDK_VERSION,
  v,
  type VwfApplication,
} from '@valdevra/core';
import { defineEndpoint, type EndpointDefinition } from '@valdevra/server';
import type { HeadlessValdevraKernel } from '@valdevra-cms/core';
import { buildArticleJsonLd, buildPageMeta } from '@valdevra-cms/seo';
import { paginateContentEntries } from '@valdevra-cms/shared';

export interface CreateCmsEndpointsOptions {
  appName?: string;
  routing?: string;
  target?: string;
  vwfApp?: VwfApplication;
  getKernel?: () => HeadlessValdevraKernel | null;
  startedAtMs?: number;
  onRequest?: () => void;
  getRequestsServed?: () => number;
  enableContentMutations?: boolean;
  baseUrl?: string;
}

export const HealthResponseSchema = v.object({
  ok: v.boolean(),
  status: v.enum(['healthy', 'degraded', 'unhealthy']),
  framework: v.string(),
  release: v.string(),
  sdkVersion: v.string(),
  uptimeSec: v.number(),
  requestsServed: v.number(),
  capabilities: v.array(v.string()),
});

export const RuntimeSummarySchema = v.object({
  appName: v.string(),
  framework: v.string(),
  release: v.string(),
  sdkVersion: v.string(),
  phase: v.string(),
  routing: v.string(),
  target: v.string(),
  capabilities: v.array(v.string()),
  modulesCount: v.number(),
  diServicesCount: v.number(),
});

export const ContentCreateInputSchema = v.object({
  typeId: v.string().trim().min(1).default('post'),
  title: v.string().trim().min(1).max(200),
  slug: v.string().trim().optional(),
  status: v.enum(['draft', 'published', 'scheduled', 'archived']).optional(),
  fields: v.record(v.unknown()).optional(),
});

export function createCmsEndpoints(
  options: CreateCmsEndpointsOptions = {}
): EndpointDefinition<any, any, any, any>[] {
  const startedAtMs = options.startedAtMs ?? Date.now();
  const appName = options.appName ?? 'valdevracms';
  const routing = options.routing ?? 'declarative';
  const target = options.target ?? 'node';
  const baseUrl = options.baseUrl ?? 'https://example.com';

  let localRequests = 0;
  const recordRequest = () => {
    localRequests += 1;
    options.onRequest?.();
    return options.getRequestsServed ? options.getRequestsServed() : localRequests;
  };

  const resolveApp = (): VwfApplication | undefined => {
    if (options.vwfApp) return options.vwfApp;
    return options.getKernel?.()?.getValdevraCoreApp();
  };

  const endpoints: EndpointDefinition<any, any, any, any>[] = [
    defineEndpoint({
      id: 'health',
      method: 'GET',
      path: '/api/health',
      summary: 'Evaluate live Valdevra.js Pro server and kernel health',
      tags: ['System'],
      responseSchema: HealthResponseSchema,
      handler: async () => {
        const requestsServed = recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (kernel && !kernel.getSnapshot().booted) {
          await kernel.boot();
        }
        const app = resolveApp();
        const health = app
          ? await app.checkHealth()
          : { healthy: true, status: 'healthy' as const };
        return {
          ok: health.healthy,
          status: health.status,
          framework: 'Valdevra.js Pro',
          release: VALDEVRA_RELEASE,
          sdkVersion: VALDEVRA_SDK_VERSION,
          uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
          requestsServed,
          capabilities: app ? app.getCapabilities().map((c) => c.id) : [],
        };
      },
    }),
    defineEndpoint({
      id: 'cmsRuntime',
      method: 'GET',
      path: '/api/cms/runtime',
      summary: 'Inspect ValdevraCMS Pro Valdevra.js runtime state and capabilities',
      tags: ['CMS'],
      responseSchema: RuntimeSummarySchema,
      handler: async () => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (kernel && !kernel.getSnapshot().booted) {
          await kernel.boot();
        }
        const app = resolveApp();
        const diag = app?.diagnose();
        return {
          appName,
          framework: 'Valdevra.js Pro',
          release: VALDEVRA_RELEASE,
          sdkVersion: VALDEVRA_SDK_VERSION,
          phase: diag?.phase ?? 'ready',
          routing,
          target,
          capabilities: diag ? diag.capabilities.map((c) => c.id) : [],
          modulesCount: diag ? diag.modules.length : 0,
          diServicesCount: app ? app.container.inspectGraph().length : 0,
        };
      },
    }),
    defineEndpoint({
      id: 'listCmsContent',
      method: 'GET',
      path: '/api/cms/content',
      summary: 'List published or filtered CMS content entries',
      tags: ['Content'],
      handler: async ({ query }) => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (!kernel) {
          return { items: [], total: 0, page: 1, pageSize: 10, totalPages: 1 };
        }
        if (!kernel.getSnapshot().booted) {
          await kernel.boot();
        }
        const typeId = query.type || '*';
        const allowedStatuses = new Set(['published', 'draft', 'scheduled', 'archived', 'all']);
        const rawStatus = typeof query.status === 'string' ? query.status.trim().toLowerCase() : '';
        const status = (allowedStatuses.has(rawStatus) ? rawStatus : 'published') as
          | 'published'
          | 'draft'
          | 'all';
        const items = await kernel.queryContent(typeId, {
          status,
          search: query.search || undefined,
          slug: query.slug || undefined,
        });
        const rawPage = Number(query.page ?? 1);
        const rawPageSize = Number(query.pageSize ?? 20);
        const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(Math.floor(rawPage), 10_000) : 1;
        const pageSize =
          Number.isFinite(rawPageSize) && rawPageSize >= 1 ? Math.min(Math.floor(rawPageSize), 100) : 20;
        return paginateContentEntries(items, {
          page,
          pageSize,
        });
      },
    }),
    defineEndpoint({
      id: 'getCmsContentById',
      method: 'GET',
      path: '/api/cms/content/:id',
      summary: 'Retrieve a single CMS content entry by ID or slug with SEO metadata',
      tags: ['Content'],
      handler: async ({ params }) => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (!kernel) {
          return { found: false, entry: null };
        }
        if (!kernel.getSnapshot().booted) {
          await kernel.boot();
        }
        let raw = params.id ?? '';
        try {
          raw = decodeURIComponent(raw);
        } catch {
          // Leave malformed percent-encoding as-is so lookup returns 404/not-found cleanly.
        }
        const byId = await kernel.getContentService().getById(raw);
        const entry =
          byId ??
          (await kernel.getContentService().getBySlug(raw.startsWith('/') ? raw : `/${raw}`)) ??
          (await kernel.getContentService().getBySlug(raw));
        if (!entry) {
          return { found: false, entry: null };
        }
        const site = kernel.getSiteSettings();
        return {
          found: true,
          entry,
          seo: buildPageMeta({ entry, siteTitle: site.siteTitle, tagline: site.tagline, baseUrl }),
          jsonLd: buildArticleJsonLd({ entry, siteName: site.siteTitle, baseUrl }),
        };
      },
    }),
    defineEndpoint({
      id: 'listCmsContentTypes',
      method: 'GET',
      path: '/api/cms/content-types',
      summary: 'List registered CMS content type schemas',
      tags: ['Content'],
      handler: async () => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (!kernel) return { contentTypes: [] };
        if (!kernel.getSnapshot().booted) await kernel.boot();
        return { contentTypes: kernel.getContentTypeRegistry().list() };
      },
    }),
    defineEndpoint({
      id: 'listCmsMedia',
      method: 'GET',
      path: '/api/cms/media',
      summary: 'List media library descriptors',
      tags: ['Media'],
      handler: async () => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (!kernel) return { media: [] };
        if (!kernel.getSnapshot().booted) await kernel.boot();
        return { media: await kernel.getMediaService().list() };
      },
    }),
    defineEndpoint({
      id: 'listCmsMenus',
      method: 'GET',
      path: '/api/cms/menus',
      summary: 'List navigation menus (optionally filtered by location)',
      tags: ['Navigation'],
      handler: async ({ query }) => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (!kernel) return { menus: [] };
        if (!kernel.getSnapshot().booted) await kernel.boot();
        if (query.location) {
          const match = kernel.getMenuManager().getByLocation(query.location);
          return { menus: match ? [match] : [] };
        }
        return { menus: kernel.getMenuManager().list() };
      },
    }),
    defineEndpoint({
      id: 'getCmsSettings',
      method: 'GET',
      path: '/api/cms/settings',
      summary: 'Read public CMS site configuration',
      tags: ['Config'],
      handler: async () => {
        recordRequest();
        const kernel = options.getKernel?.() ?? null;
        if (!kernel) {
          return {
            siteTitle: appName,
            tagline: 'Powered by Valdevra.js',
            defaultLocale: 'en',
            postsPerPage: 10,
            maintenanceMode: false,
          };
        }
        if (!kernel.getSnapshot().booted) await kernel.boot();
        return kernel.getSiteSettings();
      },
    }),
  ];

  if (options.enableContentMutations) {
    endpoints.push(
      defineEndpoint({
        id: 'createCmsContent',
        method: 'POST',
        path: '/api/cms/content',
        summary: 'Create or save a CMS content entry',
        tags: ['Content'],
        statusCode: 201,
        requestSchema: ContentCreateInputSchema,
        handler: async ({ body }) => {
          recordRequest();
          const kernel = options.getKernel?.() ?? null;
          if (!kernel) {
            throw new Error('CMS kernel is not configured for mutations.');
          }
          if (!kernel.getSnapshot().booted) await kernel.boot();
          const saved = await kernel.saveContent({
            typeId: body.typeId,
            title: body.title,
            slug: body.slug,
            status: body.status ?? 'draft',
            fields: body.fields ?? {},
          });
          return { entry: saved };
        },
      })
    );
  }

  return endpoints;
}
