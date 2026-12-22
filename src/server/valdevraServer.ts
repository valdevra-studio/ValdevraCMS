import express, { type Express } from 'express';
import {
  CMS_SERVER_META_TOKEN,
  CMS_SERVER_METRICS_TOKEN,
  createCmsValdevraRuntime,
  mountCmsRoutesOnExpress,
  type CmsServerMeta,
  type ExpressAppLike,
  type ExpressMiddlewareLike,
} from '@valdevra-cms/valdevra';
import valdevraConfig from '../../valdevra.config.ts';

export { CMS_SERVER_META_TOKEN, CMS_SERVER_METRICS_TOKEN, type CmsServerMeta };

export async function createCmsValdevraServerRuntime() {
  const runtime = createCmsValdevraRuntime({
    config: valdevraConfig,
  });

  await runtime.start();

  function mountRoutesOnExpress(app: Express) {
    return mountCmsRoutesOnExpress(app as unknown as ExpressAppLike, runtime, {
      jsonMiddleware: express.json({ limit: '2mb' }) as unknown as ExpressMiddlewareLike,
    });
  }

  return {
    vwfApp: runtime.vwfApp,
    logger: runtime.logger,
    tracer: runtime.tracer,
    metrics: runtime.metrics,
    serviceContainer: runtime.serviceContainer,
    endpoints: runtime.endpoints,
    pages: runtime.pages,
    appCompiler: runtime.appCompiler,
    pipeline: runtime.pipeline,
    startedAtMs: runtime.startedAtMs,
    getKernel: runtime.getKernel,
    mountRoutesOnExpress,
  };
}
