import { API_VERSION, isSemVerCompatible } from '@valdevra-cms/shared';

export interface ExtensionFolderFileInput {
  relativePath: string;
  content: string;
}

export interface ExtensionFolderValidationReport {
  kind: 'plugin' | 'theme';
  folderName: string;
  manifestId: string;
  version: string;
  apiVersion: string;
  valid: boolean;
  isolatedFromCore: boolean;
  isolatedFromSiblings: boolean;
  apiCompatible: boolean;
  semverValid: boolean;
  hasDefaultExport: boolean;
  folderIdMatchesManifest: boolean;
  hasAssetsDir: boolean;
  hasLocalesDir: boolean;
  missingRequiredFiles: string[];
  presentOptionalEntries: string[];
  coreBoundaryViolations: string[];
  siblingImportViolations: string[];
  errors: string[];
  warnings: string[];
  checkedFileCount: number;
}

const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const REQUIRED_PLUGIN_FILES = ['manifest.ts', 'index.tsx'] as const;
const REQUIRED_THEME_FILES = [
  'manifest.ts',
  'tokens.ts',
  'customizer.ts',
  'templates/index.tsx',
  'index.tsx',
] as const;

const OPTIONAL_PLUGIN_ENTRIES = [
  'types.ts',
  'settings.ts',
  'services.ts',
  'hooks.ts',
  'components',
  'assets',
  'locales',
  'package.valdevra.json',
  'README.md',
] as const;

const OPTIONAL_THEME_ENTRIES = [
  'components',
  'assets',
  'locales',
  'package.valdevra.json',
  'README.md',
] as const;

function normalizeRelPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\.?\//, '');
}

