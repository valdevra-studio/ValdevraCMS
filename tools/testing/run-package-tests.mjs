#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const cmsPackagesDir = path.join(rootDir, 'packages', 'cms');
const tsxBin = path.join(rootDir, 'node_modules', '.bin', 'tsx');

const filter = process.argv[2];

function collectTests(srcDir) {
  if (!fs.existsSync(srcDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const full = path.join(srcDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTests(full));
    } else if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')) {
      results.push(full);
    }
  }
  return results.sort();
}

const dirs = fs
  .readdirSync(cmsPackagesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort()
  .filter((name) => !filter || name === filter || `@valdevra-cms/${name}` === filter);

let passedPackages = 0;
let totalTestFiles = 0;

for (const dirName of dirs) {
  const pkgDir = path.join(cmsPackagesDir, dirName);
  const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  const testFiles = collectTests(path.join(pkgDir, 'src'));
  if (testFiles.length === 0) {
    console.error(`FAIL: ${pkgJson.name} has zero independent unit tests!`);
    process.exit(1);
  }
  try {
    execFileSync(tsxBin, ['--test', ...testFiles], {
      cwd: pkgDir,
      stdio: 'inherit',
    });
    passedPackages += 1;
    totalTestFiles += testFiles.length;
    console.log(`PASS ${pkgJson.name} (${testFiles.length} test file${testFiles.length > 1 ? 's' : ''})`);
  } catch {
    console.error(`FAIL ${pkgJson.name}`);
    process.exit(1);
  }
}

console.log(`\nAll ${passedPackages} @valdevra-cms/* packages passed independent tests (${totalTestFiles} files).`);
