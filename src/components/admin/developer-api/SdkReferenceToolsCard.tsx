import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  GitCompareArrows,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  STANDARD_ERROR_CODES_DOCS,
  STANDARD_SDK_REFERENCE,
  VALDEVRA_SDK_TYPE_CONTRACTS,
  buildCompleteSdkHandbookMarkdown,
  buildExternalPluginPackageJsonSchema,
  buildExternalThemePackageJsonSchema,
  buildFolderStructureSpecMarkdown,
  buildPluginIntegrationGuideMarkdown,
  buildSdkLlmsTxt,
  buildSdkOpenApiSpec,
  buildThemeIntegrationGuideMarkdown,
  isSemVerCompatible,
} from '@cmsvaldevra/sdk';

interface SdkReferenceToolsCardProps {
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}

interface LocalExportSpec {
  id: string;
  label: string;
  filename: string;
  mimeType: string;
  helper: string;
  generate: () => string;
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SdkReferenceToolsCard({ copiedKey, onCopy }: SdkReferenceToolsCardProps) {
  const [targetVersion, setTargetVersion] = useState<string>(API_VERSION);
  const semverPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
  const isSyntaxValid = semverPattern.test(targetVersion.trim());
  const compatible = isSemVerCompatible(targetVersion, API_VERSION);

  const localExports = useMemo<readonly LocalExportSpec[]>(
    () => [
      {
        id: 'exp-json',
        label: 'Machine-Readable JSON Spec',
        filename: `valdevracms-sdk-v${API_VERSION}.json`,
        mimeType: 'application/json',
        helper: 'STANDARD_SDK_REFERENCE',
        generate: () => JSON.stringify(STANDARD_SDK_REFERENCE, null, 2),
      },
      {
        id: 'exp-md',
        label: 'Complete SDK Handbook (.md)',
        filename: `CMSVALDEVRA-SDK-HANDBOOK-v${API_VERSION}.md`,
        mimeType: 'text/markdown',
        helper: 'buildCompleteSdkHandbookMarkdown()',
        generate: () => buildCompleteSdkHandbookMarkdown(),
      },
      {
        id: 'exp-dts',
        label: 'TypeScript Declarations (.d.ts)',
        filename: 'valdevra-sdk.d.ts',
        mimeType: 'text/plain',
        helper: 'VALDEVRA_SDK_TYPE_CONTRACTS',
        generate: () => VALDEVRA_SDK_TYPE_CONTRACTS,
      },
      {
        id: 'exp-schema-plugin',
        label: 'Plugin Package JSON Schema (Draft 2020-12)',
        filename: 'valdevra-external-plugin.schema.json',
        mimeType: 'application/schema+json',
        helper: 'buildExternalPluginPackageJsonSchema()',
        generate: () => JSON.stringify(buildExternalPluginPackageJsonSchema(), null, 2),
      },
      {
        id: 'exp-schema-theme',
        label: 'Theme Package JSON Schema (Draft 2020-12)',
        filename: 'valdevra-external-theme.schema.json',
        mimeType: 'application/schema+json',
        helper: 'buildExternalThemePackageJsonSchema()',
        generate: () => JSON.stringify(buildExternalThemePackageJsonSchema(), null, 2),
      },
      {
        id: 'exp-contract',
        label: 'Local SDK Architecture Contract (.json)',
        filename: 'valdevracms-sdk-contract.json',
        mimeType: 'application/json',
        helper: 'buildSdkOpenApiSpec()',
        generate: () => JSON.stringify(buildSdkOpenApiSpec(), null, 2),
      },
      {
        id: 'exp-llms',
        label: 'AI Coding Assistant Index (llms.txt)',
        filename: 'llms.txt',
        mimeType: 'text/plain',
        helper: 'buildSdkLlmsTxt()',
        generate: () => buildSdkLlmsTxt(),
      },
      {
        id: 'exp-plugin',
        label: 'Plugin Integration Guide (.md)',
        filename: 'CMSVALDEVRA-PLUGIN-GUIDE.md',
        mimeType: 'text/markdown',
        helper: 'buildPluginIntegrationGuideMarkdown()',
        generate: () => buildPluginIntegrationGuideMarkdown(),
      },
      {
        id: 'exp-theme',
        label: 'Theme Integration Guide (.md)',
        filename: 'CMSVALDEVRA-THEME-GUIDE.md',
        mimeType: 'text/markdown',
        helper: 'buildThemeIntegrationGuideMarkdown()',
        generate: () => buildThemeIntegrationGuideMarkdown(),
      },
      {
        id: 'exp-folder',
        label: 'Folder Structure Spec (.md)',
        filename: 'CMSVALDEVRA-FOLDER-SPEC.md',
        mimeType: 'text/markdown',
        helper: 'buildFolderStructureSpecMarkdown()',
        generate: () => buildFolderStructureSpecMarkdown(),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      {/* Live SemVer Compatibility & Local Offline SDK Contract Exports */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <GitCompareArrows className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Live SemVer API Compatibility Checker
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Host accepts extensions matching major version{' '}
              <code className="font-mono">{API_VERSION.split('.')[0]}.x</code> with minor version{' '}
              <code className="font-mono">&lt;= {API_VERSION.split('.')[1]}</code>.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">
                Extension <code className="font-mono">manifest.apiVersion</code>
              </span>
              <input
                type="text"
                aria-label="Test extension apiVersion"
                value={targetVersion}
                onChange={(e) => setTargetVersion(e.target.value)}
                placeholder="1.0.0"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
              />
            </label>

            <div className="flex flex-wrap gap-1.5">
              {['1.0.0', '1.0.4', '1.1.0', '2.0.0'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTargetVersion(preset)}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div
              className={`rounded-md border px-3.5 py-2.5 flex items-center gap-2 font-medium ${
                compatible
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-950'
              }`}
            >
              {compatible ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
              )}
              <span>
                {!isSyntaxValid
                  ? `"${targetVersion}" is not valid SemVer (expected X.Y.Z).`
                  : compatible
                    ? `Compatible — "${targetVersion}" runs cleanly on host SDK v${API_VERSION}.`
                    : `Incompatible — "${targetVersion}" requires a different major or newer minor SDK than host v${API_VERSION}.`}
              </span>
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Local Offline SDK Contract Exports
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Generated directly inside your browser from <code className="font-mono">@cmsvaldevra/sdk</code> — zero external backend HTTP endpoints.
            </p>
          </div>
          <ul className="divide-y divide-slate-100 text-xs">
            {localExports.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{item.label}</p>
                  <code className="font-mono text-[11px] text-slate-500 block truncate">
                    {item.helper}
                  </code>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onCopy(item.id, item.generate())}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedKey === item.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTextFile(item.filename, item.generate(), item.mimeType)}
                    aria-label={`Download ${item.label}`}
                    className="inline-flex items-center rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Standardized Error Codes Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Standardized Error Codes &amp; Recovery Reference ({STANDARD_ERROR_CODES_DOCS.length})
            </h2>
            <p className="text-xs text-slate-500">
              Exported via <code className="font-mono">VALDEVRA_ERROR_CODES</code>,{' '}
              <code className="font-mono">ValdevraError</code>,{' '}
              <code className="font-mono">ValdevraPermissionError</code>, and{' '}
              <code className="font-mono">ValdevraValidationError</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onCopy('err-codes-json', JSON.stringify(STANDARD_ERROR_CODES_DOCS, null, 2))
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto whitespace-nowrap"
          >
            {copiedKey === 'err-codes-json' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied Codes
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy JSON
              </>
            )}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Error Code</th>
                <th className="px-5 py-2.5 font-semibold">Class</th>
                <th className="px-5 py-2.5 font-semibold">Trigger</th>
                <th className="px-5 py-2.5 font-semibold">Recommended Recovery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {STANDARD_ERROR_CODES_DOCS.map((err) => (
                <tr key={err.code} className="hover:bg-slate-50/70">
                  <td className="px-5 py-2.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {err.code}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                    {err.errorClass}
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">{err.trigger}</td>
                  <td className="px-5 py-2.5 text-slate-600">{err.recovery}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
