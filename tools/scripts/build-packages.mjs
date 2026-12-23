import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const TSC_BIN = path.join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

const args = process.argv.slice(2);
const typecheckOnly = args.includes('--typecheck-only');
const checkCyclesOnly = args.includes('--check-cycles');
const filterArg = args.find((a) => a.startsWith('--filter='));
const filterValue = filterArg ? filterArg.slice('--filter='.length).trim() : null;

const FRAMEWORK_DIRS = [
  'packages/types',
  'packages/core',
  'packages/server',
  'packages/react',
  'packages/cli',
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function discoverPackages() {
  const pkgs = [];

  for (const rel of FRAMEWORK_DIRS) {
    const dir = path.join(REPO_ROOT, rel);
    const pkgJsonPath = path.join(dir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) continue;
    const manifest = readJson(pkgJsonPath);
    pkgs.push({
      name: manifest.name,
      shortName: path.basename(dir),
      kind: 'framework',
      dir,
      relDir: rel,
      manifest,
    });
  }

  const cmsRoot = path.join(REPO_ROOT, 'packages/cms');
  if (fs.existsSync(cmsRoot)) {
    for (const entry of fs.readdirSync(cmsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(cmsRoot, entry.name);
      const pkgJsonPath = path.join(dir, 'package.json');
      if (!fs.existsSync(pkgJsonPath)) continue;
      const manifest = readJson(pkgJsonPath);
      pkgs.push({
        name: manifest.name,
        shortName: entry.name,
        kind: 'cms',
        dir,
        relDir: path.join('packages/cms', entry.name),
        manifest,
      });
    }
  }

  return pkgs;
}

function topoSort(packages) {
  const byName = new Map(packages.map((p) => [p.name, p]));
  const state = new Map();
  const order = [];
  const cycles = [];

  function visit(pkg, stack) {
    const st = state.get(pkg.name) ?? 0;
    if (st === 2) return;
    if (st === 1) {
      const idx = stack.indexOf(pkg.name);
      cycles.push([...stack.slice(idx), pkg.name]);
      return;
    }
    state.set(pkg.name, 1);
    const allDeps = {
      ...(pkg.manifest.dependencies ?? {}),
      ...(pkg.manifest.peerDependencies ?? {}),
    };
    for (const depName of Object.keys(allDeps)) {
      const dep = byName.get(depName);
      if (dep) visit(dep, [...stack, pkg.name]);
    }
    state.set(pkg.name, 2);
    order.push(pkg);
  }

  for (const pkg of packages) {
    visit(pkg, []);
  }
  return { order, cycles };
}

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, out);
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

function copyDirClean(srcDir, destDir) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  fs.cpSync(srcDir, destDir, { recursive: true });
}

function rewriteRelativeImports(content, currentFile, stageValdevraRoot) {
  const specRe = /(from\s+['"]|import\s*\(\s*['"]|export\s+\*\s+from\s+['"]|import\s+['"])([^'"]+)(['"])/g;
  return content.replace(specRe, (full, prefix, spec, suffix) => {
    if (!spec.startsWith('.')) return full;

    let target = spec;
    if (spec.includes('/src/valdevra/')) {
      const after = spec.split('/src/valdevra/')[1];
      const absTarget = path.join(stageValdevraRoot, after);
      let rel = path.relative(path.dirname(currentFile), absTarget).replaceAll('\\', '/');
      if (!rel.startsWith('.')) rel = `./${rel}`;
      target = rel;
    }

    if (target.endsWith('.ts') && !target.endsWith('.d.ts')) {
      target = `${target.slice(0, -3)}.js`;
    } else if (target.endsWith('.tsx')) {
      target = `${target.slice(0, -4)}.js`;
    } else if (
      !target.endsWith('.js') &&
      !target.endsWith('.mjs') &&
      !target.endsWith('.cjs') &&
      !target.endsWith('.json') &&
      !target.endsWith('.d.ts')
    ) {
      const absBase = path.resolve(path.dirname(currentFile), target);
      if (fs.existsSync(absBase) && fs.statSync(absBase).isDirectory()) {
        target = `${target}/index.js`;
      } else if (
        fs.existsSync(`${absBase}.ts`) ||
        fs.existsSync(`${absBase}.tsx`) ||
        fs.existsSync(`${absBase}.js`)
      ) {
        target = `${target}.js`;
      }
    }

    return `${prefix}${target}${suffix}`;
  });
}

