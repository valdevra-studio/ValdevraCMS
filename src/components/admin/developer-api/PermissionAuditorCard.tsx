import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  ShieldCheck,
  Sparkles,
  XCircle,
} from '@/src/valdevra/iconsReact';
import {
  ValdevraPermissionEnum,
  auditPluginSourceCode,
  type ValdevraPermission,
} from '@cmsvaldevra/sdk';

interface PermissionAuditorCardProps {
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}

interface AuditorPreset {
  id: string;
  label: string;
  declared: ValdevraPermission[];
  source: string;
}

const AUDITOR_PRESETS: readonly AuditorPreset[] = [
  {
    id: 'clean',
    label: 'Clean Least-Privilege Plugin',
    declared: ['content:read', 'hooks:read', 'settings:read', 'settings:write'],
    source: `import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { z } from '@/src/valdevra/zodCompat';

export default defineValdevraPlugin({
  manifest: {
    id: 'acme-digest',
    name: 'Acme Digest',
    version: '1.0.0',
    author: 'Acme Studio',
    description: 'Clean least-privilege content digest.',
    permissions: ['content:read', 'hooks:read', 'settings:read', 'settings:write'],
  },
  settings: {
    title: 'Digest Settings',
    schema: z.object({ pageSize: z.number().min(1).max(50) }),
    defaults: { pageSize: 10 },
  },
  onActivate: async (api) => {
    const page = await api.content.queryPaginated('post', {
      status: 'published',
      page: 1,
      pageSize: 10,
    });
    api.settings.watch((next) => {
      api.logger.info('Settings updated', JSON.stringify(next));
    });
    api.scheduler.setInterval(() => {
      api.logger.info(\`Digest tracks \${page.total} posts\`);
    }, 60_000, 'digest-refresh');
  },
});`,
  },
  {
    id: 'missing-perms',
    label: 'Missing Permission Bug',
    declared: ['content:read', 'media:write', 'menus:write'],
    source: `import { defineTypedService } from '@cmsvaldevra/sdk';

const IndexToken = defineTypedService<{ rebuild: () => Promise<number> }>('acme:search');

export async function onActivate(api: any) {
  const page = await api.content.queryPaginated('post', { status: 'published' });
  await api.content.duplicate(page.items[0].id);
  await api.storage.set('indexedCount', page.total, 1);
  api.services.registerToken(IndexToken, {
    rebuild: async () => page.total,
  });
  await api.events.emit('acme:indexed', { total: page.total });
}`,
  },
  {
    id: 'unsafe-patterns',
    label: 'Unsafe Raw Timer & DOM Access',
    declared: ['content:read'],
    source: `import { kernel } from '@/src/core/kernel';

export function onActivate(api: any) {
  const cached = window.localStorage.getItem('token');
  const cookie = document.cookie;
  setInterval(() => {
    eval('console.log("unsafe tick")');
  }, 5000);
  const el = document.getElementById('banner');
  if (el) el.innerHTML = cached || cookie;
  return { kernel };
}`,
  },
];

const ALL_PERMISSIONS = Object.values(ValdevraPermissionEnum) as ValdevraPermission[];

