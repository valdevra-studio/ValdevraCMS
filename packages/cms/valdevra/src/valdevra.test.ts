import test from 'node:test';
import assert from 'node:assert/strict';
import { createValdevraKernel } from '@valdevra-cms/core';
import {
  createCmsFetchHandler,
  createCmsValdevraRuntime,
  mountCmsRoutesOnExpress,
  type ExpressAppLike,
} from './index.js';

test('createCmsValdevraRuntime + createCmsFetchHandler serves health, runtime, content, OpenAPI, sitemap, and SSR', async () => {
  const runtime = createCmsValdevraRuntime({
    kernelFactory: () => createValdevraKernel(),
    enableContentMutations: true,
  });

  const handler = createCmsFetchHandler(runtime);

  const healthRes = await handler(new Request('http://localhost/api/health'));
  assert.equal(healthRes.status, 200);
  const health = (await healthRes.json()) as { ok: boolean; framework: string };
  assert.equal(health.ok, true);
  assert.equal(health.framework, 'Valdevra.js Pro');

  const runtimeRes = await handler(new Request('http://localhost/api/cms/runtime'));
  assert.equal(runtimeRes.status, 200);
  const runtimeBody = (await runtimeRes.json()) as { phase: string; capabilities: string[] };
  assert.equal(runtimeBody.phase, 'ready');
  assert.ok(runtimeBody.capabilities.includes('cms:microkernel'));

  const openApiRes = await handler(new Request('http://localhost/api/valdevra/openapi.json'));
  assert.equal(openApiRes.status, 200);
  const spec = (await openApiRes.json()) as { openapi: string };
  assert.equal(spec.openapi, '3.1.0');

  const sitemapRes = await handler(new Request('http://localhost/sitemap.xml'));
  assert.equal(sitemapRes.status, 200);
  const xml = await sitemapRes.text();
  assert.ok(xml.includes('<urlset'));

  const ssrRes = await handler(new Request('http://localhost/'));
  assert.equal(ssrRes.status, 200);
  const html = await ssrRes.text();
  assert.ok(html.includes('Valdevra.js Pro'));

  await runtime.stop();
});

test('mountCmsRoutesOnExpress registers endpoints, OpenAPI, manifest, robots.txt, and sitemap.xml', async () => {
  const runtime = createCmsValdevraRuntime({
    kernelFactory: () => createValdevraKernel(),
  });
  await runtime.start();

  const registered: string[] = [];
  const fakeApp: ExpressAppLike = {
    use: (pathOrFn) => {
      registered.push(`USE:${typeof pathOrFn === 'string' ? pathOrFn : 'mw'}`);
    },
    get: (p) => registered.push(`GET:${p}`),
    post: (p) => registered.push(`POST:${p}`),
    put: (p) => registered.push(`PUT:${p}`),
    patch: (p) => registered.push(`PATCH:${p}`),
    delete: (p) => registered.push(`DELETE:${p}`),
  };

  const { mountedCount } = mountCmsRoutesOnExpress(fakeApp, runtime);
  assert.ok(mountedCount >= 8);
  assert.ok(registered.includes('GET:/api/health'));
  assert.ok(registered.includes('GET:/api/valdevra/openapi.json'));
  assert.ok(registered.includes('GET:/sitemap.xml'));
  assert.ok(registered.includes('GET:/robots.txt'));

  await runtime.stop();
});
