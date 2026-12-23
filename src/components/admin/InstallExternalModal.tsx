import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileJson,
  FolderUp,
  Loader2,
  PackagePlus,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  API_VERSION,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  extractZipArchive,
  parseExternalExtensionPackage,
  validateExtensionFolderFiles,
  type ExtensionFolderValidationReport,
  type ExtensionInstallVerificationReport,
  type PluginAuditSourceFile,
  type ValdevraExternalPluginPackage,
  type ValdevraExternalThemePackage,
} from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';
import { resolveCoreProSettings } from '@/src/modules/core-pro';
import { ExtensionComplianceNotice } from './ExtensionComplianceNotice';

type ImportSourceTab = 'file' | 'folder' | 'json';

interface InstallExternalModalProps {
  open: boolean;
  expectedKind: 'plugin' | 'theme';
  variant?: 'modal' | 'page';
  onClose: () => void;
  onInstalled?: (result: { kind: 'plugin' | 'theme'; id: string; version: string; upgradedFrom?: string }) => void;
}

export function InstallExternalModal({
  open,
  expectedKind,
  variant = 'modal',
  onClose,
  onInstalled,
}: InstallExternalModalProps) {
  const { kernel, snapshot } = useValdevraStore();
  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('file');
  const [rawJson, setRawJson] = useState<string>('');
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [sourceFiles, setSourceFiles] = useState<PluginAuditSourceFile[]>([]);
  const [folderReport, setFolderReport] = useState<ExtensionFolderValidationReport | null>(null);
  const [verificationState, setVerificationState] = useState<{
    key: string;
    report: ExtensionInstallVerificationReport | null;
  }>({ key: '', report: null });
  const [autoActivate, setAutoActivate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusDetails, setStatusDetails] = useState<string[]>([]);

  const parsedPreview = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseExternalExtensionPackage(rawJson);
  }, [rawJson]);

  const maxPackageSizeMb = useMemo(
    () => resolveCoreProSettings(snapshot?.pluginSettings).maxExternalPackageSizeMb,
    [snapshot?.pluginSettings]
  );
  const externalApiCount = snapshot?.externalApis.length ?? 0;
  const sourceFilesSig = useMemo(
    () => sourceFiles.map((f) => `${f.relativePath}:${f.content.length}`).join('|'),
    [sourceFiles]
  );
  const verificationKey =
    open && kernel && rawJson.trim()
      ? `${expectedKind}::${externalApiCount}::${sourceFilesSig}::${rawJson}`
      : '';

  useEffect(() => {
    if (!verificationKey || !kernel) {
      return;
    }
    let cancelled = false;
    void kernel
      .verifyExternalPackage(rawJson, {
        expectedKind,
        sourceFiles: sourceFiles.length > 0 ? sourceFiles : undefined,
      })
      .then((report) => {
        if (!cancelled) {
          setVerificationState({ key: verificationKey, report });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setVerificationState({ key: verificationKey, report: null });
          setStatusError(
            err instanceof Error ? err.message : 'Unable to run pre-install verification.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [verificationKey, kernel, rawJson, expectedKind, sourceFiles]);

  const verifying = Boolean(verificationKey && verificationState.key !== verificationKey);
  const verificationReport =
    verificationKey && verificationState.key === verificationKey
      ? verificationState.report
      : null;

  if (!open) return null;

  const canManage = Boolean(kernel?.can('settings:write'));
  const kindLabel = expectedKind === 'plugin' ? 'Plugin' : 'Theme';
  const kindMismatch =
    parsedPreview && parsedPreview.valid && parsedPreview.kind !== expectedKind;

  const existingExternalIds =
    expectedKind === 'plugin'
      ? (snapshot?.externalPluginPackageIds ?? [])
      : (snapshot?.externalThemePackageIds ?? []);

  const isUpgradeTarget =
    parsedPreview?.valid && existingExternalIds.includes(parsedPreview.packageData.manifest.id);

  const resetMessages = () => {
    setStatusError(null);
    setStatusDetails([]);
  };

  const inspectFileList = async (
    files: { relativePath: string; content: string }[],
    originLabel: string
  ) => {
    resetMessages();
    setSourceLabel(originLabel);

    const hasSourceFiles = files.some(
      (f) =>
        /(^|\/)manifest\.ts$/i.test(f.relativePath) ||
        /(^|\/)index\.tsx$/i.test(f.relativePath)
    );

    if (hasSourceFiles) {
      setSourceFiles(files);
      const report = validateExtensionFolderFiles(expectedKind, files, {
        hostApiVersion: API_VERSION,
      });
      setFolderReport(report);
    } else {
      setSourceFiles([]);
      setFolderReport(null);
    }

    // Locate portable package descriptor (.valdevra.json)
    const pkgFile =
      files.find((f) => /(^|\/)package\.valdevra\.json$/i.test(f.relativePath)) ??
      files.find((f) => /\.valdevra\.json$/i.test(f.relativePath));

    if (pkgFile && pkgFile.content.trim()) {
      setRawJson(pkgFile.content);
    } else {
      setRawJson('');
      if (hasSourceFiles) {
        setStatusError(
          `Folder structure scanned, but no "package.valdevra.json" installer descriptor was found inside ${originLabel}.`
        );
        setStatusDetails([
          `To install directly in the browser, include a standard package.valdevra.json generated from Developer API.`,
          `For compiled TypeScript source folders without JSON descriptors, drop the folder into src/${expectedKind}s/<id>/ for zero-edit auto-discovery.`,
        ]);
      } else {
        setStatusError(`No valid .valdevra.json package found in ${originLabel}.`);
      }
    }
  };

  const handleSingleFile = async (file: File) => {
    setBusy(true);
    resetMessages();
    try {
      const maxPackageBytes = maxPackageSizeMb * 1024 * 1024;
      if (file.size > maxPackageBytes) {
        throw new Error(
          `Package "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds Core Pro maximum upload limit of ${maxPackageSizeMb} MB.`
        );
      }
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.zip')) {
        const buffer = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractZipArchive(buffer);
        await inspectFileList(
          extracted.map((e) => ({ relativePath: e.relativePath, content: e.content })),
          file.name
        );
      } else if (lower.endsWith('.json')) {
        const text = await file.text();
        setSourceFiles([]);
        setFolderReport(null);
        setSourceLabel(file.name);
        setRawJson(text);
      } else {
        throw new Error('Unsupported file type. Upload a .valdevra.json package or a .zip extension archive.');
      }
    } catch (err) {
      setRawJson('');
      setSourceFiles([]);
      setFolderReport(null);
      setVerificationState({ key: '', report: null });
      setStatusError(err instanceof Error ? err.message : 'Unable to read uploaded file.');
    } finally {
      setBusy(false);
    }
  };

  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setBusy(true);
    resetMessages();
    try {
      const inputs: { relativePath: string; content: string }[] = [];
      for (const file of Array.from(list).slice(0, 64)) {
        const rel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const isText = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|css|txt|svg)$/i.test(file.name);
        const content = isText && file.size <= 512 * 1024 ? await file.text() : '';
        inputs.push({ relativePath: rel, content });
      }
      const rootName = inputs[0]?.relativePath.split('/')[0] ?? 'selected folder';
      await inspectFileList(inputs, `${rootName}/`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to scan selected folder.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const loadSample = (rich = true) => {
    resetMessages();
    setSourceFiles([]);
    setFolderReport(null);
    if (expectedKind === 'plugin') {
      const pkg = createStarterExternalPluginPackage({
        id: rich ? 'acme-pro-spotlight' : 'acme-notice-banner',
        name: rich ? 'Acme Pro Spotlight' : 'Acme Notice Banner',
        author: 'External SDK Developer',
        rich,
      });
      setSourceLabel(rich ? 'sample: acme-pro-spotlight.valdevra.json (v1.1)' : 'sample: acme-notice-banner.valdevra.json (v1.0)');
      setRawJson(JSON.stringify(pkg, null, 2));
    } else {
      const pkg = createStarterExternalThemePackage({
        id: rich ? 'nordic-journal-pro' : 'slate-minimal-ext',
        name: rich ? 'Nordic Journal Pro' : 'Slate Minimal External',
        author: 'External Theme Studio',
        darkMode: !rich,
        variant: rich ? 'magazine' : 'minimal',
      });
      setSourceLabel(rich ? 'sample: nordic-journal-pro.valdevra.json' : 'sample: slate-minimal-ext.valdevra.json');
      setRawJson(JSON.stringify(pkg, null, 2));
    }
  };

  const handleInstall = async () => {
    if (!kernel || !verificationReport?.valid || kindMismatch) return;
    if (folderReport && !folderReport.valid) {
      setStatusError('Resolve folder isolation or structural errors before installing.');
      setStatusDetails(folderReport.errors);
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      const res = await kernel.importExternalPackage(rawJson, {
        expectedKind,
        autoAddToAccount: true,
        autoActivate,
        sourceFiles: sourceFiles.length > 0 ? sourceFiles : undefined,
      });
      if (!res.ok) {
        setStatusError('Installation rejected by ValdevraCMS Pro kernel.');
        setStatusDetails(res.errors);
        return;
      }
      onInstalled?.({
        kind: res.kind,
        id: res.id,
        version: res.version,
        upgradedFrom: res.upgradedFrom,
      });
      onClose();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unexpected error installing package.');
    } finally {
      setBusy(false);
    }
  };

  const dirInputProps = {
    webkitdirectory: '',
    directory: '',
  } as React.InputHTMLAttributes<HTMLInputElement>;

  const renderPluginSummary = (pkg: ValdevraExternalPluginPackage) => {
    const slotCount = (pkg.features?.slot ? 1 : 0) + (pkg.features?.slots?.length ?? 0);
    const capabilities: string[] = [];
    if (slotCount > 0) capabilities.push(`${slotCount} UI slot${slotCount > 1 ? 's' : ''}`);
    if (pkg.features?.adminPage) capabilities.push(`Admin route (${pkg.features.adminPage.route})`);
    if (pkg.features?.publicPage) capabilities.push(`Public route (${pkg.features.publicPage.route})`);
    if (pkg.features?.block) capabilities.push(`Editor block (${pkg.features.block.type})`);
    if (pkg.features?.contentType) capabilities.push(`Content type (${pkg.features.contentType.id})`);
    if (pkg.features?.command) capabilities.push('Command palette action');
    if (pkg.features?.serviceKey) capabilities.push(`Service (${pkg.features.serviceKey})`);
    if (pkg.settings) capabilities.push(`${pkg.settings.fields.length} setting field(s)`);
    if (pkg.locales) capabilities.push(`Locales: ${Object.keys(pkg.locales).join(', ')}`);

    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900 text-sm">{pkg.manifest.name}</p>
            <p className="font-mono text-[11px] text-slate-500">
              {pkg.manifest.id} · v{pkg.manifest.version} · SDK {pkg.manifest.apiVersion} · by {pkg.manifest.author}
            </p>
          </div>
          {isUpgradeTarget ? (
            <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
              In-Place Upgrade
            </span>
          ) : (
            <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
              New Install
            </span>
          )}
        </div>
        <p className="text-slate-600">{pkg.manifest.description}</p>
        {capabilities.length > 0 ? (
          <div>
            <p className="font-semibold text-slate-800 mb-1">Registered Capabilities</p>
            <p className="font-mono text-[11px] text-slate-700 leading-relaxed">
              {capabilities.join(' · ')}
            </p>
          </div>
        ) : null}
        <div>
          <p className="font-semibold text-slate-800 mb-1">
            Declared Permissions ({pkg.manifest.permissions.length})
          </p>
          <p className="font-mono text-[11px] text-slate-600 break-words">
            {pkg.manifest.permissions.join(', ') || 'None'}
          </p>
        </div>
      </div>
    );
  };

  const renderThemeSummary = (pkg: ValdevraExternalThemePackage) => {
    const swatches = [
      { label: 'BG', color: pkg.tokens.colors.background },
      { label: 'Surface', color: pkg.tokens.colors.surface },
      { label: 'Muted', color: pkg.tokens.colors.surfaceMuted },
      { label: 'Text', color: pkg.tokens.colors.text },
      { label: 'Subtext', color: pkg.tokens.colors.textMuted },
      { label: 'Border', color: pkg.tokens.colors.border },
      { label: 'Accent', color: pkg.tokens.colors.accent },
      { label: 'Accent Text', color: pkg.tokens.colors.accentText },
    ];
    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900 text-sm">{pkg.manifest.name}</p>
            <p className="font-mono text-[11px] text-slate-500">
              {pkg.manifest.id} · v{pkg.manifest.version} · SDK {pkg.manifest.apiVersion} · by {pkg.manifest.author}
            </p>
          </div>
          {isUpgradeTarget ? (
            <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
              In-Place Upgrade
            </span>
          ) : (
            <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
              New Install
            </span>
          )}
        </div>
        <p className="text-slate-600">{pkg.manifest.description}</p>
        <div className="font-mono text-[11px] text-slate-700">
          Layout: <strong>{pkg.layout?.variant ?? 'editorial'}</strong> · Header:{' '}
          <strong>{pkg.layout?.headerStyle ?? 'classic'}</strong> · Cards:{' '}
          <strong>{pkg.layout?.cardColumns ?? 1} col</strong> · Dark mode:{' '}
          <strong>{pkg.manifest.supports.darkMode ? 'Yes' : 'No'}</strong> · Slots:{' '}
          <strong>{pkg.manifest.supports.widgetAreas.length}</strong>
          {pkg.locales ? ` · Locales: ${Object.keys(pkg.locales).join(', ')}` : ''}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {swatches.map((s) => (
            <div key={s.label} className="flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5">
              <span
                className="h-3.5 w-3.5 rounded-sm border border-black/10"
                style={{ backgroundColor: s.color }}
                aria-hidden="true"
              />
              <span className="font-mono text-[10px] text-slate-600">{s.label}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const isPage = variant === 'page';

  const cardContent = (
    <div
      className={
        isPage
          ? 'flex w-full flex-col rounded-lg border border-slate-200 bg-white overflow-hidden'
          : 'relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl'
      }
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 sm:px-6 py-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-slate-500">@cmsvaldevra/sdk v{API_VERSION} Installer</p>
          <h2 id="install-external-modal-title" className="text-lg font-semibold text-slate-900">
            Upload External {kindLabel}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Install a user-built <code className="font-mono">.valdevra.json</code> package,{' '}
            <code className="font-mono">.zip</code> archive, or standard {expectedKind} folder with strict contract &amp; isolation validation.
          </p>
        </div>
        {!isPage ? (
          <button
            type="button"
            aria-label={`Close upload ${expectedKind} dialog`}
            onClick={onClose}
            className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Body */}
      <div className={`flex-1 p-4 sm:p-6 space-y-5 ${isPage ? '' : 'overflow-y-auto'}`}>
          <ExtensionComplianceNotice
            variant="compact"
            expectedKind={expectedKind}
            onNavigate={(path) => {
              onClose();
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: path }));
              }
            }}
          />

          {/* Source selector tabs */}
          <div role="tablist" aria-label="Import source format" className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1 text-xs">
            {[
              { id: 'file' as const, label: '.valdevra.json / .zip', icon: Archive },
              { id: 'folder' as const, label: 'Extension Folder', icon: FolderUp },
              { id: 'json' as const, label: 'Paste JSON', icon: FileJson },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={sourceTab === t.id}
                  onClick={() => setSourceTab(t.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 font-semibold transition-colors ${
                    sourceTab === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {sourceTab === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files[0];
                if (dropped) void handleSingleFile(dropped);
              }}
              className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-slate-900 bg-slate-100'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
              }`}
            >
              <Upload className="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-900">
                Drop a <code className="font-mono">.valdevra.json</code> or <code className="font-mono">.zip</code> {expectedKind} bundle here
              </p>
              <p className="mt-1 text-xs text-slate-500">
                ZIP archives are scanned for zip-slip paths, size caps, core isolation, and <code className="font-mono">package.valdevra.json</code>.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busy ? 'Inspecting...' : `Choose ${kindLabel} File`}</span>
                  <input
                    type="file"
                    accept=".json,.valdevra.json,.zip"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleSingleFile(f);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => loadSample(true)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Load Rich {kindLabel} Sample
                </button>
              </div>
            </div>
          ) : null}

          {sourceTab === 'folder' ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
              <FolderUp className="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Select Local <code className="font-mono">src/{expectedKind}s/&lt;id&gt;/</code> Directory
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Verifies canonical files, <code className="font-mono">export default</code>, folder-ID match, SemVer, zero core/sibling imports, and installs <code className="font-mono">package.valdevra.json</code>.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
                <FolderUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy ? 'Scanning Folder...' : `Select ${kindLabel} Folder`}</span>
                <input
                  type="file"
                  multiple
                  {...dirInputProps}
                  onChange={(e) => void handleFolderSelect(e)}
                  className="sr-only"
                />
              </label>
            </div>
          ) : null}

          {sourceTab === 'json' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="install-external-json-input" className="text-xs font-semibold text-slate-800">
                  Portable <code className="font-mono">.valdevra.json</code> Package Source
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => loadSample(true)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {expectedKind === 'plugin' ? 'Rich v1.1 Sample' : 'Magazine Theme Sample'}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadSample(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {expectedKind === 'plugin' ? 'Minimal v1.0 Sample' : 'Dark Minimal Sample'}
                  </button>
                </div>
              </div>
              <textarea
                id="install-external-json-input"
                rows={9}
                value={rawJson}
                onChange={(e) => {
                  setRawJson(e.target.value);
                  setSourceFiles([]);
                  setFolderReport(null);
                  setSourceLabel('pasted JSON');
                  resetMessages();
                }}
                placeholder={`Paste a valid "valdevra-external-${expectedKind}" JSON package here...`}
                className="w-full rounded-lg border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs text-slate-100"
              />
            </div>
          ) : null}

          {/* Folder audit summary (when uploading folder or ZIP containing TS source) */}
          {folderReport ? (
            <div
              className={`rounded-lg border p-3.5 text-xs space-y-2 ${
                folderReport.valid
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-950'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {folderReport.valid ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {folderReport.valid
                    ? `Source folder "${folderReport.folderName}" passed all isolation & layout checks (${folderReport.checkedFileCount} files).`
                    : `Source folder "${folderReport.folderName}" failed ${folderReport.errors.length} check(s).`}
                </span>
              </div>
              {folderReport.errors.length > 0 ? (
                <ul className="list-disc pl-5 space-y-0.5 font-mono text-[11px]">
                  {folderReport.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {/* Mandatory Local 6-Gate Pre-Install Security & Error Verification */}
          {rawJson.trim() ? (
            <div
              className={`rounded-lg border p-4 text-xs space-y-3 ${
                verifying
                  ? 'border-slate-200 bg-slate-50 text-slate-900'
                  : verificationReport?.valid
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-red-200 bg-red-50 text-red-950'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 pb-2">
                <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-slate-600 shrink-0" aria-hidden="true" />
                      Running local security &amp; error verification...
                    </>
                  ) : verificationReport?.valid ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      Pre-Install Verification Passed ({verificationReport.score}/100 · Grade{' '}
                      {verificationReport.grade})
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                      Install Blocked — Security or Error Check Failed
                    </>
                  )}
                </span>
                {sourceLabel ? (
                  <span className="min-w-0 truncate font-mono text-[11px] opacity-80" title={sourceLabel}>
                    {sourceLabel}
                  </span>
                ) : null}
              </div>

              {verificationReport ? (
                <ul className="divide-y divide-current/10">
                  {verificationReport.checks.map((gate) => (
                    <li key={gate.id} className="py-2 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2 min-w-0">
                          {gate.status === 'pass' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : gate.status === 'warn' ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : gate.status === 'fail' ? (
                            <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <span className="mt-0.5 h-3.5 w-3.5 shrink-0 text-center font-mono text-[10px] text-slate-400">
                              —
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[11px]">{gate.label}</p>
                            <p className="text-[11px] opacity-85 break-words">{gate.summary}</p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide tabular-nums">
                          {gate.status === 'pass'
                            ? 'Pass'
                            : gate.status === 'warn'
                              ? 'Warn'
                              : gate.status === 'fail'
                                ? 'Fail'
                                : 'Skip'}
                        </span>
                      </div>
                      {gate.errors.length > 0 ? (
                        <ul className="list-disc pl-7 space-y-0.5 font-mono text-[11px] text-red-900">
                          {gate.errors.map((err) => (
                            <li key={err} className="break-words">
                              {err}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}

              {parsedPreview?.valid && !kindMismatch && verificationReport?.valid ? (
                <div className="border-t border-emerald-200/70 pt-3">
                  {parsedPreview.kind === 'plugin'
                    ? renderPluginSummary(parsedPreview.packageData)
                    : renderThemeSummary(parsedPreview.packageData)}
                </div>
              ) : null}

              {verificationReport && verificationReport.warnings.length > 0 ? (
                <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{verificationReport.warnings.join(' ')}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          {statusError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-950 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                <XCircle className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>{statusError}</span>
              </div>
              {statusDetails.length > 0 ? (
                <ul className="list-disc pl-5 space-y-0.5 font-mono text-[11px]">
                  {statusDetails.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 bg-slate-50 px-4 sm:px-6 py-3.5">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoActivate}
              onChange={(e) => setAutoActivate(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
            />
            <span>Activate immediately after install</span>
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                busy ||
                verifying ||
                !canManage ||
                !verificationReport?.valid ||
                Boolean(kindMismatch) ||
                Boolean(folderReport && !folderReport.valid)
              }
              onClick={() => void handleInstall()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              {verifying
                ? 'Verifying...'
                : isUpgradeTarget
                  ? `Upgrade ${kindLabel}`
                  : `Verify & Install ${kindLabel}`}
            </button>
          </div>
        </div>
      </div>
  );

  if (isPage) {
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-external-modal-title"
    >
      {cardContent}
    </div>
  );
}
