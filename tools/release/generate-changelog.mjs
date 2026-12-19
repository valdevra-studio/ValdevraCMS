#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const cmsPackagesDir = path.join(rootDir, 'packages', 'cms');

const checkOnly = process.argv.includes('--check');
const dirs = fs
  .readdirSync(cmsPackagesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

for (const dirName of dirs) {
  const pkgDir = path.join(cmsPackagesDir, dirName);
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const changelogPath = path.join(pkgDir, 'CHANGELOG.md');
  if (checkOnly) {
    if (!fs.existsSync(changelogPath)) {
      console.error(`Missing CHANGELOG.md in ${pkg.name}`);
      process.exit(1);
    }
    continue;
  }
  if (!fs.existsSync(changelogPath)) {
    fs.writeFileSync(
      changelogPath,
      `# Changelog — ${pkg.name}\n\nAll notable changes to this package are documented in this file.\n\n## [${pkg.version}] - 2026-12-18\n\n### Added\n- Initial modular extraction from ValdevraCMS as an independent Valdevra.js-compatible NPM package.\n`
    );
  }
}

console.log(`Changelog ${checkOnly ? 'check' : 'generation'} complete for ${dirs.length} packages.`);
