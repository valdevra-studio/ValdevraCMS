/**
 * Verified Local NPM Library Bridge Contracts for @cmsvaldevra/sdk.
 *
 * Allows ValdevraCMS Pro plugins to declare and safely consume verified local
 * npm packages already bundled into the host build (or explicitly registered by
 * the host application) with zero external CDN fetches, zero runtime eval(),
 * SemVer compatibility checks, and strict security blocklisting of raw network
 * / server-only packages.
 */

export type ValdevraNpmLibraryCategory =
  | 'ui'
  | 'icons'
  | 'validation'
  | 'styling'
  | 'state'
  | 'animation'
  | 'utilities'
  | 'data'
  | 'custom';

export interface ValdevraNpmLibraryMeta {
  readonly name: string;
  readonly version: string;
  readonly category: ValdevraNpmLibraryCategory;
  readonly summary: string;
  readonly license: string;
  readonly source: 'core-bundled' | 'host-registered';
  readonly locked?: boolean;
  readonly networkFree: boolean;
  readonly exportsPreview: readonly string[];
  readonly exampleSnippet: string;
}

export interface ValdevraNpmLibraryDescriptor<TModule = unknown>
  extends Omit<ValdevraNpmLibraryMeta, 'source' | 'locked' | 'networkFree'> {
  readonly source?: 'core-bundled' | 'host-registered';
  readonly locked?: boolean;
  readonly networkFree?: boolean;
  /** Optional already-resolved module namespace for synchronous api.libs.get/require(). */
  readonly module?: TModule;
  /** Synchronous or lazy async loader returning the npm package namespace. */
  readonly load: () => TModule | Promise<TModule>;
}

export interface ValdevraNpmCompatibilityEntry {
  readonly name: string;
  readonly requiredRange: string;
  readonly installedVersion?: string;
  readonly status: 'satisfied' | 'missing' | 'disabled' | 'version-mismatch' | 'blocked';
  readonly reason: string;
}

export interface ValdevraNpmCompatibilityReport {
  readonly compatible: boolean;
  readonly entries: readonly ValdevraNpmCompatibilityEntry[];
  readonly satisfied: readonly ValdevraNpmCompatibilityEntry[];
  readonly missing: readonly ValdevraNpmCompatibilityEntry[];
  readonly disabled: readonly ValdevraNpmCompatibilityEntry[];
  readonly versionMismatches: readonly ValdevraNpmCompatibilityEntry[];
  readonly blocked: readonly ValdevraNpmCompatibilityEntry[];
}

export interface ValdevraNpmLibraryReportRow extends ValdevraNpmLibraryMeta {
  readonly enabled: boolean;
  readonly loaded: boolean;
  readonly consumers: readonly string[];
  readonly declaredBy: readonly string[];
  readonly resolutionCount: number;
  readonly lastResolvedAt: string | null;
}

export interface ValdevraNpmSelfTestResult {
  readonly name: string;
  readonly version: string;
  readonly ok: boolean;
  readonly durationMs: number;
  readonly exportCount: number;
  readonly sampleExports: readonly string[];
  readonly message: string;
}

export interface ValdevraNpmRegistryReport {
  readonly bridgeEnabled: boolean;
  readonly requireDeclaredDependencies: boolean;
  readonly strictSemverMatching: boolean;
  readonly allowHostRegistration: boolean;
  readonly totalLibraries: number;
  readonly enabledCount: number;
  readonly disabledCount: number;
  readonly customHostCount: number;
  readonly blockedRuleCount: number;
  readonly totalResolutions: number;
  readonly activeConsumerCount: number;
  readonly libraries: readonly ValdevraNpmLibraryReportRow[];
}

