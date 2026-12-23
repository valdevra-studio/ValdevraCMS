import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  FlaskConical,
  Lock,
  Power,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  BLOCKED_NPM_PACKAGE_GROUPS,
  type ValdevraNpmCompatibilityEntry,
  type ValdevraNpmLibraryCategory,
  type ValdevraNpmSelfTestResult,
} from '@cmsvaldevra/sdk';
import type { ValdevraKernel } from '@/src/core/kernel';
import {
  CORE_NPM_PRO_DEFAULTS,
  type CoreProUnifiedSettings,
  coreNpmProSchema,
} from '@/src/modules/core-pro';
import { SchemaForm } from './SchemaForm';

interface CoreProNpmLibrariesSectionProps {
  kernel: ValdevraKernel;
  snapshotRevision: number;
  canManage: boolean;
  effectiveSettings: CoreProUnifiedSettings;
  formEpoch: number;
  onSavePartialSettings: (partial: Record<string, unknown>, label: string) => Promise<void>;
}

type CategoryFilter = 'all' | ValdevraNpmLibraryCategory;

const BASE_CATEGORIES: readonly CategoryFilter[] = [
  'all',
  'ui',
  'validation',
  'styling',
  'icons',
  'state',
  'animation',
];

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'All',
  ui: 'UI',
  validation: 'Validation',
  styling: 'Styling',
  icons: 'Icons',
  state: 'State',
  animation: 'Animation',
  utilities: 'Utilities',
  data: 'Data',
  custom: 'Custom',
};

const QUICK_CHECKS: readonly { name: string; range: string; label: string }[] = [
  { name: 'zod', range: '^4.0.0', label: 'zod ^4.0.0' },
  { name: 'zod', range: '^3.0.0', label: 'zod ^3.0.0' },
  { name: 'axios', range: '^1.7.0', label: 'axios ^1.7.0' },
  { name: 'date-fns', range: '^4.0.0', label: 'date-fns ^4.0.0' },
];

const HOST_REGISTRATION_SNIPPET = `// After running \`npm install date-fns\` locally:
window.ValdevraCMS.registerNpmLibrary({
  name: 'date-fns',
  version: '4.1.0',
  category: 'utilities',
  summary: 'Modular local date formatting and math helpers.',
  license: 'MIT',
  exportsPreview: ['format', 'formatDistanceToNow', 'addDays'],
  exampleSnippet: "const { format } = await api.libs.load('date-fns');",
  load: () => import('date-fns'),
});`;

function formatCompatStatusLabel(status: ValdevraNpmCompatibilityEntry['status']): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'satisfied':
      return { label: 'SATISFIED', tone: 'text-emerald-700' };
    case 'blocked':
      return { label: 'BLOCKED', tone: 'text-rose-700' };
    case 'version-mismatch':
      return { label: 'VERSION MISMATCH', tone: 'text-amber-700' };
    case 'disabled':
      return { label: 'DISABLED', tone: 'text-amber-700' };
    case 'missing':
      return { label: 'NOT INSTALLED', tone: 'text-slate-700' };
  }
}

