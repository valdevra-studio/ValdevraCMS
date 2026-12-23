import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Power,
  Search,
  Settings,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type { ValdevraCatalogPluginEntry } from '@cmsvaldevra/sdk';
import type { ValdevraKernel } from '@/src/core/kernel';
import { navigateWithValdevra } from '@/src/core/navigation';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { AI_PLATFORM_MODULES } from '@/src/plugins/valdevra-ai-agent-development-platform/modules/catalog';
import { ModuleConfigPanel } from '@/src/plugins/valdevra-ai-agent-development-platform/components/PlatformSettingsView';
import type { AiPlatformController } from '@/src/plugins/valdevra-ai-agent-development-platform/core/platformController';
import type { AiModuleStateRecord } from '@/src/plugins/valdevra-ai-agent-development-platform/core/contracts';

interface AiPlatformMasterCardProps {
  entry: ValdevraCatalogPluginEntry;
  kernel: ValdevraKernel;
  isActive: boolean;
  canManage: boolean;
  defaultExpanded: boolean;
}

const EMPTY_STATES: Record<string, AiModuleStateRecord> = {};

function useAiControllerStates(controller: AiPlatformController | undefined): Record<string, AiModuleStateRecord> {
  return useSyncExternalStore(
    (onStoreChange) => (controller ? controller.subscribe(onStoreChange) : () => {}),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_STATES),
    () => (controller ? controller.getSnapshot().moduleStates : EMPTY_STATES)
  );
}

