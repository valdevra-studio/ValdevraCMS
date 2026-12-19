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
  type InjectionToken,
  type ServiceContainer,
  type ValdevraUserConfig,
  type VwfApplication,
} from '@valdevra/core';
import {
  cors,
  createPipeline,
  rateLimit,
  requestId,
  securityHeaders,
  type EndpointDefinition,
  type PageDefinition,
} from '@valdevra/server';
import {
  createCmsEndpoints,
  createCmsManifest,
  createCmsPages,
} from '@valdevra-cms/api';
import type { HeadlessValdevraKernel } from '@valdevra-cms/core';

export interface CmsServerMeta {
  appName: string;
  framework: string;
  release: string;
  sdkVersion: string;
  startedAt: string;
}

export const CMS_SERVER_META_TOKEN: InjectionToken<CmsServerMeta> =
  createToken<CmsServerMeta>('cms.server.meta');
export const CMS_SERVER_METRICS_TOKEN: InjectionToken<ReturnType<typeof createMetricsRegistry>> =
  createToken<ReturnType<typeof createMetricsRegistry>>('cms.server.metrics');

export interface CreateCmsValdevraRuntimeOptions {
  appName?: string;
  config?: Partial<ValdevraUserConfig>;
  kernel?: HeadlessValdevraKernel;
  kernelFactory?: () => HeadlessValdevraKernel;
  enableContentMutations?: boolean;
  baseUrl?: string;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

export interface CmsValdevraRuntime {
  readonly appName: string;
  readonly startedAtMs: number;
  readonly startedAt: string;
  readonly vwfApp: VwfApplication;
  readonly logger: ReturnType<typeof createLogger>;
  readonly tracer: ReturnType<typeof createTracer>;
  readonly metrics: ReturnType<typeof createMetricsRegistry>;
  readonly serviceContainer: ServiceContainer;
  readonly endpoints: EndpointDefinition<any, any, any, any>[];
  readonly pages: PageDefinition<any>[];
  readonly appCompiler: ReturnType<typeof createCmsManifest>['compiler'];
  readonly manifest: ReturnType<typeof createCmsManifest>;
  readonly pipeline: ReturnType<typeof createPipeline>;
  getKernel: () => HeadlessValdevraKernel | null;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

export function createCmsValdevraRuntime(
  options: CreateCmsValdevraRuntimeOptions = {}
): CmsValdevraRuntime {
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const appName = options.config?.appName ?? options.appName ?? 'valdevracms';
  const routing = options.config?.routing ?? 'declarative';
  const target = options.config?.target ?? 'node';

  const logger = createLogger({
    service: appName,
    minLevel: 'info',
  });
  const tracer = createTracer({ service: appName });
  const metrics = createMetricsRegistry();

  let kernelInstance: HeadlessValdevraKernel | null = options.kernel ?? null;
  const getKernel = (): HeadlessValdevraKernel | null => {
    if (!kernelInstance && options.kernelFactory) {
      kernelInstance = options.kernelFactory();
    }
    return kernelInstance;
  };

  const vwfApp = createValdevraApp({
    config: {
      appName,
      target,
      routing,
      plugins: {
        auth: true,
        cache: true,
        validation: true,
        telemetry: true,
        compression: false,
        realtime: true,
        openapi: true,
        di: true,
        ...(options.config?.plugins ?? {}),
      },
      ...(options.config ?? {}),
    },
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
        sdkVersion: '^1.1.0',
        provides: [CMS_SERVER_META_TOKEN, CMS_SERVER_METRICS_TOKEN],
        onInit(ctx) {
          ctx.container.registerValue(CMS_SERVER_META_TOKEN, {
            appName,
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

  const serviceContainer = createContainer()
    .registerValue(CMS_SERVER_META_TOKEN, {
      appName,
      framework: 'Valdevra.js Pro',
      release: VALDEVRA_RELEASE,
      sdkVersion: VALDEVRA_SDK_VERSION,
      startedAt,
    })
    .registerValue(CMS_SERVER_METRICS_TOKEN, metrics);

  let requestsServed = 0;

  const endpoints = createCmsEndpoints({
    appName,
    routing,
    target,
    vwfApp,
    getKernel,
    startedAtMs,
    enableContentMutations: options.enableContentMutations,
    baseUrl: options.baseUrl,
    onRequest: () => {
      requestsServed += 1;
      metrics.increment('server.requests');
    },
    getRequestsServed: () => requestsServed,
  });

  const pages = createCmsPages({
    appName,
    vwfApp,
    getKernel,
  });

  const manifest = createCmsManifest({
    title: 'ValdevraCMS Pro API (Valdevra.js)',
    version: VALDEVRA_RELEASE,
    serverUrl: options.baseUrl,
    pages,
    endpoints,
  });

  const pipeline = createPipeline()
    .use(requestId())
    .use(securityHeaders({ frameOptions: 'SAMEORIGIN' }))
    .use(cors())
    .use(
      rateLimit({
        windowMs: options.rateLimitWindowMs ?? 60_000,
        max: options.rateLimitMax ?? 300,
      })
    )
    .use(vwfApp.createRequestScopeMiddleware());

  let startPromise: Promise<void> | null = null;

  async function start(): Promise<void> {
    if (vwfApp.getPhase() === 'ready') {
      const k = getKernel();
      if (k && !k.getSnapshot().booted) {
        await k.boot();
      }
      return;
    }
    if (!startPromise) {
      startPromise = (async () => {
        if (vwfApp.getPhase() === 'idle' || vwfApp.getPhase() === 'stopped') {
          await vwfApp.start();
        }
        const k = getKernel();
        if (k && !k.getSnapshot().booted) {
          await k.boot();
        }
      })();
    }
    try {
      await startPromise;
    } finally {
      startPromise = null;
    }
  }

  async function stop(): Promise<void> {
    const k = kernelInstance;
    if (k && k.getSnapshot().booted) {
      await k.destroy();
    }
    if (vwfApp.getPhase() !== 'idle' && vwfApp.getPhase() !== 'stopped') {
      await vwfApp.stop();
    }
  }

  return {
    appName,
    startedAtMs,
    startedAt,
    vwfApp,
    logger,
    tracer,
    metrics,
    serviceContainer,
    endpoints,
    pages,
    appCompiler: manifest.compiler,
    manifest,
    pipeline,
    getKernel,
    start,
    stop,
  };
}
