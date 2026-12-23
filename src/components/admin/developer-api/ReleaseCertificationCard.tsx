import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  KeyRound,
  MinusCircle,
  ShieldCheck,
  Trash2,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  buildGithubActionsCiWorkflow,
  certifyExternalExtension,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  signExtensionPackage,
  type CertificationGateStatus,
  type ExtensionCertificationReport,
  type PluginAuditSourceFile,
  type ValdevraPluginManifest,
  type ValdevraPublisherSignatureEnvelope,
} from '@cmsvaldevra/sdk';

interface ReleaseCertificationCardProps {
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}

type DepManifestInput = Pick<ValdevraPluginManifest, 'id' | 'version' | 'dependencies'>;

interface CertPreset {
  id: string;
  label: string;
  kind: 'plugin' | 'theme';
  packagePayload: Record<string, unknown>;
  dependencyManifests: DepManifestInput[];
  files?: PluginAuditSourceFile[];
  note: string;
}

const CLEAN_PLUGIN_PKG = (() => {
  const base = createStarterExternalPluginPackage({
    id: 'acme-billing-sync',
    name: 'Acme Billing Sync',
    author: 'Acme Engineering',
    description: 'Verified billing synchronization plugin using scoped jobs and least-privilege APIs.',
    rich: false,
  });
  return {
    ...base,
    manifest: {
      ...base.manifest,
      permissions: ['ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
    },
    features: {
      slot: base.features?.slot,
    },
  };
})();

const CLEAN_PLUGIN_FILES: PluginAuditSourceFile[] = [
  {
    relativePath: 'src/plugins/acme-billing-sync/manifest.ts',
    content: `import { definePluginManifest } from '@cmsvaldevra/sdk';
export const manifest = definePluginManifest({
  id: 'acme-billing-sync',
  name: 'Acme Billing Sync',
  version: '1.0.0',
  apiVersion: '1.0.0',
  author: 'Acme Engineering',
  description: 'Verified billing synchronization plugin.',
  permissions: ['ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
});
`,
  },
  {
    relativePath: 'src/plugins/acme-billing-sync/index.tsx',
    content: `import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { manifest } from './manifest';
export default defineValdevraPlugin({
  manifest,
  onActivate(api) {
    api.hooks.addAction('content:saved', async () => {
      const cfg = await api.settings.get();
      await api.settings.update({ ...cfg });
    });
    api.ui.registerSlot('frontend.afterContent', () => null);
  },
});
`,
  },
  {
    relativePath: 'src/plugins/acme-billing-sync/README.md',
    content: `# Acme Billing Sync\n\nCertified external ValdevraCMS Pro plugin.\n`,
  },
];

const UNSIGNED_WARNING_PKG = createStarterExternalPluginPackage({
  id: 'studio-newsletter-bar',
  name: 'Studio Newsletter Bar',
  author: 'Northwind Studio',
  description: 'Portable unsigned plugin with an unused manifest permission for warning preview.',
  rich: false,
});

const UNSIGNED_WARNING_FILES: PluginAuditSourceFile[] = [
  {
    relativePath: 'src/plugins/studio-newsletter-bar/manifest.ts',
    content: `import { definePluginManifest } from '@cmsvaldevra/sdk';
export const manifest = definePluginManifest({
  id: 'studio-newsletter-bar',
  name: 'Studio Newsletter Bar',
  version: '1.0.0',
  apiVersion: '1.0.0',
  author: 'Northwind Studio',
  description: 'Newsletter banner slot extension.',
  permissions: ['ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
});
`,
  },
  {
    relativePath: 'src/plugins/studio-newsletter-bar/index.tsx',
    content: `import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { manifest } from './manifest';
export default defineValdevraPlugin({
  manifest,
  onActivate(api) {
    api.ui.registerSlot('frontend.afterContent', () => null);
  },
});
`,
  },
];

const EDITORIAL_THEME_PKG = (() => {
  const base = createStarterExternalThemePackage({
    id: 'meridian-editorial',
    name: 'Meridian Editorial',
    author: 'Meridian Type Foundry',
    description: 'Accessible high-contrast light editorial theme meeting WCAG 2.1 AA/AAA.',
  });
  return {
    ...base,
    tokens: {
      ...base.tokens,
      colors: {
        background: '#FAF9F6',
        surface: '#FFFFFF',
        surfaceMuted: '#F1F5F9',
        text: '#0F172A',
        textMuted: '#475569',
        border: '#CBD5E1',
        accent: '#0F172A',
        accentText: '#FFFFFF',
      },
      typography: {
        displayFont: 'Playfair Display, Georgia, serif',
        bodyFont: 'Plus Jakarta Sans, system-ui, sans-serif',
        monoFont: 'JetBrains Mono, ui-monospace, monospace',
      },
    },
  };
})();

const CERTIFICATION_PRESETS: readonly CertPreset[] = [
  {
    id: 'certified-plugin-suite',
    label: 'Certified Plugin',
    kind: 'plugin',
    packagePayload: CLEAN_PLUGIN_PKG as unknown as Record<string, unknown>,
    files: CLEAN_PLUGIN_FILES,
    dependencyManifests: [
      { id: 'acme-billing-sync', version: '1.0.0', dependencies: { 'acme-stripe': '^1.0.0' } },
      { id: 'acme-stripe', version: '1.1.0', dependencies: { 'acme-core': '^1.0.0' } },
      { id: 'acme-core', version: '1.4.0' },
    ],
    note: 'Includes least-privilege source files & valid 3-plugin DAG. Sign below with an ephemeral secret to reach 100/100 Certified.',
  },
  {
    id: 'unsigned-warning-plugin',
    label: 'Unsigned Warning',
    kind: 'plugin',
    packagePayload: UNSIGNED_WARNING_PKG as unknown as Record<string, unknown>,
    files: UNSIGNED_WARNING_FILES,
    dependencyManifests: [{ id: 'studio-newsletter-bar', version: '1.0.0' }],
    note: 'Valid package & folder structure, but triggers advisory warnings for unused declared permissions and missing publisher signature.',
  },
  {
    id: 'cyclic-dependency-failure',
    label: 'Cyclic Failure',
    kind: 'plugin',
    packagePayload: CLEAN_PLUGIN_PKG as unknown as Record<string, unknown>,
    files: CLEAN_PLUGIN_FILES,
    dependencyManifests: [
      { id: 'acme-billing-sync', version: '1.0.0', dependencies: { 'acme-ledger': '^1.0.0' } },
      { id: 'acme-ledger', version: '1.0.0', dependencies: { 'acme-tax': '^1.0.0' } },
      { id: 'acme-tax', version: '1.0.0', dependencies: { 'acme-billing-sync': '^1.0.0' } },
    ],
    note: 'Demonstrates automatic cycle detection inside Kahn topological activation ordering (fails release certification).',
  },
  {
    id: 'certified-editorial-theme',
    label: 'Editorial Theme',
    kind: 'theme',
    packagePayload: EDITORIAL_THEME_PKG as unknown as Record<string, unknown>,
    dependencyManifests: [],
    note: 'Declares all 6 mandatory widgetAreas with WCAG 2.1 AAA contrast pairs and safe scoped typography fallbacks.',
  },
];

function renderGateStatus(status: CertificationGateStatus) {
  switch (status) {
    case 'pass':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          Pass
        </span>
      );
    case 'warn':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
          Warn
        </span>
      );
    case 'fail':
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-red-700 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0" aria-hidden="true" />
          Fail
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-slate-500 whitespace-nowrap">
          <MinusCircle className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          Skipped
        </span>
      );
  }
}

