/**
 * Unified External Extension Release Certification Engine & CI Workflow Generator
 * for ValdevraCMS Pro SDK (@cmsvaldevra/sdk).
 *
 * Combines manifest SemVer compatibility, package schema compliance, folder isolation,
 * static least-privilege permission auditing, WCAG 2.1 theme contrast scoring,
 * plugin dependency DAG topological ordering, and canonical SHA-256 / optional
 * HMAC-SHA256 publisher signature verification into one deterministic report.
 */

import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  isSemVerCompatible,
  type ValdevraPermission,
  type ValdevraPluginManifest,
  type ValdevraPublisherSignatureEnvelope,
  type ValdevraThemeTokens,
} from './types';
import {
  ExternalPluginPackageSchema,
  ExternalThemePackageSchema,
  ThemeTokensSchema,
} from './schemas';
import { auditPluginSourceCode, type PluginAuditSourceFile } from './auditor';
import { auditThemeTokens } from './themeAudit';
import { validateExtensionFolderFiles } from './folderValidator';
import { resolvePluginLoadOrder, type PluginLoadOrderReport } from './resilience';
import { computePackageIntegrity } from './utils';
import { timingSafeEqualHex, verifyExtensionPackageSignature } from './signing';

export type CertificationGateStatus = 'pass' | 'warn' | 'fail' | 'skipped';

export interface CertificationGateResult {
  readonly id: string;
  readonly label: string;
  readonly status: CertificationGateStatus;
  readonly summary: string;
  readonly remediation?: string;
}

export type CertificationVerdict = 'certified' | 'certified-with-warnings' | 'failed';

export type CertificationSignatureStatus =
  | 'verified'
  | 'unsigned'
  | 'invalid'
  | 'unverified-no-secret';

export interface ExtensionCertificationInput {
  kind: 'plugin' | 'theme';
  packagePayload?: unknown;
  files?: readonly PluginAuditSourceFile[];
  declaredPermissions?: readonly ValdevraPermission[];
  tokens?: ValdevraThemeTokens;
  expectDarkMode?: boolean;
  dependencyManifests?: readonly Pick<ValdevraPluginManifest, 'id' | 'version' | 'dependencies'>[];
  expectedDigest?: string;
  signatureEnvelope?: ValdevraPublisherSignatureEnvelope;
  /** Ephemeral verification secret kept strictly in memory; never echoed or persisted. */
  verificationSecret?: string;
}

export interface ExtensionCertificationReport {
  readonly status: CertificationVerdict;
  readonly valid: boolean;
  readonly score: number;
  readonly grade: 'A' | 'B' | 'C' | 'D' | 'F';
  readonly kind: 'plugin' | 'theme';
  readonly hostApiVersion: typeof API_VERSION;
  readonly id: string | null;
  readonly version: string | null;
  readonly apiVersion: string | null;
  readonly digest: string | null;
  readonly signatureStatus: CertificationSignatureStatus;
  readonly gates: readonly CertificationGateResult[];
  readonly loadOrder: PluginLoadOrderReport | null;
  readonly generatedAt: string;
}

