import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createCmsValdevraServerRuntime } from '../../server/valdevraServer.ts';

function walkProjectFiles(dirPath: string, results: string[] = []): string[] {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.git' ||
      entry.name === '.aistudio' ||
      entry.name === '.next' ||
      entry.name === '.playwright-cli'
    ) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkProjectFiles(full, results);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('ValdevraCMS Pro Valdevra.js server runtime serves health, runtime, manifest, OpenAPI, SDK, and SSR', async () => {
  const runtime = await createCmsValdevraServerRuntime();
  assert.equal(runtime.vwfApp.getPhase(), 'ready');

  const app = express();
  const { mountedCount } = runtime.mountRoutesOnExpress(app);
  assert.ok(mountedCount >= 2);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.headers.get('x-request-id'));
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    const health = (await healthRes.json()) as {
      ok: boolean;
      status: string;
      framework: string;
      release: string;
      sdkVersion: string;
      capabilities: string[];
    };
    assert.equal(health.ok, true);
    assert.equal(health.status, 'healthy');
    assert.equal(health.framework, 'Valdevra.js Pro');
    assert.equal(health.release, '1.1.0');
    assert.equal(health.sdkVersion, '1.1.0');
    assert.ok(health.capabilities.includes('cms:microkernel'));
    assert.ok(health.capabilities.includes('cms:ssr-routes'));

    const runtimeRes = await fetch(`${baseUrl}/api/cms/runtime`);
    assert.equal(runtimeRes.status, 200);
    const runtimeBody = (await runtimeRes.json()) as {
      appName: string;
      phase: string;
      routing: string;
      target: string;
    };
    assert.equal(runtimeBody.appName, 'valdevracms');
    assert.equal(runtimeBody.phase, 'ready');
    assert.equal(runtimeBody.routing, 'declarative');
    assert.equal(runtimeBody.target, 'node');

    const manifestRes = await fetch(`${baseUrl}/api/valdevra/manifest`);
    assert.equal(manifestRes.status, 200);
    const manifestBody = (await manifestRes.json()) as {
      manifest: { pages: Array<{ path: string }>; endpoints: Array<{ path: string }> };
      diGraph: unknown[];
    };
    assert.ok(manifestBody.manifest.pages.some((p) => p.path === '/'));
    assert.ok(manifestBody.manifest.pages.some((p) => p.path === '/admin'));
    assert.ok(manifestBody.manifest.endpoints.some((e) => e.path === '/api/health'));
    assert.ok(manifestBody.diGraph.length > 0);

    const openApiRes = await fetch(`${baseUrl}/api/valdevra/openapi.json`);
    assert.equal(openApiRes.status, 200);
    const openApi = (await openApiRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.ok(openApi.openapi.startsWith('3.'));
    assert.ok(openApi.paths['/api/health']);
    assert.ok(openApi.paths['/api/cms/runtime']);

    const sdkRes = await fetch(`${baseUrl}/api/valdevra/sdk.ts`);
    assert.equal(sdkRes.status, 200);
    const sdkCode = await sdkRes.text();
    assert.ok(sdkCode.includes('createValdevraClient') || sdkCode.includes('health'));

    const ssrRes = await fetch(`${baseUrl}/api/valdevra/ssr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/admin' }),
    });
    assert.equal(ssrRes.status, 200);
    assert.equal(ssrRes.headers.get('x-valdevra-renderer'), 'valdevra-view');
    const ssrJson = (await ssrRes.json()) as { html: string; status: number };
    assert.equal(ssrJson.status, 200);
    assert.ok(ssrJson.html.includes('Admin Studio'));
    assert.ok(ssrJson.html.includes('data-vwf-renderer="valdevra-view"'));

    const nativeSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr/native?path=/about`);
    assert.equal(nativeSsrRes.status, 200);
    assert.equal(nativeSsrRes.headers.get('x-valdevra-renderer'), 'native-view');
    const nativeSsrHtml = await nativeSsrRes.text();
    assert.ok(nativeSsrHtml.includes('data-vwf-ssr="native"'));
    assert.ok(nativeSsrHtml.includes('About ValdevraCMS Pro'));

    const streamSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr/stream?path=/archive/post`);
    assert.equal(streamSsrRes.status, 200);
    assert.equal(streamSsrRes.headers.get('x-valdevra-renderer'), 'native-view-stream');
    const streamSsrHtml = await streamSsrRes.text();
    assert.ok(streamSsrHtml.includes('data-vwf-renderer="valdevra-view"'));
    assert.ok(streamSsrHtml.includes('Archive: post'));

    const badNativeSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr/native?path=../secret`);
    assert.equal(badNativeSsrRes.status, 400);

    const ssrWildcardRes = await fetch(`${baseUrl}/api/valdevra/ssr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/admin/themes' }),
    });
    assert.equal(ssrWildcardRes.status, 200);
    const ssrWildcardJson = (await ssrWildcardRes.json()) as { html: string; status: number };
    assert.equal(ssrWildcardJson.status, 200);
    assert.ok(ssrWildcardJson.html.includes('/admin/themes'));

    const badSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '' }),
    });
    assert.equal(badSsrRes.status, 400);
    assert.ok(badSsrRes.headers.get('x-ratelimit-limit'));

    const archiveSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/archive/post' }),
    });
    assert.equal(archiveSsrRes.status, 200);
    const archiveSsrJson = (await archiveSsrRes.json()) as { html: string; status: number };
    assert.equal(archiveSsrJson.status, 200);
    assert.ok(archiveSsrJson.html.includes('Archive: post'));

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.ok(robotsTxt.includes('Sitemap:'));
    assert.ok(robotsTxt.includes('Disallow: /admin'));

    const aboutSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/about' }),
    });
    assert.equal(aboutSsrRes.status, 200);
    const aboutSsrJson = (await aboutSsrRes.json()) as { html: string; status: number };
    assert.equal(aboutSsrJson.status, 200);
    assert.ok(aboutSsrJson.html.includes('About ValdevraCMS Pro'));

    const postSsrRes = await fetch(`${baseUrl}/api/valdevra/ssr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '/posts/swiss-grid-systems' }),
    });
    assert.equal(postSsrRes.status, 200);
    const postSsrJson = (await postSsrRes.json()) as { html: string; status: number };
    assert.equal(postSsrJson.status, 200);
    assert.ok(postSsrJson.html.includes('/posts/swiss-grid-systems'));

    app.set('trust proxy', 1);
    const proxiedRobotsRes = await fetch(`${baseUrl}/robots.txt`, {
      headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'cms.example.com' },
    });
    assert.equal(proxiedRobotsRes.status, 200);
    const proxiedRobotsTxt = await proxiedRobotsRes.text();
    assert.ok(proxiedRobotsTxt.includes('Sitemap: https://cms.example.com/sitemap.xml'));

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.ok(sitemapXml.includes('<urlset'));
    assert.ok(sitemapXml.includes('/archive/post'));
    assert.ok(sitemapXml.includes('/posts/swiss-grid-systems'));
    assert.ok(sitemapXml.includes('/posts/chrono-meridian-echoes-of-glass'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await runtime.vwfApp.stop();
  }
});