export function ReleaseCertificationCard({ copiedKey, onCopy }: ReleaseCertificationCardProps) {
  const initialPreset = CERTIFICATION_PRESETS[0]!;
  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [kind, setKind] = useState<'plugin' | 'theme'>(initialPreset.kind);
  const [packageText, setPackageText] = useState<string>(() =>
    JSON.stringify(initialPreset.packagePayload, null, 2)
  );
  const [depsText, setDepsText] = useState<string>(() =>
    JSON.stringify(initialPreset.dependencyManifests, null, 2)
  );
  const [presetFiles, setPresetFiles] = useState<PluginAuditSourceFile[] | undefined>(
    initialPreset.files
  );
  const [publisherId, setPublisherId] = useState<string>('acme-engineering');
  const [keyId, setKeyId] = useState<string>('release-2026-q4');
  // Strictly in-memory ephemeral secret — never persisted, logged, or exported.
  const [ephemeralSecret, setEphemeralSecret] = useState<string>('');
  const [signatureEnvelope, setSignatureEnvelope] = useState<ValdevraPublisherSignatureEnvelope | null>(
    null
  );
  const [signingFeedback, setSigningFeedback] = useState<{
    tone: 'ok' | 'err' | 'info';
    text: string;
  } | null>(null);
  const [report, setReport] = useState<ExtensionCertificationReport | null>(null);
  const [verifyNonce, setVerifyNonce] = useState<number>(0);

  const parsedInputs = useMemo(() => {
    let packagePayload: unknown;
    let packageError: string | null = null;
    const trimmedPkg = packageText.trim();
    if (trimmedPkg) {
      try {
        packagePayload = JSON.parse(trimmedPkg);
      } catch (err) {
        packageError = err instanceof Error ? err.message : 'Invalid JSON in package payload.';
      }
    }

    let dependencyManifests: DepManifestInput[] | undefined;
    let depsError: string | null = null;
    const trimmedDeps = depsText.trim();
    if (trimmedDeps) {
      try {
        const parsed = JSON.parse(trimmedDeps);
        if (!Array.isArray(parsed)) {
          depsError = 'Dependency manifests must be a JSON array.';
        } else {
          dependencyManifests = parsed as DepManifestInput[];
        }
      } catch (err) {
        depsError = err instanceof Error ? err.message : 'Invalid JSON in dependency manifests.';
      }
    }

    return { packagePayload, packageError, dependencyManifests, depsError };
  }, [packageText, depsText]);

  useEffect(() => {
    let cancelled = false;
    if (parsedInputs.packageError || parsedInputs.depsError) {
      setReport(null);
      return;
    }

    void certifyExternalExtension({
      kind,
      packagePayload: parsedInputs.packagePayload,
      files: presetFiles,
      dependencyManifests:
        parsedInputs.dependencyManifests && parsedInputs.dependencyManifests.length > 0
          ? parsedInputs.dependencyManifests
          : undefined,
      signatureEnvelope: signatureEnvelope ?? undefined,
      verificationSecret: ephemeralSecret.trim() || undefined,
    }).then((nextReport) => {
      if (!cancelled) {
        setReport(nextReport);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    kind,
    parsedInputs.packagePayload,
    parsedInputs.packageError,
    parsedInputs.dependencyManifests,
    parsedInputs.depsError,
    presetFiles,
    signatureEnvelope,
    ephemeralSecret,
    verifyNonce,
  ]);

  const applyPreset = (preset: CertPreset) => {
    setActivePresetId(preset.id);
    setKind(preset.kind);
    setPackageText(JSON.stringify(preset.packagePayload, null, 2));
    setDepsText(
      preset.dependencyManifests.length > 0
        ? JSON.stringify(preset.dependencyManifests, null, 2)
        : ''
    );
    setPresetFiles(preset.files);
    setSignatureEnvelope(null);
    setSigningFeedback(null);
  };

  const handleSignPackage = async () => {
    if (parsedInputs.packageError || parsedInputs.packagePayload === undefined) {
      setSigningFeedback({
        tone: 'err',
        text: 'Fix the JSON package payload before signing.',
      });
      return;
    }
    const cleanSecret = ephemeralSecret.trim();
    if (!cleanSecret) {
      setSigningFeedback({
        tone: 'err',
        text: 'Enter an in-memory test signing secret (kept strictly in browser RAM).',
      });
      return;
    }
    try {
      const env = await signExtensionPackage(parsedInputs.packagePayload, cleanSecret, {
        publisherId: publisherId.trim() || 'external-publisher',
        keyId: keyId.trim() || 'default',
      });
      setSignatureEnvelope(env);
      setSigningFeedback({
        tone: 'ok',
        text: `Signed canonical SHA-256 digest for "${env.publisherId}" (key: ${env.keyId}). Secret is not included in the envelope.`,
      });
    } catch (err) {
      setSigningFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to sign package.',
      });
    }
  };

  const handleVerifySignature = () => {
    if (!signatureEnvelope) {
      setSigningFeedback({
        tone: 'info',
        text: 'No detached publisher envelope attached yet. Click Sign Package first.',
      });
      return;
    }
    setVerifyNonce((n) => n + 1);
    if (!ephemeralSecret.trim()) {
      setSigningFeedback({
        tone: 'info',
        text: 'SHA-256 digest checked; enter the matching verification secret to verify the HMAC signature.',
      });
    } else {
      setSigningFeedback({
        tone: 'ok',
        text: 'Re-verified envelope digest and HMAC-SHA256 signature in constant time.',
      });
    }
  };

  const handleClearSignature = () => {
    setSignatureEnvelope(null);
    setSigningFeedback(null);
  };

  const activePreset = CERTIFICATION_PRESETS.find((p) => p.id === activePresetId);
  const ciWorkflowYaml = useMemo(
    () =>
      buildGithubActionsCiWorkflow({
        kind,
        packageFile: report?.id ? `${report.id}.valdevra.json` : 'package.valdevra.json',
      }),
    [kind, report?.id]
  );

  const verdictLabel =
    report?.status === 'certified'
      ? 'Certified'
      : report?.status === 'certified-with-warnings'
        ? 'Certified with warnings'
        : report?.status === 'failed'
          ? 'Failed'
          : 'Waiting for valid JSON';

  const verdictTone =
    report?.status === 'certified'
      ? 'text-emerald-700'
      : report?.status === 'certified-with-warnings'
        ? 'text-amber-700'
        : report?.status === 'failed'
          ? 'text-red-700'
          : 'text-slate-500';

  const sigStatusLabel =
    report?.signatureStatus === 'verified'
      ? 'HMAC verified'
      : report?.signatureStatus === 'invalid'
        ? 'Signature invalid'
        : report?.signatureStatus === 'unverified-no-secret'
          ? 'Envelope unverified (no secret)'
          : 'Unsigned';

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            Pro SDK Release &amp; Certification Center
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Runs all 6 release gates via <code className="font-mono">certifyExternalExtension()</code> — schema, folder isolation, permissions, WCAG 2.1 contrast, dependency DAG, and SHA-256 / optional HMAC-SHA256 signature.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!report}
            onClick={() =>
              report &&
              onCopy(
                'cert-report-json',
                JSON.stringify(
                  {
                    ...report,
                    ...(signatureEnvelope ? { signatureEnvelope } : {}),
                  },
                  null,
                  2
                )
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            {copiedKey === 'cert-report-json' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied Report
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Certification JSON
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onCopy('cert-ci-yaml', ciWorkflowYaml)}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            {copiedKey === 'cert-ci-yaml' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Copied CI (.yml)
              </>
            ) : (
              <>
                <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                Copy GitHub Actions CI (.yml)
              </>
            )}
          </button>
        </div>
      </div>

      {/* Presets & Live Verdict Summary Strip */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
            Presets:
          </span>
          {CERTIFICATION_PRESETS.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={selected}
                onClick={() => applyPreset(preset)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs self-start lg:self-auto">
          <span className={`font-semibold inline-flex items-center gap-1.5 ${verdictTone}`}>
            {report?.status === 'certified' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : report?.status === 'certified-with-warnings' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : report?.status === 'failed' ? (
              <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : null}
            {verdictLabel}
          </span>
          {report ? (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {report.score}/100 (Grade {report.grade})
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-600">{sigStatusLabel}</span>
            </>
          ) : null}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Editable Package, Dependency Graph JSON & Ephemeral Signing */}
        <div className="min-w-0 lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="cert-package-json"
              className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Package Payload (.valdevra.json)
            </label>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
              {(['plugin', 'theme'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k);
                    setActivePresetId('custom');
                    if (k === 'theme') setPresetFiles(undefined);
                  }}
                  className={`rounded px-2 py-0.5 capitalize transition-colors ${
                    kind === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          {activePreset ? (
            <p className="text-xs text-slate-500 leading-relaxed">{activePreset.note}</p>
          ) : null}

          <div className="space-y-1.5">
            <textarea
              id="cert-package-json"
              rows={9}
              spellCheck={false}
              value={packageText}
              onChange={(e) => {
                setActivePresetId('custom');
                setPackageText(e.target.value);
              }}
              className="w-full rounded-md border border-slate-300 bg-slate-50/50 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-900 focus:border-slate-500 focus:bg-white focus:outline-none"
            />
            {parsedInputs.packageError ? (
              <p className="text-xs text-red-700 flex items-start gap-1.5" role="alert">
                <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Package JSON error: {parsedInputs.packageError}</span>
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cert-deps-json"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600"
            >
              Dependency Suite Manifests (Optional JSON Array)
            </label>
            <textarea
              id="cert-deps-json"
              rows={4}
              spellCheck={false}
              placeholder='[{"id":"acme-core","version":"1.2.0"}]'
              value={depsText}
              onChange={(e) => {
                setActivePresetId('custom');
                setDepsText(e.target.value);
              }}
              className="w-full rounded-md border border-slate-300 bg-slate-50/50 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-900 focus:border-slate-500 focus:bg-white focus:outline-none"
            />
            {parsedInputs.depsError ? (
              <p className="text-xs text-red-700 flex items-start gap-1.5" role="alert">
                <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Dependency JSON error: {parsedInputs.depsError}</span>
              </p>
            ) : null}
          </div>

          {/* Ephemeral HMAC-SHA256 Publisher Signing */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                Publisher Signature (Optional HMAC-SHA256)
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Test secret stays strictly in browser memory — never saved to storage, logged, or embedded in exported JSON. Server CI reads{' '}
              <code className="font-mono">VALDEVRA_PUBLISHER_SIGNING_SECRET</code>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-[11px]">
                <span className="font-medium text-slate-700">Publisher ID</span>
                <input
                  type="text"
                  value={publisherId}
                  onChange={(e) => setPublisherId(e.target.value)}
                  placeholder="acme-engineering"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </label>
              <label className="block space-y-1 text-[11px]">
                <span className="font-medium text-slate-700">Key ID</span>
                <input
                  type="text"
                  value={keyId}
                  onChange={(e) => setKeyId(e.target.value)}
                  placeholder="release-2026"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </label>
            </div>
            <label className="block space-y-1 text-[11px]">
              <span className="font-medium text-slate-700">Ephemeral Test Secret (in-memory only)</span>
              <input
                type="password"
                autoComplete="off"
                value={ephemeralSecret}
                onChange={(e) => setEphemeralSecret(e.target.value)}
                placeholder="Enter temporary HMAC secret for local verification"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSignPackage}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Package
              </button>
              <button
                type="button"
                onClick={handleVerifySignature}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verify Signature
              </button>
              {signatureEnvelope ? (
                <button
                  type="button"
                  onClick={handleClearSignature}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear Signature
                </button>
              ) : null}
            </div>
            {signingFeedback ? (
              <p
                className={`text-[11px] leading-snug ${
                  signingFeedback.tone === 'ok'
                    ? 'text-emerald-700'
                    : signingFeedback.tone === 'err'
                      ? 'text-red-700'
                      : 'text-slate-600'
                }`}
              >
                {signingFeedback.text}
              </p>
            ) : null}
          </div>
        </div>

        {/* Right: 6-Gate Certification Table, Dependency Order & Integrity Digest */}
        <div className="min-w-0 lg:col-span-7 p-5 space-y-5">
          {/* Canonical Digest & Identity Metadata (unboxed hairline row) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-200 pb-4 text-xs">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Extension
              </p>
              <p className="mt-1 font-mono font-medium text-slate-900 truncate">
                {report?.id ? `${report.id}@${report.version ?? '—'}` : '—'}
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                SDK Score &amp; Grade
              </p>
              <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                {report ? `${report.score} / 100 · Grade ${report.grade}` : '—'}
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Canonical SHA-256
              </p>
              <p
                className="mt-1 font-mono text-[11px] tabular-nums text-slate-700 truncate"
                title={report?.digest ?? undefined}
              >
                {report?.digest ?? '—'}
              </p>
            </div>
          </div>

          {/* 6-Gate Certification Table */}
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Release Certification Gates ({report?.gates.length ?? 6})
            </h3>
            {report ? (
              <div className="overflow-x-auto border-y border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Gate</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold">Result &amp; Remediation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.gates.map((gate) => (
                      <tr key={gate.id} className="align-top">
                        <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                          {gate.label}
                        </td>
                        <td className="px-3 py-2.5">{renderGateStatus(gate.status)}</td>
                        <td className="px-3 py-2.5 text-slate-600 space-y-0.5">
                          <p className="leading-snug text-slate-800">{gate.summary}</p>
                          {gate.remediation ? (
                            <p className="text-[11px] text-slate-500 leading-snug">
                              Fix: {gate.remediation}
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4">
                Resolve the JSON syntax error on the left to compute certification results.
              </p>
            )}
          </div>

          {/* Dependency Activation Order */}
          {report?.loadOrder ? (
            <div className="space-y-2">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Dependency Activation Order
              </h3>
              {report.loadOrder.valid ? (
                <div className="flex flex-wrap items-center gap-1.5 border-y border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs">
                  {report.loadOrder.order.map((pluginId, idx) => (
                    <React.Fragment key={pluginId}>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {idx + 1}. {pluginId}
                      </span>
                      {idx < report.loadOrder!.order.length - 1 ? (
                        <ArrowRight
                          className="h-3.5 w-3.5 text-slate-400 shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </React.Fragment>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-red-900 space-y-1">
                  {report.loadOrder.issues.map((issue, idx) => (
                    <p key={`${issue.code}-${idx}`} className="flex items-start gap-2 leading-snug">
                      <XCircle
                        className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <code className="font-mono font-semibold">{issue.code}</code> —{' '}
                        {issue.message}
                      </span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* Detached Publisher Envelope Preview */}
          {signatureEnvelope ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Attached Signature Envelope (Detached)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    onCopy('cert-envelope-json', JSON.stringify(signatureEnvelope, null, 2))
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  {copiedKey === 'cert-envelope-json' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy Envelope
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-800">
                {JSON.stringify(signatureEnvelope, null, 2)}
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
