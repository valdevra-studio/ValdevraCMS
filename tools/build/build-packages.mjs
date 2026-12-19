#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const cmsPackagesDir = path.join(rootDir, 'packages', 'cms');
const frameworkPackagesDir = path.join(rootDir, 'packages');

const args = new Set(process.argv.slice(2));
const typecheckOnly = args.has('--typecheck-only');
const checkCyclesOnly = args.has('--check-cycles');
const quiet = args.has('--quiet');

function log(msg) {
  if (!quiet) console.log(msg);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function discoverCmsPackages() {
  if (!fs.existsSync(cmsPackagesDir)) return [];
  const entries = fs.readdirSync(cmsPackagesDir, { withFileTypes: true });
  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(cmsPackagesDir, entry.name);
    const pkgPath = path.join(dir, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    const manifest = readJson(pkgPath);
    packages.push({
      dirName: entry.name,
      dir,
      manifest,
      name: manifest.name,
    });
  }
  return packages;
}

function analyzeDependencyGraph(packages) {
  const byName = new Map(packages.map((p) => [p.name, p]));
  const edges = new Map();

  for (const pkg of packages) {
    const internalDeps = new Set();
    const depBlocks = [
      pkg.manifest.dependencies ?? {},
      pkg.manifest.peerDependencies ?? {},
      pkg.manifest.devDependencies ?? {},
    ];
    for (const block of depBlocks) {
      for (const depName of Object.keys(block)) {
        if (byName.has(depName)) {
          internalDeps.add(depName);
        }
      }
    }
    edges.set(pkg.name, [...internalDeps].sort());
  }

  // Kahn / DFS cycle detection & topological sort (dependencies before dependents)
  const visited = new Map(); // 0=unvisited, 1=visiting, 2=done
  const order = [];
  const cycles = [];

  function dfs(node, stack) {
    const state = visited.get(node) ?? 0;
    if (state === 1) {
      const idx = stack.indexOf(node);
      cycles.push([...stack.slice(idx), node]);
      return;
    }
    if (state === 2) return;
    visited.set(node, 1);
    stack.push(node);
    for (const dep of edges.get(node) ?? []) {
      dfs(dep, stack);
    }
    stack.pop();
    visited.set(node, 2);
    order.push(byName.get(node));
  }

  for (const pkg of [...packages].sort((a, b) => a.name.localeCompare(b.name))) {
    if ((visited.get(pkg.name) ?? 0) === 0) {
      dfs(pkg.name, []);
    }
  }

  return { edges, order, cycles };
}

function ensureWorkspaceLinks(packages) {
  const scopes = [
    {
      scopeDir: path.join(rootDir, 'node_modules', '@valdevra-cms'),
      targets: packages.map((p) => ({ name: p.name.replace('@valdevra-cms/', ''), target: p.dir })),
    },
    {
      scopeDir: path.join(rootDir, 'node_modules', '@valdevra'),
      targets: ['types', 'core', 'react', 'server', 'cli']
        .filter((n) => fs.existsSync(path.join(frameworkPackagesDir, n, 'package.json')))
        .map((n) => ({ name: n, target: path.join(frameworkPackagesDir, n) })),
    },
  ];

  for (const scope of scopes) {
    fs.mkdirSync(scope.scopeDir, { recursive: true });
    for (const item of scope.targets) {
      const linkPath = path.join(scope.scopeDir, item.name);
      try {
        const stat = fs.lstatSync(linkPath);
        if (stat.isSymbolicLink()) {
          const existing = fs.readlinkSync(linkPath);
          if (path.resolve(scope.scopeDir, existing) === item.target) continue;
          fs.unlinkSync(linkPath);
        } else {
          fs.rmSync(linkPath, { recursive: true, force: true });
        }
      } catch {
        // does not exist
      }
      fs.symlinkSync(item.target, linkPath, 'dir');
    }
  }
}

function rewriteDtsTsExtensions(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      rewriteDtsTsExtensions(full);
    } else if (entry.name.endsWith('.d.ts')) {
      const content = fs.readFileSync(full, 'utf8');
      const next = content
        .replace(/(from\s+['"][^'"]+)\.tsx?(['"])/g, '$1.js$2')
        .replace(/(import\s*\(\s*['"][^'"]+)\.tsx?(['"]\s*\))/g, '$1.js$2');
      if (next !== content) {
        fs.writeFileSync(full, next, 'utf8');
      }
    }
  }
}

function resolveEsbuildPath() {
  const rootReq = createRequire(path.join(rootDir, 'package.json'));
  try {
    return rootReq.resolve('esbuild');
  } catch {
    try {
      const tsxPkg = rootReq.resolve('tsx/package.json');
      return createRequire(tsxPkg).resolve('esbuild');
    } catch {
      const bunHidden = path.join(rootDir, 'node_modules', '.bun', 'node_modules', 'esbuild', 'lib', 'main.js');
      if (fs.existsSync(bunHidden)) return bunHidden;
      throw new Error('Could not locate esbuild in node_modules');
    }
  }
}