export interface ValdevraPluginLibrariesAPI {
  /** Returns true when the npm library is registered, unblocked, and enabled in Core Pro. */
  readonly has: (name: string) => boolean;
  /** Returns true when the current plugin declared this package in manifest.npmDependencies. */
  readonly isDeclared: (name: string) => boolean;
  /** Synchronously returns the already-loaded npm module namespace, or undefined if unavailable. */
  readonly get: <T = unknown>(name: string) => T | undefined;
  /** Synchronously returns the npm module namespace or throws a typed ValdevraError. */
  readonly require: <T = unknown>(name: string) => T;
  /** Asynchronously loads (and caches) a verified or lazy host-registered npm module. */
  readonly load: <T = unknown>(name: string) => Promise<T>;
  /** Lists metadata for all currently enabled verified npm libraries. */
  readonly list: () => readonly ValdevraNpmLibraryMeta[];
  /** Returns metadata for a specific registered library (or null if unknown). */
  readonly getMeta: (name: string) => ValdevraNpmLibraryMeta | null;
  /** Evaluates a package->SemVer range map against Core Pro's verified registry. */
  readonly checkCompatibility: (
    requirements: Record<string, string>
  ) => ValdevraNpmCompatibilityReport;
}

/**
 * Valid npm package specifier (supports scoped `@scope/pkg` and safe subpaths like `motion/react`).
 * Rejects URLs, traversal (`..`), file/git protocols, whitespace, and shell metacharacters.
 */
const NPM_PACKAGE_NAME_REGEX =
  /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?[a-z0-9][a-z0-9._-]{0,63}(?:\/[a-z0-9][a-z0-9._-]{0,63}){0,3}$/;

export function isValidNpmPackageName(name: string): boolean {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 140) return false;
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes(':')) return false;
  return NPM_PACKAGE_NAME_REGEX.test(trimmed);
}

/**
 * Extracts the root package name from a specifier (e.g. `motion/react` -> `motion`,
 * `@scope/pkg/sub` -> `@scope/pkg`).
 */
export function getRootNpmPackageName(specifier: string): string {
  const trimmed = specifier.trim();
  if (trimmed.startsWith('@')) {
    const parts = trimmed.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : trimmed;
  }
  return trimmed.split('/')[0] ?? trimmed;
}

interface BlockedNpmRule {
  readonly id: string;
  readonly reason: string;
  readonly packages: readonly string[];
}

export const BLOCKED_NPM_PACKAGE_GROUPS: readonly BlockedNpmRule[] = Object.freeze([
  {
    id: 'network-clients',
    reason:
      'Blocked by local-only policy: plugins may not bundle raw HTTP/WebSocket clients. Register approved external endpoints visually in Admin -> Settings -> External APIs.',
    packages: [
      'axios',
      'node-fetch',
      'cross-fetch',
      'isomorphic-fetch',
      'isomorphic-unfetch',
      'unfetch',
      'undici',
      'got',
      'superagent',
      'ky',
      'request',
      'needle',
      'phin',
      'ws',
      'socket.io',
      'socket.io-client',
      'eventsource',
      'ofetch',
      'wretch',
    ],
  },
  {
    id: 'node-runtime',
    reason:
      'Blocked for sandbox isolation: Node.js filesystem, process, network, and VM modules cannot run inside browser CMS plugins.',
    packages: [
      'fs',
      'fs/promises',
      'child_process',
      'cluster',
      'dgram',
      'dns',
      'http',
      'http2',
      'https',
      'inspector',
      'module',
      'net',
      'os',
      'path',
      'perf_hooks',
      'process',
      'readline',
      'repl',
      'tls',
      'tty',
      'v8',
      'vm',
      'worker_threads',
      'zlib',
    ],
  },
  {
    id: 'host-internals',
    reason:
      'Blocked to preserve host boundary: framework server internals, CLI tooling, and direct AI SDK clients are restricted to CMS core.',
    packages: [
      'next',
      '@google/genai',
      'openai',
      '@anthropic-ai/sdk',
      'firebase-admin',
      'firebase-tools',
      'dotenv',
      'vitest',
      'eslint',
      'typescript',
      'tsx',
      'esbuild',
      'webpack',
      'playwright',
      'puppeteer',
    ],
  },
]);

