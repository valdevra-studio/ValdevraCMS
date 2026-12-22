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

  const postRendered = await manifest.renderPage('/posts/swiss-grid-systems');
  assert.equal(postRendered.status, 200);
  assert.ok(postRendered.html.includes('Swiss Grid Systems'));
  assert.ok(postRendered.html.includes('application/ld+json'));

  const aboutRendered = await manifest.renderPage('/about');
  assert.equal(aboutRendered.status, 200);
  assert.ok(aboutRendered.html.includes('Valdevra'));

  const {
    renderCmsNativePageDocument,
    renderSsrBlocksToHtml,
    renderSsrBlocksToStream,
    renderSsrBlockView,
    sanitizeSsrUrl,
    streamCmsPageView,
  } = await import('./index.js');
  assert.equal(sanitizeSsrUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSsrUrl('/assets/images/demo.jpg'), '/assets/images/demo.jpg');
  const richBlocks = [
    { id: 'b1', type: 'callout', data: { variant: 'spoiler', title: 'Ending', text: 'Revealed <script>' } },
    { id: 'b2', type: 'table', data: { caption: 'Bench', headers: ['Metric', 'Score'], rows: [['FPS', '120']] } },
  ];
  const richHtml = renderSsrBlocksToHtml(richBlocks);
  assert.ok(richHtml.includes('data-callout-variant="spoiler"'));
  assert.ok(richHtml.includes('&lt;script&gt;'));
  assert.ok(richHtml.includes('<table><caption>Bench</caption>'));

  const viewNode = renderSsrBlockView(richBlocks[0]);
  assert.ok(viewNode && typeof viewNode === 'object');

  const decoder = new TextDecoder();
  const blockStream = renderSsrBlocksToStream(richBlocks);
  const blockReader = blockStream.getReader();
  const blockChunks: string[] = [];
  while (true) {
    const { done, value } = await blockReader.read();
    if (done) break;
    blockChunks.push(decoder.decode(value, { stream: true }));
  }
  blockChunks.push(decoder.decode());
  const streamedBlockHtml = blockChunks.join('');
  assert.ok(streamedBlockHtml.includes('data-callout-variant="spoiler"'));
  assert.ok(streamedBlockHtml.includes('&lt;script&gt;'));

  const nativeDoc = await renderCmsNativePageDocument('/posts/swiss-grid-systems', {
    getKernel: () => kernel,
  });
  assert.equal(nativeDoc.status, 200);
  assert.ok(nativeDoc.html.includes('data-vwf-ssr="native"'));
  assert.ok(nativeDoc.html.includes('data-vwf-renderer="valdevra-view"'));
  assert.ok(nativeDoc.html.includes('Swiss Grid Systems'));

  const streamedPage = await streamCmsPageView('/posts/swiss-grid-systems', {
    getKernel: () => kernel,
  });
  assert.equal(streamedPage.status, 200);
  const pageReader = streamedPage.stream.getReader();
  const pageChunks: string[] = [];
  while (true) {
    const { done, value } = await pageReader.read();
    if (done) break;
    pageChunks.push(decoder.decode(value, { stream: true }));
  }
  pageChunks.push(decoder.decode());
  const streamedPageHtml = pageChunks.join('');
  assert.ok(streamedPageHtml.includes('data-vwf-renderer="valdevra-view"'));
  assert.ok(streamedPageHtml.includes('Swiss Grid Systems'));

  const blogRendered = await manifest.renderPage('/blog/swiss-grid-systems');
  assert.equal(blogRendered.status, 200);
  assert.ok(blogRendered.html.includes('Swiss Grid Systems'));
  assert.ok(blogRendered.html.includes('data-vwf-renderer="valdevra-view"'));

  const getByIdEp = endpoints.find((e) => e.id === 'getCmsContentById')!;
  const malformedRes = (await getByIdEp.handler!({
    params: { id: '%E0%A4%A' },
    query: {},
    body: undefined,
  })) as { found: boolean };
  assert.equal(malformedRes.found, false);

  await kernel.destroy();
});