export function AiPlatformMasterCard({
  entry,
  kernel,
  isActive,
  canManage,
  defaultExpanded,
}: AiPlatformMasterCardProps) {
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleCategory, setModuleCategory] = useState('All');
  const [moduleStatus, setModuleStatus] = useState<'all' | 'active' | 'inactive' | 'core'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [settingsOpenId, setSettingsOpenId] = useState<string | null>(null);
  const [cascadePrompt, setCascadePrompt] = useState<{ moduleId: string; dependents: string[] } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const controller = isActive
    ? kernel.getRegisteredService<AiPlatformController>('ai-platform:core')
    : undefined;
  const moduleStates = useAiControllerStates(controller);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(AI_PLATFORM_MODULES.map((m) => m.manifest.category)))],
    []
  );

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return AI_PLATFORM_MODULES.filter((def) => {
      const m = def.manifest;
      const modActive = isActive && moduleStates[m.id]?.state === 'active';
      if (moduleCategory !== 'All' && m.category !== moduleCategory) return false;
      if (moduleStatus === 'active' && !modActive) return false;
      if (moduleStatus === 'inactive' && modActive) return false;
      if (moduleStatus === 'core' && !m.mandatory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [moduleSearch, moduleCategory, moduleStatus, isActive, moduleStates]);

  const activeCount = useMemo(() => {
    if (!isActive) return 0;
    return AI_PLATFORM_MODULES.filter((m) => moduleStates[m.manifest.id]?.state === 'active').length;
  }, [isActive, moduleStates]);

  const totalCount = AI_PLATFORM_MODULES.length;
  const progressPercent = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 0;

  const handleToggleMaster = async () => {
    if (!canManage) return;
    setBusyId(AI_PLATFORM_PLUGIN_ID);
    setFeedback(null);
    setCascadePrompt(null);
    try {
      if (isActive) {
        await kernel.deactivatePlugin(AI_PLATFORM_PLUGIN_ID);
        setFeedback({
          type: 'success',
          message: 'Deactivated Valdevra AI Agent Development Platform. All internal module configs and data are preserved.',
        });
      } else {
        const ok = await kernel.activatePlugin(AI_PLATFORM_PLUGIN_ID);
        if (ok) {
          setExpanded(true);
          setFeedback({
            type: 'success',
            message: `Activated Master Plugin with ${totalCount} exclusive internal modules available below.`,
          });
        } else {
          setFeedback({
            type: 'error',
            message: 'Could not activate Valdevra AI Agent Development Platform.',
          });
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to toggle master plugin.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleModule = async (moduleId: string, currentlyActive: boolean) => {
    if (!canManage || !controller) return;
    setBusyId(moduleId);
    setFeedback(null);
    setCascadePrompt(null);
    try {
      if (currentlyActive) {
        const res = await controller.deactivateModule(moduleId, false);
        if (!res.ok && res.blockedByDependents && res.blockedByDependents.length > 0) {
          setCascadePrompt({ moduleId, dependents: res.blockedByDependents });
          setFeedback({ type: 'error', message: res.error ?? 'Module is required by active modules.' });
        } else if (!res.ok) {
          setFeedback({ type: 'error', message: res.error ?? 'Could not deactivate internal plugin.' });
        } else {
          setFeedback({
            type: 'success',
            message: `Deactivated ${res.changedIds.join(', ')}. Configuration and data preserved.`,
          });
        }
      } else {
        const res = await controller.activateModule(moduleId, true);
        if (!res.ok) {
          setFeedback({ type: 'error', message: res.error ?? 'Could not activate internal plugin.' });
        } else {
          setFeedback({
            type: 'success',
            message: `Activated ${res.changedIds.join(', ') || moduleId}.`,
          });
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCascade = async () => {
    if (!cascadePrompt || !controller || !canManage) return;
    setBusyId(cascadePrompt.moduleId);
    try {
      const res = await controller.deactivateModule(cascadePrompt.moduleId, true);
      setCascadePrompt(null);
      if (res.ok) {
        setFeedback({
          type: 'success',
          message: `Deactivated ${res.changedIds.join(', ')}. Data preserved.`,
        });
      } else {
        setFeedback({ type: 'error', message: res.error ?? 'Cascade deactivation failed.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkOptional = async (enable: boolean) => {
    if (!controller || !canManage) return;
    setBusyId('__bulk__');
    setFeedback(null);
    try {
      let count = 0;
      for (const def of AI_PLATFORM_MODULES) {
        if (def.manifest.mandatory) continue;
        const res = enable
          ? await controller.activateModule(def.manifest.id, true)
          : await controller.deactivateModule(def.manifest.id, true);
        if (res.ok && res.changedIds.length > 0) count += 1;
      }
      setFeedback({
        type: 'success',
        message: enable
          ? `Enabled ${count} optional internal plugin(s).`
          : `Disabled ${count} optional internal plugin(s). Core mandatory modules remain active.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      data-catalog-item="master-platform-plugin"
      data-plugin-id={AI_PLATFORM_PLUGIN_ID}
      className="rounded-lg border border-slate-900/20 bg-white overflow-hidden"
    >
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Boxes className="h-4 w-4 text-slate-800 shrink-0" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">
                {entry.plugin.manifest.name}
              </h3>
              <span className="rounded border border-slate-900/20 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-800">
                Exclusive Master Plugin
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                {isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              <span className="font-mono">{AI_PLATFORM_PLUGIN_ID}</span> · {entry.category} ·{' '}
              <span className="font-mono">v{entry.plugin.manifest.version}</span> ·{' '}
              <strong className="text-slate-700">{totalCount} exclusive internal plugins</strong> (hidden from regular Catalog — used only inside this Master Plugin)
            </p>
            <p className="text-sm text-slate-600">{entry.plugin.manifest.description}</p>
          </div>

          <div className="w-full sm:w-48 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Internal Plugins</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {activeCount}/{totalCount} ({progressPercent}%)
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Active internal AI platform plugins"
            >
              <div
                className={`h-full transition-all duration-200 ${
                  isActive && activeCount === totalCount
                    ? 'bg-emerald-600'
                    : activeCount > 0
                      ? 'bg-amber-500'
                      : 'bg-slate-300'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canManage || busyId === AI_PLATFORM_PLUGIN_ID}
              onClick={handleToggleMaster}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                isActive
                  ? 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {busyId === AI_PLATFORM_PLUGIN_ID ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isActive ? 'Deactivate Master Plugin' : 'Activate Master Plugin'}</span>
            </button>

            {isActive ? (
              <button
                type="button"
                onClick={() => navigateWithValdevra('/admin/ai-platform')}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
              >
                <span>Open AI Platform</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                if (isActive) {
                  navigateWithValdevra('/admin/ai-platform?view=settings');
                } else {
                  setExpanded(true);
                  setFeedback({
                    type: 'error',
                    message: 'Activate the Master Plugin above to open and edit all platform & internal plugin settings.',
                  });
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
          >
            <span>
              {expanded ? `Hide All Plugins (${totalCount})` : `View All Plugins (${activeCount}/${totalCount})`}
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {feedback ? (
          <div
            role="status"
            className={`rounded-md border p-3 text-xs flex items-start justify-between gap-2 ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {cascadePrompt ? (
          <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
            <p>
              Disabling <code>{cascadePrompt.moduleId}</code> will also deactivate dependent internal plugin(s):{' '}
              <span className="font-mono">{cascadePrompt.dependents.join(', ')}</span>.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCascadePrompt(null)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCascade}
                className="rounded bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800 cursor-pointer"
              >
                Confirm Disable
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {expanded ? (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                All Contained Internal Plugins ({filteredModules.length} of {totalCount})
              </p>
              <p className="text-xs text-slate-500">
                {isActive
                  ? 'These plugins exist exclusively inside this Master Plugin and are hidden from the standard CMS catalog.'
                  : 'Activate the Master Plugin above to toggle these exclusive internal plugins on or off.'}
              </p>
            </div>
            {isActive && controller ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canManage || busyId !== null}
                  onClick={() => handleBulkOptional(true)}
                  className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Enable All Optional
                </button>
                <button
                  type="button"
                  disabled={!canManage || busyId !== null}
                  onClick={() => handleBulkOptional(false)}
                  className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  Disable Optional
                </button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setModuleCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    moduleCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Filter internal AI plugins by status"
                value={moduleStatus}
                onChange={(e) => setModuleStatus(e.target.value as typeof moduleStatus)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800"
              >
                <option value="all">All ({totalCount})</option>
                <option value="active">Active ({activeCount})</option>
                <option value="inactive">Inactive ({totalCount - activeCount})</option>
                <option value="core">Core Only</option>
              </select>
              <div className="relative w-full sm:w-52 shrink-0">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Filter internal AI plugins"
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Search 25 internal plugins..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {filteredModules.map((def) => {
              const m = def.manifest;
              const stateRec = moduleStates[m.id];
              const modActive = isActive && stateRec?.state === 'active';
              const healthStatus = isActive
                ? (stateRec?.lastHealth?.status ?? (modActive ? 'healthy' : 'inactive'))
                : 'inactive';
              const isBusy = busyId === m.id;

              return (
                <div
                  key={m.id}
                  data-master-internal-plugin={m.id}
                  className={`rounded-md border p-3.5 flex flex-col justify-between gap-2.5 ${
                    modActive ? 'border-emerald-200 bg-white' : 'border-slate-200 bg-white/85'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            modActive ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                          aria-hidden="true"
                        />
                        <h4 className="text-sm font-semibold text-slate-900 truncate">{m.name}</h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {m.mandatory ? (
                          <span className="inline-flex items-center gap-0.5 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" /> Core
                          </span>
                        ) : null}
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Master-Only
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] font-mono text-slate-400">
                      {m.id} · {m.category} · v{m.version}
                    </p>
                    <p className="text-xs text-slate-600">{m.description}</p>
                    {m.dependencies.length > 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Requires: <span className="font-mono">{m.dependencies.join(', ')}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        healthStatus === 'healthy'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : healthStatus === 'degraded'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {isActive ? healthStatus : 'Master inactive'}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!isActive || !controller}
                        aria-expanded={settingsOpenId === m.id}
                        aria-label={`Settings for ${m.name}`}
                        title={isActive ? `Configure ${m.name} independently` : 'Activate Master Plugin to configure'}
                        onClick={() => setSettingsOpenId((prev) => (prev === m.id ? null : m.id))}
                        className={`inline-flex items-center justify-center rounded-md border p-1.5 cursor-pointer disabled:opacity-40 transition-colors ${
                          settingsOpenId === m.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {modActive && m.navSection?.viewId ? (
                        <button
                          type="button"
                          onClick={() => navigateWithValdevra(`/admin/ai-platform?view=${m.navSection!.viewId}`)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          <span>Open</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={!canManage || !isActive || !controller || Boolean(m.mandatory) || isBusy}
                        aria-pressed={modActive}
                        onClick={() => handleToggleModule(m.id, modActive)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                          modActive
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Power className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {m.mandatory
                            ? 'Locked Core'
                            : modActive
                              ? 'Active · Deactivate'
                              : 'Activate'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {settingsOpenId === m.id && isActive && controller ? (
                    <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        {m.name} Settings ({m.configSchema.length})
                      </p>
                      <ModuleConfigPanel
                        key={`${m.id}-${stateRec?.lastUpdatedAt ?? 'init'}`}
                        def={def}
                        stateRec={stateRec}
                        controller={controller}
                        canManage={canManage}
                        compact
                        onOpenFullSettings={(modId) =>
                          navigateWithValdevra(`/admin/ai-platform?view=settings&module=${modId}`)
                        }
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
