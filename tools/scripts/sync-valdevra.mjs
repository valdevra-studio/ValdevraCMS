import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

const mode = process.argv[2] ?? 'check';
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

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, out);
    else if (predicate(full)) out.push(full);
  }
  return out;
}

function loadFrameworkPackages() {
  return FRAMEWORK_DIRS.map((rel) => {
    const dir = path.join(REPO_ROOT, rel);
    const manifestPath = path.join(dir, 'package.json');
    return {
      rel,
      dir,
      manifestPath,
      manifest: readJson(manifestPath),
    };
  });
}

function collectExportTargets(exportsField) {
  const targets = [];
  if (typeof exportsField === 'string') {
    targets.push(exportsField);
    return targets;
  }
  if (!exportsField || typeof exportsField !== 'object') return targets;
  for (const value of Object.values(exportsField)) {
    targets.push(...collectExportTargets(value));
  }
  return targets;
}

function checkBrokenReexports(pkg) {
  const broken = [];
  const srcFiles = walkFiles(
    path.join(pkg.dir, 'src'),
    (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f)
  );
  const re = /(?:export|import)\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s+['"](\.[^'"]+)['"]/g;
  for (const file of srcFiles) {
    const txt = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = re.exec(txt)) !== null) {
      const spec = m[1];
      const resolved = path.resolve(path.dirname(file), spec);
      const exists =
        fs.existsSync(resolved) ||
        fs.existsSync(`${resolved}.ts`) ||
        fs.existsSync(`${resolved}.tsx`) ||
        fs.existsSync(path.join(resolved, 'index.ts')) ||
        fs.existsSync(path.join(resolved, 'index.tsx'));
      if (!exists) {
        broken.push(`${path.relative(REPO_ROOT, file)} -> ${spec}`);
      }
    }
  }
  return broken;
}

const packages = loadFrameworkPackages();
const versions = [...new Set(packages.map((p) => p.manifest.version))];

if (mode === 'update') {
  const targetVersion = versions[0];
  const range = `^${targetVersion}`;
  let updatedFiles = 0;

  for (const pkg of packages) {
    let changed = false;
    for (const section of ['dependencies', 'peerDependencies', 'devDependencies']) {
      const deps = pkg.manifest[section];
      if (!deps) continue;
      for (const name of Object.keys(deps)) {
        if (name.startsWith('@valdevra/') && deps[name] !== range) {
          deps[name] = range;
          changed = true;
        }
      }
    }
    if (changed) {
      writeJson(pkg.manifestPath, pkg.manifest);
      updatedFiles += 1;
    }
  }

  const rootManifestPath = path.join(REPO_ROOT, 'package.json');
  const rootManifest = readJson(rootManifestPath);
  let rootChanged = false;
  for (const name of Object.keys(rootManifest.dependencies ?? {})) {
    if (name.startsWith('@valdevra/') && rootManifest.dependencies[name] !== range) {
      rootManifest.dependencies[name] = range;
      rootChanged = true;
    }
  }
  if (rootChanged) {
    writeJson(rootManifestPath, rootManifest);
    updatedFiles += 1;
  }

  console.log(
    `Valdevra sync update complete: aligned @valdevra/* references to ${range} (${updatedFiles} file${updatedFiles === 1 ? '' : 's'} updated).`
  );
  process.exit(0);
}

if (mode !== 'check') {
  console.error(`Unknown mode "${mode}". Expected "check" or "update".`);
  process.exit(1);
}

const errors = [];

if (versions.length !== 1) {
  errors.push(
    `Version mismatch across @valdevra/* packages: ${packages
      .map((p) => `${p.manifest.name}@${p.manifest.version}`)
      .join(', ')}`
  );
}

const expectedRange = `^${versions[0]}`;
const rootManifest = readJson(path.join(REPO_ROOT, 'package.json'));
for (const pkg of packages) {
  const rootRef = rootManifest.dependencies?.[pkg.manifest.name];
  if (rootRef && rootRef !== expectedRange) {
    errors.push(`Root package.json dependency ${pkg.manifest.name} is ${rootRef}, expected ${expectedRange}`);
  }

  for (const section of ['dependencies', 'peerDependencies']) {
    const deps = pkg.manifest[section];
    if (!deps) continue;
    for (const [depName, depVer] of Object.entries(deps)) {
      if (depName.startsWith('@valdevra/') && depVer !== expectedRange) {
        errors.push(`${pkg.manifest.name} ${section}.${depName} is ${depVer}, expected ${expectedRange}`);
      }
    }
  }

  const broken = checkBrokenReexports(pkg);
  for (const item of broken) {
    errors.push(`Broken re-export: ${item}`);
  }

  const exportTargets = [...new Set(collectExportTargets(pkg.manifest.exports))];
  for (const target of exportTargets) {
    const full = path.resolve(pkg.dir, target);
    if (!fs.existsSync(full)) {
      errors.push(`Missing dist artifact for ${pkg.manifest.name}: ${target}`);
    }
  }
}

if (errors.length > 0) {
  console.error('Valdevra sync check FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `Valdevra sync check OK: ${packages.length} @valdevra/* packages aligned @ v${versions[0]}, 0 broken re-exports, dist/ artifacts present.`
);