const BLOCKED_LOOKUP = new Map<string, string>();
for (const group of BLOCKED_NPM_PACKAGE_GROUPS) {
  for (const pkg of group.packages) {
    BLOCKED_LOOKUP.set(pkg, group.reason);
  }
}

export const BLOCKED_NPM_PACKAGE_COUNT = BLOCKED_LOOKUP.size;

export function isBlockedNpmPackage(name: string): { blocked: boolean; reason?: string } {
  const trimmed = name.trim().toLowerCase();
  if (!trimmed) {
    return { blocked: true, reason: 'Package name cannot be empty.' };
  }
  if (trimmed.startsWith('node:') || trimmed.startsWith('bun:') || trimmed.startsWith('deno:')) {
    return {
      blocked: true,
      reason:
        'Blocked for sandbox isolation: server runtime protocol imports (node:/bun:/deno:) are not allowed in CMS plugins.',
    };
  }
  if (/^(?:https?:|file:|git\+|data:|javascript:)/i.test(trimmed)) {
    return {
      blocked: true,
      reason:
        'Blocked for security: remote URL, file:, git+, and data: package specifiers are forbidden. Use verified local npm packages only.',
    };
  }
  const direct = BLOCKED_LOOKUP.get(trimmed);
  if (direct) return { blocked: true, reason: direct };
  const root = getRootNpmPackageName(trimmed);
  const rootReason = BLOCKED_LOOKUP.get(root);
  if (rootReason) return { blocked: true, reason: rootReason };
  return { blocked: false };
}

/**
 * Curated list of real, local-only npm packages installed in ValdevraCMS Pro's
 * package.json and exposed through Core Pro's verified runtime library bridge.
 */
