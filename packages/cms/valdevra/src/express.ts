import { v } from '@valdevra/core';
import { mountEndpoints, type ValdevraRequest } from '@valdevra/server';
import { renderCmsNativePageDocument, streamCmsPageView } from '@valdevra-cms/api';
import { buildRobotsTxt, buildSitemapXml } from '@valdevra-cms/seo';
import type { CmsValdevraRuntime } from './runtime.js';

export interface ExpressRequestLike {
  method: string;
  path: string;
  baseUrl?: string;
  protocol?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query: Record<string, unknown>;
  params?: Record<string, string>;
  ip?: string;
  app: { get: (setting: string) => unknown };
  get: (headerName: string) => string | undefined;
}

export interface ExpressResponseLike {
  headersSent?: boolean;
  setHeader: (name: string, value: string) => unknown;
  status: (code: number) => ExpressResponseLike;
  json: (body: unknown) => unknown;
  type: (contentType: string) => ExpressResponseLike;
  send: (body: unknown) => unknown;
  write?: (chunk: string) => unknown;
  flushHeaders?: () => void;
  end: () => unknown;
}

export type ExpressNextLike = (err?: unknown) => void;

export type ExpressMiddlewareLike = (
  req: ExpressRequestLike,
  res: ExpressResponseLike,
  next: ExpressNextLike
) => unknown;

export interface ExpressAppLike {
  use: (pathOrMiddleware: string | ExpressMiddlewareLike, ...handlers: ExpressMiddlewareLike[]) => unknown;
  get: (path: string, handler: (req: ExpressRequestLike, res: ExpressResponseLike) => unknown) => unknown;
  post: (path: string, handler: (req: ExpressRequestLike, res: ExpressResponseLike) => unknown) => unknown;
  put: (path: string, handler: (req: ExpressRequestLike, res: ExpressResponseLike) => unknown) => unknown;
  patch: (path: string, handler: (req: ExpressRequestLike, res: ExpressResponseLike) => unknown) => unknown;
  delete: (path: string, handler: (req: ExpressRequestLike, res: ExpressResponseLike) => unknown) => unknown;
}

export interface MountCmsExpressOptions {
  jsonMiddleware?: ExpressMiddlewareLike;
  sitemapFallbackUrls?: readonly string[];
}

export function resolveExpressOrigin(req: ExpressRequestLike): string {
  const trustProxy = Boolean(req.app.get('trust proxy'));
  const forwardedHost = trustProxy
    ? req.get('x-forwarded-host')?.split(',')[0]?.trim()
    : undefined;
  const rawHost = forwardedHost || req.get('host') || 'localhost:3000';
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:3000';
  const protocol = req.protocol === 'https' ? 'https' : 'http';
  return `${protocol}://${safeHost}`;
}

export function createExpressPipelineMiddleware(runtime: CmsValdevraRuntime): ExpressMiddlewareLike {
  return (req, res, next) => {
    const valdevraReq: ValdevraRequest = {
      method: (req.method.toUpperCase() as ValdevraRequest['method']) || 'GET',
      path: `${req.baseUrl ?? ''}${req.path}` || req.path,
      headers: Object.fromEntries(
        Object.entries(req.headers).map(([k, val]) => [
          k,
          Array.isArray(val) ? val.join(', ') : val ?? '',
        ])
      ),
      body: req.body,
      query: Object.fromEntries(
        Object.entries(req.query).map(([k, val]) => [k, typeof val === 'string' ? val : ''])
      ),
      ip: req.ip,
    };

    void runtime.pipeline
      .handle(valdevraReq)
      .then((result) => {
        for (const [k, val] of Object.entries(result.response.headers)) {
          if (!res.headersSent) {
            res.setHeader(k, val);
          }
        }
        if (result.response.status === 204) {
          res.status(204).end();
          return;
        }
        if (result.response.status >= 400) {
          res
            .status(result.response.status)
            .json(result.response.body ?? { error: 'Request rejected' });
          return;
        }
        next();
      })
      .catch(next);
  };
}

const DEFAULT_SITEMAP_URLS = [
  '/',
  '/about',
  '/archive/post',
  '/search',
  '/posts/swiss-grid-systems',
  '/posts/fault-isolated-plugin-slots',
  '/posts/chrono-meridian-echoes-of-glass',
  '/posts/aetherbook-x16-oled-studio',
  '/posts/solar-horizon-film-review',
  '/posts/kinoframe-fx-c-camera-review',
  '/posts/monolith-planar-7-review',
  '/posts/obsidian-75-cnc-keyboard-review',
];

