import fs from 'node:fs';
import path from 'node:path';
import {
  API_VERSION,
  hasCoreBoundaryViolation,
  hasSiblingExtensionImport,
  isSemVerCompatible,
} from '@cmsvaldevra/sdk';

export interface DiscoveredExtensionFolder {
  kind: 'plugin' | 'theme';
  folderName: string;
  id: string;
  name: string;
  version: string;
  apiVersion: string;
  compliant: boolean;
  isolated: boolean;
  siblingIsolated: boolean;
  apiCompatible: boolean;
  semverValid: boolean;
  hasDefaultExport: boolean;
  folderIdMatchesManifest: boolean;
  hasAssetsDir: boolean;
  hasLocalesDir: boolean;
  duplicateId: boolean;
  missingRequiredFiles: string[];
  presentOptionalFiles: string[];
  boundaryViolations: string[];
  siblingViolations: string[];
  issues: string[];
}

export interface WorkspaceExtensionDiscoveryReport {
  apiVersion: string;
  scannedAt: string;
  plugins: DiscoveredExtensionFolder[];
  themes: DiscoveredExtensionFolder[];
  duplicateIds: string[];
  summary: {
    totalPlugins: number;
    compliantPlugins: number;
    totalThemes: number;
    compliantThemes: number;
    duplicateIdCount: number;
  };
}

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function collectExtensionFiles(dirPath: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectExtensionFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function extractManifestFields(manifestSource: string, fallbackId: string) {
  const idMatch = manifestSource.match(/\bid\s*:\s*['"`]([^'"`]+)['"`]/);
  const nameMatch = manifestSource.match(/\bname\s*:\s*['"`]([^'"`]+)['"`]/);
  const versionMatch = manifestSource.match(/\bversion\s*:\s*['"`]([^'"`]+)['"`]/);
  const apiMatch = manifestSource.match(/\bapiVersion\s*:\s*['"`]([^'"`]+)['"`]/);
  const usesConstApi =
    /\bapiVersion\s*:\s*API_VERSION\b/.test(manifestSource) ||
    /\bdefine(?:Plugin|Theme)Manifest\b/.test(manifestSource);

  return {
    id: idMatch?.[1] ?? fallbackId,
    name: nameMatch?.[1] ?? fallbackId,
    version: versionMatch?.[1] ?? '1.0.0',
    apiVersion: apiMatch?.[1] ?? (usesConstApi ? API_VERSION : 'unknown'),
  };
}

function findIsolationViolations(
  files: string[],
  rootDir: string,
  kind: 'plugin' | 'theme',
  folderName: string
): { core: string[]; sibling: string[] } {
  const core: string[] = [];
  const sibling: string[] = [];
  const extensionRoot = path.join(rootDir, 'src', kind === 'plugin' ? 'plugins' : 'themes', folderName);
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const extRel = path.relative(extensionRoot, file).replace(/\\/g, '/');
    if (hasCoreBoundaryViolation(src, extRel)) {
      core.push(rel);
    }
    if (hasSiblingExtensionImport(src, kind, folderName)) {
      sibling.push(rel);
    }
  }
  return { core, sibling };
}

function checkDefaultExport(entryPath: string): boolean {
  if (!fs.existsSync(entryPath)) return false;
  const entrySource = fs.readFileSync(entryPath, 'utf8');
  return /\bexport\s+default\b/.test(entrySource);
}

export function discoverWorkspaceExtensions(
  rootDir = process.cwd()
): WorkspaceExtensionDiscoveryReport {
  const pluginsRoot = path.join(rootDir, 'src', 'plugins');
  const themesRoot = path.join(rootDir, 'src', 'themes');

  const plugins: DiscoveredExtensionFolder[] = [];
  if (fs.existsSync(pluginsRoot)) {
    const dirs = fs
      .readdirSync(pluginsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    for (const folderName of dirs) {
      const base = path.join(pluginsRoot, folderName);
      const required = ['manifest.ts', 'index.tsx'];
      const optional = [
        'types.ts',
        'settings.ts',
        'services.ts',
        'hooks.ts',
        'components',
        'assets',
        'locales',
        'package.valdevra.json',
        'README.md',
      ];

      const missingRequiredFiles = required.filter((f) => !fs.existsSync(path.join(base, f)));
      const presentOptionalFiles = optional.filter((f) => fs.existsSync(path.join(base, f)));
      const hasAssetsDir = fs.existsSync(path.join(base, 'assets'));
      const hasLocalesDir = fs.existsSync(path.join(base, 'locales'));

      const files = collectExtensionFiles(base);
      const { core: boundaryViolations, sibling: siblingViolations } = findIsolationViolations(
        files,
        rootDir,
        'plugin',
        folderName
      );
      const hasDefaultExport = checkDefaultExport(path.join(base, 'index.tsx'));

      const manifestPath = path.join(base, 'manifest.ts');
      const manifestSource = fs.existsSync(manifestPath)
        ? fs.readFileSync(manifestPath, 'utf8')
        : '';
      const meta = extractManifestFields(manifestSource, folderName);
      const semverValid = SEMVER_RE.test(meta.version);
      const apiCompatible =
        meta.apiVersion !== 'unknown' && isSemVerCompatible(meta.apiVersion, API_VERSION);
      const folderIdMatchesManifest = meta.id === folderName;

      const issues: string[] = [];
      if (missingRequiredFiles.length > 0) {
        issues.push(`Missing required files: ${missingRequiredFiles.join(', ')}`);
      }
      if (!hasDefaultExport) {
        issues.push('index.tsx must export a default plugin module for zero-edit auto-discovery.');
      }
      if (!folderIdMatchesManifest) {
        issues.push(`Folder name "${folderName}" does not match manifest.id "${meta.id}".`);
      }
      if (!semverValid) {
        issues.push(`Invalid SemVer version "${meta.version}".`);
      }
      if (boundaryViolations.length > 0) {
        issues.push(`Direct core/module imports forbidden in: ${boundaryViolations.join(', ')}`);
      }
      if (siblingViolations.length > 0) {
        issues.push(`Cross-extension imports forbidden in: ${siblingViolations.join(', ')}`);
      }
      if (!apiCompatible) {
        issues.push(
          `Incompatible apiVersion "${meta.apiVersion}" (expected ${API_VERSION.split('.')[0]}.x <= ${API_VERSION})`
        );
      }

      plugins.push({
        kind: 'plugin',
        folderName,
        id: meta.id,
        name: meta.name,
        version: meta.version,
        apiVersion: meta.apiVersion,
        compliant: issues.length === 0,
        isolated: boundaryViolations.length === 0,
        siblingIsolated: siblingViolations.length === 0,
        apiCompatible,
        semverValid,
        hasDefaultExport,
        folderIdMatchesManifest,
        hasAssetsDir,
        hasLocalesDir,
        duplicateId: false,
        missingRequiredFiles,
        presentOptionalFiles,
        boundaryViolations,
        siblingViolations,
        issues,
      });
    }
  }

  const themes: DiscoveredExtensionFolder[] = [];
  if (fs.existsSync(themesRoot)) {
    const dirs = fs
      .readdirSync(themesRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== 'shared')
      .map((d) => d.name)
      .sort();

    for (const folderName of dirs) {
      const base = path.join(themesRoot, folderName);
      const required = [
        'manifest.ts',
        'tokens.ts',
        'customizer.ts',
        path.join('templates', 'index.tsx'),
        'index.tsx',
      ];
      const optional = ['components', 'assets', 'locales', 'package.valdevra.json', 'README.md'];

      const missingRequiredFiles = required
        .filter((f) => !fs.existsSync(path.join(base, f)))
        .map((f) => f.replace(/\\/g, '/'));
      const presentOptionalFiles = optional.filter((f) => fs.existsSync(path.join(base, f)));
      const hasAssetsDir = fs.existsSync(path.join(base, 'assets'));
      const hasLocalesDir = fs.existsSync(path.join(base, 'locales'));

      const files = collectExtensionFiles(base);
      const { core: boundaryViolations, sibling: siblingViolations } = findIsolationViolations(
        files,
        rootDir,
        'theme',
        folderName
      );
      const hasDefaultExport = checkDefaultExport(path.join(base, 'index.tsx'));

      const manifestPath = path.join(base, 'manifest.ts');
      const manifestSource = fs.existsSync(manifestPath)
        ? fs.readFileSync(manifestPath, 'utf8')
        : '';
      const meta = extractManifestFields(manifestSource, folderName);
      const semverValid = SEMVER_RE.test(meta.version);
      const apiCompatible =
        meta.apiVersion !== 'unknown' && isSemVerCompatible(meta.apiVersion, API_VERSION);
      const folderIdMatchesManifest = meta.id === folderName;

      const issues: string[] = [];
      if (missingRequiredFiles.length > 0) {
        issues.push(`Missing required files: ${missingRequiredFiles.join(', ')}`);
      }
      if (!hasDefaultExport) {
        issues.push('index.tsx must export a default theme module for zero-edit auto-discovery.');
      }
      if (!folderIdMatchesManifest) {
        issues.push(`Folder name "${folderName}" does not match manifest.id "${meta.id}".`);
      }
      if (!semverValid) {
        issues.push(`Invalid SemVer version "${meta.version}".`);
      }
      if (boundaryViolations.length > 0) {
        issues.push(`Direct core/module imports forbidden in: ${boundaryViolations.join(', ')}`);
      }
      if (siblingViolations.length > 0) {
        issues.push(`Cross-extension imports forbidden in: ${siblingViolations.join(', ')}`);
      }
      if (!apiCompatible) {
        issues.push(
          `Incompatible apiVersion "${meta.apiVersion}" (expected ${API_VERSION.split('.')[0]}.x <= ${API_VERSION})`
        );
      }

      themes.push({
        kind: 'theme',
        folderName,
        id: meta.id,
        name: meta.name,
        version: meta.version,
        apiVersion: meta.apiVersion,
        compliant: issues.length === 0,
        isolated: boundaryViolations.length === 0,
        siblingIsolated: siblingViolations.length === 0,
        apiCompatible,
        semverValid,
        hasDefaultExport,
        folderIdMatchesManifest,
        hasAssetsDir,
        hasLocalesDir,
        duplicateId: false,
        missingRequiredFiles,
        presentOptionalFiles,
        boundaryViolations,
        siblingViolations,
        issues,
      });
    }
  }

  // Detect duplicate manifest IDs within plugins or themes
  const seenCounts = new Map<string, number>();
  for (const item of [...plugins, ...themes]) {
    const key = `${item.kind}:${item.id}`;
    seenCounts.set(key, (seenCounts.get(key) ?? 0) + 1);
  }
  const duplicateIds: string[] = [];
  for (const item of [...plugins, ...themes]) {
    const key = `${item.kind}:${item.id}`;
    if ((seenCounts.get(key) ?? 0) > 1) {
      item.duplicateId = true;
      item.issues.push(`Duplicate ${item.kind} manifest.id "${item.id}" detected.`);
      item.compliant = false;
      if (!duplicateIds.includes(key)) {
        duplicateIds.push(key);
      }
    }
  }

  return {
    apiVersion: API_VERSION,
    scannedAt: new Date().toISOString(),
    plugins,
    themes,
    duplicateIds,
    summary: {
      totalPlugins: plugins.length,
      compliantPlugins: plugins.filter((p) => p.compliant).length,
      totalThemes: themes.length,
      compliantThemes: themes.filter((t) => t.compliant).length,
      duplicateIdCount: duplicateIds.length,
    },
  };
}