export const BUILTIN_NPM_LIBRARIES_META: readonly ValdevraNpmLibraryMeta[] = Object.freeze([
  {
    name: 'react',
    version: '19.2.1',
    category: 'ui',
    summary: 'Core UI runtime for components, hooks, refs, memoization, and JSX elements.',
    license: 'MIT',
    source: 'core-bundled',
    locked: true,
    networkFree: true,
    exportsPreview: ['createElement', 'useState', 'useEffect', 'useMemo', 'useCallback', 'Fragment'],
    exampleSnippet: `import React, { useState } from 'react';\n// Or via Core Pro runtime bridge:\nconst ReactLib = api.libs.require<typeof import('react')>('react');`,
  },
  {
    name: 'react-dom',
    version: '19.2.1',
    category: 'ui',
    summary: 'DOM helpers including createPortal for accessible overlays and popovers.',
    license: 'MIT',
    source: 'core-bundled',
    locked: true,
    networkFree: true,
    exportsPreview: ['createPortal', 'flushSync', 'version'],
    exampleSnippet: `import { createPortal } from 'react-dom';\nconst { createPortal: portal } = api.libs.require<typeof import('react-dom')>('react-dom');`,
  },
  {
    name: 'zod',
    version: '4.6.7',
    category: 'validation',
    summary: 'TypeScript-first schema validation for plugin settings, block data, and forms.',
    license: 'MIT',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['z', 'ZodError', 'ZodObject', 'ZodString', 'ZodNumber'],
    exampleSnippet: `const { z } = api.libs.require<typeof import('zod')>('zod');\nconst BannerSchema = z.object({ message: z.string().min(1), visible: z.boolean() });`,
  },
  {
    name: 'lucide-react',
    version: '0.553.0',
    category: 'icons',
    summary: '1,500+ crisp stroke-based SVG icons for admin panels, widgets, and editor blocks.',
    license: 'ISC',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['Sparkles', 'Bell', 'Check', 'Search', 'Settings', 'Package', 'ArrowRight'],
    exampleSnippet: `const { Bell, CheckCircle2 } = api.libs.require<typeof import('lucide-react')>('lucide-react');`,
  },
  {
    name: 'clsx',
    version: '2.1.1',
    category: 'styling',
    summary: 'Tiny conditional className builder for dynamic Tailwind component states.',
    license: 'MIT',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['clsx', 'default'],
    exampleSnippet: `const { clsx } = api.libs.require<typeof import('clsx')>('clsx');\nconst cls = clsx('rounded border px-3 py-2', isActive && 'bg-slate-900 text-white');`,
  },
  {
    name: 'tailwind-merge',
    version: '3.3.1',
    category: 'styling',
    summary: 'Conflict-free Tailwind CSS class merger so plugin widgets stay crisp inside any theme.',
    license: 'MIT',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['twMerge', 'twJoin', 'extendTailwindMerge'],
    exampleSnippet: `const { twMerge } = api.libs.require<typeof import('tailwind-merge')>('tailwind-merge');\nconst merged = twMerge('px-3 py-1 text-xs', customClassName);`,
  },
  {
    name: 'class-variance-authority',
    version: '0.7.1',
    category: 'styling',
    summary: 'Structured variant system (cva) for reusable multi-state plugin UI primitives.',
    license: 'Apache-2.0',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['cva', 'cx'],
    exampleSnippet: `const { cva } = api.libs.require<typeof import('class-variance-authority')>('class-variance-authority');\nconst badge = cva('text-xs font-medium', { variants: { tone: { neutral: 'text-slate-600' } } });`,
  },
  {
    name: 'zustand',
    version: '5.1.0',
    category: 'state',
    summary: 'Lightweight reactive store for isolated client state shared across plugin slots.',
    license: 'MIT',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['create', 'createStore', 'useStore'],
    exampleSnippet: `const { createStore } = api.libs.require<typeof import('zustand')>('zustand');\nconst store = createStore(() => ({ count: 0 }));`,
  },
  {
    name: 'motion/react',
    version: '12.23.24',
    category: 'animation',
    summary: 'Hardware-accelerated React animation primitives with reduced-motion support.',
    license: 'MIT',
    source: 'core-bundled',
    networkFree: true,
    exportsPreview: ['motion', 'AnimatePresence', 'useReducedMotion', 'useScroll'],
    exampleSnippet: `const { motion, AnimatePresence } = api.libs.require<typeof import('motion/react')>('motion/react');`,
  },
]);

interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
}

function parseSemVerCore(raw: string): ParsedSemVer | null {
  const m = raw.trim().replace(/^v/i, '').match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: m[2] !== undefined ? Number(m[2]) : 0,
    patch: m[3] !== undefined ? Number(m[3]) : 0,
  };
}

function compareSemVer(a: ParsedSemVer, b: ParsedSemVer): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function satisfiesSingleComparator(installed: ParsedSemVer, token: string): boolean {
  const t = token.trim();
  if (!t || t === '*' || t === 'x' || t === 'X' || t.toLowerCase() === 'latest') {
    return true;
  }

  // Wildcard ranges: 4.x, 4.6.x, 4.*
  const wildMatch = t.match(/^(\d+)(?:\.(\d+|x|X|\*))?(?:\.(x|X|\*))?$/);
  if (wildMatch && (t.includes('x') || t.includes('X') || t.includes('*') || wildMatch[2] === undefined || wildMatch[3] === undefined)) {
    const reqMaj = Number(wildMatch[1]);
    if (installed.major !== reqMaj) return false;
    if (wildMatch[2] && !/^[xX*]$/.test(wildMatch[2])) {
      return installed.minor === Number(wildMatch[2]);
    }
    return true;
  }

  // Caret range (^1.2.3)
  if (t.startsWith('^')) {
    const req = parseSemVerCore(t.slice(1));
    if (!req) return false;
    if (compareSemVer(installed, req) < 0) return false;
    if (req.major > 0) return installed.major === req.major;
    if (req.minor > 0) return installed.major === 0 && installed.minor === req.minor;
    return installed.major === 0 && installed.minor === 0 && installed.patch === req.patch;
  }

  // Tilde range (~1.2.3)
  if (t.startsWith('~')) {
    const req = parseSemVerCore(t.slice(1));
    if (!req) return false;
    if (compareSemVer(installed, req) < 0) return false;
    return installed.major === req.major && installed.minor === req.minor;
  }

  // Explicit inequality comparators
  const opMatch = t.match(/^(>=|<=|>|<|=)\s*(.+)$/);
  if (opMatch) {
    const op = opMatch[1];
    const req = parseSemVerCore(opMatch[2] ?? '');
    if (!req) return false;
    const cmp = compareSemVer(installed, req);
    if (op === '>=') return cmp >= 0;
    if (op === '<=') return cmp <= 0;
    if (op === '>') return cmp > 0;
    if (op === '<') return cmp < 0;
    return cmp === 0;
  }

  // Exact match
  const exact = parseSemVerCore(t);
  if (!exact) return false;
  return compareSemVer(installed, exact) === 0;
}

