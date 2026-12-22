import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Power,
  RefreshCw,
  Search,
  Settings,
  XCircle,
} from 'lucide-react';
import type { AiModuleCategory, AiPlatformState } from '../core/contracts';
import type { AiPlatformController } from '../core/platformController';
import { ModuleConfigPanel } from './PlatformSettingsView';

interface ModuleManagerViewProps {
  controller: AiPlatformController;
  state: AiPlatformState;
  canManage: boolean;
  onOpenModuleSettings?: (moduleId: string) => void;
}

export function ModuleManagerView({ controller, state, canManage, onOpenModuleSettings }: ModuleManagerViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'degraded'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'category' | 'status'>('category');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cascadePrompt, setCascadePrompt] = useState<{ moduleId: string; dependents: string[] } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const definitions = useMemo(() => controller.moduleRegistry.listDefinitions(), [controller]);
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(definitions.map((d) => d.manifest.category)))],
    [definitions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = definitions.filter((def) => {
      const m = def.manifest;
      const rec = state.moduleStates[m.id];
      if (category !== 'All' && m.category !== (category as AiModuleCategory)) return false;
      if (statusFilter === 'active' && rec?.state !== 'active') return false;
      if (statusFilter === 'inactive' && rec?.state === 'active') return false;
      if (statusFilter === 'degraded' && rec?.lastHealth?.status !== 'degraded' && rec?.lastHealth?.status !== 'unavailable') {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'name') return a.manifest.name.localeCompare(b.manifest.name);
      if (sortBy === 'status') {
        const sa = state.moduleStates[a.manifest.id]?.state === 'active' ? 0 : 1;
        const sb = state.moduleStates[b.manifest.id]?.state === 'active' ? 0 : 1;
        return sa - sb || a.manifest.name.localeCompare(b.manifest.name);
      }
      return a.manifest.category.localeCompare(b.manifest.category) || a.manifest.name.localeCompare(b.manifest.name);
    });
  }, [definitions, state.moduleStates, search, category, statusFilter, sortBy]);

  const activeCount = definitions.filter((d) => state.moduleStates[d.manifest.id]?.state === 'active').length;
  const mandatoryCount = definitions.filter((d) => d.manifest.mandatory).length;
  const degradedCount = definitions.filter(
    (d) => state.moduleStates[d.manifest.id]?.lastHealth?.status === 'degraded'
  ).length;

  const handleToggle = async (moduleId: string, currentlyActive: boolean) => {
    if (!canManage) return;
    setBusyId(moduleId);
    setFeedback(null);
    setCascadePrompt(null);
    try {
      if (currentlyActive) {
        const res = await controller.deactivateModule(moduleId, false);
        if (!res.ok && res.blockedByDependents && res.blockedByDependents.length > 0) {
          setCascadePrompt({ moduleId, dependents: res.blockedByDependents });
          setFeedback({ type: 'err', text: res.error ?? 'Module is required by active modules.' });
        } else if (!res.ok) {
          setFeedback({ type: 'err', text: res.error ?? 'Failed to deactivate module.' });
        } else {
          setFeedback({ type: 'ok', text: `Deactivated ${res.changedIds.join(', ')}. Data and configuration preserved.` });
        }
      } else {
        const res = await controller.activateModule(moduleId, true);
        if (!res.ok) {
          setFeedback({ type: 'err', text: res.error ?? 'Failed to activate module.' });
        } else {
          setFeedback({ type: 'ok', text: `Activated ${res.changedIds.join(', ') || moduleId}.` });
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCascade = async () => {
    if (!cascadePrompt || !canManage) return;
    setBusyId(cascadePrompt.moduleId);
    try {
      const res = await controller.deactivateModule(cascadePrompt.moduleId, true);
      setCascadePrompt(null);
      if (res.ok) {
        setFeedback({ type: 'ok', text: `Deactivated ${res.changedIds.join(', ')}. Data preserved.` });
      } else {
        setFeedback({ type: 'err', text: res.error ?? 'Cascade deactivation failed.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRunAllHealth = async () => {
    setBusyId('__health__');
    try {
      await controller.runAllHealthChecks();
      setFeedback({ type: 'ok', text: `Completed health checks across all ${definitions.length} internal modules.` });
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkOptional = async (enable: boolean) => {
    if (!canManage) return;
    setBusyId('__bulk__');
    try {
      let count = 0;
      for (const def of definitions) {
        if (def.manifest.mandatory) continue;
        if (enable) {
          const res = await controller.activateModule(def.manifest.id, true);
          if (res.ok && res.changedIds.length > 0) count += 1;
        } else {
          const res = await controller.deactivateModule(def.manifest.id, true);
          if (res.ok && res.changedIds.length > 0) count += 1;
        }
      }
      setFeedback({
        type: 'ok',
        text: enable
          ? `Bulk activation complete (${count} optional module(s) activated).`
          : `Bulk deactivation complete (${count} optional module(s) disabled). Mandatory core modules stayed active.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Internal Module Manager</h2>
          <p className="text-xs text-slate-600">
            Independently manage all {definitions.length} modules inside the single Valdevra AI Agent Development Platform master plugin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyId !== null}
            onClick={handleRunAllHealth}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyId === '__health__' ? 'animate-spin' : ''}`} />
            Run Health Checks
          </button>
          <button
            type="button"
            disabled={!canManage || busyId !== null}
            onClick={() => handleBulkOptional(true)}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            Enable All Optional
          </button>
          <button
            type="button"
            disabled={!canManage || busyId !== null}
            onClick={() => handleBulkOptional(false)}
            className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
          >
            Disable Optional
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Total Modules</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">{definitions.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Active</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Mandatory Core</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-sky-700">{mandatoryCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Env Limited</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-700">{degradedCount}</p>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`flex items-start justify-between gap-2 rounded-md border p-3 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss" className="cursor-pointer">
            <XCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {cascadePrompt ? (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Cascade deactivation required</p>
            <p>
              Disabling <code>{cascadePrompt.moduleId}</code> will also deactivate dependent active module(s):{' '}
              <span className="font-mono">{cascadePrompt.dependents.join(', ')}</span>. Data and settings will be preserved.
            </p>
          </div>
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
              Confirm Cascade Disable
            </button>
          </div>
        </div>
      ) : null}

      <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                category === cat ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by module status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="degraded">Degraded / Env Limited</option>
          </select>
          <select
            aria-label="Sort modules"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            <option value="category">Sort: Category</option>
            <option value="name">Sort: Name</option>
            <option value="status">Sort: Status</option>
          </select>
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search modules..."
              className="rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 w-44"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.map((def) => {
          const m = def.manifest;
          const rec = state.moduleStates[m.id];
          const isActive = rec?.state === 'active';
          const isExpanded = expandedId === m.id;
          const dependents = controller.moduleRegistry.getActiveDependents(m.id);
          const healthStatus = rec?.lastHealth?.status ?? (isActive ? 'healthy' : 'inactive');

          return (
            <div key={m.id} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{m.name}</h3>
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {m.category}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">v{m.version}</span>
                    {m.mandatory ? (
                      <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                        <Lock className="h-2.5 w-2.5" /> Core Mandatory
                      </span>
                    ) : null}
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        healthStatus === 'healthy'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : healthStatus === 'degraded'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : healthStatus === 'unavailable'
                              ? 'border-red-200 bg-red-50 text-red-800'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {healthStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{m.description}</p>
                  {rec?.lastError ? (
                    <p className="text-xs font-medium text-red-700">Error: {rec.lastError}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => controller.runModuleHealthCheck(m.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    Check
                  </button>
                  <button
                    type="button"
                    disabled={!canManage || Boolean(m.mandatory) || busyId === m.id}
                    onClick={() => handleToggle(m.id, isActive)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer ${
                      isActive
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {isActive ? (m.mandatory ? 'Locked On' : 'Deactivate') : 'Activate'}
                  </button>
                  {onOpenModuleSettings ? (
                    <button
                      type="button"
                      aria-label={`Settings for ${m.name}`}
                      title={`Open ${m.name} in Settings tab`}
                      onClick={() => onOpenModuleSettings(m.id)}
                      className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-900 hover:text-white cursor-pointer transition-colors"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedId(isExpanded ? null : m.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>Configure</span>
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {isExpanded ? (
                <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="font-semibold text-slate-700">Module Identity</p>
                      <p className="font-mono text-slate-600 mt-0.5">{m.id}</p>
                      <p className="text-slate-500 mt-1">
                        Compatible Platform: <span className="font-mono">{m.compatiblePlatformVersion}</span>
                      </p>
                      <p className="text-slate-500">
                        Health: {rec?.lastHealth?.summary ?? 'Not checked yet.'}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-700">Dependencies & Permissions</p>
                      <p className="text-slate-600 mt-0.5">
                        Requires:{' '}
                        <span className="font-mono">
                          {m.dependencies.length > 0 ? m.dependencies.join(', ') : 'none'}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Active dependents:{' '}
                        <span className="font-mono">
                          {dependents.length > 0 ? dependents.join(', ') : 'none'}
                        </span>
                      </p>
                      <p className="text-slate-600">
                        Permissions:{' '}
                        <span className="font-mono">
                          {m.permissions.length > 0 ? m.permissions.join(', ') : 'none'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {m.configSchema.length > 0 ? (
                    <div className="border-t border-slate-200 pt-3 space-y-2">
                      <p className="font-semibold text-slate-700">Module Settings</p>
                      <ModuleConfigPanel
                        key={`${m.id}-${rec?.lastUpdatedAt ?? 'init'}`}
                        def={def}
                        stateRec={rec}
                        controller={controller}
                        canManage={canManage}
                        onOpenFullSettings={onOpenModuleSettings}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