export function PermissionAuditorCard({ copiedKey, onCopy }: PermissionAuditorCardProps) {
  const [sourceCode, setSourceCode] = useState<string>(AUDITOR_PRESETS[0]!.source);
  const [declaredPermissions, setDeclaredPermissions] = useState<ValdevraPermission[]>([
    ...AUDITOR_PRESETS[0]!.declared,
  ]);
  const [activePresetId, setActivePresetId] = useState<string>(AUDITOR_PRESETS[0]!.id);

  const report = useMemo(
    () => auditPluginSourceCode([{ relativePath: 'index.tsx', content: sourceCode }], declaredPermissions),
    [sourceCode, declaredPermissions]
  );

  const applyPreset = (preset: AuditorPreset) => {
    setActivePresetId(preset.id);
    setSourceCode(preset.source);
    setDeclaredPermissions([...preset.declared]);
  };

  const togglePerm = (perm: ValdevraPermission) => {
    setActivePresetId('custom');
    setDeclaredPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleAutoFix = () => {
    setActivePresetId('custom');
    setDeclaredPermissions([...report.recommendedPermissions]);
  };

  const recommendedSnippet = `permissions: ${JSON.stringify(report.recommendedPermissions)},`;

  const riskTone =
    report.riskLevel === 'low'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : report.riskLevel === 'medium'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-red-200 bg-red-50 text-red-900';

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            Static Permission &amp; Security Auditor
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Scan external plugin source code with{' '}
            <code className="font-mono">auditPluginSourceCode()</code> to catch missing permissions,
            over-privileged manifests, core imports, and unsafe browser calls before release.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCopy('auditor-perms-snippet', recommendedSnippet)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedKey === 'auditor-perms-snippet' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Copied Permissions
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Least-Privilege Array
              </>
            )}
          </button>
          <button
            type="button"
            disabled={report.missingPermissions.length === 0 && report.unusedPermissions.length === 0}
            onClick={handleAutoFix}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Fix Manifest Permissions
          </button>
        </div>
      </div>

      <div className="grid gap-6 p-5 lg:grid-cols-12">
        {/* Left: Source Input + Declared Permissions */}
        <div className="min-w-0 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
              Presets:
            </span>
            {AUDITOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={activePresetId === preset.id}
                onClick={() => applyPreset(preset)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  activePresetId === preset.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">
              Plugin Source (<code className="font-mono">index.tsx</code>)
            </span>
            <textarea
              aria-label="Plugin source code to audit"
              value={sourceCode}
              onChange={(e) => {
                setActivePresetId('custom');
                setSourceCode(e.target.value);
              }}
              rows={11}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-300 bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100 focus:border-slate-500 focus:outline-none"
            />
          </label>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                Declared manifest.permissions ({declaredPermissions.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setDeclaredPermissions([]);
                }}
                className="text-slate-500 hover:text-slate-900 font-medium"
              >
                Clear all
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PERMISSIONS.map((perm) => {
                const isDeclared = declaredPermissions.includes(perm);
                const isMissing = report.missingPermissions.includes(perm);
                const isUnused = report.unusedPermissions.includes(perm);
                const style = isMissing
                  ? 'border-red-300 bg-red-50 text-red-800'
                  : isUnused
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : isDeclared
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100';
                return (
                  <button
                    key={perm}
                    type="button"
                    aria-pressed={isDeclared}
                    onClick={() => togglePerm(perm)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] transition-colors ${style}`}
                    title={
                      isMissing
                        ? 'Missing: used in source code'
                        : isUnused
                          ? 'Unused: declared but not detected in source'
                          : isDeclared
                            ? 'Declared & used'
                            : 'Click to declare'
                    }
                  >
                    {isMissing ? `+ ${perm}` : perm}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Audit Score & Findings */}
        <div className="min-w-0 lg:col-span-5 space-y-4">
          <div className={`rounded-lg border p-4 ${riskTone}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider opacity-80">
                  Security Score · {report.riskLevel.toUpperCase()} RISK
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">
                  {report.score}
                  <span className="text-sm font-medium opacity-75"> / 100</span>
                </p>
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-current/20 bg-white/70 font-mono text-lg font-bold">
                {report.grade}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-current/15 pt-3 text-center text-[11px]">
              <div>
                <p className="font-mono text-sm font-bold tabular-nums">
                  {report.detectedPermissions.length}
                </p>
                <p className="opacity-80">Detected</p>
              </div>
              <div>
                <p className="font-mono text-sm font-bold tabular-nums">
                  {report.missingPermissions.length}
                </p>
                <p className="opacity-80">Missing</p>
              </div>
              <div>
                <p className="font-mono text-sm font-bold tabular-nums">
                  {report.unusedPermissions.length}
                </p>
                <p className="opacity-80">Unused</p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Audit Findings ({report.findings.length})
            </p>
            {report.findings.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">All least-privilege &amp; isolation checks passed.</p>
                  <p className="mt-0.5 text-emerald-800/80">
                    Declared manifest capabilities match detected SDK usage with zero unsafe patterns.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
                {report.findings.map((finding, idx) => (
                  <li
                    key={`${finding.id}-${idx}`}
                    className={`rounded-md border p-3 space-y-1 ${
                      finding.severity === 'error'
                        ? 'border-red-200 bg-red-50/80 text-red-950'
                        : finding.severity === 'warning'
                          ? 'border-amber-200 bg-amber-50/80 text-amber-950'
                          : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {finding.severity === 'error' ? (
                        <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : finding.severity === 'warning' ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <Info className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug break-words">{finding.message}</p>
                        <p className="mt-0.5 text-[11px] opacity-80 break-words">
                          {finding.recommendation}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 break-words">
            Runs 100% locally via <code className="font-mono text-slate-900">auditPluginSourceCode()</code>{' '}
            and automatically inside <code className="font-mono text-slate-900">verifyExtensionBeforeInstall()</code>{' '}
            before any plugin folder or archive is installed. Direct external network calls (
            <code className="font-mono text-slate-900">fetch</code>,{' '}
            <code className="font-mono text-slate-900">XMLHttpRequest</code>,{' '}
            <code className="font-mono text-slate-900">WebSocket</code>) are blocked by default.
          </p>
        </div>
      </div>
    </section>
  );
}