function buildFrameworkPackage(pkg) {
  const pkgSrcDir = path.join(pkg.dir, 'src');
  const distDir = path.join(pkg.dir, 'dist');
  const stageRoot = path.join(pkg.dir, '.stage-pkg');
  const stageValdevraRoot = path.join(stageRoot, '_valdevra');
  const srcValdevraRoot = path.join(REPO_ROOT, 'src', 'valdevra');

  if (typecheckOnly) {
    const tsconfigPath = path.join(pkg.dir, 'tsconfig.json');
    execFileSync(process.execPath, [TSC_BIN, '-p', tsconfigPath, '--noEmit'], {
      cwd: pkg.dir,
      stdio: 'inherit',
    });
    return;
  }

  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(stageRoot, { recursive: true });

  try {
    const pkgSrcFiles = walkFiles(
      pkgSrcDir,
      (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f)
    );
    let needsValdevraRuntime = false;
    for (const file of pkgSrcFiles) {
      const rel = path.relative(pkgSrcDir, file);
      const dest = path.join(stageRoot, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const raw = fs.readFileSync(file, 'utf8');
      if (raw.includes('/src/valdevra/')) needsValdevraRuntime = true;
      const rewritten = rewriteRelativeImports(raw, dest, stageValdevraRoot);
      fs.writeFileSync(dest, rewritten, 'utf8');
    }

    if (needsValdevraRuntime) {
      copyDirClean(srcValdevraRoot, stageValdevraRoot);
      const stagedRuntimeFiles = walkFiles(stageValdevraRoot, (f) => /\.(ts|tsx)$/.test(f));
      for (const file of stagedRuntimeFiles) {
        const raw = fs.readFileSync(file, 'utf8');
        const rewritten = rewriteRelativeImports(raw, file, stageValdevraRoot);
        if (rewritten !== raw) fs.writeFileSync(file, rewritten, 'utf8');
      }
    }

    fs.rmSync(distDir, { recursive: true, force: true });
    const hasJsx = pkg.shortName === 'react' || needsValdevraRuntime;
    const compilerOptions = {
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      strict: true,
      declaration: true,
      declarationMap: false,
      sourceMap: false,
      skipLibCheck: true,
      esModuleInterop: true,
      isolatedModules: true,
      resolveJsonModule: true,
      forceConsistentCasingInFileNames: true,
      rootDir: '.',
      outDir: '../dist',
      rewriteRelativeImportExtensions: false,
      ...(hasJsx ? { jsx: 'react-jsx' } : {}),
      ...(pkg.shortName === 'cli' || pkg.shortName === 'server' ? { types: ['node'] } : {}),
    };
    const stageTsconfig = path.join(stageRoot, 'tsconfig.compile.json');
    fs.writeFileSync(
      stageTsconfig,
      JSON.stringify(
        {
          compilerOptions,
          include: ['**/*.ts', '**/*.tsx'],
          exclude: ['**/*.test.ts', '**/*.test.tsx'],
        },
        null,
        2
      ),
      'utf8'
    );

    execFileSync(process.execPath, [TSC_BIN, '-p', stageTsconfig], {
      cwd: pkg.dir,
      stdio: 'inherit',
    });

    const dtsFiles = walkFiles(distDir, (f) => f.endsWith('.d.ts'));
    for (const file of dtsFiles) {
      const raw = fs.readFileSync(file, 'utf8');
      const fixed = raw.replace(
        /(from\s+['"]|import\s*\(\s*['"])(\.[^'"]+?)\.(ts|tsx)(['"])/g,
        '$1$2.js$4'
      );
      if (fixed !== raw) fs.writeFileSync(file, fixed, 'utf8');
    }
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

function buildCmsPackage(pkg) {
  const tsconfigPath = path.join(pkg.dir, 'tsconfig.build.json');
  const argsList = [TSC_BIN, '-p', tsconfigPath];
  if (typecheckOnly) argsList.push('--noEmit');
  execFileSync(process.execPath, argsList, {
    cwd: pkg.dir,
    stdio: 'inherit',
  });
}

const allPackages = discoverPackages();
const { order, cycles } = topoSort(allPackages);

const frameworkCount = allPackages.filter((p) => p.kind === 'framework').length;
const cmsCount = allPackages.filter((p) => p.kind === 'cms').length;

if (cycles.length > 0) {
  console.error('Dependency cycles detected:');
  for (const cycle of cycles) {
    console.error(`  - ${cycle.join(' -> ')}`);
  }
  process.exit(1);
}

if (checkCyclesOnly) {
  console.log(
    `Dependency check OK: ${frameworkCount} @valdevra/* + ${cmsCount} @valdevra-cms/* packages, 0 cycles.`
  );
  process.exit(0);
}

const targets = filterValue
  ? order.filter(
      (p) =>
        p.name === filterValue ||
        p.shortName === filterValue ||
        p.relDir === filterValue ||
        p.name.endsWith(`/${filterValue}`)
    )
  : order;

if (targets.length === 0) {
  console.error(`No workspace package matched --filter=${filterValue}`);
  process.exit(1);
}

const actionLabel = typecheckOnly ? 'Typechecking' : 'Building';
for (const pkg of targets) {
  console.log(`${actionLabel} ${pkg.name}...`);
  if (pkg.kind === 'framework') {
    buildFrameworkPackage(pkg);
  } else {
    buildCmsPackage(pkg);
  }
}

console.log(
  `${typecheckOnly ? 'Typechecked' : 'Built'} ${targets.length}/${targets.length} workspace package${targets.length === 1 ? '' : 's'} cleanly.`
);
