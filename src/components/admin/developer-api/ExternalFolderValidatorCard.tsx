import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FolderCheck,
  FolderUp,
  PackagePlus,
  ShieldAlert,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  extractZipArchive,
  generateStarterPluginFiles,
  generateStarterThemeFiles,
  validateExtensionFolderFiles,
  type ExtensionFolderValidationReport,
} from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';

const SAMPLE_VIOLATION_PLUGIN_FILES = [
  {
    relativePath: 'src/plugins/bad-external-plugin/manifest.ts',
    content: `import { definePluginManifest } from '@cmsvaldevra/sdk';
export const badManifest = definePluginManifest({
  id: 'mismatched-plugin-id',
  name: 'Bad External Plugin',
  version: 'v1.0',
  apiVersion: '2.0.0',
  author: 'QA',
  description: 'Intentionally breaks isolation & naming rules.',
  permissions: [],
});`,
  },
  {
    relativePath: 'src/plugins/bad-external-plugin/index.tsx',
    content: `import { ValdevraKernel } from '@/src/core/kernel';
import { valdevraSeoProPlugin } from '@/src/plugins/valdevra-seo-pro';
export const badPlugin = { kernel: ValdevraKernel, seo: valdevraSeoProPlugin };`,
  },
];

export function ExternalFolderValidatorCard() {
  const { kernel } = useValdevraStore();
  const [kind, setKind] = useState<'plugin' | 'theme'>('plugin');
  const [report, setReport] = useState<ExtensionFolderValidationReport | null>(null);
  const [scannedFiles, setScannedFiles] = useState<{ relativePath: string; content: string }[]>([]);
  const [detectedPackageJson, setDetectedPackageJson] = useState<string | null>(null);
  const [installFeedback, setInstallFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [installing, setInstalling] = useState(false);

  const inspectFiles = (
    targetKind: 'plugin' | 'theme',
    inputs: { relativePath: string; content: string }[]
  ) => {
    setInstallFeedback(null);
    setScannedFiles(inputs);
    const nextReport = validateExtensionFolderFiles(targetKind, inputs, {
      hostApiVersion: API_VERSION,
    });
    setReport(nextReport);
    const pkgFile =
      inputs.find((f) => /(^|\/)package\.valdevra\.json$/i.test(f.relativePath)) ??
      inputs.find((f) => /\.valdevra\.json$/i.test(f.relativePath));
    setDetectedPackageJson(pkgFile && pkgFile.content.trim() ? pkgFile.content : null);
  };

  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setReading(true);
    try {
      const inputs: { relativePath: string; content: string }[] = [];
      for (const file of Array.from(fileList).slice(0, 64)) {
        const rel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const isText = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|css|txt|svg)$/i.test(file.name);
        const content = isText && file.size <= 512 * 1024 ? await file.text() : '';
        inputs.push({ relativePath: rel, content });
      }
      inspectFiles(kind, inputs);
    } finally {
      setReading(false);
      e.target.value = '';
    }
  };

  const handleZipSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReading(true);
    setInstallFeedback(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extracted = await extractZipArchive(bytes);
      inspectFiles(
        kind,
        extracted.map((item) => ({ relativePath: item.relativePath, content: item.content }))
      );
    } catch (err) {
      setReport(null);
      setDetectedPackageJson(null);
      setInstallFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to extract ZIP archive.',
      });
    } finally {
      setReading(false);
      e.target.value = '';
    }
  };

  const runCompliantSample = () => {
    const generated =
      kind === 'plugin'
        ? generateStarterPluginFiles({
            id: 'acme-sample-plugin',
            name: 'Acme Sample Plugin',
            author: 'External Studio',
            includeSettings: true,
            includeSlot: true,
            includeAssets: true,
            includeLocales: true,
            includeReadme: true,
          })
        : generateStarterThemeFiles({
            id: 'acme-sample-theme',
            name: 'Acme Sample Theme',
            author: 'External Studio',
            includePartials: true,
            includeAssets: true,
            includeLocales: true,
            includeReadme: true,
          });

    const pkgDescriptor =
      kind === 'plugin'
        ? createStarterExternalPluginPackage({
            id: 'acme-sample-plugin',
            name: 'Acme Sample Plugin',
            author: 'External Studio',
            rich: true,
          })
        : createStarterExternalThemePackage({
            id: 'acme-sample-theme',
            name: 'Acme Sample Theme',
            author: 'External Studio',
            variant: 'editorial',
          });

    const prefix = kind === 'plugin' ? 'src/plugins/acme-sample-plugin' : 'src/themes/acme-sample-theme';
    inspectFiles(kind, [
      ...generated.map((f) => ({ relativePath: f.path, content: f.content })),
      {
        relativePath: `${prefix}/package.valdevra.json`,
        content: JSON.stringify(pkgDescriptor, null, 2),
      },
    ]);
  };

  const runViolationSample = () => {
    setKind('plugin');
    inspectFiles('plugin', SAMPLE_VIOLATION_PLUGIN_FILES);
  };

  const handleInstallFromFolder = async () => {
    if (!kernel || !report?.valid || !detectedPackageJson) return;
    setInstalling(true);
    setInstallFeedback(null);
    try {
      const res = await kernel.importExternalPackage(detectedPackageJson, {
        expectedKind: kind,
        autoAddToAccount: true,
        autoActivate: true,
        sourceFiles: scannedFiles,
      });
      if (!res.ok) {
        setInstallFeedback({ ok: false, text: res.errors.join(' ') });
      } else {
        setInstallFeedback({
          ok: true,
          text: res.upgradedFrom
            ? `Verified & upgraded ${res.kind} "${res.id}" from v${res.upgradedFrom} to v${res.version} and activated.`
            : `Verified, installed & activated ${res.kind} "${res.id}" (v${res.version}) from validated folder.`,
        });
      }
    } finally {
      setInstalling(false);
    }
  };

  const dirInputProps = {
    webkitdirectory: '',
    directory: '',
  } as React.InputHTMLAttributes<HTMLInputElement>;

  const canManage = Boolean(kernel?.can('settings:write'));

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            External Folder &amp; ZIP Isolation Validator
          </h2>
          <p className="text-xs text-slate-500">
            Select a locally built plugin/theme directory or <code className="font-mono">.zip</code> archive to verify canonical files,{' '}
            <code className="font-mono">export default</code>, folder-ID parity, SemVer, zero core/sibling imports, and install its{' '}
            <code className="font-mono">package.valdevra.json</code> directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setKind('plugin');
                setReport(null);
                setDetectedPackageJson(null);
                setInstallFeedback(null);
              }}
              className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                kind === 'plugin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Plugin Folder
            </button>
            <button
              type="button"
              onClick={() => {
                setKind('theme');
                setReport(null);
                setDetectedPackageJson(null);
                setInstallFeedback(null);
              }}
              className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                kind === 'theme'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Theme Folder
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
          <FolderUp className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{reading ? 'Scanning...' : `Select ${kind === 'plugin' ? 'Plugin' : 'Theme'} Folder`}</span>
          <input
            type="file"
            multiple
            {...dirInputProps}
            onChange={(e) => void handleFolderSelect(e)}
            className="sr-only"
          />
        </label>

        <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Select .zip Archive</span>
          <input
            type="file"
            accept=".zip"
            onChange={(e) => void handleZipSelect(e)}
            className="sr-only"
          />
        </label>

        <button
          type="button"
          onClick={runCompliantSample}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FolderCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Test Compliant Folder
        </button>

        <button
          type="button"
          onClick={runViolationSample}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
          Test Violation Folder
        </button>
      </div>

      {report ? (
        <div className="space-y-3">
          <div
            className={`rounded-lg border p-4 text-xs space-y-2.5 ${
              report.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-red-200 bg-red-50 text-red-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <div className="flex items-center gap-2">
                {report.valid ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {report.valid
                    ? `Folder "${report.folderName}" (${report.checkedFileCount} files) passed all @cmsvaldevra/sdk v${API_VERSION} isolation & layout checks.`
                    : `Folder "${report.folderName}" failed ${report.errors.length} compliance check(s).`}
                </span>
              </div>
              <span className="font-mono text-[11px]">
                {report.kind} · {report.version.startsWith('v') ? report.version : `v${report.version}`} · API {report.apiVersion}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1 font-mono text-[11px]">
              {[
                { label: 'Core Isolated', ok: report.isolatedFromCore },
                { label: 'Sibling Isolated', ok: report.isolatedFromSiblings },
                { label: 'export default', ok: report.hasDefaultExport },
                { label: 'ID = Folder', ok: report.folderIdMatchesManifest },
                { label: 'Valid SemVer', ok: report.semverValid },
                { label: 'API Match', ok: report.apiCompatible },
              ].map((flag) => (
                <div
                  key={flag.label}
                  className={`flex items-center justify-center rounded border px-2 py-1 text-center ${
                    flag.ok
                      ? 'border-emerald-200 bg-white/80 text-emerald-800'
                      : 'border-red-200 bg-white/80 text-red-800'
                  }`}
                >
                  {flag.ok ? 'PASS' : 'FAIL'} · {flag.label}
                </div>
              ))}
            </div>

            {report.presentOptionalEntries.length > 0 ? (
              <p className="font-mono text-[11px] opacity-80">
                Detected optional modules: {report.presentOptionalEntries.join(', ')}
              </p>
            ) : null}

            {report.valid && detectedPackageJson && kernel ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/80 pt-2.5">
                <span className="text-[11px] text-emerald-900">
                  Portable <code className="font-mono font-semibold">package.valdevra.json</code> detected — ready for instant installation.
                </span>
                <button
                  type="button"
                  disabled={!canManage || installing}
                  onClick={() => void handleInstallFromFolder()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {installing ? 'Installing...' : 'Install Validated Folder into CMS'}
                </button>
              </div>
            ) : null}

            {report.errors.length > 0 ? (
              <ul className="list-disc pl-5 space-y-1 font-mono text-[11px] pt-1">
                {report.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {report.warnings.length > 0 ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>Recommendations</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {report.warnings.map((warn) => (
                  <li key={warn}>{warn}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {installFeedback ? (
        <div
          className={`rounded-md border px-4 py-2.5 text-xs font-medium flex items-center gap-2 ${
            installFeedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {installFeedback.ok ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
          )}
          <span>{installFeedback.text}</span>
        </div>
      ) : null}
    </div>
  );
}
