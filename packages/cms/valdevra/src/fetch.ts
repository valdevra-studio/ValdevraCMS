import { VALDEVRA_RELEASE } from '@valdevra/core';
import { createFetchHandler, type FetchHandlerOptions } from '@valdevra/server';
import { renderCmsNativePageDocument, streamCmsPageView } from '@valdevra-cms/api';
import { buildRobotsTxt, buildSitemapXml } from '@valdevra-cms/seo';
import type { CmsValdevraRuntime } from './runtime.js';

export interface CreateCmsFetchHandlerOptions
  extends Omit<FetchHandlerOptions, 'pages' | 'endpoints'> {
  baseUrl?: string;
}

function isSafeSsrPath(rawPath: string): boolean {
  const hasControlChars = Array.from(rawPath).some((ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127;
  });
  return rawPath.startsWith('/') && !rawPath.includes('..') && !rawPath.includes('\\') && !hasControlChars;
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

      if (url.pathname === '/api/valdevra/ssr/native') {
        const targetPath = url.searchParams.get('path') ?? '/';
        if (!isSafeSsrPath(targetPath)) {
          return Response.json({ error: 'Invalid SSR route path' }, { status: 400 });
        }
        const queryObj: Record<string, string> = {};
        url.searchParams.forEach((val, key) => {
          if (key !== 'path') queryObj[key] = val;
        });
        const rendered = await renderCmsNativePageDocument(
          targetPath,
          { appName: runtime.appName, vwfApp: runtime.vwfApp, getKernel: runtime.getKernel },
          queryObj
        );
        return new Response(rendered.html, {
          status: rendered.status,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'x-valdevra-renderer': 'native-view',
          },
        });
      }

      if (url.pathname === '/api/valdevra/ssr/stream') {
        const targetPath = url.searchParams.get('path') ?? '/';
        if (!isSafeSsrPath(targetPath)) {
          return Response.json({ error: 'Invalid SSR route path' }, { status: 400 });
        }
        const queryObj: Record<string, string> = {};
        url.searchParams.forEach((val, key) => {
          if (key !== 'path') queryObj[key] = val;
        });
        const { stream, status } = await streamCmsPageView(
          targetPath,
          { appName: runtime.appName, vwfApp: runtime.vwfApp, getKernel: runtime.getKernel },
          queryObj,
          { hydrationMarkers: true }
        );
        return new Response(stream, {
          status,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'x-valdevra-renderer': 'native-view-stream',
          },
        });
      }

      if (url.pathname === '/robots.txt') {
        return new Response(
          buildRobotsTxt({ baseUrl: origin, disallowPaths: ['/admin', '/api'] }),
          {
            status: 200,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          }
        );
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

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const headersRecord: Record<string, string> = {};
      request.headers.forEach((value, key) => {
        headersRecord[key] = value;
      });
      const queryRecord: Record<string, string> = {};
      url.searchParams.forEach((value, key) => {
        queryRecord[key] = value;
      });
      const pipelineResult = await runtime.pipeline.handle({
        method: (request.method.toUpperCase() || 'GET') as
          | 'GET'
          | 'POST'
          | 'PUT'
          | 'PATCH'
          | 'DELETE'
          | 'OPTIONS'
          | 'HEAD',
        path: url.pathname,
        headers: headersRecord,
        query: queryRecord,
        ip: headersRecord['x-forwarded-for']?.split(',')[0]?.trim(),
      });

      if (pipelineResult.response.status === 204) {
        return new Response(null, {
          status: 204,
          headers: pipelineResult.response.headers,
        });
      }
      if (pipelineResult.response.status >= 400) {
        return new Response(
          JSON.stringify(pipelineResult.response.body ?? { error: 'Request rejected' }),
          {
            status: pipelineResult.response.status,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              ...pipelineResult.response.headers,
            },
          }
        );
      }

      const upstream = await baseHandler(request);
      const mergedHeaders = new Headers(upstream.headers);
      for (const [k, val] of Object.entries(pipelineResult.response.headers)) {
        if (!mergedHeaders.has(k)) {
          mergedHeaders.set(k, val);
        }
      }
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: mergedHeaders,
      });
    }

    return baseHandler(request);
  };
}