export function mountCmsRoutesOnExpress(
  app: ExpressAppLike,
  runtime: CmsValdevraRuntime,
  options: MountCmsExpressOptions = {}
): { mountedCount: number } {
  if (options.jsonMiddleware) {
    app.use('/api', options.jsonMiddleware);
  }
  app.use('/api', createExpressPipelineMiddleware(runtime));

  const mountedCount = mountEndpoints(app as never, runtime.endpoints);

  app.get('/api/valdevra/manifest', (_req, res) => {
    res.json({
      manifest: runtime.manifest.getManifest(),
      diGraph: runtime.vwfApp.container.inspectGraph(),
      serviceContainerGraph: runtime.serviceContainer.inspectGraph(),
      mountedEndpoints: mountedCount,
    });
  });

  app.get('/api/valdevra/openapi.json', (req, res) => {
    res.json(runtime.manifest.buildOpenApi(resolveExpressOrigin(req)));
  });

  app.get('/api/valdevra/sdk.ts', (req, res) => {
    res.type('text/plain').send(runtime.manifest.buildTypeScriptSdk(resolveExpressOrigin(req)));
  });

  const SsrRequestSchema = v.object({
    path: v.string().trim().min(1).max(200),
    paramId: v.string().trim().max(80).optional(),
    params: v.record(v.string()).optional(),
  });

  const isSafeSsrPath = (rawPath: string): boolean => {
    const hasControlChars = Array.from(rawPath).some((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 || code === 127;
    });
    return rawPath.startsWith('/') && !rawPath.includes('..') && !rawPath.includes('\\') && !hasControlChars;
  };

  app.post('/api/valdevra/ssr', async (req, res) => {
    const parsed = SsrRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SSR request', issues: parsed.errors });
      return;
    }
    const rawPath = parsed.data.path;
    if (!isSafeSsrPath(rawPath)) {
      res.status(400).json({ error: 'Invalid SSR route path' });
      return;
    }
    const params: Record<string, string> = {
      ...(parsed.data.paramId
        ? { id: parsed.data.paramId, slug: parsed.data.paramId }
        : {}),
      ...(parsed.data.params ?? {}),
    };
    const rendered = await runtime.appCompiler.renderPage(rawPath, params);
    res.setHeader('x-valdevra-renderer', 'valdevra-view');
    res.json(rendered);
  });

  app.get('/api/valdevra/ssr/native', async (req, res) => {
    const targetPath = typeof req.query.path === 'string' && req.query.path.trim() ? req.query.path.trim() : '/';
    if (!isSafeSsrPath(targetPath)) {
      res.status(400).json({ error: 'Invalid SSR route path' });
      return;
    }
    const queryObj: Record<string, string> = {};
    for (const [k, val] of Object.entries(req.query)) {
      if (k !== 'path' && typeof val === 'string') {
        queryObj[k] = val;
      }
    }
    const rendered = await renderCmsNativePageDocument(
      targetPath,
      { appName: runtime.appName, vwfApp: runtime.vwfApp, getKernel: runtime.getKernel },
      queryObj
    );
    res.setHeader('x-valdevra-renderer', 'native-view');
    res
      .status(rendered.status)
      .type('text/html; charset=utf-8')
      .send(rendered.html);
  });

  app.get('/api/valdevra/ssr/stream', async (req, res) => {
    const targetPath = typeof req.query.path === 'string' && req.query.path.trim() ? req.query.path.trim() : '/';
    if (!isSafeSsrPath(targetPath)) {
      res.status(400).json({ error: 'Invalid SSR route path' });
      return;
    }
    const queryObj: Record<string, string> = {};
    for (const [k, val] of Object.entries(req.query)) {
      if (k !== 'path' && typeof val === 'string') {
        queryObj[k] = val;
      }
    }
    const { stream, status } = await streamCmsPageView(
      targetPath,
      { appName: runtime.appName, vwfApp: runtime.vwfApp, getKernel: runtime.getKernel },
      queryObj,
      { hydrationMarkers: true }
    );
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    const canStream = typeof res.write === 'function';
    if (canStream) {
      res.setHeader('x-valdevra-renderer', 'native-view-stream');
      res.status(status).type('text/html; charset=utf-8');
      res.flushHeaders?.();
    }
    const chunks: string[] = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        if (canStream && res.write) {
          res.write(text);
        } else {
          chunks.push(text);
        }
      }
      const tail = decoder.decode();
      if (tail) {
        if (canStream && res.write) {
          res.write(tail);
        } else {
          chunks.push(tail);
        }
      }
      if (canStream) {
        res.end();
      } else {
        res.setHeader('x-valdevra-renderer', 'native-view-stream');
        res
          .status(status)
          .type('text/html; charset=utf-8')
          .send(chunks.join(''));
      }
    } finally {
      reader.releaseLock();
    }
  });

  app.get('/robots.txt', (req, res) => {
    const base = resolveExpressOrigin(req);
    res
      .type('text/plain')
      .send(buildRobotsTxt({ baseUrl: base, disallowPaths: ['/admin', '/api'] }));
  });

  app.get('/sitemap.xml', async (req, res) => {
    const base = resolveExpressOrigin(req);
    const kernel = runtime.getKernel();
    if (kernel && !kernel.getSnapshot().booted) {
      await kernel.boot();
    }
    const entries = kernel ? await kernel.queryContent('*', { status: 'published' }) : [];
    const fallback = options.sitemapFallbackUrls ?? DEFAULT_SITEMAP_URLS;
    const xml = buildSitemapXml({
      baseUrl: base,
      entries,
      additionalPaths: fallback,
    });
    res.type('application/xml').send(xml);
  });

  return { mountedCount };
}
