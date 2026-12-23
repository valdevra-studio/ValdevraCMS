import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Info,
  Layers,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from '@/src/valdevra/iconsReact';
import { useValdevraStore } from '@/src/core/store';
import type {
  ActivationResolutionChoice,
  PluginActivationAnalysis,
  PluginActivationIssue,
  PluginActivationNotice,
} from '@/src/core/pluginGuard';

function issueTone(severity: PluginActivationIssue['severity']): {
  label: string;
  labelClass: string;
  rowClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (severity === 'block') {
    return {
      label: 'BLOCKED',
      labelClass: 'text-red-700',
      rowClass: 'bg-red-50/50',
      Icon: XCircle,
    };
  }
  if (severity === 'auto-managed') {
    return {
      label: 'AUTO-MANAGED',
      labelClass: 'text-emerald-700',
      rowClass: 'bg-emerald-50/40',
      Icon: CheckCircle2,
    };
  }
  return {
    label: 'NOTICE',
    labelClass: 'text-amber-700',
    rowClass: 'bg-amber-50/40',
    Icon: AlertTriangle,
  };
}

function kindLabel(kind: PluginActivationIssue['kind']): string {
  switch (kind) {
    case 'similar-functionality':
      return 'Similar functionality';
    case 'route-conflict':
      return 'Duplicate URL route';
    case 'core-route-protected':
      return 'Protected Core route';
    case 'registry-collision':
      return 'Registry key overlap';
    case 'shortcut-collision':
      return 'Keyboard shortcut overlap';
    case 'runtime-error':
      return 'Runtime error';
    case 'permission-error':
      return 'Permission denied';
    case 'timeout-error':
      return 'Activation timeout';
    case 'dependency-missing':
      return 'Missing dependency';
    case 'dependency-cycle':
      return 'Circular dependency';
    case 'dependency-quarantined':
      return 'Quarantined dependency';
    case 'version-mismatch':
      return 'Version mismatch';
    case 'quarantined':
      return 'Plugin quarantined';
    case 'capacity-limit':
      return 'Capacity limit';
    case 'theme-slot-missing':
      return 'Theme slot missing';
    case 'npm-library-blocked':
      return 'Blocked npm library';
    case 'npm-library-missing':
      return 'Missing/disabled npm library';
    case 'npm-library-version-mismatch':
      return 'NPM version mismatch';
    case 'core-sdk-conflict':
      return 'Core SDK Pro conflict';
    case 'core-module-conflict':
      return 'Core Module conflict';
    default:
      return kind;
  }
}

function modeLabel(mode: PluginActivationAnalysis['mode']): string {
  if (mode === 'strict-block') return 'Strict Block';
  if (mode === 'coexist-all') return 'Coexist All';
  return 'Smart Auto-Manage';
}

