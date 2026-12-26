/**
 * Pure Node.js POSIX USTAR `.tgz` builder, inspector, validator, and safe extractor.
 *
 * Zero external dependencies — uses only `node:crypto`, `node:fs`, `node:path`, `node:zlib`.
 * Security invariants:
 * - Hard compressed & uncompressed size limits + entry count cap.
 * - Rejects absolute paths, `..` traversal segments, backslashes, NUL bytes,
 *   symlinks (`'2'`), hardlinks (`'1'`), FIFOs, and device nodes.
 * - Strips dangerous prototype keys when parsing `package/package.json`.
 * - Computes standard npm SRI `sha512-...`, `shasum` (SHA-1 hex), and SHA-256 hex digests.
 * - Detects lifecycle scripts so they are flagged and NEVER executed automatically.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const MAX_TARBALL_COMPRESSED_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_TARBALL_UNCOMPRESSED_BYTES = 32 * 1024 * 1024; // 32 MB
export const MAX_TARBALL_ENTRIES = 512;

const NPM_PACKAGE_NAME_RE =
  /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const SEMVER_RE =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const LIFECYCLE_SCRIPT_NAMES = new Set([
  'preinstall',
  'install',
  'postinstall',
  'preuninstall',
  'uninstall',
  'postuninstall',
  'prepare',
  'prepack',
  'postpack',
  'prepublish',
  'prepublishOnly',
]);

export interface PackageManifestSummary {
  name: string;
  version: string;
  description: string;
  license: string;
  main?: string;
  module?: string;
  types?: string;
  dependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
  optionalDependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
  engines?: Record<string, string>;
  keywords: string[];
  lifecycleScripts: string[];
  raw: Record<string, unknown>;
}

export interface TarballIntegrity {
  integrity: string; // sha512-<base64>
  shasum: string; // sha1 hex
  sha256: string; // sha256 hex
  sizeBytes: number;
}

export interface TarballEntry {
  name: string;
  type: 'file' | 'directory';
  mode: number;
  size: number;
  content: Buffer;
}

export interface InspectedTarball {
  manifest: PackageManifestSummary;
  integrity: TarballIntegrity;
  entries: TarballEntry[];
  fileCount: number;
  uncompressedBytes: number;
}

export function isValidNpmPackageName(name: string): boolean {
  if (!name || name.length > 214) return false;
  if (name.startsWith('.') || name.startsWith('_')) return false;
  if (name.includes('..') || name.includes('\\') || name.includes('\0')) return false;
  return NPM_PACKAGE_NAME_RE.test(name);
}

export function isValidSemVer(version: string): boolean {
  return Boolean(version && version.length <= 64 && SEMVER_RE.test(version));
}

export function sanitizePackageKey(npmName: string): string {
  return npmName.replace(/^@/, 'at_').replace(/\//g, '__').replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function computeTarballIntegrity(tgzBuffer: Buffer): TarballIntegrity {
  const sha512B64 = crypto.createHash('sha512').update(tgzBuffer).digest('base64');
  const shasum = crypto.createHash('sha1').update(tgzBuffer).digest('hex');
  const sha256 = crypto.createHash('sha256').update(tgzBuffer).digest('hex');
  return {
    integrity: `sha512-${sha512B64}`,
    shasum,
    sha256,
    sizeBytes: tgzBuffer.length,
  };
}

function validateSafeArchivePath(rawName: string): string {
  if (!rawName || rawName.includes('\0')) {
    throw new Error('Archive contains empty or NUL-byte path entry.');
  }
  if (rawName.includes('\\')) {
    throw new Error(`Archive contains unsafe backslash path: "${rawName}".`);
  }
  if (rawName.startsWith('/') || /^[a-zA-Z]:/.test(rawName)) {
    throw new Error(`Archive contains absolute path entry: "${rawName}".`);
  }
  if (rawName.split('/').includes('..')) {
    throw new Error(`Archive path traversal detected: "${rawName}".`);
  }
  const normalized = path.posix.normalize(rawName);
  if (normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) {
    throw new Error(`Archive path traversal detected: "${rawName}".`);
  }
  if (normalized === '.') {
    return normalized;
  }
  return normalized.replace(/^\.\//, '');
}

function parseJsonSafe(text: string): Record<string, unknown> {
  const parsed = JSON.parse(text, (key, value) => {
    if (FORBIDDEN_JSON_KEYS.has(key)) {
      throw new Error(`Forbidden prototype key "${key}" found in package.json.`);
    }
    return value;
  }) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('package.json must be a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function readStringMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_JSON_KEYS.has(k)) continue;
    if (typeof v === 'string' && k.length <= 214 && v.length <= 256) {
      out[k] = v;
    }
  }
  return out;
}

function writeOctal(buf: Buffer, offset: number, length: number, value: number): void {
  const str = Math.max(0, Math.floor(value)).toString(8);
  const padded = str.padStart(length - 1, '0').slice(-(length - 1));
  buf.write(padded, offset, length - 1, 'ascii');
  buf[offset + length - 1] = 0;
}

function writeHeaderChecksum(header: Buffer): void {
  header.fill(0x20, 148, 156);
  let sum = 0;
  for (let i = 0; i < 512; i += 1) {
    sum += header[i]!;
  }
  const oct = sum.toString(8).padStart(6, '0');
  header.write(oct, 148, 6, 'ascii');
  header[154] = 0;
  header[155] = 0x20;
}

/**
 * Builds a valid npm-compatible `.tgz` archive with files under `package/`.
 */
