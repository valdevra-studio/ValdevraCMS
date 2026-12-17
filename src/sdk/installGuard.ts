/**
 * Mandatory Local Pre-Install Security & Error Verification Gate.
 *
 * Runs 100% locally inside the CMS (zero external backend HTTP calls) before
 * any user-built plugin or theme package is installed or upgraded.
 *
 * 6 Verification Gates:
 *   1. Schema, Manifest & Core Protection
 *   2. Security Payload & External API Allowlist Scan
 *   3. Source Folder & Code Security Audit (when folder/.zip source files are supplied)
 *   4. Dependency Graph (plugins) or Theme Slots & WCAG Contrast (themes)
 *   5. Isolated Sandbox Runtime Error Dry-Run
 *   6. Canonical SHA-256 Integrity & Optional Publisher Signature
 */

import { auditPluginSourceCode, type PluginAuditSourceFile } from './auditor';
import { validateExtensionFolderFiles } from './folderValidator';
import {
  buildValdevraPluginFromPackage,
  buildValdevraThemeFromPackage,
  parseExternalExtensionPackage,
} from './packages';
import {
  BUILTIN_NPM_LIBRARIES_META,
  checkNpmDependenciesCompatibility,
} from './npmLibraries';
import { resolvePluginLoadOrder } from './resilience';
import { isSafeExternalApiUrl, isUrlAllowedByExternalApis } from './schemas';
import { verifyExtensionPackageSignature } from './signing';
import { validateExternalPlugin, validateExternalTheme } from './standard';
import { testValdevraPlugin } from './testing';
import { auditThemeTokens } from './themeAudit';
import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  isSemVerCompatible,
  type ValdevraExternalApiConfig,
  type ValdevraExternalPluginPackage,
  type ValdevraExternalThemePackage,
  type ValdevraPluginManifest,
  type ValdevraPublisherSignatureEnvelope,
} from './types';
import { computePackageIntegrity } from './utils';

export type InstallCheckStatus = 'pass' | 'warn' | 'fail' | 'skipped';

export interface InstallCheckItem {
  readonly id:
    | 'schema-manifest'
    | 'security-payload'
    | 'source-audit'
    | 'deps-or-theme'
    | 'sandbox-dry-run'
    | 'integrity';
  readonly label: string;
  readonly status: InstallCheckStatus;
  readonly summary: string;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export interface ExtensionInstallVerificationReport {
  readonly valid: boolean;
  readonly status: 'verified' | 'verified-with-warnings' | 'blocked';
  readonly kind: 'plugin' | 'theme' | 'unknown';
  readonly id: string | null;
  readonly version: string | null;
  readonly apiVersion: string | null;
  readonly digest: string | null;
  readonly score: number;
  readonly grade: 'A' | 'B' | 'C' | 'D' | 'F';
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly checks: readonly InstallCheckItem[];
  readonly checkedAt: string;
  readonly packageData?: ValdevraExternalPluginPackage | ValdevraExternalThemePackage;
}

export interface VerifyExtensionBeforeInstallInput {
  readonly packageInput: unknown;
  readonly expectedKind?: 'plugin' | 'theme';
  readonly sourceFiles?: readonly PluginAuditSourceFile[];
  readonly installedPluginManifests?: readonly ValdevraPluginManifest[];
  readonly coreExtensionIds?: readonly string[];
  readonly allowedExternalApis?: readonly ValdevraExternalApiConfig[];
  readonly expectedDigest?: string;
  readonly signatureEnvelope?: ValdevraPublisherSignatureEnvelope;
  readonly verificationSecret?: string;
  readonly maxPackageBytes?: number;
  readonly strict?: boolean;
}

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const UNSAFE_HTML_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /<\s*script\b/i, label: 'inline <script> tag' },
  { pattern: /<\/\s*script\s*>/i, label: 'closing </script> tag' },
  { pattern: /<\s*iframe\b/i, label: 'embedded <iframe> tag' },
  { pattern: /<\s*object\b/i, label: 'embedded <object> tag' },
  { pattern: /<\s*embed\b/i, label: 'embedded <embed> tag' },
  { pattern: /<\s*svg\b/i, label: 'embedded <svg> tag' },
  { pattern: /<\s*math\b/i, label: 'embedded <math> tag' },
  { pattern: /<\s*foreignobject\b/i, label: 'embedded <foreignObject> tag' },
  { pattern: /<\s*noscript\b/i, label: 'embedded <noscript> tag' },
  { pattern: /<\s*template\b/i, label: 'embedded <template> tag' },
  { pattern: /(?:^|[\s/])srcdoc\s*=/i, label: 'inline srcdoc attribute' },
  { pattern: /(?:^|[\s/])on[a-z]{2,20}\s*=/i, label: 'inline event handler attribute' },
  { pattern: /\bjavascript\s*:/i, label: 'javascript: URI scheme' },
  { pattern: /\bvbscript\s*:/i, label: 'vbscript: URI scheme' },
  { pattern: /\bdata\s*:\s*(?:text\/html|image\/svg\+xml)/i, label: 'active data: URI payload' },
];

function decodeScanEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;|&newline;/gi, '');
}

const API_ENDPOINT_KEY_PATTERN = /(apiurl|api_url|endpoint|webhook|baseurl|base_url|fetchurl|fetch_url|remoteurl|remote_url)/i;

const RAW_JSON_PROTO_KEY_PATTERN = /"(?:__proto__|constructor|prototype)"\s*:/;

export interface PayloadSecurityScanResult {
  readonly errors: string[];
  readonly warnings: string[];
  readonly externalUrls: string[];
}

/**
 * Recursively scans a parsed extension package payload (bounded depth) for
 * prototype pollution keys, script/HTML injection, unsafe URI schemes, and
 * unapproved external API endpoint URLs.
 */
export function scanPayloadSecurity(
  payload: unknown,
  allowedExternalApis: readonly ValdevraExternalApiConfig[] = [],
  rawJsonText?: string
): PayloadSecurityScanResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const externalUrls: string[] = [];

  if (typeof rawJsonText === 'string' && RAW_JSON_PROTO_KEY_PATTERN.test(rawJsonText)) {
    errors.push(
      'Forbidden object key detected ("__proto__", "constructor", or "prototype") in raw package JSON.'
    );
  }

  const MAX_DEPTH = 14;
  const MAX_NODES = 4000;
  let visited = 0;

  const walk = (node: unknown, path: string, keyName: string, depth: number): void => {
    if (visited >= MAX_NODES) {
      if (visited === MAX_NODES) {
        errors.push('Package payload exceeds safe inspection size limit (4000 nodes).');
        visited++;
      }
      return;
    }
    visited++;

    if (depth > MAX_DEPTH) {
      errors.push(`Package payload exceeds safe nesting depth (${MAX_DEPTH}) at "${path}".`);
      return;
    }

    if (typeof node === 'string') {
      const normalizedNode = decodeScanEntities(node).replace(/[\u0000-\u001f\u007f]+/g, '');
      for (const rule of UNSAFE_HTML_PATTERNS) {
        if (rule.pattern.test(node) || rule.pattern.test(normalizedNode)) {
          errors.push(`Unsafe ${rule.label} detected at "${path}".`);
        }
      }

      const trimmed = node.trim();
      const looksLikeHttp = /^https?:\/\//i.test(trimmed);
      if (looksLikeHttp) {
        externalUrls.push(trimmed);
        if (API_ENDPOINT_KEY_PATTERN.test(keyName)) {
          if (!isSafeExternalApiUrl(trimmed)) {
            errors.push(
              `Unsafe external API endpoint at "${path}": only public HTTPS URLs without embedded credentials are permitted.`
            );
          } else if (!isUrlAllowedByExternalApis(trimmed, allowedExternalApis)) {
            errors.push(
              `Unapproved external API endpoint "${trimmed}" at "${path}". Add and enable this HTTPS endpoint visually in Admin -> Settings -> External APIs before installing.`
            );
          }
        } else if (trimmed.startsWith('http://')) {
          warnings.push(
            `Insecure "http://" link found at "${path}". Prefer HTTPS or a relative CMS route.`
          );
        }
      }
      return;
    }

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        walk(node[i], `${path}[${i}]`, keyName, depth + 1);
      }
      return;
    }

    if (node && typeof node === 'object') {
      for (const key of Object.getOwnPropertyNames(node)) {
        if (DANGEROUS_OBJECT_KEYS.has(key)) {
          errors.push(`Forbidden prototype-pollution key "${key}" detected at "${path}.${key}".`);
          continue;
        }
        const value = (node as Record<string, unknown>)[key];
        walk(value, path ? `${path}.${key}` : key, key, depth + 1);
      }
    }
  };

  walk(payload, '$', '', 0);

  return {
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
    externalUrls: Array.from(new Set(externalUrls)),
  };
}