/**
 * Evaluates standard npm SemVer range expressions (`*`, `latest`, `1.2.3`, `^1.2.3`,
 * `~1.2.3`, `>=1.0.0 <2.0.0`, `1.x`, `^3.0.0 || ^4.0.0`).
 */
export function isNpmRangeSatisfied(installedVersion: string, requiredRange: string): boolean {
  const installed = parseSemVerCore(installedVersion);
  if (!installed) return false;
  const trimmed = requiredRange.trim();
  if (!trimmed || trimmed === '*' || trimmed.toLowerCase() === 'latest') return true;

  const orBranches = trimmed.split('||').map((b) => b.trim()).filter(Boolean);
  if (orBranches.length === 0) return false;

  return orBranches.some((branch) => {
    // Support hyphen ranges: 1.0.0 - 2.0.0
    const hyphen = branch.match(/^([^\s]+)\s+-\s+([^\s]+)$/);
    if (hyphen) {
      return (
        satisfiesSingleComparator(installed, `>=${hyphen[1]}`) &&
        satisfiesSingleComparator(installed, `<=${hyphen[2]}`)
      );
    }
    const tokens = branch.split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every((tok) => satisfiesSingleComparator(installed, tok));
  });
}

export function isValidNpmRangeString(range: string): boolean {
  if (typeof range !== 'string') return false;
  const trimmed = range.trim();
  if (!trimmed || trimmed.length > 80) return false;
  if (trimmed === '*' || trimmed.toLowerCase() === 'latest') return true;
  if (/^(?:https?:|file:|git\+|data:|javascript:)/i.test(trimmed)) return false;
  return /^[0-9A-Za-z.^~><=|\s+-]+$/.test(trimmed);
}

/**
 * Checks a plugin's `manifest.npmDependencies` map against available Core Pro libraries.
 */
