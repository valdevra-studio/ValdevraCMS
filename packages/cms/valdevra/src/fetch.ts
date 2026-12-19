import { VALDEVRA_RELEASE } from '@valdevra/core';
import { createFetchHandler, type FetchHandlerOptions } from '@valdevra/server';
import { buildRobotsTxt, buildSitemapXml } from '@valdevra-cms/seo';
import type { CmsValdevraRuntime } from './runtime.js';

export interface CreateCmsFetchHandlerOptions
  extends Omit<FetchHandlerOptions, 'pages' | 'endpoints'> {
  baseUrl?: string;
}

export function createCmsFetchHandler(
  runtime: CmsValdevraRuntime,
  options: CreateCmsFetchHandlerOptions = {}
): (request: Request) => Promise<Response> {
  const baseHandler = createFetchHandler({
    title: options.title ?? 'ValdevraCMS Pro API (Valdevra.js)',
    version: options.version ?? VALDEVRA_RELEASE,
    pages: runtime.pages,
    endpoints: runtime.endpoints,
    openApiPath: options.openApiPath ?? '/api/valdevra/openapi.json',
    ...options,
  });

  return async function handleCmsFetch(request: Request): Promise<Response> {
    await runtime.start();
    const url = new URL(request.url, 'http://localhost');
    const origin = options.baseUrl ?? (url.origin !== 'null' ? url.origin : 'https://example.com');

    if (request.method.toUpperCase() === 'GET') {
      if (url.pathname === '/api/valdevra/manifest') {
        return Response.json({
          manifest: runtime.manifest.getManifest(),
          diGraph: runtime.vwfApp.container.inspectGraph(),
          serviceContainerGraph: runtime.serviceContainer.inspectGraph(),
          mountedEndpoints: runtime.endpoints.length,
        });
      }

      if (url.pathname === '/api/valdevra/sdk.ts') {
        return new Response(runtime.manifest.buildTypeScriptSdk(origin), {
          status: 200,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        });
      }

      if (url.pathname === '/robots.txt') {
        return new Response(buildRobotsTxt({ baseUrl: origin }), {
          status: 200,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        });
      }

      if (url.pathname === '/sitemap.xml') {
        const k = runtime.getKernel();
        const entries = k ? await k.queryContent('*', { status: 'published' }) : [];
        const xml = buildSitemapXml({
          baseUrl: origin,
          entries,
          additionalPaths: ['/', '/about', '/archive/post', '/search'],
        });
        return new Response(xml, {
          status: 200,
          headers: { 'content-type': 'application/xml; charset=utf-8' },
        });
      }
    }

    return baseHandler(request);
  };
}