test('Repository is 100% free of Next.js files, imports, directives, and dependencies', () => {
  const root = process.cwd();
  assert.equal(fs.existsSync(path.join(root, 'app')), false, 'Next.js app/ directory must not exist');
  assert.equal(
    fs.existsSync(path.join(root, 'next.config.ts')),
    false,
    'next.config.ts must not exist'
  );
  assert.equal(
    fs.existsSync(path.join(root, 'next.config.js')),
    false,
    'next.config.js must not exist'
  );
  assert.equal(
    fs.existsSync(path.join(root, 'next.config.mjs')),
    false,
    'next.config.mjs must not exist'
  );
  assert.equal(
    fs.existsSync(path.join(root, 'next-env.d.ts')),
    false,
    'next-env.d.ts must not exist'
  );

  assert.equal(
    fs.existsSync(path.join(root, 'packages/valdevra')),
    false,
    'Legacy packages/valdevra directory must not exist'
  );
  assert.equal(fs.existsSync(path.join(root, 'src/valdevra/runtime.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'docs/VALDEVRA_FRAMEWORK.md')), true);
  assert.equal(fs.existsSync(path.join(root, 'valdevra.config.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'server.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'index.html')), true);
  assert.equal(fs.existsSync(path.join(root, 'vite.config.ts')), true);

  for (const docRel of ['README.md', 'CONTRIBUTING.md', '.github/workflows/ci.yml', 'docs/VALDEVRA_FRAMEWORK.md']) {
    const docContent = fs.readFileSync(path.join(root, docRel), 'utf8');
    assert.equal(
      docContent.includes('github.com/valdevra/valdevra.js'),
      false,
      `Legacy framework URL must not appear in ${docRel}`
    );
    assert.equal(
      docContent.includes('packages/valdevra'),
      false,
      `Legacy packages/valdevra reference must not appear in ${docRel}`
    );
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  assert.equal(pkg.dependencies?.next, undefined);
  assert.equal(pkg.devDependencies?.['eslint-config-next'], undefined);
  assert.equal(pkg.scripts.dev, 'tsx server.ts');
  assert.equal(pkg.scripts.build, 'vite build');
  assert.equal(pkg.scripts.start, 'node server.ts');

  const nextPrefix = 'next';
  const nextScope = '@' + nextPrefix + '/' + nextPrefix;
  const useClientNeedle = ['use', 'client'].join(' ');

  const eslintCfg = fs.readFileSync(path.join(root, 'eslint.config.mjs'), 'utf8');
  assert.equal(eslintCfg.includes('.next'), false, 'eslint.config.mjs must not reference .next');

  const sdkGuide = fs.readFileSync(path.join(root, 'docs/VALDEVRA_SDK_GUIDE.md'), 'utf8');
  assert.equal(
    sdkGuide.includes(`'${useClientNeedle}'`),
    false,
    'VALDEVRA_SDK_GUIDE.md must not include Next.js use-client directives'
  );

  const standardsSrc = fs.readFileSync(path.join(root, 'src/sdk/standards.ts'), 'utf8');
  assert.equal(
    standardsSrc.includes(`'${useClientNeedle}'`),
    false,
    'src/sdk/standards.ts must not emit Next.js use-client directives'
  );
  const sourceFiles = walkProjectFiles(path.join(root, 'src'));
  for (const file of sourceFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      new RegExp(`from\\s+['"]${nextPrefix}(?:/[^'"]*)?['"]`).test(content),
      false,
      `Found leftover Next.js import in ${path.relative(root, file)}`
    );
    assert.equal(
      content.includes(nextScope),
      false,
      `Found leftover ${nextScope} comment/rule in ${path.relative(root, file)}`
    );
    assert.equal(
      new RegExp(`^['"]${useClientNeedle}['"]`).test(content),
      false,
      `Found leftover Next.js '${useClientNeedle}' directive in ${path.relative(root, file)}`
    );
  }
});