function gradeFromScore(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

export async function certifyExternalExtension(
  input: ExtensionCertificationInput
): Promise<ExtensionCertificationReport> {
  const gates: CertificationGateResult[] = [];
  let score = 100;
  let extId: string | null = null;
  let extVersion: string | null = null;
  let extApiVersion: string | null = null;
  let resolvedPermissions: ValdevraPermission[] = [...(input.declaredPermissions ?? [])];
  let resolvedTokens: ValdevraThemeTokens | undefined = input.tokens;
  let expectDark = input.expectDarkMode;

  // Gate 1: Package & Manifest SemVer Contract
  if (input.packagePayload !== undefined) {
    if (input.kind === 'plugin') {
      const parsed = ExternalPluginPackageSchema.safeParse(input.packagePayload);
      if (!parsed.success) {
        score -= 35;
        gates.push({
          id: 'package-contract',
          label: 'Package & Manifest Contract',
          status: 'fail',
          summary: `${parsed.error.issues.length} schema issue(s): ${parsed.error.issues[0]?.message ?? 'Invalid plugin package'}.`,
          remediation: 'Align payload fields with ExternalPluginPackageSchema (packageFormat: "valdevra-external-plugin").',
        });
      } else {
        const pkg = parsed.data;
        extId = pkg.manifest.id;
        extVersion = pkg.manifest.version;
        extApiVersion = pkg.manifest.apiVersion;
        if (resolvedPermissions.length === 0) {
          resolvedPermissions = [...pkg.manifest.permissions];
        }
        const issues: string[] = [];
        if (!isSemVerCompatible(pkg.manifest.apiVersion, API_VERSION)) {
          issues.push(`apiVersion "${pkg.manifest.apiVersion}" incompatible with host v${API_VERSION}`);
        }
        if (pkg.manifest.isCoreModule) {
          issues.push('external plugin cannot set isCoreModule = true');
        }
        if (issues.length > 0) {
          score -= 30;
          gates.push({
            id: 'package-contract',
            label: 'Package & Manifest Contract',
            status: 'fail',
            summary: issues.join('; '),
            remediation: `Update manifest.apiVersion to match host v${API_VERSION} and omit isCoreModule.`,
          });
        } else {
          gates.push({
            id: 'package-contract',
            label: 'Package & Manifest Contract',
            status: 'pass',
            summary: `${pkg.manifest.id}@${pkg.manifest.version} matches SDK v${API_VERSION} (${pkg.manifest.permissions.length} permission(s)).`,
          });
        }
      }
    } else {
      const parsed = ExternalThemePackageSchema.safeParse(input.packagePayload);
      if (!parsed.success) {
        score -= 35;
        gates.push({
          id: 'package-contract',
          label: 'Package & Manifest Contract',
          status: 'fail',
          summary: `${parsed.error.issues.length} schema issue(s): ${parsed.error.issues[0]?.message ?? 'Invalid theme package'}.`,
          remediation: 'Align payload fields with ExternalThemePackageSchema (packageFormat: "valdevra-external-theme").',
        });
      } else {
        const pkg = parsed.data;
        extId = pkg.manifest.id;
        extVersion = pkg.manifest.version;
        extApiVersion = pkg.manifest.apiVersion;
        if (!resolvedTokens) {
          resolvedTokens = pkg.tokens;
        }
        if (expectDark === undefined) {
          expectDark = pkg.manifest.supports.darkMode;
        }
        const missingSlots = MANDATORY_THEME_SLOTS.filter(
          (slot) => !pkg.manifest.supports.widgetAreas.includes(slot)
        );
        if (!isSemVerCompatible(pkg.manifest.apiVersion, API_VERSION)) {
          score -= 30;
          gates.push({
            id: 'package-contract',
            label: 'Package & Manifest Contract',
            status: 'fail',
            summary: `apiVersion "${pkg.manifest.apiVersion}" is incompatible with host v${API_VERSION}.`,
            remediation: `Set manifest.apiVersion to "${API_VERSION}".`,
          });
        } else if (missingSlots.length > 0) {
          score -= 10;
          gates.push({
            id: 'package-contract',
            label: 'Package & Manifest Contract',
            status: 'warn',
            summary: `Valid schema, but missing recommended widgetAreas: ${missingSlots.join(', ')}.`,
            remediation: 'Declare all 6 mandatory frontend slots in manifest.supports.widgetAreas.',
          });
        } else {
          gates.push({
            id: 'package-contract',
            label: 'Package & Manifest Contract',
            status: 'pass',
            summary: `${pkg.manifest.id}@${pkg.manifest.version} declares all 6 mandatory theme slots.`,
          });
        }
      }
    }
  } else {
    gates.push({
      id: 'package-contract',
      label: 'Package & Manifest Contract',
      status: 'skipped',
      summary: 'No portable .valdevra.json package payload provided.',
    });
  }

  // Gate 2: Folder Structure & Core Boundary Isolation
  if (input.files && input.files.length > 0) {
    const hasManifestOrIndex = input.files.some((f) =>
      /(?:^|\/)(?:manifest\.ts|index\.tsx?)$/.test(f.relativePath)
    );
    if (hasManifestOrIndex) {
      const folderReport = validateExtensionFolderFiles(input.kind, [...input.files], {
        hostApiVersion: API_VERSION,
      });
      if (!folderReport.valid) {
        score -= 25;
        gates.push({
          id: 'folder-isolation',
          label: 'Folder Structure & Isolation',
          status: 'fail',
          summary: `${folderReport.errors.length} layout/isolation error(s): ${folderReport.errors[0] ?? ''}`,
          remediation: 'Follow the standard folder layout and import strictly from "@cmsvaldevra/sdk".',
        });
      } else if (folderReport.warnings.length > 0) {
        score -= 5;
        gates.push({
          id: 'folder-isolation',
          label: 'Folder Structure & Isolation',
          status: 'warn',
          summary: `Compliant layout with ${folderReport.warnings.length} advisory note(s).`,
        });
      } else {
        gates.push({
          id: 'folder-isolation',
          label: 'Folder Structure & Isolation',
          status: 'pass',
          summary: `All ${input.files.length} source file(s) satisfy folder & isolation boundaries.`,
        });
      }
    } else {
      gates.push({
        id: 'folder-isolation',
        label: 'Folder Structure & Isolation',
        status: 'skipped',
        summary: 'Partial snippet mode — skipped full folder manifest check.',
      });
    }
  } else {
    gates.push({
      id: 'folder-isolation',
      label: 'Folder Structure & Isolation',
      status: 'skipped',
      summary: 'No source folder files provided.',
    });
  }

  // Gate 3: Static Least-Privilege Permission & Security Audit (Plugins)
  if (input.kind === 'plugin' && input.files && input.files.length > 0) {
    const secReport = auditPluginSourceCode(input.files, resolvedPermissions);
    if (!secReport.valid) {
      score -= Math.min(35, Math.max(15, 100 - secReport.score));
      gates.push({
        id: 'permission-security',
        label: 'Permissions & Security Audit',
        status: 'fail',
        summary: `Score ${secReport.score}/100 (Grade ${secReport.grade}) — ${secReport.missingPermissions.length} missing permission(s), ${secReport.findings.filter((f) => f.severity === 'error').length} error(s).`,
        remediation:
          secReport.missingPermissions.length > 0
            ? `Declare required permissions: ${secReport.missingPermissions.join(', ')}.`
            : secReport.findings[0]?.recommendation,
      });
    } else if (secReport.unusedPermissions.length > 0 || secReport.findings.length > 0) {
      score -= Math.min(12, Math.max(3, 100 - secReport.score));
      gates.push({
        id: 'permission-security',
        label: 'Permissions & Security Audit',
        status: 'warn',
        summary: `Score ${secReport.score}/100 (Grade ${secReport.grade}) — ${secReport.unusedPermissions.length} unused permission(s).`,
        remediation:
          secReport.unusedPermissions.length > 0
            ? `Trim unused permissions: ${secReport.unusedPermissions.join(', ')}.`
            : undefined,
      });
    } else {
      gates.push({
        id: 'permission-security',
        label: 'Permissions & Security Audit',
        status: 'pass',
        summary: `Score 100/100 (Grade A) — least-privilege & isolation verified.`,
      });
    }
  } else {
    gates.push({
      id: 'permission-security',
      label: 'Permissions & Security Audit',
      status: 'skipped',
      summary:
        input.kind === 'theme'
          ? 'Applies to executable plugin source files.'
          : 'No plugin source files provided for static audit.',
    });
  }

  // Gate 4: WCAG 2.1 Theme Contrast & CSS Token Safety (Themes)
  if (input.kind === 'theme' && resolvedTokens) {
    const validTokens = ThemeTokensSchema.safeParse(resolvedTokens);
    if (!validTokens.success) {
      score -= 25;
      gates.push({
        id: 'theme-wcag',
        label: 'WCAG 2.1 Theme Contrast',
        status: 'fail',
        summary: 'Theme tokens object is incomplete or malformed.',
        remediation: 'Provide all colors, typography, spacing, and radii token keys.',
      });
    } else {
      const wcag = auditThemeTokens(validTokens.data, { expectDarkMode: expectDark });
      if (!wcag.valid) {
        score -= Math.min(30, Math.max(15, 100 - wcag.score));
        gates.push({
          id: 'theme-wcag',
          label: 'WCAG 2.1 Theme Contrast',
          status: 'fail',
          summary: `Score ${wcag.score}/100 (Grade ${wcag.grade}) — ${wcag.checks.filter((c) => c.pass).length}/${wcag.checks.length} pairs pass AA.`,
          remediation: wcag.findings[0]?.recommendation,
        });
      } else if (wcag.findings.length > 0) {
        score -= Math.min(10, 100 - wcag.score);
        gates.push({
          id: 'theme-wcag',
          label: 'WCAG 2.1 Theme Contrast',
          status: 'warn',
          summary: `Score ${wcag.score}/100 (Grade ${wcag.grade}) — passes AA with ${wcag.findings.length} advisory note(s).`,
          remediation: wcag.findings[0]?.recommendation,
        });
      } else {
        gates.push({
          id: 'theme-wcag',
          label: 'WCAG 2.1 Theme Contrast',
          status: 'pass',
          summary: `Score 100/100 (Grade A, ${wcag.paletteMode} mode) — all ${wcag.checks.length} pairs pass WCAG AA.`,
        });
      }
    }
  } else {
    gates.push({
      id: 'theme-wcag',
      label: 'WCAG 2.1 Theme Contrast',
      status: 'skipped',
      summary:
        input.kind === 'plugin'
          ? 'Applies to theme design token bundles.'
          : 'No theme tokens supplied.',
    });
  }

  // Gate 5: Dependency Load-Order DAG Resolution
  let loadOrder: PluginLoadOrderReport | null = null;
  if (input.dependencyManifests && input.dependencyManifests.length > 0) {
    loadOrder = resolvePluginLoadOrder(input.dependencyManifests);
    if (!loadOrder.valid) {
      score -= 25;
      gates.push({
        id: 'dependency-dag',
        label: 'Dependency Load-Order Graph',
        status: 'fail',
        summary: loadOrder.issues[0]?.message ?? 'Unresolvable plugin dependency graph.',
        remediation:
          loadOrder.cycles.length > 0
            ? `Break cycle (${loadOrder.cycles[0]!.join(' -> ')}) using api.events or a shared base plugin.`
            : 'Install or align SemVer versions for every declared dependency.',
      });
    } else {
      gates.push({
        id: 'dependency-dag',
        label: 'Dependency Load-Order Graph',
        status: 'pass',
        summary: `Resolved ${loadOrder.order.length} plugin(s): ${loadOrder.order.join(' -> ')}.`,
      });
    }
  } else {
    gates.push({
      id: 'dependency-dag',
      label: 'Dependency Load-Order Graph',
      status: 'skipped',
      summary: 'No multi-plugin dependency graph supplied.',
    });
  }

  // Gate 6: Canonical SHA-256 Integrity & Optional Publisher Signature
  let digest: string | null = null;
  let signatureStatus: CertificationSignatureStatus = 'unsigned';

  if (input.packagePayload !== undefined) {
    digest = await computePackageIntegrity(input.packagePayload);

    if (input.expectedDigest) {
      const expectedClean = input.expectedDigest.trim().toLowerCase();
      if (!timingSafeEqualHex(digest.toLowerCase(), expectedClean)) {
        score -= 30;
        signatureStatus = 'invalid';
        gates.push({
          id: 'integrity-signature',
          label: 'Integrity & Publisher Signature',
          status: 'fail',
          summary: 'Canonical SHA-256 digest does not match expected integrity hash.',
          remediation: 'Re-export integrity.json from an unmodified build before releasing.',
        });
      } else if (!input.signatureEnvelope) {
        score -= 4;
        signatureStatus = 'unsigned';
        gates.push({
          id: 'integrity-signature',
          label: 'Integrity & Publisher Signature',
          status: 'warn',
          summary: 'SHA-256 digest verified; no optional publisher signature attached.',
          remediation: 'Attach an HMAC-SHA256 publisher envelope via signExtensionPackage() for enterprise trust.',
        });
      }
    }

    if (input.signatureEnvelope && signatureStatus !== 'invalid') {
      if (input.verificationSecret) {
        const verified = await verifyExtensionPackageSignature(
          input.packagePayload,
          input.signatureEnvelope,
          input.verificationSecret
        );
        if (verified.valid) {
          signatureStatus = 'verified';
          gates.push({
            id: 'integrity-signature',
            label: 'Integrity & Publisher Signature',
            status: 'pass',
            summary: `SHA-256 & HMAC signature verified for "${input.signatureEnvelope.publisherId}" (key: ${input.signatureEnvelope.keyId}).`,
          });
        } else {
          score -= 30;
          signatureStatus = 'invalid';
          gates.push({
            id: 'integrity-signature',
            label: 'Integrity & Publisher Signature',
            status: 'fail',
            summary: verified.reason ?? 'Publisher signature verification failed.',
            remediation: 'Re-sign the unmodified package with the authorized publisher key.',
          });
        }
      } else {
        const digestMatches = timingSafeEqualHex(
          digest.toLowerCase(),
          String(input.signatureEnvelope.digest ?? '').trim().toLowerCase()
        );
        if (!digestMatches) {
          score -= 30;
          signatureStatus = 'invalid';
          gates.push({
            id: 'integrity-signature',
            label: 'Integrity & Publisher Signature',
            status: 'fail',
            summary: 'Envelope SHA-256 digest does not match package contents.',
            remediation: 'Package changed after signing; regenerate the signature envelope.',
          });
        } else {
          score -= 4;
          signatureStatus = 'unverified-no-secret';
          gates.push({
            id: 'integrity-signature',
            label: 'Integrity & Publisher Signature',
            status: 'warn',
            summary: `Envelope digest matches (${input.signatureEnvelope.publisherId}); supply verification secret to verify HMAC.`,
            remediation: 'Configure VALDEVRA_PUBLISHER_SIGNING_SECRET in CI or paste an ephemeral test key.',
          });
        }
      }
    } else if (!input.expectedDigest && !input.signatureEnvelope) {
      score -= 4;
      signatureStatus = 'unsigned';
      gates.push({
        id: 'integrity-signature',
        label: 'Integrity & Publisher Signature',
        status: 'warn',
        summary: `Computed canonical ${digest.slice(0, 19)}… (unsigned package).`,
        remediation: 'Sign with signExtensionPackage() or publish integrity.json alongside your bundle.',
      });
    }
  } else {
    gates.push({
      id: 'integrity-signature',
      label: 'Integrity & Publisher Signature',
      status: 'skipped',
      summary: 'No package payload provided to hash or verify.',
    });
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const hasFail = gates.some((g) => g.status === 'fail');
  const hasWarn = gates.some((g) => g.status === 'warn');
  const status: CertificationVerdict = hasFail
    ? 'failed'
    : hasWarn
      ? 'certified-with-warnings'
      : 'certified';

  return Object.freeze({
    status,
    valid: !hasFail,
    score: clampedScore,
    grade: gradeFromScore(clampedScore),
    kind: input.kind,
    hostApiVersion: API_VERSION,
    id: extId,
    version: extVersion,
    apiVersion: extApiVersion,
    digest,
    signatureStatus,
    gates: Object.freeze(gates),
    loadOrder,
    generatedAt: new Date().toISOString(),
  });
}

/**
 * Generates a copy-ready GitHub Actions workflow that verifies & certifies an external
 * ValdevraCMS Pro plugin or theme bundle strictly locally using @cmsvaldevra/sdk
 * (zero external backend HTTP API calls).
 */
export function buildGithubActionsCiWorkflow(options?: {
  kind?: 'plugin' | 'theme';
  packageFile?: string;
}): string {
  const kind = options?.kind ?? 'plugin';
  const pkgFile = options?.packageFile ?? 'package.valdevra.json';
  return `name: Verify ValdevraCMS Pro ${kind === 'theme' ? 'Theme' : 'Plugin'} (Local SDK)

on:
  pull_request:
  push:
    branches: [main]

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Verify Package Security & Errors Locally
        run: |
          npx --yes tsx -e '
            import fs from "node:fs";
            import { verifyExtensionBeforeInstall } from "@cmsvaldevra/sdk";

            const raw = fs.readFileSync("${pkgFile}", "utf8");
            const report = await verifyExtensionBeforeInstall({
              packageInput: raw,
              expectedKind: "${kind}",
            });
            console.log(JSON.stringify(report, null, 2));
            if (!report.valid) {
              console.error("Verification blocked:", report.errors.join("; "));
              process.exit(1);
            }
          '
`;
}