export function buildNpmTarball(files: Record<string, string | Buffer>): Buffer {
  const chunks: Buffer[] = [];
  for (const [relPath, rawContent] of Object.entries(files)) {
    const cleanRel = validateSafeArchivePath(relPath).replace(/^package\//, '');
    const fullName = `package/${cleanRel}`;
    const data = Buffer.isBuffer(rawContent) ? rawContent : Buffer.from(rawContent, 'utf8');
    const header = Buffer.alloc(512, 0);

    if (Buffer.byteLength(fullName, 'utf8') > 100) {
      const idx = fullName.lastIndexOf('/');
      const prefix = idx > 0 ? fullName.slice(0, idx) : '';
      const base = idx > 0 ? fullName.slice(idx + 1) : fullName;
      if (Buffer.byteLength(base, 'utf8') > 100 || Buffer.byteLength(prefix, 'utf8') > 155) {
        throw new Error(`Tarball entry path too long: "${fullName}".`);
      }
      header.write(base, 0, Math.min(100, Buffer.byteLength(base, 'utf8')), 'utf8');
      header.write(prefix, 345, Math.min(155, Buffer.byteLength(prefix, 'utf8')), 'utf8');
    } else {
      header.write(fullName, 0, Buffer.byteLength(fullName, 'utf8'), 'utf8');
    }

    writeOctal(header, 100, 8, 0o644); // mode
    writeOctal(header, 108, 8, 0); // uid
    writeOctal(header, 116, 8, 0); // gid
    writeOctal(header, 124, 12, data.length); // size
    writeOctal(header, 136, 12, Math.floor(Date.now() / 1000)); // mtime
    header[156] = '0'.charCodeAt(0); // regular file
    header.write('ustar', 257, 5, 'ascii');
    header[262] = 0;
    header.write('00', 263, 2, 'ascii');
    writeHeaderChecksum(header);

    chunks.push(header);
    if (data.length > 0) {
      chunks.push(data);
      const rem = data.length % 512;
      if (rem !== 0) {
        chunks.push(Buffer.alloc(512 - rem, 0));
      }
    }
  }
  // End-of-archive two zero blocks
  chunks.push(Buffer.alloc(1024, 0));
  const tarBuf = Buffer.concat(chunks);
  return zlib.gzipSync(tarBuf, { level: 6 });
}

function readTarString(buf: Buffer, start: number, end: number): string {
  const slice = buf.subarray(start, end);
  const nul = slice.indexOf(0);
  return slice.subarray(0, nul === -1 ? slice.length : nul).toString('utf8');
}

function readTarOctal(buf: Buffer, start: number, end: number): number {
  const raw = readTarString(buf, start, end).trim();
  if (!raw) return 0;
  if (!/^[0-7]+$/.test(raw)) {
    throw new Error(`Invalid octal header value in tar archive: "${raw}".`);
  }
  const val = Number.parseInt(raw, 8);
  if (!Number.isSafeInteger(val) || val < 0) {
    throw new Error(`Invalid octal header value in tar archive: "${raw}".`);
  }
  return val;
}

export function inspectNpmTarball(tgzBuffer: Buffer): InspectedTarball {
  if (!Buffer.isBuffer(tgzBuffer) || tgzBuffer.length === 0) {
    throw new Error('Tarball payload is empty.');
  }
  if (tgzBuffer.length > MAX_TARBALL_COMPRESSED_BYTES) {
    throw new Error(`Tarball exceeds maximum compressed size (${MAX_TARBALL_COMPRESSED_BYTES} bytes).`);
  }

  let tarBuf: Buffer;
  try {
    tarBuf = zlib.gunzipSync(tgzBuffer, { maxOutputLength: MAX_TARBALL_UNCOMPRESSED_BYTES });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Corrupted gzip archive.';
    throw new Error(`Failed to decompress .tgz archive: ${msg}`, { cause: err });
  }

  const entries: TarballEntry[] = [];
  let offset = 0;
  let totalUncompressed = 0;
  let manifestBuf: Buffer | null = null;
  let topLevelManifestBuf: Buffer | null = null;

  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    // Two zero blocks end the archive
    if (header.every((b) => b === 0)) {
      break;
    }

    const baseName = readTarString(header, 0, 100);
    const prefix = readTarString(header, 345, 500);
    const rawName = prefix ? `${prefix}/${baseName}` : baseName;
    const typeFlag = header[156] === 0 ? '0' : String.fromCharCode(header[156]!);
    const mode = readTarOctal(header, 100, 108);
    const size = readTarOctal(header, 124, 136);

    offset += 512;
    const paddedSize = Math.ceil(size / 512) * 512;
    if (offset + paddedSize > tarBuf.length) {
      throw new Error('Truncated tar archive entry.');
    }

    // Ignore GNU pax extended headers ('x'/'g') safely after advancing
    if (typeFlag === 'x' || typeFlag === 'g') {
      offset += paddedSize;
      continue;
    }

    // Reject symlinks, hardlinks, FIFOs, devices
    if (typeFlag !== '0' && typeFlag !== '5') {
      throw new Error(`Disallowed tar entry type "${typeFlag}" for "${rawName}".`);
    }

    const cleanName = validateSafeArchivePath(rawName);
    if (cleanName === '.') {
      offset += paddedSize;
      continue;
    }

    if (entries.length + 1 > MAX_TARBALL_ENTRIES) {
      throw new Error(`Tarball exceeds maximum allowed entries (${MAX_TARBALL_ENTRIES}).`);
    }
    if (typeFlag === '0') {
      if (totalUncompressed + size > MAX_TARBALL_UNCOMPRESSED_BYTES) {
        throw new Error(`Tarball exceeds uncompressed limit (${MAX_TARBALL_UNCOMPRESSED_BYTES} bytes).`);
      }
      totalUncompressed += size;
    }

    const entryContent =
      typeFlag === '5' ? Buffer.alloc(0) : Buffer.from(tarBuf.subarray(offset, offset + size));
    entries.push({
      name: cleanName,
      type: typeFlag === '5' ? 'directory' : 'file',
      mode: mode & 0o777,
      size,
      content: entryContent,
    });

    if (typeFlag === '0') {
      const lower = cleanName.toLowerCase();
      if (lower === 'package/package.json') {
        manifestBuf = entries[entries.length - 1]!.content;
      } else if (lower.split('/').length === 2 && lower.endsWith('/package.json')) {
        topLevelManifestBuf = entries[entries.length - 1]!.content;
      }
    }

    offset += paddedSize;
  }

  const chosenManifestBuf = manifestBuf ?? topLevelManifestBuf;
  if (!chosenManifestBuf) {
    throw new Error('Archive is missing required package/package.json manifest.');
  }

  const raw = parseJsonSafe(chosenManifestBuf.toString('utf8'));
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const version = typeof raw.version === 'string' ? raw.version.trim() : '';

  if (!isValidNpmPackageName(name)) {
    throw new Error(`Invalid npm package name in package.json: "${name}".`);
  }
  if (!isValidSemVer(version)) {
    throw new Error(`Invalid semantic version in package.json: "${version}".`);
  }

  const scripts = readStringMap(raw.scripts);
  const lifecycleScripts = Object.keys(scripts).filter((s) => LIFECYCLE_SCRIPT_NAMES.has(s));

  const manifest: PackageManifestSummary = {
    name,
    version,
    description: typeof raw.description === 'string' ? raw.description.slice(0, 600) : '',
    license: typeof raw.license === 'string' ? raw.license.slice(0, 80) : 'UNLICENSED',
    main: typeof raw.main === 'string' ? raw.main.slice(0, 200) : undefined,
    module: typeof raw.module === 'string' ? raw.module.slice(0, 200) : undefined,
    types: typeof raw.types === 'string' ? raw.types.slice(0, 200) : undefined,
    dependencies: readStringMap(raw.dependencies),
    peerDependencies: readStringMap(raw.peerDependencies),
    optionalDependencies: readStringMap(raw.optionalDependencies),
    devDependencies: readStringMap(raw.devDependencies),
    scripts,
    engines: raw.engines && typeof raw.engines === 'object' ? readStringMap(raw.engines) : undefined,
    keywords: Array.isArray(raw.keywords)
      ? raw.keywords.filter((k): k is string => typeof k === 'string').slice(0, 32)
      : [],
    lifecycleScripts,
    raw,
  };

  return {
    manifest,
    integrity: computeTarballIntegrity(tgzBuffer),
    entries,
    fileCount: entries.filter((e) => e.type === 'file').length,
    uncompressedBytes: totalUncompressed,
  };
}

/**
 * Safely extracts an inspected tarball into `targetDir` with strict directory containment.
 * Never creates symlinks, never executes scripts, strips leading `package/` prefix.
 */
export function extractNpmTarballSafely(inspected: InspectedTarball, targetDir: string): string[] {
  const resolvedRoot = path.resolve(targetDir);
  fs.mkdirSync(resolvedRoot, { recursive: true });
  const writtenFiles: string[] = [];

  for (const entry of inspected.entries) {
    if (entry.type !== 'file') continue;
    const stripped = entry.name.replace(/^[^/]+\//, '');
    if (!stripped || stripped === entry.name) continue;
    const safeRel = validateSafeArchivePath(stripped);
    const dest = path.resolve(resolvedRoot, safeRel);
    if (dest !== resolvedRoot && !dest.startsWith(resolvedRoot + path.sep)) {
      throw new Error(`Extraction path escape blocked: "${entry.name}".`);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, entry.content, { mode: 0o644 });
    writtenFiles.push(safeRel);
  }
  return writtenFiles;
}