function IssueRow({ issue }: { issue: PluginActivationIssue }) {
  const { label, labelClass, rowClass, Icon } = issueTone(issue.severity);
  return (
    <div className={`px-4 py-3 text-xs space-y-1.5 ${rowClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`h-3.5 w-3.5 shrink-0 ${labelClass}`} aria-hidden="true" />
          <span className="font-semibold text-slate-900">{issue.title}</span>
        </div>
        <span className={`font-mono text-[10px] font-semibold tracking-wide shrink-0 ${labelClass}`}>
          {label} · {kindLabel(issue.kind)}
        </span>
      </div>
      <p className="text-slate-700 leading-relaxed pl-5">{issue.reason}</p>
      {issue.conflictingPluginId ? (
        <p className="font-mono text-[11px] text-slate-600 pl-5">
          Active conflict:{' '}
          <span className="font-semibold text-slate-900">
            {issue.conflictingPluginName ?? issue.conflictingPluginId}
          </span>{' '}
          <span className="text-slate-500">({issue.conflictingPluginId})</span>
          {issue.capabilityLabel ? ` · Domain: ${issue.capabilityLabel}` : ''}
        </p>
      ) : null}
      {issue.resolvedKey && issue.requestedKey && issue.resolvedKey !== issue.requestedKey ? (
        <p className="font-mono text-[11px] text-slate-600 pl-5">
          Key remap: <span className="text-slate-500">{issue.requestedKey}</span> →{' '}
          <span className="font-semibold text-slate-900">{issue.resolvedKey}</span>
        </p>
      ) : null}
      {issue.detail ? (
        <pre className="ml-5 mt-1 overflow-x-auto rounded border border-slate-200 bg-white px-2.5 py-2 font-mono text-[11px] text-slate-700 whitespace-pre-wrap break-words">
          {issue.detail}
        </pre>
      ) : null}
      <p className="text-[11px] text-slate-600 pl-5">
        <span className="font-semibold text-slate-800">Suggested action:</span>{' '}
        {issue.recommendation}
      </p>
    </div>
  );
}

export function PluginActivationNoticeModal() {
  const { kernel, snapshot } = useValdevraStore();
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);
  const notice: PluginActivationNotice | null = snapshot?.pendingActivationNotice ?? null;

  useEffect(() => {
    if (!notice || !kernel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyPluginId) {
        e.preventDefault();
        kernel.dismissActivationNotice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notice, kernel, busyPluginId]);

  if (!notice || !kernel) return null;

  const isBatch = notice.kind === 'batch';
  const isPreflight = notice.kind === 'preflight';
  const primary = notice.primary;
  const isReadyPreflight = isPreflight && Boolean(primary?.allowed);
  const batchActivated = notice.batchActivated ?? [];
  const batchAutoDeps = notice.batchAutoDeps ?? [];
  const batchBlocked = notice.batchBlocked ?? [];
  const isCoreScope = isBatch
    ? batchBlocked.some((b) => b.isCoreModuleTarget)
    : Boolean(primary?.isCoreModuleTarget);
  const canManage = isCoreScope
    ? kernel.can('settings:write')
    : kernel.can('plugins:manage');

  const handleResolveSingle = async (
    pluginId: string,
    resolution: ActivationResolutionChoice
  ) => {
    if (busyPluginId || !canManage) return;
    setBusyPluginId(pluginId);
    try {
      const ok = primary?.isCoreModuleTarget
        ? primary.linkToCoreProOnResolve
          ? await kernel.activateModuleFromCorePro(pluginId, { resolution })
          : await kernel.activateCorePlugin(pluginId, { resolution })
        : await kernel.activatePlugin(pluginId, { resolution });
      if (ok) {
        kernel.dismissActivationNotice();
      }
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleResolveBatchItem = async (
    analysis: PluginActivationAnalysis,
    resolution: ActivationResolutionChoice
  ) => {
    if (busyPluginId || !canManage) return;
    setBusyPluginId(analysis.pluginId);
    try {
      const ok = analysis.isCoreModuleTarget
        ? analysis.linkToCoreProOnResolve
          ? await kernel.activateModuleFromCorePro(analysis.pluginId, {
              resolution,
              suppressModal: true,
            })
          : await kernel.activateCorePlugin(analysis.pluginId, {
              resolution,
              suppressModal: true,
            })
        : await kernel.activatePlugin(analysis.pluginId, {
            resolution,
            suppressModal: true,
          });
      const current = kernel.getPendingActivationNotice();
      if (!current || current.kind !== 'batch') return;
      if (ok) {
        const remaining = (current.batchBlocked ?? []).filter(
          (item) => item.pluginId !== analysis.pluginId
        );
        const activated = Array.from(
          new Set([...(current.batchActivated ?? []), analysis.pluginId])
        );
        if (remaining.length === 0) {
          kernel.dismissActivationNotice();
        } else {
          kernel.setActivationNotice({
            ...current,
            batchActivated: activated,
            batchBlocked: remaining,
            subtitle: `${activated.length} active · ${remaining.length} still paused for review`,
          });
        }
      } else {
        const latest = kernel.getLastActivationAnalysis();
        if (latest && latest.pluginId === analysis.pluginId) {
          const updated = (current.batchBlocked ?? []).map((item) =>
            item.pluginId === analysis.pluginId ? latest : item
          );
          kernel.setActivationNotice({
            ...current,
            batchBlocked: updated,
          });
        }
      }
    } finally {
      setBusyPluginId(null);
    }
  };

  const HeaderIcon = isReadyPreflight
    ? ShieldCheck
    : isBatch
      ? Layers
      : ShieldAlert;

  const headerIconClass = isReadyPreflight
    ? 'text-emerald-700'
    : primary?.isQuarantinedOnly
      ? 'text-amber-700'
      : 'text-red-700';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyPluginId) {
          kernel.dismissActivationNotice();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="valdevra-activation-notice-title"
        aria-describedby="valdevra-activation-notice-subtitle"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 sm:gap-4 border-b border-slate-200 px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50">
              <HeaderIcon className={`h-4 w-4 ${headerIconClass}`} aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                Core Pro Smart Guard
                {primary ? ` · Policy: ${modeLabel(primary.mode)}` : ''}
                {isBatch ? ' · Batch Orchestrator' : ''}
              </p>
              <h2
                id="valdevra-activation-notice-title"
                className="text-base font-bold tracking-tight text-slate-900"
              >
                {notice.title}
              </h2>
              <p
                id="valdevra-activation-notice-subtitle"
                className="text-xs text-slate-600"
              >
                {notice.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(busyPluginId)}
            onClick={() => kernel.dismissActivationNotice()}
            aria-label="Close activation notice"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {/* Safety reassurance bar */}
          <div
            className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs ${
              isReadyPreflight
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            {isReadyPreflight ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
            )}
            <p className="leading-relaxed">
              {isReadyPreflight
                ? primary?.isCoreModuleTarget
                  ? 'Dry-run Core conflict verification completed with zero Core SDK Pro or Core Module conflicts. Your live CMS state was not touched.'
                  : 'Dry-run verification completed with zero blocking conflicts. Your live CMS state was not touched.'
                : isBatch
                  ? isCoreScope
                    ? 'Healthy compatible Core Modules were activated safely. Paused modules below were rolled back automatically so ValdevraCMS Core Pro and active modules stay unaffected.'
                    : 'Healthy compatible plugins were activated safely. Paused plugins below were rolled back automatically so your CMS, active plugins, and active theme stay unaffected.'
                  : primary?.isCoreModuleTarget
                    ? 'Core Module activation was halted and rolled back cleanly. ValdevraCMS Core Pro and active Core Modules were not modified.'
                    : 'Activation was halted and rolled back cleanly. Your CMS, currently active plugins, and active theme were not modified.'}
            </p>
          </div>

          {/* SINGLE / PREFLIGHT VIEW */}
          {!isBatch && primary ? (
            <>
              {/* Target plugin metadata strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-md border border-slate-200 text-xs">
                <div className="px-3.5 py-2.5 min-w-0">
                  <p className="font-mono text-[10px] text-slate-500 uppercase">
                    {primary.isCoreModuleTarget ? 'Core Module' : 'Plugin'}
                  </p>
                  <p className="font-semibold text-slate-900 truncate">{primary.pluginName}</p>
                  <p className="font-mono text-[11px] text-slate-500 truncate">
                    {primary.pluginId} · v{primary.pluginVersion}
                  </p>
                </div>
                <div className="px-3.5 py-2.5 min-w-0">
                  <p className="font-mono text-[10px] text-slate-500 uppercase">Detected Domain</p>
                  <p className="font-medium text-slate-900 truncate">
                    {primary.detectedCapabilities.length > 0
                      ? primary.detectedCapabilities.map((c) => c.label).join(', ')
                      : 'General / Custom'}
                  </p>
                  {primary.autoDependencies.length > 0 ? (
                    <p className="font-mono text-[10px] text-slate-500 truncate">
                      Auto-deps: {primary.autoDependencies.join(', ')}
                    </p>
                  ) : null}
                </div>
                <div className="px-3.5 py-2.5">
                  <p className="font-mono text-[10px] text-slate-500 uppercase">Findings</p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-900 whitespace-nowrap">
                    <span className={primary.blockingIssues.length > 0 ? 'font-bold text-red-700' : 'text-emerald-700 font-semibold'}>
                      {primary.blockingIssues.length} block
                    </span>{' '}
                    · {primary.autoManagedIssues.length} auto · {primary.warnings.length} info
                  </p>
                </div>
              </div>

              {/* Issues list */}
              {primary.issues.length > 0 ? (
                <div className="rounded-md border border-slate-200 overflow-hidden divide-y divide-slate-200">
                  {primary.blockingIssues.map((issue) => (
                    <IssueRow key={issue.id} issue={issue} />
                  ))}
                  {primary.autoManagedIssues.map((issue) => (
                    <IssueRow key={issue.id} issue={issue} />
                  ))}
                  {primary.warnings.map((issue) => (
                    <IssueRow key={issue.id} issue={issue} />
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-slate-200 px-4 py-3 text-xs text-slate-600">
                  {primary.isCoreModuleTarget
                    ? 'No Core SDK Pro policy clashes, exclusive domain overlaps, shared service conflicts, or protected Core route collisions were found for this Core Module.'
                    : 'No overlapping capabilities, route collisions, duplicate keys, shortcut conflicts, or missing theme slots were found for this plugin.'}
                </div>
              )}

              {/* Registered footprint preview (if probed) */}
              {primary.probed ? (
                <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums flex flex-wrap gap-x-4 gap-y-1">
                  <span>Slots: {primary.probed.slots.length}</span>
                  <span>Routes: {primary.probed.adminRoutes.length + primary.probed.publicRoutes.length}</span>
                  <span>Blocks: {primary.probed.blocks.length}</span>
                  <span>Hooks: {primary.probed.actionHooks.length + primary.probed.filterHooks.length}</span>
                  <span>Services: {primary.probed.services.length}</span>
                  <span>Commands: {primary.probed.commands.length}</span>
                </div>
              ) : null}
            </>
          ) : null}

          {/* BATCH VIEW */}
          {isBatch ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-md border border-slate-200 text-xs">
                <div className="px-3.5 py-2.5">
                  <p className="font-mono text-base font-bold tabular-nums text-emerald-700">
                    {batchActivated.length}
                  </p>
                  <p className="text-slate-600">Activated cleanly</p>
                </div>
                <div className="px-3.5 py-2.5">
                  <p className="font-mono text-base font-bold tabular-nums text-slate-900">
                    {batchAutoDeps.length}
                  </p>
                  <p className="text-slate-600">Auto-dependencies</p>
                </div>
                <div className="px-3.5 py-2.5">
                  <p className="font-mono text-base font-bold tabular-nums text-red-700">
                    {batchBlocked.length}
                  </p>
                  <p className="text-slate-600">
                    Paused
                    {typeof notice.batchDurationMs === 'number'
                      ? ` · ${notice.batchDurationMs}ms`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {batchBlocked.map((item) => {
                  const isItemBusy = busyPluginId === item.pluginId;
                  return (
                    <div
                      key={item.pluginId}
                      className="rounded-md border border-slate-200 overflow-hidden"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {item.pluginName}{' '}
                            <span className="font-mono font-normal text-[11px] text-slate-500">
                              ({item.pluginId} · v{item.pluginVersion})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">{item.summary}</p>
                        </div>
                        {canManage ? (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {item.isQuarantinedOnly ? (
                              <button
                                type="button"
                                disabled={Boolean(busyPluginId)}
                                onClick={() =>
                                  void handleResolveBatchItem(item, 'restore-quarantine')
                                }
                                className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>{isItemBusy ? 'Restoring...' : 'Restore'}</span>
                              </button>
                            ) : null}
                            {item.canReplaceConflicts ? (
                              <button
                                type="button"
                                disabled={Boolean(busyPluginId)}
                                onClick={() =>
                                  void handleResolveBatchItem(item, 'replace-conflicts')
                                }
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
                              >
                                <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                                <span>Replace</span>
                              </button>
                            ) : null}
                            {item.canSmartCoexist ? (
                              <button
                                type="button"
                                disabled={Boolean(busyPluginId)}
                                onClick={() =>
                                  void handleResolveBatchItem(item, 'smart-coexist')
                                }
                                className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                              >
                                <Layers className="h-3 w-3" aria-hidden="true" />
                                <span>{isItemBusy ? 'Working...' : 'Smart Coexist'}</span>
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                      <div className="divide-y divide-slate-200">
                        {item.blockingIssues.map((issue) => (
                          <IssueRow key={issue.id} issue={issue} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>

        {/* Footer actions */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <p className="font-mono text-[10px] text-slate-500 whitespace-nowrap">
            {isCoreScope ? 'Core Pro → Core Conflict Guard' : 'Core Pro → Plugin Mesh'}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={Boolean(busyPluginId)}
              onClick={() => kernel.dismissActivationNotice()}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {isBatch || isReadyPreflight ? 'Close' : 'Keep Inactive'}
            </button>

            {!isBatch && primary && canManage ? (
              <>
                {isReadyPreflight ? (
                  <button
                    type="button"
                    disabled={Boolean(busyPluginId)}
                    onClick={() => void handleResolveSingle(primary.pluginId, 'default')}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>{busyPluginId ? 'Activating...' : 'Activate Now'}</span>
                  </button>
                ) : null}

                {primary.isQuarantinedOnly ? (
                  <button
                    type="button"
                    disabled={Boolean(busyPluginId)}
                    onClick={() =>
                      void handleResolveSingle(primary.pluginId, 'restore-quarantine')
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{busyPluginId ? 'Restoring...' : 'Restore & Activate'}</span>
                  </button>
                ) : null}

                {primary.canReplaceConflicts ? (
                  <button
                    type="button"
                    disabled={Boolean(busyPluginId)}
                    onClick={() =>
                      void handleResolveSingle(primary.pluginId, 'replace-conflicts')
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {primary.conflictingPluginIds.length > 1
                        ? `Replace Conflicting (${primary.conflictingPluginIds.length})`
                        : primary.isCoreModuleTarget
                          ? 'Replace Conflicting Core Module'
                          : 'Replace Conflicting Plugin'}
                    </span>
                  </button>
                ) : null}

                {primary.canSmartCoexist ? (
                  <button
                    type="button"
                    disabled={Boolean(busyPluginId)}
                    onClick={() =>
                      void handleResolveSingle(primary.pluginId, 'smart-coexist')
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Layers className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {busyPluginId ? 'Applying...' : 'Smart Coexist (Auto-Manage)'}
                    </span>
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
