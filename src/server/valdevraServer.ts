import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  VALDEVRA_RELEASE,
  VALDEVRA_SDK_VERSION,
  createContainer,
  createLogger,
  createMetricsRegistry,
  createToken,
  createTracer,
  createValdevraApp,
  defineModule,
  v,
} from '../../packages/core/src/index.ts';
import {
  compileAppRoutes,
  cors,
  createPipeline,
  defineEndpoint,
  definePage,
  escapeHtml,
  generateOpenApiSpec,
  generateTypeScriptClient,
  mountEndpoints,
  rateLimit,
  requestId,
  securityHeaders,
  type ValdevraRequest,
} from '../../packages/server/src/index.ts';
import valdevraConfig from '../../valdevra.config.ts';

export interface CmsServerMeta {
  appName: string;
  framework: string;
  release: string;
  sdkVersion: string;
  startedAt: string;
}

export const CMS_SERVER_META_TOKEN = createToken<CmsServerMeta>('cms.server.meta');
export const CMS_SERVER_METRICS_TOKEN = createToken<ReturnType<typeof createMetricsRegistry>>(
  'cms.server.metrics'
);

export async function createCmsValdevraServerRuntime() {
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const logger = createLogger({
    service: valdevraConfig.appName,
    minLevel: 'info',
  });
  const tracer = createTracer({ service: valdevraConfig.appName });
  const metrics = createMetricsRegistry();

  const vwfApp = createValdevraApp({
    config: valdevraConfig,
    sdkVersion: VALDEVRA_SDK_VERSION,
    logger,
  });

  vwfApp
    .registerCapability('cms:microkernel', {
      version: VALDEVRA_SDK_VERSION,
      provider: '@valdevra/core',
    })
    .registerCapability('cms:ssr-routes', {
      version: VALDEVRA_RELEASE,
      provider: '@valdevra/server',
    })
    .registerCapability('cms:openapi-codegen', {
      version: VALDEVRA_RELEASE,
      provider: '@valdevra/server',
    })
    .registerModule(
      defineModule({
        id: 'cms-server-core',
        version: VALDEVRA_RELEASE,
        sdkVersion: '^1.0.0',
        provides: [CMS_SERVER_META_TOKEN, CMS_SERVER_METRICS_TOKEN],
        onInit(ctx) {
          ctx.container.registerValue(CMS_SERVER_META_TOKEN, {
            appName: valdevraConfig.appName,
            framework: 'Valdevra.js Pro',
            release: VALDEVRA_RELEASE,
            sdkVersion: VALDEVRA_SDK_VERSION,
            startedAt,
          });
          ctx.container.registerValue(CMS_SERVER_METRICS_TOKEN, metrics);
        },
      })
    )
    .registerHealthCheck('vwf-kernel', () => ({
      ok: vwfApp.getPhase() === 'ready',
      detail: `phase=${vwfApp.getPhase()}`,
    }))
    .registerHealthCheck('telemetry-tracer', () => ({
      ok: true,
      detail: `traces=${tracer.getTraces().length}`,
    }));

  await vwfApp.start();

  const serviceContainer = createContainer()
    .registerValue(CMS_SERVER_META_TOKEN, {
      appName: valdevraConfig.appName,
      framework: 'Valdevra.js Pro',
      release: VALDEVRA_RELEASE,
      sdkVersion: VALDEVRA_SDK_VERSION,
      startedAt,
    })
    .registerValue(CMS_SERVER_METRICS_TOKEN, metrics);

  const HealthResponseSchema = v.object({
    ok: v.boolean(),
    status: v.enum(['healthy', 'degraded', 'unhealthy']),
    framework: v.string(),
    release: v.string(),
    sdkVersion: v.string(),
    uptimeSec: v.number(),
    requestsServed: v.number(),
    capabilities: v.array(v.string()),
  });

  const RuntimeSummarySchema = v.object({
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

  let requestsServed = 0;

  const endpoints = [
    defineEndpoint({
      id: 'health',
      method: 'GET',
      path: '/api/health',
      summary: 'Evaluate live Valdevra.js Pro server and kernel health',
      tags: ['System'],
      responseSchema: HealthResponseSchema,
      handler: async () => {
        requestsServed += 1;
        metrics.increment('server.requests');
        const health = await vwfApp.checkHealth();
        return {
          ok: health.healthy,
          status: health.status,
          framework: 'Valdevra.js Pro',
          release: VALDEVRA_RELEASE,
          sdkVersion: VALDEVRA_SDK_VERSION,
          uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
          requestsServed,
          capabilities: vwfApp.getCapabilities().map((c) => c.id),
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
      handler: () => {
        requestsServed += 1;
        metrics.increment('server.requests');
        const diag = vwfApp.diagnose();
        return {
          appName: valdevraConfig.appName,
          framework: 'Valdevra.js Pro',
          release: VALDEVRA_RELEASE,
          sdkVersion: VALDEVRA_SDK_VERSION,
          phase: diag.phase,
          routing: valdevraConfig.routing,
          target: valdevraConfig.target,
          capabilities: diag.capabilities.map((c) => c.id),
          modulesCount: diag.modules.length,
          diServicesCount: vwfApp.container.inspectGraph().length,
        };
      },
    }),
  ];

  const pages = [
    definePage({
      path: '/',
      title: 'ValdevraCMS Pro — Modular Microkernel CMS',
      description:
        'Enterprise microkernel Content Management System powered by Valdevra.js Pro.',
      loader: () => ({
        appName: valdevraConfig.appName,
        framework: 'Valdevra.js Pro',
        release: VALDEVRA_RELEASE,
      }),
      renderBody: (data) =>
        `<main><h1>${escapeHtml(data.appName)}</h1><p>Powered by ${escapeHtml(data.framework)} v${escapeHtml(data.release)}.</p></main>`,
    }),
    definePage({
      path: '/archive/:type',
      title: 'ValdevraCMS Pro — Content Archive',
      description: 'Browsable content archive powered by Valdevra.js Pro.',
      loader: ({ params }) => ({
        type: params.type ?? 'post',
      }),
      renderBody: (data) =>
        `<main><h1>Archive: ${escapeHtml(data.type)}</h1><p>Content index rendered by Valdevra.js Pro.</p></main>`,
    }),
    definePage({
      path: '/search',
      title: 'ValdevraCMS Pro — Search',
      description: 'Full-text editorial and product search powered by Valdevra.js Pro.',
      loader: ({ query }) => ({
        q: query.q ?? '',
      }),
      renderBody: (data) =>
        `<main><h1>Search</h1><p>Query: <code>${escapeHtml(data.q)}</code></p></main>`,
    }),
    definePage({
      path: '/about',
      title: 'ValdevraCMS Pro — About',
      description: 'Architecture and editorial ethos of ValdevraCMS Pro.',
      loader: () => ({
        section: 'about',
        framework: 'Valdevra.js Pro',
      }),
      renderBody: (data) =>
        `<main><h1>About ValdevraCMS Pro</h1><p>Microkernel CMS running on ${escapeHtml(data.framework)}.</p></main>`,
    }),
    definePage({
      path: '/posts/:slug',
      title: 'ValdevraCMS Pro — Article',
      description: 'Published editorial post or review rendered by Valdevra.js Pro.',
      loader: ({ params }) => ({
        slug: params.slug ?? '',
      }),
      renderBody: (data) =>
        `<main><h1>/posts/${escapeHtml(data.slug)}</h1><p>Published editorial entry rendered by Valdevra.js Pro.</p></main>`,
    }),
    definePage({
      path: '/:slug',
      title: 'ValdevraCMS Pro — Entry',
      description: 'Published editorial entry or page rendered by Valdevra.js Pro.',
      loader: ({ params }) => ({
        slug: params.slug ?? '',
      }),
      renderBody: (data) =>
        `<main><h1>/${escapeHtml(data.slug)}</h1><p>Published CMS entry rendered by Valdevra.js Pro.</p></main>`,
    }),
    definePage({
      path: '/admin',
      title: 'ValdevraCMS Pro — Admin Studio',
      description: 'Valdevra.js Pro CMS Administration Workspace.',
      loader: () => ({
        section: 'admin',
        phase: vwfApp.getPhase(),
      }),
      renderBody: (data) =>
        `<main><h1>Admin Studio</h1><p>Kernel phase: <code>${escapeHtml(data.phase)}</code></p></main>`,
    }),
    definePage({
      path: '/admin/*rest',
      title: 'ValdevraCMS Pro — Admin Studio',
      description: 'Valdevra.js Pro CMS Administration Workspace.',
      loader: ({ params }) => ({
        section: 'admin',
        subpath: params.rest ?? '',
        phase: vwfApp.getPhase(),
      }),
      renderBody: (data) =>
        `<main><h1>Admin Studio</h1><p>Route: <code>/admin/${escapeHtml(data.subpath)}</code> (${escapeHtml(data.phase)})</p></main>`,
    }),
  ];

  const appCompiler = compileAppRoutes(pages, endpoints);

  const pipeline = createPipeline()
    .use(requestId())
    .use(securityHeaders({ frameOptions: 'SAMEORIGIN' }))
    .use(cors())
    .use(rateLimit({ windowMs: 60_000, max: 300 }))
    .use(vwfApp.createRequestScopeMiddleware());

  function expressPipelineMiddleware(req: Request, res: Response, next: NextFunction) {
    const valdevraReq: ValdevraRequest = {
      method: (req.method.toUpperCase() as ValdevraRequest['method']) || 'GET',
      path: `${req.baseUrl}${req.path}` || req.path,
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

    void pipeline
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
          res.status(result.response.status).json(result.response.body ?? { error: 'Request rejected' });
          return;
        }
        next();
      })
      .catch(next);
  }

  function mountRoutesOnExpress(app: Express) {
    app.use('/api', express.json({ limit: '2mb' }));
    app.use('/api', expressPipelineMiddleware);

    const mountedCount = mountEndpoints(app, endpoints);

    function resolveServerOrigin(req: Request): string {
      const trustProxy = Boolean(req.app.get('trust proxy'));
      const forwardedHost = trustProxy
        ? req.get('x-forwarded-host')?.split(',')[0]?.trim()
        : undefined;
      const rawHost = forwardedHost || req.get('host') || 'localhost:3000';
      const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:3000';
      const protocol = req.protocol === 'https' ? 'https' : 'http';
      return `${protocol}://${safeHost}`;
    }

    app.get('/api/valdevra/manifest', (_req: Request, res: Response) => {
      res.json({
        manifest: appCompiler.getManifest(),
        diGraph: vwfApp.container.inspectGraph(),
        serviceContainerGraph: serviceContainer.inspectGraph(),
        mountedEndpoints: mountedCount,
      });
    });

    app.get('/api/valdevra/openapi.json', (req: Request, res: Response) => {
      const spec = generateOpenApiSpec({
        title: 'ValdevraCMS Pro API (Valdevra.js)',
        version: VALDEVRA_RELEASE,
        serverUrl: resolveServerOrigin(req),
        endpoints,
      });
      res.json(spec);
    });

    app.get('/api/valdevra/sdk.ts', (req: Request, res: Response) => {
      const spec = generateOpenApiSpec({
        title: 'ValdevraCMS Pro API (Valdevra.js)',
        version: VALDEVRA_RELEASE,
        serverUrl: resolveServerOrigin(req),
        endpoints,
      });
      res.type('text/plain').send(generateTypeScriptClient(spec, endpoints));
    });

    const SsrRequestSchema = v.object({
      path: v.string().trim().min(1).max(200),
      paramId: v.string().trim().max(80).optional(),
    });

    app.post('/api/valdevra/ssr', async (req: Request, res: Response) => {
      const parsed = SsrRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid SSR request', issues: parsed.errors });
        return;
      }
      const params: Record<string, string> = parsed.data.paramId
        ? { id: parsed.data.paramId }
        : {};
      const rendered = await appCompiler.renderPage(parsed.data.path, params);
      res.json(rendered);
    });

    app.get('/robots.txt', (req: Request, res: Response) => {
      const base = resolveServerOrigin(req);
      res
        .type('text/plain')
        .send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${base}/sitemap.xml\n`);
    });

    app.get('/sitemap.xml', (req: Request, res: Response) => {
      const base = resolveServerOrigin(req);
      const urls = [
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
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map((u) => `  <url><loc>${escapeHtml(`${base}${u}`)}</loc></url>`),
        '</urlset>',
      ].join('\n');
      res.type('application/xml').send(xml);
    });

    return { mountedCount };
  }

  return {
    vwfApp,
    logger,
    tracer,
    metrics,
    serviceContainer,
    endpoints,
    pages,
    appCompiler,
    pipeline,
    mountRoutesOnExpress,
  };
}
