#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const cmsPackagesDir = path.join(rootDir, 'packages', 'cms');

const requiredFiles = ['package.json', 'README.md', 'CHANGELOG.md', 'LICENSE', 'tsconfig.build.json'];
const dirs = fs
  .readdirSync(cmsPackagesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const report = [];
let hasError = false;

for (const dirName of dirs) {
  const pkgDir = path.join(cmsPackagesDir, dirName);
  const missingFiles = requiredFiles.filter((f) => !fs.existsSync(path.join(pkgDir, f)));
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const hasDist = fs.existsSync(path.join(pkgDir, 'dist', 'index.js')) && fs.existsSync(path.join(pkgDir, 'dist', 'index.d.ts'));

  const packDry = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: pkgDir, stdio: 'pipe' }).toString()
  )[0];

  const badExports = !pkg.exports || !pkg.exports['.'] || !pkg.main || !pkg.types;
  const usesWorkspaceProtocol = JSON.stringify(pkg).includes('workspace:');
  const issues = [];
  if (missingFiles.length) issues.push(`missing: ${missingFiles.join(', ')}`);
  if (!hasDist) issues.push('missing dist build artifacts');
  if (badExports) issues.push('incomplete exports/main/types');
  if (usesWorkspaceProtocol) issues.push('uses workspace: protocol');
  if (pkg.private === true) issues.push('marked private: true');
  if (pkg.publishConfig?.access !== 'public') issues.push('missing publishConfig.access=public');
  if (!pkg.repository?.directory) issues.push('missing repository.directory');

  if (issues.length > 0) hasError = true;

  report.push({
    name: pkg.name,
    version: pkg.version,
    deps: Object.keys(pkg.dependencies ?? {}),
    peers: Object.keys(pkg.peerDependencies ?? {}),
    packedFiles: packDry?.entryCount ?? 0,
    unpackedSize: packDry?.unpackedSize ?? 0,
    ready: issues.length === 0,
    issues,
  });
}

for (const item of report) {
  const status = item.ready ? 'NPM ready' : `Blocked (${item.issues.join('; ')})`;
  console.log(`${item.name}@${item.version} | files=${item.packedFiles} | size=${item.unpackedSize}B | ${status}`);
}

if (hasError) process.exit(1);