function gradeFromScore(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

function buildBlockedReport(
  checks: InstallCheckItem[],
  kind: 'plugin' | 'theme' | 'unknown' = 'unknown',
  id: string | null = null,
  version: string | null = null,
  apiVersion: string | null = null,
  digest: string | null = null
): ExtensionInstallVerificationReport {
  const errors = checks.flatMap((c) => c.errors);
  const warnings = checks.flatMap((c) => c.warnings);
  const passed = checks.filter((c) => c.status === 'pass').length;
  const active = checks.filter((c) => c.status !== 'skipped').length || 1;
  const rawScore = Math.max(0, Math.round((passed / active) * 100) - errors.length * 10);
  const score = Math.min(rawScore, 49);

  return Object.freeze({
    valid: false,
    status: 'blocked',
    kind,
    id,
    version,
    apiVersion,
    digest,
    score,
    grade: gradeFromScore(score),
    errors: Object.freeze(Array.from(new Set(errors))),
    warnings: Object.freeze(Array.from(new Set(warnings))),
    checks: Object.freeze(checks),
    checkedAt: new Date().toISOString(),
  });
}

/**
 * Verifies an external user-made plugin or theme package for security and runtime
 * errors BEFORE installation. Runs strictly locally inside the CMS runtime.
 */
export async function verifyExtensionBeforeInstall(
  input: VerifyExtensionBeforeInstallInput
): Promise<ExtensionInstallVerificationReport> {
  const checks: InstallCheckItem[] = [];
  const rawJsonText = typeof input.packageInput === 'string' ? input.packageInput : undefined;
  const allowedApis = input.allowedExternalApis ?? [];
  const strict = input.strict !== false;
  const coreIds = new Set<string>([
    'valdevra-core-theme',
    'valdevra-core-pro',
    'valdevra-core-content',
    'valdevra-core-admin',
    ...(input.coreExtensionIds ?? []),
  ]);

  if (typeof input.maxPackageBytes === 'number' && input.maxPackageBytes > 0) {
    const encoder = new TextEncoder();
    const pkgBytes =
      rawJsonText !== undefined
        ? encoder.encode(rawJsonText).length
        : encoder.encode(JSON.stringify(input.packageInput) ?? '').length;
    const sourceBytes = (input.sourceFiles ?? []).reduce(
      (sum, f) => sum + encoder.encode(f.content).length,
      0
    );
    const totalBytes = pkgBytes + sourceBytes;
    if (totalBytes > input.maxPackageBytes) {
      const limitMb = (input.maxPackageBytes / (1024 * 1024)).toFixed(2);
      const actualMb = (totalBytes / (1024 * 1024)).toFixed(2);
      checks.push({
        id: 'schema-manifest',
        label: 'Schema, Manifest & Core Protection',
        status: 'fail',
        summary: `Package exceeds maximum allowed size (${actualMb} MB > ${limitMb} MB).`,
        errors: [
          `Package size (${totalBytes} bytes / ${actualMb} MB) exceeds the configured Core Pro limit of ${input.maxPackageBytes} bytes (${limitMb} MB).`,
        ],
        warnings: [],
      });
      return buildBlockedReport(checks);
    }
  }

  // Pre-check raw JSON syntax + raw prototype pollution keys before schema parse
  let parsedRawObject: unknown = input.packageInput;
  if (typeof input.packageInput === 'string') {
    const trimmed = input.packageInput.trim();
    if (!trimmed) {
      checks.push({
        id: 'schema-manifest',
        label: 'Schema, Manifest & Core Protection',
        status: 'fail',
        summary: 'Package input is empty.',
        errors: ['Provide a valid plugin or theme package JSON before installing.'],
        warnings: [],
      });
      return buildBlockedReport(checks);
    }
    try {
      parsedRawObject = JSON.parse(trimmed);
    } catch (err) {
      checks.push({
        id: 'schema-manifest',
        label: 'Schema, Manifest & Core Protection',
        status: 'fail',
        summary: 'Invalid JSON syntax detected.',
        errors: [
          `Package JSON syntax error: ${err instanceof Error ? err.message : String(err)}`,
        ],
        warnings: [],
      });
      return buildBlockedReport(checks);
    }
  }

  // Gate 1: Schema, Manifest & Core Protection
  const parsed = parseExternalExtensionPackage(parsedRawObject);
  const gate1Errors: string[] = [];
  const gate1Warnings: string[] = [];

  if (!parsed.valid) {
    gate1Errors.push(...parsed.errors);
  } else {
    const pkg = parsed.packageData;
    const manifestId = pkg.manifest.id;
    if (input.expectedKind && parsed.kind !== input.expectedKind) {
      gate1Errors.push(
        `Expected a "${input.expectedKind}" package, but received a "${parsed.kind}" package.`
      );
    }
    if (coreIds.has(manifestId)) {
      gate1Errors.push(
        `Extension ID "${manifestId}" is reserved by CMS core and cannot be overwritten.`
      );
    }
    if (parsed.kind === 'plugin' && pkg.packageFormat === 'valdevra-external-plugin') {
      if (pkg.manifest.isCoreModule === true) {
        gate1Errors.push(
          'External plugins cannot declare manifest.isCoreModule = true.'
        );
      }
    }
    if (!isSemVerCompatible(pkg.manifest.apiVersion, API_VERSION)) {
      gate1Errors.push(
        `Incompatible apiVersion "${pkg.manifest.apiVersion}". Current CMS host SDK is "${API_VERSION}".`
      );
    }
  }

  // Always run Gate 2 payload security scan even if Gate 1 failed, so admins see XSS/pollution issues immediately
  const payloadScan = scanPayloadSecurity(parsedRawObject, allowedApis, rawJsonText);

  if (gate1Errors.length > 0 || !parsed.valid || !parsed.packageData) {
    checks.push({
      id: 'schema-manifest',
      label: 'Schema, Manifest & Core Protection',
      status: 'fail',
      summary: `${gate1Errors.length} manifest/schema error(s) found.`,
      errors: gate1Errors,
      warnings: gate1Warnings,
    });
    checks.push({
      id: 'security-payload',
      label: 'Payload Security & External API Scan',
      status:
        payloadScan.errors.length > 0
          ? 'fail'
          : payloadScan.warnings.length > 0
            ? 'warn'
            : 'pass',
      summary:
        payloadScan.errors.length > 0
          ? `${payloadScan.errors.length} security issue(s) blocked.`
          : payloadScan.warnings.length > 0
            ? `${payloadScan.warnings.length} payload warning(s).`
            : 'No XSS, prototype pollution, or unapproved API URLs found.',
      errors: payloadScan.errors,
      warnings: payloadScan.warnings,
    });
    return buildBlockedReport(checks, parsed.valid ? parsed.kind : 'unknown');
  }

  const pkg = parsed.packageData;
  const kind = parsed.kind;
  const extId = pkg.manifest.id;
  const version = pkg.manifest.version;
  const apiVersion = pkg.manifest.apiVersion;

  checks.push({
    id: 'schema-manifest',
    label: 'Schema, Manifest & Core Protection',
    status: gate1Warnings.length > 0 ? 'warn' : 'pass',
    summary: `Valid ${kind} "${extId}" v${version} (SDK ${apiVersion}).`,
    errors: [],
    warnings: gate1Warnings,
  });

  // Gate 2: Security Payload & External API Allowlist Scan
  // Also validate plugin setting field defaultValues that look like API URLs
  const gate2Errors = [...payloadScan.errors];
  const gate2Warnings = [...payloadScan.warnings];
  if (kind === 'plugin' && pkg.packageFormat === 'valdevra-external-plugin') {
    for (const field of pkg.settings?.fields ?? []) {
      if (
        typeof field.defaultValue === 'string' &&
        /^https?:\/\//i.test(field.defaultValue.trim()) &&
        API_ENDPOINT_KEY_PATTERN.test(field.key)
      ) {
        const url = field.defaultValue.trim();
        if (!isSafeExternalApiUrl(url)) {
          gate2Errors.push(
            `Setting field "${field.key}" contains an unsafe default URL. Only public HTTPS URLs are allowed.`
          );
        } else if (!isUrlAllowedByExternalApis(url, allowedApis)) {
          gate2Errors.push(
            `Setting field "${field.key}" references unapproved external API "${url}". Add and enable it visually in Settings -> External APIs first.`
          );
        }
      }
    }
  }

  if (strict && gate2Warnings.length > 0) {
    gate2Errors.push(
      ...gate2Warnings.map((w) => `[Strict Pre-Install] ${w}`)
    );
  }

  checks.push({
    id: 'security-payload',
    label: 'Payload Security & External API Scan',
    status:
      gate2Errors.length > 0 ? 'fail' : gate2Warnings.length > 0 ? 'warn' : 'pass',
    summary:
      gate2Errors.length > 0
        ? `${gate2Errors.length} security violation(s) blocked.`
        : gate2Warnings.length > 0
          ? `${gate2Warnings.length} link warning(s); no blocking threats.`
          : 'Clean payload: zero script injection, prototype pollution, or unapproved external APIs.',
    errors: Array.from(new Set(gate2Errors)),
    warnings: Array.from(new Set(gate2Warnings)),
  });

  // Gate 3: Source Folder & Code Security Audit (when folder/.zip source files are present)
  const sourceFiles = input.sourceFiles ?? [];
  if (sourceFiles.length === 0) {
    checks.push({
      id: 'source-audit',
      label: 'Folder Structure & Source Code Audit',
      status: 'skipped',
      summary: 'Single JSON package uploaded (no TypeScript source files included).',
      errors: [],
      warnings: [],
    });
  } else {
    const gate3Errors: string[] = [];
    const gate3Warnings: string[] = [];

    const folderReport = validateExtensionFolderFiles(kind, sourceFiles, {
      hostApiVersion: API_VERSION,
    });
    gate3Errors.push(...folderReport.errors);
    gate3Warnings.push(...folderReport.warnings);

    if (kind === 'plugin' && pkg.packageFormat === 'valdevra-external-plugin') {
      const codeFiles = sourceFiles.filter((f) => /\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(f.relativePath));
      if (codeFiles.length > 0) {
        const audit = auditPluginSourceCode(codeFiles, pkg.manifest.permissions);
        for (const finding of audit.findings) {
          if (finding.severity === 'error') {
            gate3Errors.push(`[${finding.file}] ${finding.message}`);
          } else if (finding.severity === 'warning') {
            gate3Warnings.push(`[${finding.file}] ${finding.message}`);
          }
        }
      }
    } else if (kind === 'theme') {
      // Also verify theme code files do not make direct external API calls or eval
      const codeFiles = sourceFiles.filter((f) => /\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(f.relativePath));
      if (codeFiles.length > 0) {
        const themeCodeAudit = auditPluginSourceCode(codeFiles, []);
        for (const finding of themeCodeAudit.findings) {
          if (finding.category === 'security' || finding.category === 'architecture') {
            if (finding.severity === 'error') {
              gate3Errors.push(`[${finding.file}] ${finding.message}`);
            } else if (finding.severity === 'warning') {
              gate3Warnings.push(`[${finding.file}] ${finding.message}`);
            }
          }
        }
      }
    }

    checks.push({
      id: 'source-audit',
      label: 'Folder Structure & Source Code Audit',
      status:
        gate3Errors.length > 0 ? 'fail' : gate3Warnings.length > 0 ? 'warn' : 'pass',
      summary:
        gate3Errors.length > 0
          ? `${gate3Errors.length} folder/source security error(s) in ${sourceFiles.length} file(s).`
          : gate3Warnings.length > 0
            ? `${sourceFiles.length} file(s) audited with ${gate3Warnings.length} warning(s).`
            : `${sourceFiles.length} source file(s) passed isolation and network security checks.`,
      errors: Array.from(new Set(gate3Errors)),
      warnings: Array.from(new Set(gate3Warnings)),
    });
  }

  // Gate 4: Dependencies (plugins) or Theme Slots & WCAG Token Safety (themes)
  if (kind === 'plugin' && pkg.packageFormat === 'valdevra-external-plugin') {
    const existingOthers = (input.installedPluginManifests ?? []).filter(
      (m) => m.id !== pkg.manifest.id
    );
    const loadOrder = resolvePluginLoadOrder([...existingOthers, pkg.manifest]);
    const relevantIssues = loadOrder.issues.filter(
      (issue) => issue.pluginId === pkg.manifest.id || issue.code === 'VALDEVRA_CIRCULAR_DEPENDENCY'
    );
    const depErrors = relevantIssues.map((issue) => issue.message);
    const depWarnings: string[] = [];
    const npmDeps = pkg.manifest.npmDependencies;
    if (npmDeps && Object.keys(npmDeps).length > 0) {
      const npmCheck = checkNpmDependenciesCompatibility(npmDeps, BUILTIN_NPM_LIBRARIES_META);
      for (const blocked of npmCheck.blocked) {
        depErrors.push(`Blocked npm library "${blocked.name}": ${blocked.reason}`);
      }
      for (const mismatch of npmCheck.versionMismatches) {
        depErrors.push(mismatch.reason);
      }
      for (const missing of npmCheck.missing) {
        depWarnings.push(missing.reason);
      }
    }
    const pluginDepCount = Object.keys(pkg.manifest.dependencies ?? {}).length;
    const npmDepCount = Object.keys(npmDeps ?? {}).length;
    checks.push({
      id: 'deps-or-theme',
      label: 'Plugin & NPM Dependency Compatibility',
      status: depErrors.length > 0 ? 'fail' : depWarnings.length > 0 ? 'warn' : 'pass',
      summary:
        depErrors.length > 0
          ? `${depErrors.length} dependency/npm issue(s) must be resolved first.`
          : depWarnings.length > 0
            ? `${depWarnings.length} npm package(s) require host registration via Core Pro -> NPM Libraries.`
            : pluginDepCount > 0 || npmDepCount > 0
              ? `All declared dependencies satisfied (${pluginDepCount} plugin, ${npmDepCount} npm).`
              : 'Zero external plugin or npm dependencies required.',
      errors: depErrors,
      warnings: depWarnings,
    });
  } else if (kind === 'theme' && pkg.packageFormat === 'valdevra-external-theme') {
    const tokenReport = auditThemeTokens(pkg.tokens);
    const themeErrors = tokenReport.findings
      .filter((f) => f.severity === 'error' && f.category === 'security')
      .map((f) => f.message);
    const themeWarnings = tokenReport.findings
      .filter((f) => !(f.severity === 'error' && f.category === 'security'))
      .map((f) => f.message);
    checks.push({
      id: 'deps-or-theme',
      label: 'Theme Tokens, Slots & Contrast Audit',
      status:
        themeErrors.length > 0 ? 'fail' : themeWarnings.length > 0 ? 'warn' : 'pass',
      summary:
        themeErrors.length > 0
          ? `${themeErrors.length} unsafe CSS token error(s) blocked.`
          : `Tokens safe · WCAG grade ${tokenReport.grade} (${tokenReport.score}/100) · ${MANDATORY_THEME_SLOTS.length} mandatory slots.`,
      errors: themeErrors,
      warnings: themeWarnings,
    });
  }

  // Gate 5: Isolated Sandbox Runtime Error Dry-Run
  const gate5Errors: string[] = [];
  const gate5Warnings: string[] = [];
  if (!strict) {
    checks.push({
      id: 'sandbox-dry-run',
      label: 'Isolated Sandbox Error Dry-Run',
      status: 'skipped',
      summary: 'Skipped isolated sandbox dry-run (strict pre-install verification disabled).',
      errors: [],
      warnings: [],
    });
  } else if (kind === 'plugin' && pkg.packageFormat === 'valdevra-external-plugin') {
    let session: Awaited<ReturnType<typeof testValdevraPlugin>> | null = null;
    try {
      const builtPlugin = buildValdevraPluginFromPackage(pkg);
      const contract = validateExternalPlugin(builtPlugin);
      if (!contract.valid) {
        gate5Errors.push(...contract.errors);
      } else {
        const activeIds = (input.installedPluginManifests ?? []).map((m) => m.id);
        session = await testValdevraPlugin(builtPlugin, {
          runInstall: true,
          activePluginIds: activeIds,
          allowedExternalApis: allowedApis,
        });
        const errorLogs = session.state.logs.filter((l) => l.level === 'error');
        for (const log of errorLogs) {
          gate5Errors.push(`Sandbox runtime error: ${log.message}${log.details ? ` (${log.details})` : ''}`);
        }
      }
    } catch (err) {
      gate5Errors.push(
        `Plugin failed isolated activation dry-run: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      if (session) {
        try {
          await session.deactivate();
        } catch (disposeErr) {
          gate5Errors.push(
            `Plugin failed clean disposal during dry-run: ${
              disposeErr instanceof Error ? disposeErr.message : String(disposeErr)
            }`
          );
        }
      }
    }

    checks.push({
      id: 'sandbox-dry-run',
      label: 'Isolated Sandbox Error Dry-Run',
      status: gate5Errors.length > 0 ? 'fail' : 'pass',
      summary:
        gate5Errors.length > 0
          ? `Blocked: ${gate5Errors.length} runtime error(s) caught in sandbox.`
          : 'Activated and disposed cleanly in isolated sandbox with 0 errors.',
      errors: gate5Errors,
      warnings: gate5Warnings,
    });
  } else if (kind === 'theme' && pkg.packageFormat === 'valdevra-external-theme') {
    try {
      const builtTheme = buildValdevraThemeFromPackage(pkg);
      const contract = validateExternalTheme(builtTheme);
      if (!contract.valid) {
        gate5Errors.push(...contract.errors);
      }
      const requiredTemplates = [
        'Shell',
        'Home',
        'Single',
        'Page',
        'Archive',
        'Search',
        'NotFound',
      ] as const;
      for (const tpl of requiredTemplates) {
        if (typeof builtTheme.templates[tpl] !== 'function') {
          gate5Errors.push(`Theme template "${tpl}" is missing or not a valid component.`);
        }
      }
    } catch (err) {
      gate5Errors.push(
        `Theme failed build dry-run: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    checks.push({
      id: 'sandbox-dry-run',
      label: 'Theme Template Build Dry-Run',
      status: gate5Errors.length > 0 ? 'fail' : 'pass',
      summary:
        gate5Errors.length > 0
          ? `Blocked: ${gate5Errors.length} template build error(s).`
          : 'All 7 templates built and validated with 0 errors.',
      errors: gate5Errors,
      warnings: gate5Warnings,
    });
  }

  // Gate 6: Canonical SHA-256 Integrity & Optional Publisher Signature
  const gate6Errors: string[] = [];
  const gate6Warnings: string[] = [];
  let digest: string | null = null;
  try {
    digest = await computePackageIntegrity(pkg);
    if (input.expectedDigest && input.expectedDigest.trim()) {
      const normalizedExpected = input.expectedDigest.trim().toLowerCase();
      if (digest.toLowerCase() !== normalizedExpected) {
        gate6Errors.push(
          `Integrity digest mismatch: expected "${normalizedExpected}", computed "${digest}".`
        );
      }
    }
    if (input.signatureEnvelope) {
      if (!input.verificationSecret || !input.verificationSecret.trim()) {
        const missingSecretMsg =
          'Publisher signature envelope attached, but no verification secret was supplied for signature check.';
        if (strict) {
          gate6Errors.push(`[Strict Pre-Install] ${missingSecretMsg}`);
        } else {
          gate6Warnings.push(missingSecretMsg);
        }
      } else {
        const sigResult = await verifyExtensionPackageSignature(
          pkg,
          input.signatureEnvelope,
          input.verificationSecret.trim()
        );
        if (!sigResult.valid) {
          gate6Errors.push(
            `Publisher signature verification failed: ${sigResult.reason ?? 'invalid signature'}.`
          );
        }
      }
    }
  } catch (err) {
    gate6Errors.push(
      `Integrity verification failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  checks.push({
    id: 'integrity',
    label: 'SHA-256 Integrity Fingerprint',
    status: gate6Errors.length > 0 ? 'fail' : gate6Warnings.length > 0 ? 'warn' : 'pass',
    summary:
      gate6Errors.length > 0
        ? gate6Errors[0]!
        : digest
          ? `Verified ${digest.slice(0, 23)}...`
          : 'Digest unavailable.',
    errors: gate6Errors,
    warnings: gate6Warnings,
  });

  const allErrors = Array.from(new Set(checks.flatMap((c) => c.errors)));
  const allWarnings = Array.from(new Set(checks.flatMap((c) => c.warnings)));
  const hasFail = checks.some((c) => c.status === 'fail');

  if (hasFail || allErrors.length > 0) {
    return buildBlockedReport(checks, kind, extId, version, apiVersion, digest);
  }

  const score = Math.max(65, 100 - allWarnings.length * 4);
  return Object.freeze({
    valid: true,
    status: allWarnings.length > 0 ? 'verified-with-warnings' : 'verified',
    kind,
    id: extId,
    version,
    apiVersion,
    digest,
    score,
    grade: gradeFromScore(score),
    errors: Object.freeze([]),
    warnings: Object.freeze(allWarnings),
    checks: Object.freeze(checks),
    checkedAt: new Date().toISOString(),
    packageData: pkg,
  });
}