export function checkNpmDependenciesCompatibility(
  requirements: Record<string, string> | undefined,
  availableLibraries: readonly Pick<ValdevraNpmLibraryMeta, 'name' | 'version'>[] = BUILTIN_NPM_LIBRARIES_META,
  disabledLibraryNames: ReadonlySet<string> = new Set(),
  strictSemver = true
): ValdevraNpmCompatibilityReport {
  const entries: ValdevraNpmCompatibilityEntry[] = [];
  if (!requirements) {
    return Object.freeze({
      compatible: true,
      entries: [],
      satisfied: [],
      missing: [],
      disabled: [],
      versionMismatches: [],
      blocked: [],
    });
  }

  const libMap = new Map<string, string>();
  for (const lib of availableLibraries) {
    libMap.set(lib.name, lib.version);
  }

  for (const [rawName, rawRange] of Object.entries(requirements)) {
    const name = rawName.trim();
    const requiredRange = String(rawRange ?? '*').trim() || '*';

    const blockCheck = isBlockedNpmPackage(name);
    if (blockCheck.blocked) {
      entries.push({
        name,
        requiredRange,
        status: 'blocked',
        reason: blockCheck.reason ?? `Package "${name}" is blocked by Core Pro security policy.`,
      });
      continue;
    }

    if (!isValidNpmPackageName(name)) {
      entries.push({
        name,
        requiredRange,
        status: 'blocked',
        reason: `"${name}" is not a valid npm package specifier.`,
      });
      continue;
    }

    const installedVersion = libMap.get(name);
    if (!installedVersion) {
      entries.push({
        name,
        requiredRange,
        status: 'missing',
        reason: `Package "${name}" (${requiredRange}) is not bundled in Core Pro yet. Install it locally and register it via kernel.registerNpmLibrary().`,
      });
      continue;
    }

    if (disabledLibraryNames.has(name)) {
      entries.push({
        name,
        requiredRange,
        installedVersion,
        status: 'disabled',
        reason: `Package "${name}" v${installedVersion} is installed but currently disabled in Core Pro -> NPM Libraries.`,
      });
      continue;
    }

    if (strictSemver && !isNpmRangeSatisfied(installedVersion, requiredRange)) {
      entries.push({
        name,
        requiredRange,
        installedVersion,
        status: 'version-mismatch',
        reason: `Requires "${name}" ${requiredRange}, but Core Pro provides v${installedVersion}.`,
      });
      continue;
    }

    entries.push({
      name,
      requiredRange,
      installedVersion,
      status: 'satisfied',
      reason: `Verified local package "${name}" v${installedVersion} satisfies ${requiredRange}.`,
    });
  }

  const satisfied = entries.filter((e) => e.status === 'satisfied');
  const missing = entries.filter((e) => e.status === 'missing');
  const disabled = entries.filter((e) => e.status === 'disabled');
  const versionMismatches = entries.filter((e) => e.status === 'version-mismatch');
  const blocked = entries.filter((e) => e.status === 'blocked');

  return Object.freeze({
    compatible:
      missing.length === 0 &&
      disabled.length === 0 &&
      versionMismatches.length === 0 &&
      blocked.length === 0,
    entries: Object.freeze(entries),
    satisfied: Object.freeze(satisfied),
    missing: Object.freeze(missing),
    disabled: Object.freeze(disabled),
    versionMismatches: Object.freeze(versionMismatches),
    blocked: Object.freeze(blocked),
  });
}

/**
 * Safe linear-time static scanner extracting bare external npm package specifiers
 * from TypeScript/TSX/JS source code (ignores relative paths, `@/` aliases, and `@cmsvaldevra/sdk`).
 */
export function extractNpmImportsFromSource(sourceCode: string): string[] {
  const found = new Set<string>();
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[\s\S]{0,400}?\bfrom\s+['"]([^'"]+)['"]/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];

  for (const regex of patterns) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(sourceCode)) !== null) {
      const spec = (match[1] ?? '').trim();
      if (!spec) continue;
      if (
        spec.startsWith('./') ||
        spec.startsWith('../') ||
        spec.startsWith('/') ||
        spec.startsWith('@/') ||
        spec === '@cmsvaldevra/sdk' ||
        spec.startsWith('@cmsvaldevra/sdk/')
      ) {
        continue;
      }
      found.add(spec);
    }
  }

  // Also scan explicit api.libs.get / require / load calls with string literals
  const libsCallRegex = /\bapi\.libs\.(?:get|require|load)\s*(?:<[^>]{1,120}>)?\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let libMatch: RegExpExecArray | null;
  while ((libMatch = libsCallRegex.exec(sourceCode)) !== null) {
    const spec = (libMatch[1] ?? '').trim();
    if (spec) found.add(spec);
  }

  return Array.from(found).sort();
}