export function CoreProNpmLibrariesSection({
  kernel,
  snapshotRevision,
  canManage,
  effectiveSettings,
  formEpoch,
  onSavePartialSettings,
}: CoreProNpmLibrariesSectionProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [refreshEpoch, setRefreshEpoch] = useState(0);
  const [expandedPkg, setExpandedPkg] = useState<string | null>(null);
  const [busyPkg, setBusyPkg] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, ValdevraNpmSelfTestResult>>({});
  const [testAllSummary, setTestAllSummary] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showBlocklist, setShowBlocklist] = useState(false);

  const [checkPkg, setCheckPkg] = useState('zod');
  const [checkRange, setCheckRange] = useState('^4.0.0');
  const [checkResult, setCheckResult] = useState<ValdevraNpmCompatibilityEntry | null>(null);

  const report = useMemo(() => {
    void snapshotRevision;
    void refreshEpoch;
    return kernel.getNpmLibrariesReport();
  }, [kernel, snapshotRevision, refreshEpoch]);

  const availableCategories = useMemo<readonly CategoryFilter[]>(() => {
    const extras: CategoryFilter[] = [];
    for (const lib of report.libraries) {
      if (!BASE_CATEGORIES.includes(lib.category) && !extras.includes(lib.category)) {
        extras.push(lib.category);
      }
    }
    return [...BASE_CATEGORIES, ...extras];
  }, [report.libraries]);

  const filteredLibraries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return report.libraries.filter((lib) => {
      if (category !== 'all' && lib.category !== category) return false;
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        lib.summary.toLowerCase().includes(q) ||
        lib.category.toLowerCase().includes(q) ||
        lib.exportsPreview.some((sym) => sym.toLowerCase().includes(q))
      );
    });
  }, [report.libraries, query, category]);

  const npmValues = {
    enableNpmLibraryBridge: effectiveSettings.enableNpmLibraryBridge,
    requireDeclaredNpmDependencies: effectiveSettings.requireDeclaredNpmDependencies,
    strictNpmSemverMatching: effectiveSettings.strictNpmSemverMatching,
    allowDynamicHostNpmRegistration: effectiveSettings.allowDynamicHostNpmRegistration,
  };

  const copyText = async (key: string, value: string, label: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedKey(key);
      kernel.notify({
        title: `Copied ${label}`,
        description: 'Ready to paste into your plugin manifest or activation code.',
        variant: 'success',
      });
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      kernel.notify({
        title: 'Clipboard unavailable',
        description: 'Select and copy the snippet directly from the code block.',
        variant: 'warning',
      });
    }
  };

  const handleTestOne = async (pkgName: string) => {
    setBusyPkg(pkgName);
    try {
      const res = await kernel.testNpmLibrary(pkgName);
      setTestResults((prev) => ({ ...prev, [pkgName]: res }));
      setRefreshEpoch((e) => e + 1);
      kernel.notify({
        title: res.ok ? `${res.name} verified` : `${res.name} self-test failed`,
        description: res.message,
        variant: res.ok ? 'success' : 'error',
      });
    } finally {
      setBusyPkg(null);
    }
  };

  const handleTestAll = async () => {
    setTestingAll(true);
    try {
      const results = await kernel.testAllEnabledNpmLibraries();
      const next: Record<string, ValdevraNpmSelfTestResult> = {};
      let passed = 0;
      let totalMs = 0;
      for (const r of results) {
        next[r.name] = r;
        if (r.ok) passed += 1;
        totalMs += r.durationMs;
      }
      setTestResults((prev) => ({ ...prev, ...next }));
      setRefreshEpoch((e) => e + 1);
      const summary = `${passed}/${results.length} enabled libraries passed in ${totalMs.toFixed(1)}ms`;
      setTestAllSummary(summary);
      kernel.notify({
        title:
          passed === results.length
            ? 'All npm libraries verified'
            : 'NPM library self-test finished with failures',
        description: summary,
        variant: passed === results.length ? 'success' : 'warning',
      });
    } finally {
      setTestingAll(false);
    }
  };

  const handleToggleEnabled = async (pkgName: string, nextEnabled: boolean) => {
    setBusyPkg(pkgName);
    try {
      const changed = await kernel.setNpmLibraryEnabled(pkgName, nextEnabled);
      if (changed) {
        setRefreshEpoch((e) => e + 1);
        kernel.notify({
          title: nextEnabled ? `Enabled ${pkgName}` : `Disabled ${pkgName}`,
          description: nextEnabled
            ? 'Plugins can now resolve this local library through api.libs.'
            : 'Plugins declaring or requesting this library will be blocked from activating until re-enabled.',
          variant: nextEnabled ? 'success' : 'warning',
        });
      }
    } finally {
      setBusyPkg(null);
    }
  };

  const handleUnregister = (pkgName: string) => {
    const removed = kernel.unregisterNpmLibrary(pkgName);
    if (removed) {
      setExpandedPkg((prev) => (prev === pkgName ? null : prev));
      setRefreshEpoch((e) => e + 1);
      kernel.notify({
        title: `Removed ${pkgName}`,
        description: 'Host-registered npm library has been removed from Core Pro.',
        variant: 'default',
      });
    }
  };

  const runCompatCheck = (targetPkg = checkPkg, targetRange = checkRange) => {
    const cleanPkg = targetPkg.trim();
    const cleanRange = targetRange.trim() || '*';
    if (!cleanPkg) {
      setCheckResult(null);
      return;
    }
    setCheckPkg(cleanPkg);
    setCheckRange(cleanRange);
    const compat = kernel.checkNpmDependencies({ [cleanPkg]: cleanRange });
    const entry = compat.entries[0] ?? null;
    setCheckResult(entry);
  };

  return (
    <div className="space-y-5">
      {/* Intro & Live Policy Line */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs text-slate-600 leading-relaxed">
            Expose verified local npm packages already bundled in ValdevraCMS Pro (or registered by
            the host application) to user plugins through{' '}
            <code className="font-mono text-[11px] text-slate-900">api.libs</code> and optional{' '}
            <code className="font-mono text-[11px] text-slate-900">manifest.npmDependencies</code>.
            Zero CDN fetches, zero runtime{' '}
            <code className="font-mono text-[11px] text-slate-900">eval()</code>, and automatic
            pre-activation conflict blocking.
          </p>
          <p className="font-mono text-[11px] text-slate-500">
            Bridge:{' '}
            <span className={report.bridgeEnabled ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              {report.bridgeEnabled ? 'Active' : 'Paused'}
            </span>{' '}
            · Declarations:{' '}
            <span className="text-slate-700">
              {report.requireDeclaredDependencies ? 'Strict manifest' : 'Flexible'}
            </span>{' '}
            · SemVer:{' '}
            <span className="text-slate-700">
              {report.strictSemverMatching ? 'Enforced' : 'Advisory'}
            </span>{' '}
            · Host registration:{' '}
            <span className="text-slate-700">
              {report.allowHostRegistration ? 'Allowed' : 'Locked'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleTestAll()}
            disabled={testingAll || !report.bridgeEnabled}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{testingAll ? 'Testing…' : 'Test All'}</span>
          </button>
          <button
            type="button"
            onClick={() => setRefreshEpoch((e) => e + 1)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {testAllSummary ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>Last self-test: {testAllSummary}</span>
          </span>
          <button
            type="button"
            onClick={() => setTestAllSummary(null)}
            className="text-[11px] text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-slate-200 bg-white px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Enabled Libraries</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {report.enabledCount}
            <span className="text-xs font-normal text-slate-400"> / {report.totalLibraries}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {report.customHostCount} host · {report.disabledCount} disabled
          </p>
        </div>

        <div className="rounded-md border border-slate-200 bg-white px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Plugin Consumers</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {report.activeConsumerCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Active plugins using api.libs</p>
        </div>

        <div className="rounded-md border border-slate-200 bg-white px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Live Resolutions</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {report.totalResolutions}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Cached sync &amp; async loads</p>
        </div>

        <div className="rounded-md border border-slate-200 bg-white px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Security Blocklist</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {report.blockedRuleCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Network, Node &amp; host specs</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter package, export, or summary..."
            aria-label="Filter npm libraries"
            className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Filter libraries by category"
        >
          {availableCategories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={
                  active
                    ? 'rounded-md border border-slate-900 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white whitespace-nowrap shrink-0'
                    : 'rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0'
                }
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Verified NPM Library Registry Table */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
          <span className="font-semibold text-slate-900">
            Verified Local NPM Registry ({filteredLibraries.length})
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            Zero CDN · Offline-safe · api.libs.require() / load()
          </span>
        </div>

        {filteredLibraries.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-500">
            No npm libraries match &ldquo;{query}&rdquo; in {CATEGORY_LABELS[category]}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 pl-4 pr-3">Package</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Version</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Category</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Consumers</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLibraries.map((lib) => {
                  const isExpanded = expandedPkg === lib.name;
                  const isBusy = busyPkg === lib.name;
                  const probe = testResults[lib.name];
                  const manifestLine = `"${lib.name}": "^${lib.version}"`;

                  return (
                    <React.Fragment key={lib.name}>
                      <tr className={isExpanded ? 'bg-slate-50/70' : 'hover:bg-slate-50/40'}>
                        <td className="py-2.5 pl-4 pr-3 min-w-[220px]">
                          <p className="font-mono text-xs font-semibold text-slate-900">
                            {lib.name}
                          </p>
                          <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                            {lib.summary}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums text-slate-700 whitespace-nowrap">
                          v{lib.version}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                          {CATEGORY_LABELS[lib.category]}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                          {lib.source === 'core-bundled' ? 'Bundled' : 'Host'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums text-slate-700 whitespace-nowrap">
                          <span>{lib.consumers.length}</span>
                          {lib.declaredBy.length > 0 ? (
                            <span className="text-slate-400"> · {lib.declaredBy.length} decl</span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="text-[11px] font-medium">
                            {lib.locked ? (
                              <span className="inline-flex items-center gap-1 text-slate-700">
                                <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                Core · Locked
                              </span>
                            ) : lib.enabled ? (
                              <span className="text-emerald-700">Enabled</span>
                            ) : (
                              <span className="text-amber-700">Disabled</span>
                            )}
                          </div>
                          {probe ? (
                            <p
                              className={`font-mono text-[10px] tabular-nums mt-0.5 ${
                                probe.ok ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {probe.ok
                                ? `OK · ${probe.durationMs.toFixed(1)}ms`
                                : 'FAIL · check details'}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExpandedPkg(isExpanded ? null : lib.name)}
                              aria-expanded={isExpanded}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <Code2 className="h-3 w-3" aria-hidden="true" />
                              <span>{isExpanded ? 'Hide' : 'Code'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleTestOne(lib.name)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <FlaskConical className="h-3 w-3" aria-hidden="true" />
                              <span>Test</span>
                            </button>
                            {canManage && !lib.locked ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleEnabled(lib.name, !lib.enabled)}
                                disabled={isBusy}
                                className={
                                  lib.enabled
                                    ? 'inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 disabled:opacity-50 whitespace-nowrap shrink-0'
                                    : 'inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 whitespace-nowrap shrink-0'
                                }
                              >
                                {lib.enabled ? (
                                  <>
                                    <PowerOff className="h-3 w-3" aria-hidden="true" />
                                    <span>Disable</span>
                                  </>
                                ) : (
                                  <>
                                    <Power className="h-3 w-3" aria-hidden="true" />
                                    <span>Enable</span>
                                  </>
                                )}
                              </button>
                            ) : null}
                            {canManage && lib.source === 'host-registered' ? (
                              <button
                                type="button"
                                onClick={() => handleUnregister(lib.name)}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>

                      {isExpanded ? (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-4 py-3.5 border-t border-slate-200/70">
                            <div className="space-y-3 text-xs">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-600">
                                <span>License: {lib.license}</span>
                                <span className="text-slate-300">·</span>
                                <span>Loaded: {lib.loaded ? 'Eager / Cached' : 'Lazy'}</span>
                                <span className="text-slate-300">·</span>
                                <span>Resolutions: {lib.resolutionCount}</span>
                                <span className="text-slate-300">·</span>
                                <span>Network-free: {lib.networkFree ? 'Verified' : 'No'}</span>
                              </div>

                              <div>
                                <p className="text-[11px] font-medium text-slate-700 mb-1">
                                  Key Exports
                                </p>
                                <p className="font-mono text-[11px] text-slate-600 break-words">
                                  {lib.exportsPreview.join(' · ')}
                                </p>
                              </div>

                              {lib.consumers.length > 0 || lib.declaredBy.length > 0 ? (
                                <div className="flex flex-wrap gap-4 text-[11px]">
                                  {lib.consumers.length > 0 ? (
                                    <div>
                                      <span className="font-medium text-slate-700">
                                        Resolved by:{' '}
                                      </span>
                                      <span className="font-mono text-slate-600">
                                        {lib.consumers.join(', ')}
                                      </span>
                                    </div>
                                  ) : null}
                                  {lib.declaredBy.length > 0 ? (
                                    <div>
                                      <span className="font-medium text-slate-700">
                                        Declared in manifest:{' '}
                                      </span>
                                      <span className="font-mono text-slate-600">
                                        {lib.declaredBy.join(', ')}
                                      </span>
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}

                              {probe ? (
                                <div className="rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5">
                                    {probe.ok ? (
                                      <CheckCircle2
                                        className="h-3.5 w-3.5 text-emerald-700 shrink-0"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <XCircle
                                        className="h-3.5 w-3.5 text-rose-700 shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>{probe.message}</span>
                                  </span>
                                  <span className="text-slate-400 tabular-nums">
                                    {probe.exportCount} exports · {probe.durationMs.toFixed(1)}ms
                                  </span>
                                </div>
                              ) : null}

                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
                                  <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5">
                                    <span className="font-mono text-[10px] font-medium text-slate-500">
                                      manifest.npmDependencies
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void copyText(
                                          `manifest:${lib.name}`,
                                          `npmDependencies: { ${manifestLine} }`,
                                          `${lib.name} manifest line`
                                        )
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                                    >
                                      {copiedKey === `manifest:${lib.name}` ? (
                                        <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                                      ) : (
                                        <Copy className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      <span>Copy</span>
                                    </button>
                                  </div>
                                  <pre className="p-3 font-mono text-[11px] text-slate-800 overflow-x-auto leading-relaxed">
                                    {`npmDependencies: {\n  ${manifestLine}\n}`}
                                  </pre>
                                </div>

                                <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
                                  <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5">
                                    <span className="font-mono text-[10px] font-medium text-slate-500">
                                      Plugin Runtime Snippet
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void copyText(
                                          `snippet:${lib.name}`,
                                          lib.exampleSnippet,
                                          `${lib.name} usage snippet`
                                        )
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                                    >
                                      {copiedKey === `snippet:${lib.name}` ? (
                                        <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                                      ) : (
                                        <Copy className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      <span>Copy Snippet</span>
                                    </button>
                                  </div>
                                  <pre className="p-3 font-mono text-[11px] text-slate-800 overflow-x-auto leading-relaxed">
                                    {lib.exampleSnippet}
                                  </pre>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interactive Package Compatibility Checker */}
      <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Package Compatibility Checker
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Test any npm package and SemVer range before adding it to a plugin&apos;s{' '}
              <code className="font-mono">manifest.npmDependencies</code>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_CHECKS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => runCompatCheck(sample.name, sample.range)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runCompatCheck();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={checkPkg}
            onChange={(e) => setCheckPkg(e.target.value)}
            placeholder="Package name (e.g. zod, motion/react, axios)"
            aria-label="Package name to check"
            className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
          <input
            type="text"
            value={checkRange}
            onChange={(e) => setCheckRange(e.target.value)}
            placeholder="SemVer range (e.g. ^4.0.0)"
            aria-label="SemVer range to check"
            className="w-full sm:w-44 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-md border border-slate-900 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Check Compatibility
          </button>
        </form>

        {checkResult ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span className={`font-semibold ${formatCompatStatusLabel(checkResult.status).tone}`}>
                {formatCompatStatusLabel(checkResult.status).label}
              </span>
              <span className="text-slate-500 tabular-nums">
                {checkResult.name} ({checkResult.requiredRange})
                {checkResult.installedVersion ? ` · installed v${checkResult.installedVersion}` : ''}
              </span>
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed">{checkResult.reason}</p>
          </div>
        ) : null}
      </div>

      {/* Host Registration Snippet + Security Blocklist */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
            <span className="font-semibold text-slate-900">
              Register Additional Local NPM Packages
            </span>
            <button
              type="button"
              onClick={() =>
                void copyText(
                  'host-register',
                  HOST_REGISTRATION_SNIPPET,
                  'host registration snippet'
                )
              }
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              {copiedKey === 'host-register' ? (
                <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              <span>Copy</span>
            </button>
          </div>
          <div className="p-3.5 space-y-2">
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Install any safe package locally in <code className="font-mono">package.json</code>{' '}
              and expose it via{' '}
              <code className="font-mono text-slate-900">kernel.registerNpmLibrary()</code> or{' '}
              <code className="font-mono text-slate-900">
                window.ValdevraCMS.registerNpmLibrary()
              </code>
              . Lazy async imports load on demand via{' '}
              <code className="font-mono text-slate-900">await api.libs.load(name)</code>.
            </p>
            <pre className="rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-800 overflow-x-auto leading-relaxed">
              {HOST_REGISTRATION_SNIPPET}
            </pre>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBlocklist((prev) => !prev)}
            aria-expanded={showBlocklist}
            className="w-full flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-left text-xs hover:bg-slate-100/70"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
              <span>Blocked Security Categories ({BLOCKED_NPM_PACKAGE_GROUPS.length} groups · {report.blockedRuleCount} specs)</span>
            </span>
            {showBlocklist ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            )}
          </button>
          <div className="p-3.5 space-y-2.5 text-[11px]">
            <p className="text-slate-600 leading-relaxed">
              To preserve the local-only sandbox, raw HTTP/WebSocket clients, Node runtime modules,
              and host/AI backend SDKs are blocked at registration, pre-install verification, source
              audit, and live activation (displaying a blocking notice modal).
            </p>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {BLOCKED_NPM_PACKAGE_GROUPS.map((group) => (
                <div key={group.id} className="px-3 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-slate-900">{group.id}</span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {group.packages.length} blocked
                    </span>
                  </div>
                  <p className="text-slate-600 leading-snug">{group.reason}</p>
                  {showBlocklist ? (
                    <p className="font-mono text-[10px] text-slate-500 break-words pt-0.5">
                      {group.packages.join(', ')}
                    </p>
                  ) : (
                    <p className="font-mono text-[10px] text-slate-400 truncate">
                      e.g. {group.packages.slice(0, 6).join(', ')}
                      {group.packages.length > 6 ? ` +${group.packages.length - 6} more` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* NPM Bridge Policy Settings */}
      <div className="border-t border-slate-200 pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-900">NPM Bridge Policy Settings</p>
          {canManage ? (
            <button
              type="button"
              onClick={() =>
                void onSavePartialSettings(CORE_NPM_PRO_DEFAULTS, 'NPM Library Bridge defaults')
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Section</span>
            </button>
          ) : null}
        </div>
        <SchemaForm
          key={`core-npm-${formEpoch}`}
          schema={coreNpmProSchema}
          values={npmValues}
          submitLabel="Save NPM Bridge Settings"
          disabled={!canManage}
          onSubmit={(next) => onSavePartialSettings(next, 'NPM Library Bridge settings')}
        />
      </div>
    </div>
  );
}