function inferFolderAndStripPrefix(files: ExtensionFolderFileInput[]): {
  folderName: string;
  normalized: ExtensionFolderFileInput[];
} {
  const cleaned = files.map((f) => ({
    relativePath: normalizeRelPath(f.relativePath),
    content: f.content,
  }));

  if (cleaned.length === 0) {
    return { folderName: 'unknown-extension', normalized: [] };
  }

  const srcPrefixMatch = cleaned[0]!.relativePath.match(/^src\/(?:plugins|themes)\/([^/]+)\//);
  if (srcPrefixMatch?.[1]) {
    const folder = srcPrefixMatch[1];
    const prefix = srcPrefixMatch[0];
    if (cleaned.every((f) => f.relativePath.startsWith(prefix))) {
      return {
        folderName: folder,
        normalized: cleaned.map((f) => ({
          relativePath: f.relativePath.slice(prefix.length),
          content: f.content,
        })),
      };
    }
  }

  const firstSegment = cleaned[0]!.relativePath.split('/')[0] ?? '';
  if (
    firstSegment &&
    cleaned.every((f) => f.relativePath.startsWith(`${firstSegment}/`))
  ) {
    return {
      folderName: firstSegment,
      normalized: cleaned.map((f) => ({
        relativePath: f.relativePath.slice(firstSegment.length + 1),
        content: f.content,
      })),
    };
  }

  return { folderName: 'external-extension', normalized: cleaned };
}

function extractManifestMeta(source: string, fallbackId: string) {
  const idMatch = source.match(/\bid\s*:\s*['"`]([^'"`]+)['"`]/);
  const versionMatch = source.match(/\bversion\s*:\s*['"`]([^'"`]+)['"`]/);
  const apiMatch = source.match(/\bapiVersion\s*:\s*['"`]([^'"`]+)['"`]/);
  const usesConstApi =
    /\bapiVersion\s*:\s*API_VERSION\b/.test(source) ||
    /\bdefine(?:Plugin|Theme)Manifest\b/.test(source);

  return {
    id: idMatch?.[1] ?? fallbackId,
    version: versionMatch?.[1] ?? 'missing',
    apiVersion: apiMatch?.[1] ?? (usesConstApi ? API_VERSION : 'unknown'),
  };
}

function normalizePosixRelative(fromFile: string, spec: string): string {
  const dirParts = fromFile.replace(/\\/g, '/').split('/').slice(0, -1).filter(Boolean);
  const specParts = spec.replace(/\\/g, '/').split('/');
  for (const part of specParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      dirParts.push('..');
    } else {
      dirParts.push(part);
    }
  }
  const resolved: string[] = [];
  for (const part of dirParts) {
    if (part === '..') {
      if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') {
        resolved.pop();
      } else {
        resolved.push('..');
      }
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

export function hasCoreBoundaryViolation(source: string, extensionRelativeFile?: string): boolean {
  if (
    /from\s+['"][^'"]*src\/(?:core|modules|server)|from\s+['"]@\/src\/(?:core|modules|server)|from\s+['"]@\/app\/|from\s+['"]@valdevra\/(?:core|types|react|server)(?:\/[^'"]*)?['"]/.test(
      source
    )
  ) {
    return true;
  }

  const relativeImportRe = /from\s+['"](\.\.[^'"]*)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = relativeImportRe.exec(source)) !== null) {
    const spec = match[1] ?? '';
    if (!extensionRelativeFile) {
      if (/^\.\.\/core(?:\/|$)/.test(spec)) {
        return true;
      }
      continue;
    }
    const resolved = normalizePosixRelative(extensionRelativeFile, spec);
    if (resolved.startsWith('..') && /(?:^|\/)(?:core|modules|server)(?:\/|$)/.test(resolved)) {
      return true;
    }
  }

  return false;
}

export function hasSiblingExtensionImport(
  source: string,
  kind: 'plugin' | 'theme',
  ownFolderName: string
): boolean {
  const importRegex = /from\s+['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(source)) !== null) {
    const spec = match[1] ?? '';
    const aliasMatch = spec.match(/(?:@\/)?src\/(plugins|themes)\/([^/'"]+)/);
    if (aliasMatch) {
      const targetGroup = aliasMatch[1];
      const targetFolder = aliasMatch[2];
      const isSelf =
        ((kind === 'plugin' && targetGroup === 'plugins') ||
          (kind === 'theme' && targetGroup === 'themes')) &&
        targetFolder === ownFolderName;
      const isThemeShared = kind === 'theme' && targetGroup === 'themes' && targetFolder === 'shared';
      if (!isSelf && !isThemeShared) {
        return true;
      }
    }
    if (/^\.\.\/(?:\.\.\/)*(?:plugins|themes)\//.test(spec)) {
      return true;
    }
  }
  return false;
}

export function validateExtensionFolderFiles(
  kind: 'plugin' | 'theme',
  rawFiles: readonly ExtensionFolderFileInput[],
  options?: { expectedFolderName?: string; hostApiVersion?: string }
): ExtensionFolderValidationReport {
  const hostApiVersion = options?.hostApiVersion ?? API_VERSION;
  const inferred = inferFolderAndStripPrefix([...rawFiles]);
  const folderName = options?.expectedFolderName?.trim() || inferred.folderName;
  const files = inferred.normalized;

  const fileMap = new Map<string, string>();
  for (const f of files) {
    fileMap.set(f.relativePath, f.content);
  }

  const requiredList = kind === 'plugin' ? REQUIRED_PLUGIN_FILES : REQUIRED_THEME_FILES;
  const optionalList = kind === 'plugin' ? OPTIONAL_PLUGIN_ENTRIES : OPTIONAL_THEME_ENTRIES;

  const missingRequiredFiles = requiredList.filter((req) => !fileMap.has(req));
  const presentOptionalEntries = optionalList.filter(
    (opt) =>
      fileMap.has(opt) || files.some((f) => f.relativePath.startsWith(`${opt}/`))
  );

  const hasAssetsDir = files.some((f) => f.relativePath.startsWith('assets/'));
  const hasLocalesDir = files.some((f) => f.relativePath.startsWith('locales/'));

  const manifestSource = fileMap.get('manifest.ts') ?? '';
  const meta = extractManifestMeta(manifestSource, folderName);

  const entrySource = fileMap.get('index.tsx') ?? '';
  const hasDefaultExport = /\bexport\s+default\b/.test(entrySource);
  const folderIdMatchesManifest =
    Boolean(meta.id) && (folderName === 'external-extension' || meta.id === folderName);
  const semverValid = SEMVER_RE.test(meta.version);
  const apiCompatible =
    meta.apiVersion !== 'unknown' && isSemVerCompatible(meta.apiVersion, hostApiVersion);

  const coreBoundaryViolations: string[] = [];
  const siblingImportViolations: string[] = [];

  for (const file of files) {
    if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file.relativePath)) continue;
    if (hasCoreBoundaryViolation(file.content)) {
      coreBoundaryViolations.push(file.relativePath);
    }
    if (hasSiblingExtensionImport(file.content, kind, meta.id || folderName)) {
      siblingImportViolations.push(file.relativePath);
    }
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  if (files.length === 0) {
    errors.push('No files were provided in the selected folder.');
  }
  if (missingRequiredFiles.length > 0) {
    errors.push(`Missing required files: ${missingRequiredFiles.join(', ')}`);
  }
  if (meta.id && !KEBAB_RE.test(meta.id)) {
    errors.push(`manifest.id "${meta.id}" must be lowercase kebab-case (e.g. "acme-widget").`);
  }
  if (!folderIdMatchesManifest) {
    errors.push(`Folder name "${folderName}" does not match manifest.id "${meta.id}".`);
  }
  if (!semverValid) {
    errors.push(`manifest.version "${meta.version}" must follow strict SemVer (e.g. "1.0.0").`);
  }
  if (!apiCompatible) {
    errors.push(
      `manifest.apiVersion "${meta.apiVersion}" is incompatible with host SDK v${hostApiVersion}.`
    );
  }
  if (fileMap.has('index.tsx') && !hasDefaultExport) {
    errors.push('index.tsx must include a default export (`export default`) for zero-edit auto-discovery.');
  }
  if (coreBoundaryViolations.length > 0) {
    errors.push(
      `Forbidden CMS core/module or @valdevra/core imports detected in: ${coreBoundaryViolations.join(', ')}. Import only from @cmsvaldevra/sdk.`
    );
  }
  if (siblingImportViolations.length > 0) {
    errors.push(
      `Cross-extension import violation in: ${siblingImportViolations.join(', ')}. Communicate via api.services or api.hooks instead.`
    );
  }

  if (kind === 'plugin' && !presentOptionalEntries.includes('README.md')) {
    warnings.push('Consider adding README.md documenting required permissions, hooks, and settings.');
  }
  if (kind === 'theme' && !presentOptionalEntries.includes('README.md')) {
    warnings.push('Consider adding README.md documenting customizer tokens and widget zones.');
  }
  if (kind === 'theme') {
    const themeCodeSources = files
      .filter((f) => /\.(ts|tsx|js|jsx)$/.test(f.relativePath))
      .map((f) => f.content)
      .join('\n');
    if (
      fileMap.has('templates/index.tsx') &&
      !themeCodeSources.includes('ValdevraSlot') &&
      !themeCodeSources.includes('createPresetThemeTemplates')
    ) {
      warnings.push('templates/index.tsx should render <ValdevraSlot /> across all 6 mandatory frontend zones.');
    }
  }

  return {
    kind,
    folderName,
    manifestId: meta.id,
    version: meta.version,
    apiVersion: meta.apiVersion,
    valid: errors.length === 0,
    isolatedFromCore: coreBoundaryViolations.length === 0,
    isolatedFromSiblings: siblingImportViolations.length === 0,
    apiCompatible,
    semverValid,
    hasDefaultExport,
    folderIdMatchesManifest,
    hasAssetsDir,
    hasLocalesDir,
    missingRequiredFiles,
    presentOptionalEntries,
    coreBoundaryViolations,
    siblingImportViolations,
    errors,
    warnings,
    checkedFileCount: files.length,
  };
}
