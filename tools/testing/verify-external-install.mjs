#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const cmsPackagesDir = path.join(rootDir, 'packages', 'cms');

function run(cmd, args, cwd, env = process.env) {
  return execFileSync(cmd, args, { cwd, env, stdio: 'pipe' }).toString();
}

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-cms-pack-'));
  const tarballsDir = path.join(tmpRoot, 'tarballs');
  const consumerDir = path.join(tmpRoot, 'consumer');
  fs.mkdirSync(tarballsDir, { recursive: true });
  fs.mkdirSync(consumerDir, { recursive: true });

  const pkgDirs = [];
  for (const fwName of ['types', 'core', 'server']) {
    pkgDirs.push(path.join(rootDir, 'packages', fwName));
  }
  for (const entry of fs.readdirSync(cmsPackagesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory() && fs.existsSync(path.join(cmsPackagesDir, entry.name, 'package.json'))) {
      pkgDirs.push(path.join(cmsPackagesDir, entry.name));
    }
  }

  const packedTarballs = [];
  try {
    for (const dir of pkgDirs) {
      const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const isFrameworkFacade = !dir.includes(`${path.sep}packages${path.sep}cms${path.sep}`);
      const dryArgs = isFrameworkFacade
        ? ['pack', '--ignore-scripts', '--dry-run', '--json']
        : ['pack', '--dry-run', '--json'];
      // Verify no secret/unwanted files in dry-run pack
      const dryJson = JSON.parse(run('npm', dryArgs, dir));
      const files = (dryJson[0]?.files ?? []).map((f) => f.path);
      const forbidden = files.filter(
        (f) => f.endsWith('.env') || f.endsWith('.test.ts') || f.startsWith('src/') || f.endsWith('.tsbuildinfo')
      );
      if (forbidden.length > 0) {
        throw new Error(`Tarball hygiene failure for ${manifest.name}: forbidden files ${forbidden.join(', ')}`);
      }
      if (!files.some((f) => f.startsWith('dist/'))) {
        throw new Error(`Tarball hygiene failure for ${manifest.name}: missing dist/ artifacts`);
      }

      const packArgs = isFrameworkFacade
        ? ['pack', '--ignore-scripts', '--pack-destination', tarballsDir]
        : ['pack', '--pack-destination', tarballsDir];
      const out = run('npm', packArgs, dir).trim();
      const tgzName = out.split('\n').pop().trim();
      packedTarballs.push({ name: manifest.name, tgz: path.join(tarballsDir, tgzName), filesCount: files.length });
    }

    // Create isolated external consumer project
    fs.writeFileSync(
      path.join(consumerDir, 'package.json'),
      JSON.stringify(
        {
          name: 'external-valdevra-cms-consumer',
          version: '1.0.0',
          private: true,
          type: 'module',
          scripts: {
            typecheck: 'tsc --noEmit',
            start: 'node dist/consumer.js',
          },
        },
        null,
        2
      )
    );

    fs.writeFileSync(
      path.join(consumerDir, 'tsconfig.json'),
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            strict: true,
            outDir: './dist',
            rootDir: './src',
            skipLibCheck: true,
          },
          include: ['src/**/*.ts'],
        },
        null,
        2
      )
    );

    fs.mkdirSync(path.join(consumerDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(consumerDir, 'src', 'consumer.ts'),
      `import assert from 'node:assert/strict';
import { createValdevraKernel } from '@valdevra-cms/core';
import { ContentService } from '@valdevra-cms/content';
import { ContentTypeRegistry } from '@valdevra-cms/content-types';
import { MediaLibraryService } from '@valdevra-cms/media';
import { buildArticleJsonLd, buildSitemapXml } from '@valdevra-cms/seo';
import { MemoryDataAdapter } from '@valdevra-cms/storage';
import { createCmsValdevraRuntime, createCmsFetchHandler } from '@valdevra-cms/valdevra';

const runtime = createCmsValdevraRuntime({
  kernelFactory: () => createValdevraKernel(),
});
const handler = createCmsFetchHandler(runtime);
const res = await handler(new Request('http://localhost/api/health'));
assert.equal(res.status, 200);
const health = await res.json();
assert.equal(health.ok, true);

const adapter = new MemoryDataAdapter();
const types = new ContentTypeRegistry();
const content = new ContentService(adapter, types);
const post = content.create({
  title: 'Tarball Integration Post',
  slug: 'tarball-integration-post',
  status: 'published',
  type: 'post',
  excerpt: 'Verified via external npm tarball install',
  body: '<p>Clean ESM import from packed .tgz artifacts.</p>',
  authorId: 'user-1',
  category: 'Engineering',
  tags: ['npm', 'valdevra'],
  featuredImage: '',
  seoTitle: 'Tarball Integration Post',
  seoDescription: 'Verified via external npm tarball install',
});
assert.equal(post.slug, 'tarball-integration-post');

const media = new MediaLibraryService(adapter);
assert.equal(typeof media.list, 'function');

const jsonLd = buildArticleJsonLd({ entry: post, siteName: 'External App', baseUrl: 'https://example.com' });
assert.equal(jsonLd['@type'], 'Article');
const sitemap = buildSitemapXml({ baseUrl: 'https://example.com', entries: [post] });
assert.ok(sitemap.includes('/blog/tarball-integration-post'));

console.log('External tarball consumer verification PASSED:', {
  healthOk: health.ok,
  postSlug: post.slug,
  tarballsVerified: ${packedTarballs.length},
});
`
    );

    // Install zod from local node_modules + unpacked tarballs without network
    const nmDir = path.join(consumerDir, 'node_modules');
    fs.mkdirSync(nmDir, { recursive: true });
    // Copy zod & @types/node into isolated consumer so offline verification needs zero registry calls
    const rootZod = path.join(rootDir, 'node_modules', 'zod');
    if (fs.existsSync(rootZod)) {
      fs.cpSync(rootZod, path.join(nmDir, 'zod'), { recursive: true, dereference: true });
    }
    const rootNodeTypes = path.join(rootDir, 'node_modules', '@types', 'node');
    if (fs.existsSync(rootNodeTypes)) {
      fs.mkdirSync(path.join(nmDir, '@types'), { recursive: true });
      fs.cpSync(rootNodeTypes, path.join(nmDir, '@types', 'node'), { recursive: true, dereference: true });
    }

    for (const item of packedTarballs) {
      const destDir = path.join(nmDir, ...item.name.split('/'));
      fs.mkdirSync(destDir, { recursive: true });
      run('tar', ['-xzf', item.tgz, '--strip-components=1', '-C', destDir], consumerDir);
    }

    // Compile consumer TypeScript against packed .d.ts declarations and execute with Node
    const tscBin = path.join(rootDir, 'node_modules', '.bin', 'tsc');
    execFileSync(tscBin, ['-p', path.join(consumerDir, 'tsconfig.json')], {
      cwd: consumerDir,
      stdio: 'inherit',
    });
    execFileSync(process.execPath, [path.join(consumerDir, 'dist', 'consumer.js')], {
      cwd: consumerDir,
      stdio: 'inherit',
    });

    console.log(`\nVerified ${packedTarballs.length} packed tarballs in isolated external consumer.`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

await main();