async function buildFrameworkPackages() {
  const esbuildPath = resolveEsbuildPath();
  const tscBin = path.join(rootDir, 'node_modules', '.bin', 'tsc');
  const { build } = await import(pathToFileURL(esbuildPath).href);

  const fwNames = ['types', 'core', 'server'];
  const tmpDtsDir = path.join(rootDir, '.tmp-fw-dts');
  const tmpTsConfig = path.join(rootDir, '.tmp-fw-tsconfig.json');

  fs.rmSync(tmpDtsDir, { recursive: true, force: true });

  const tsConfigPayload = {
    extends: './tsconfig.json',
    compilerOptions: {
      noEmit: false,
      emitDeclarationOnly: true,
      declaration: true,
      declarationMap: false,
      rootDir: '.',
      outDir: './.tmp-fw-dts',
      incremental: false,
    },
    include: [
      'src/valdevra/**/*.ts',
      'packages/types/src/**/*.ts',
      'packages/core/src/**/*.ts',
      'packages/server/src/**/*.ts',
    ],
    exclude: ['src/valdevra/**/*.test.ts', 'packages/**/src/**/*.test.ts'],
  };

  fs.writeFileSync(tmpTsConfig, JSON.stringify(tsConfigPayload, null, 2));
  try {
    execFileSync(tscBin, ['-p', tmpTsConfig], { cwd: rootDir, stdio: 'pipe' });
    rewriteDtsTsExtensions(tmpDtsDir);

    for (const fwName of fwNames) {
      const pkgDir = path.join(frameworkPackagesDir, fwName);
      const srcDir = path.join(pkgDir, 'src');
      const distDir = path.join(pkgDir, 'dist');
      fs.rmSync(distDir, { recursive: true, force: true });
      fs.mkdirSync(distDir, { recursive: true });

      const entryFiles = fs
        .readdirSync(srcDir)
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => path.join(srcDir, f));

      await build({
        entryPoints: entryFiles,
        outdir: distDir,
        bundle: true,
        format: 'esm',
        platform: 'neutral',
        target: 'es2022',
        packages: 'external',
        sourcemap: false,
      });

      // Copy generated declarations into dist/_dts and expose flat dist/<entry>.d.ts shims
      const dtsTarget = path.join(distDir, '_dts');
      fs.cpSync(path.join(tmpDtsDir, 'src', 'valdevra'), path.join(dtsTarget, 'src', 'valdevra'), {
        recursive: true,
      });
      fs.cpSync(
        path.join(tmpDtsDir, 'packages', fwName, 'src'),
        path.join(dtsTarget, 'packages', fwName, 'src'),
        { recursive: true }
      );

      for (const entryFile of entryFiles) {
        const base = path.basename(entryFile, '.ts');
        const shim = `export * from './_dts/packages/${fwName}/src/${base}.js';\n`;
        fs.writeFileSync(path.join(distDir, `${base}.d.ts`), shim, 'utf8');
      }
    }
    log('Built @valdevra/{types,core,server} framework facades into packages/*/dist');
  } finally {
    fs.rmSync(tmpDtsDir, { recursive: true, force: true });
    fs.rmSync(tmpTsConfig, { recursive: true, force: true });
  }
}

async function main() {
  const packages = discoverCmsPackages();
  const { edges, order, cycles } = analyzeDependencyGraph(packages);

  if (cycles.length > 0) {
    console.error('Circular dependencies detected among @valdevra-cms/* packages:');
    for (const cycle of cycles) {
      console.error(`  - ${cycle.join(' -> ')}`);
    }
    process.exit(1);
  }

  log(`Dependency graph verified: ${order.length} CMS packages, 0 circular dependencies.`);
  if (checkCyclesOnly) {
    for (const pkg of order) {
      const deps = edges.get(pkg.name) ?? [];
      log(`  ${pkg.name} -> [${deps.join(', ')}]`);
    }
    return;
  }

  ensureWorkspaceLinks(packages);

  if (!typecheckOnly) {
    await buildFrameworkPackages();
  }

  const tscBin = path.join(rootDir, 'node_modules', '.bin', 'tsc');

  for (const pkg of order) {
    const tsconfigBuild = path.join(pkg.dir, 'tsconfig.build.json');
    if (!fs.existsSync(tsconfigBuild)) {
      throw new Error(`Missing tsconfig.build.json in ${pkg.dir}`);
    }
    if (pkg.manifest.private === true) {
      throw new Error(`Publishable package ${pkg.name} must not have private: true`);
    }
    const rawPkg = fs.readFileSync(path.join(pkg.dir, 'package.json'), 'utf8');
    if (rawPkg.includes('"workspace:')) {
      throw new Error(`Package ${pkg.name} must not use workspace:* protocol`);
    }

    if (!typecheckOnly) {
      fs.rmSync(path.join(pkg.dir, 'dist'), { recursive: true, force: true });
    }

    const tscArgs = typecheckOnly
      ? ['-p', tsconfigBuild, '--noEmit']
      : ['-p', tsconfigBuild];
    try {
      execFileSync(tscBin, tscArgs, { cwd: pkg.dir, stdio: 'pipe' });
      log(`${typecheckOnly ? 'Typechecked' : 'Built'} ${pkg.name}@${pkg.manifest.version}`);
    } catch (err) {
      console.error(`Failed building ${pkg.name}:`);
      if (err.stdout) console.error(err.stdout.toString());
      if (err.stderr) console.error(err.stderr.toString());
      process.exit(1);
    }
  }
}

await main();
