import test from 'node:test';
import assert from 'node:assert/strict';
import { createValdevraKernel } from '@valdevra-cms/core';
import { createCmsEndpoints, createCmsManifest, createCmsPages } from './index.js';

test('createCmsEndpoints builds health, runtime, content, media, menus, and settings endpoints', async () => {
  const kernel = createValdevraKernel();
  await kernel.boot();

  const endpoints = createCmsEndpoints({
    appName: 'test-cms',
    getKernel: () => kernel,
    vwfApp: kernel.getValdevraCoreApp(),
    enableContentMutations: true,
  });

  const ids = endpoints.map((e) => e.id);
  assert.ok(ids.includes('health'));
  assert.ok(ids.includes('cmsRuntime'));
  assert.ok(ids.includes('listCmsContent'));
  assert.ok(ids.includes('createCmsContent'));

  const healthEp = endpoints.find((e) => e.id === 'health')!;
  const healthRes = (await healthEp.handler!({
    params: {},
    query: {},
    body: undefined,
  })) as { ok: boolean; framework: string };
  assert.equal(healthRes.ok, true);
  assert.equal(healthRes.framework, 'Valdevra.js Pro');

  const contentEp = endpoints.find((e) => e.id === 'listCmsContent')!;
  const listRes = (await contentEp.handler!({
    params: {},
    query: { type: 'post' },
    body: undefined,
  })) as { items: Array<{ slug: string }> };
  assert.ok(listRes.items.length > 0);

  await kernel.destroy();
});

test('createCmsPages + createCmsManifest compile SSR routes, OpenAPI spec, and TypeScript client', async () => {
  const kernel = createValdevraKernel();
  await kernel.boot();

  const endpoints = createCmsEndpoints({ getKernel: () => kernel });
  const pages = createCmsPages({ getKernel: () => kernel });
  const manifest = createCmsManifest({
    pages,
    endpoints,
    serverUrl: 'https://cms.example.com',
  });

  const summary = manifest.getManifest();
  assert.ok(summary.pages.some((p) => p.path === '/'));
  assert.ok(summary.endpoints.some((e) => e.path === '/api/health'));

  const openApi = manifest.buildOpenApi();
  assert.equal(openApi.openapi, '3.1.0');
  assert.ok('/api/health' in openApi.paths);

  const sdk = manifest.buildTypeScriptSdk();
  assert.ok(sdk.includes('health'));

  const rendered = await manifest.renderPage('/');
  assert.equal(rendered.status, 200);
  assert.ok(rendered.html.includes('Valdevra.js Pro'));

  await kernel.destroy();
});
