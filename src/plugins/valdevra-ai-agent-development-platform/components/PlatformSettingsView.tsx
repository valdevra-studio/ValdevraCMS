import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Power,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from '@/src/valdevra/iconsReact';
import type {
  AiModuleCategory,
  AiModuleConfigField,
  AiModuleDefinition,
  AiModuleStateRecord,
  AiPlatformState,
  AiPlatformViewId,
} from '../core/contracts';
import type { AiPlatformController } from '../core/platformController';

export interface ModuleConfigPanelProps {
  def: AiModuleDefinition;
  stateRec: AiModuleStateRecord | undefined;
  controller: AiPlatformController;
  canManage: boolean;
  compact?: boolean;
  onOpenFullSettings?: (moduleId: string) => void;
}

function buildConfigDraft(
  fields: readonly AiModuleConfigField[],
  rec: AiModuleStateRecord | undefined
): Record<string, boolean | number | string> {
  const draft: Record<string, boolean | number | string> = {};
  for (const field of fields) {
    draft[field.key] = rec?.config[field.key] ?? field.defaultValue;
  }
  return draft;
}

export function ModuleConfigPanel({
  def,
  stateRec,
  controller,
  canManage,
  compact = false,
  onOpenFullSettings,
}: ModuleConfigPanelProps) {
  const m = def.manifest;
  const [draft, setDraft] = useState<Record<string, boolean | number | string>>(() =>
    buildConfigDraft(m.configSchema, stateRec)
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isDirty = useMemo(() => {
    return m.configSchema.some((field) => {
      const saved = stateRec?.config[field.key] ?? field.defaultValue;
      return draft[field.key] !== saved;
    });
  }, [m.configSchema, stateRec, draft]);

  const handleFieldChange = (field: AiModuleConfigField, value: boolean | number | string) => {
    setFeedback(null);
    setDraft((prev) => ({ ...prev, [field.key]: value }));
  };

  const handleSave = () => {
    if (!canManage) return;
    for (const field of m.configSchema) {
      const val = draft[field.key];
      if (field.type === 'number' && !Number.isFinite(Number(val))) {
        setFeedback({ ok: false, text: `"${field.label}" must be a valid finite number.` });
        return;
      }
      if (field.type === 'select' && field.options && !field.options.includes(String(val))) {
        setFeedback({ ok: false, text: `"${field.label}" must be one of: ${field.options.join(', ')}.` });
        return;
      }
    }
    const updated = controller.updateModuleConfig(m.id, draft);
    if (!updated) {
      setFeedback({ ok: false, text: 'Could not save settings for this internal plugin.' });
      return;
    }
    setDraft(buildConfigDraft(m.configSchema, updated));
    setFeedback({ ok: true, text: `Saved ${m.name} settings.` });
  };

  const handleReset = () => {
    if (!canManage) return;
    const defaults: Record<string, boolean | number | string> = {};
    for (const field of m.configSchema) {
      defaults[field.key] = field.defaultValue;
    }
    const updated = controller.updateModuleConfig(m.id, defaults);
    setDraft(buildConfigDraft(m.configSchema, updated ?? stateRec));
    setFeedback({ ok: true, text: `Reset ${m.name} settings to defaults.` });
  };

  if (m.configSchema.length === 0) {
    return (
      <p className="text-xs text-slate-500">
        No configurable settings declared for this internal plugin.
      </p>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
        {m.configSchema.map((field) => {
          const val = draft[field.key] ?? field.defaultValue;
          return (
            <label
              key={field.key}
              className="block rounded-md border border-slate-200 bg-white p-2.5 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800 block">{field.label}</span>
                  <span className="block text-[11px] text-slate-500">{field.description}</span>
                </div>
                {field.type === 'boolean' ? (
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={Boolean(val)}
                    onChange={(e) => handleFieldChange(field, e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 cursor-pointer"
                  />
                ) : null}
              </div>

              {field.type === 'number' ? (
                <input
                  type="number"
                  disabled={!canManage}
                  value={Number.isFinite(Number(val)) ? Number(val) : 0}
                  onChange={(e) => handleFieldChange(field, Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              ) : field.type === 'select' ? (
                <select
                  disabled={!canManage}
                  value={String(val)}
                  onChange={(e) => handleFieldChange(field, e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : field.type === 'string' ? (
                <input
                  type="text"
                  disabled={!canManage}
                  value={String(val)}
                  onChange={(e) => handleFieldChange(field, e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              ) : null}
            </label>
          );
        })}
      </div>

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {feedback.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> : null}
            {feedback.text}
          </span>
          <button
            type="button"
            aria-label="Dismiss feedback"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canManage || !isDirty}
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={!canManage}
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Defaults
          </button>
          {isDirty ? (
            <span className="text-[11px] font-medium text-amber-700">Unsaved changes</span>
          ) : null}
        </div>
        {onOpenFullSettings ? (
          <button
            type="button"
            onClick={() => onOpenFullSettings(m.id)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <span>Open in Settings Tab</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

const CATEGORY_ORDER: AiModuleCategory[] = [
  'Core',
  'Governance',
  'Development',
  'Orchestration',
  'Resources',
  'Automation',
  'Operations',
  'Ecosystem',
];

type SettingsTabId = 'general' | AiModuleCategory;

interface PlatformSettingsViewProps {
  controller: AiPlatformController;
  state: AiPlatformState;
  canManage: boolean;
  initialModuleId?: string;
  onNavigateView?: (view: AiPlatformViewId) => void;
}

export function PlatformSettingsView({
  controller,
  state,
  canManage,
  initialModuleId,
  onNavigateView,
}: PlatformSettingsViewProps) {
  const definitions = useMemo(() => controller.moduleRegistry.listDefinitions(), [controller]);
  const initialDef = useMemo(
    () => (initialModuleId ? definitions.find((d) => d.manifest.id === initialModuleId) : undefined),
    [definitions, initialModuleId]
  );

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => initialDef?.manifest.category ?? 'general');
  const [focusedModuleId, setFocusedModuleId] = useState<string | null>(() => initialDef?.manifest.id ?? null);
  const [search, setSearch] = useState('');
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);
  const [moduleOpMsg, setModuleOpMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Global platform settings buffered draft
  const settings = controller.getPlatformSettings();
  const [draftWorkspaceName, setDraftWorkspaceName] = useState(settings.workspaceName);
  const [draftTimeoutMs, setDraftTimeoutMs] = useState(settings.defaultExecutionTimeoutMs);
  const [draftConcurrency, setDraftConcurrency] = useState(settings.maxConcurrentExecutions);
  const [draftDepth, setDraftDepth] = useState(settings.maxDelegationDepth);
  const [draftRetention, setDraftRetention] = useState(settings.auditRetentionLimit);
  const [draftRequireApproval, setDraftRequireApproval] = useState(settings.requireApprovalForExternalTools);
  const [draftTelemetry, setDraftTelemetry] = useState(settings.telemetryEnabled);
  const [settingsMsg, setSettingsMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isGlobalDirty =
    draftWorkspaceName !== settings.workspaceName ||
    draftTimeoutMs !== settings.defaultExecutionTimeoutMs ||
    draftConcurrency !== settings.maxConcurrentExecutions ||
    draftDepth !== settings.maxDelegationDepth ||
    draftRetention !== settings.auditRetentionLimit ||
    draftRequireApproval !== settings.requireApprovalForExternalTools ||
    draftTelemetry !== settings.telemetryEnabled;

  const resetGlobalDraft = () => {
    setDraftWorkspaceName(settings.workspaceName);
    setDraftTimeoutMs(settings.defaultExecutionTimeoutMs);
    setDraftConcurrency(settings.maxConcurrentExecutions);
    setDraftDepth(settings.maxDelegationDepth);
    setDraftRetention(settings.auditRetentionLimit);
    setDraftRequireApproval(settings.requireApprovalForExternalTools);
    setDraftTelemetry(settings.telemetryEnabled);
    setSettingsMsg(null);
  };

  const categoriesPresent = useMemo(() => {
    const present = new Set(definitions.map((d) => d.manifest.category));
    return CATEGORY_ORDER.filter((cat) => present.has(cat));
  }, [definitions]);

  const query = search.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (focusedModuleId) {
      return definitions.filter((d) => d.manifest.id === focusedModuleId);
    }
    if (query) {
      return definitions.filter((d) => {
        const m = d.manifest;
        return (
          m.name.toLowerCase().includes(query) ||
          m.id.toLowerCase().includes(query) ||
          m.category.toLowerCase().includes(query) ||
          m.configSchema.some(
            (f) => f.label.toLowerCase().includes(query) || f.description.toLowerCase().includes(query)
          )
        );
      });
    }
    if (activeTab === 'general') return [];
    return definitions.filter((d) => d.manifest.category === activeTab);
  }, [definitions, focusedModuleId, query, activeTab]);

  const handleSaveGlobalSettings = async () => {
    if (!canManage) return;
    const trimmedName = draftWorkspaceName.trim();
    if (!trimmedName || trimmedName.length > 120) {
      setSettingsMsg({ ok: false, text: 'Workspace Name must be between 1 and 120 characters.' });
      return;
    }
    if (!Number.isInteger(draftTimeoutMs) || draftTimeoutMs < 1000 || draftTimeoutMs > 300000) {
      setSettingsMsg({ ok: false, text: 'Default Execution Timeout must be an integer between 1000 and 300000 ms.' });
      return;
    }
    if (!Number.isInteger(draftConcurrency) || draftConcurrency < 1 || draftConcurrency > 32) {
      setSettingsMsg({ ok: false, text: 'Max Concurrent Executions must be between 1 and 32.' });
      return;
    }
    if (!Number.isInteger(draftDepth) || draftDepth < 1 || draftDepth > 12) {
      setSettingsMsg({ ok: false, text: 'Max Delegation Depth must be between 1 and 12.' });
      return;
    }
    if (!Number.isInteger(draftRetention) || draftRetention < 20 || draftRetention > 2000) {
      setSettingsMsg({ ok: false, text: 'Audit Retention Limit must be between 20 and 2000.' });
      return;
    }
    try {
      await controller.updatePlatformSettings({
        workspaceName: trimmedName,
        defaultExecutionTimeoutMs: draftTimeoutMs,
        maxConcurrentExecutions: draftConcurrency,
        maxDelegationDepth: draftDepth,
        auditRetentionLimit: draftRetention,
        requireApprovalForExternalTools: draftRequireApproval,
        telemetryEnabled: draftTelemetry,
      });
      setSettingsMsg({ ok: true, text: 'Platform settings saved and applied to runtime.' });
    } catch (err) {
      setSettingsMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  };

  const handleToggleModule = async (moduleId: string, currentlyActive: boolean) => {
    if (!canManage) return;
    setBusyModuleId(moduleId);
    setModuleOpMsg(null);
    try {
      const res = currentlyActive
        ? await controller.deactivateModule(moduleId, true)
        : await controller.activateModule(moduleId, true);
      if (res.ok) {
        setModuleOpMsg({
          ok: true,
          text: `${currentlyActive ? 'Deactivated' : 'Activated'} ${res.changedIds.join(', ') || moduleId}. Settings preserved.`,
        });
      } else {
        setModuleOpMsg({ ok: false, text: res.error ?? 'Could not update module state.' });
      }
    } finally {
      setBusyModuleId(null);
    }
  };

  const selectTab = (tab: SettingsTabId) => {
    setActiveTab(tab);
    setFocusedModuleId(null);
    setSearch('');
  };

  const focusedDef = focusedModuleId
    ? definitions.find((d) => d.manifest.id === focusedModuleId)
    : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-slate-800" />
            Platform &amp; Module Settings
          </h2>
          <p className="text-xs text-slate-600">
            Configure global workspace policies and all {definitions.length} internal plugins independently from dedicated category tabs.
          </p>
        </div>
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search settings across all internal plugins"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (e.target.value.trim()) setFocusedModuleId(null);
            }}
            placeholder="Find a plugin or setting..."
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Category tabs */}
      <div
        role="tablist"
        aria-label="Settings categories"
        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!query && !focusedModuleId && activeTab === 'general'}
          onClick={() => selectTab('general')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            !query && !focusedModuleId && activeTab === 'general'
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          General
        </button>
        {categoriesPresent.map((cat) => {
          const count = definitions.filter((d) => d.manifest.category === cat).length;
          const isSelected = !query && !focusedModuleId && activeTab === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => selectTab(cat)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                isSelected
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{cat}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {focusedDef ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800">
          <span>
            Configuring individual plugin: <strong>{focusedDef.manifest.name}</strong>{' '}
            <code className="font-mono text-slate-500">({focusedDef.manifest.id})</code>
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveTab(focusedDef.manifest.category);
              setFocusedModuleId(null);
            }}
            className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Show All {focusedDef.manifest.category} Plugins
          </button>
        </div>
      ) : null}

      {moduleOpMsg ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-md border p-3 text-xs ${
            moduleOpMsg.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>{moduleOpMsg.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setModuleOpMsg(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* General platform settings tab */}
      {!query && !focusedModuleId && activeTab === 'general' ? (
        <div className="space-y-4">
          {settingsMsg ? (
            <div
              role="status"
              className={`rounded-md border p-3 text-xs ${
                settingsMsg.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {settingsMsg.text}
            </div>
          ) : null}

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Global Workspace Settings</h3>
              <p className="text-xs text-slate-500">
                Master runtime guardrails shared across all active internal plugins.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-slate-700">Workspace Name</span>
                <input
                  type="text"
                  disabled={!canManage}
                  value={draftWorkspaceName}
                  onChange={(e) => setDraftWorkspaceName(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Default Execution Timeout (ms)</span>
                <input
                  type="number"
                  disabled={!canManage}
                  value={draftTimeoutMs}
                  onChange={(e) => setDraftTimeoutMs(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Max Concurrent Executions (1–32)</span>
                <input
                  type="number"
                  disabled={!canManage}
                  value={draftConcurrency}
                  onChange={(e) => setDraftConcurrency(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Max Delegation Depth (1–12)</span>
                <input
                  type="number"
                  disabled={!canManage}
                  value={draftDepth}
                  onChange={(e) => setDraftDepth(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Audit Retention Limit (20–2000)</span>
                <input
                  type="number"
                  disabled={!canManage}
                  value={draftRetention}
                  onChange={(e) => setDraftRetention(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                />
              </label>
              <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={draftRequireApproval}
                  onChange={(e) => setDraftRequireApproval(e.target.checked)}
                />
                <span>Require approval for external/privileged tools &amp; agents</span>
              </label>
              <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={draftTelemetry}
                  onChange={(e) => setDraftTelemetry(e.target.checked)}
                />
                <span>Record execution telemetry metrics locally</span>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={settings.emergencyStop}
                  onChange={(e) => void controller.setEmergencyStop(e.target.checked)}
                />
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Emergency Stop (takes effect immediately)
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {isGlobalDirty ? (
                  <>
                    <span className="text-[11px] font-medium text-amber-700">Unsaved changes</span>
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={resetGlobalDraft}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Discard
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  disabled={!canManage || !isGlobalDirty}
                  onClick={() => void handleSaveGlobalSettings()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save General Settings
                </button>
              </div>
            </div>
          </div>

          {/* Quick jump directory for all 25 individual plugins */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Individual Plugin Settings Directory</h3>
              <p className="text-xs text-slate-500">
                Click any plugin&apos;s Settings icon to configure it independently.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {definitions.map((def) => {
                const m = def.manifest;
                const active = state.moduleStates[m.id]?.state === 'active';
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{m.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {m.category} · {active ? 'Active' : 'Inactive'} · {m.configSchema.length} setting(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Configure ${m.name}`}
                      title={`Configure ${m.name}`}
                      onClick={() => {
                        setActiveTab(m.category);
                        setFocusedModuleId(m.id);
                      }}
                      className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-900 hover:text-white cursor-pointer shrink-0 transition-colors"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Category tab or search/focus results */
        <div className="space-y-3">
          {filteredModules.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              No internal plugins or settings match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            filteredModules.map((def) => {
              const m = def.manifest;
              const rec = state.moduleStates[m.id];
              const isActive = rec?.state === 'active';
              const healthStatus = rec?.lastHealth?.status ?? (isActive ? 'healthy' : 'inactive');
              return (
                <section
                  key={m.id}
                  data-settings-module={m.id}
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Settings className="h-4 w-4 text-slate-700 shrink-0" />
                        <h3 className="text-sm font-bold text-slate-900">{m.name}</h3>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {m.category}
                        </span>
                        {m.mandatory ? (
                          <span className="inline-flex items-center gap-0.5 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                            <Lock className="h-2.5 w-2.5" /> Core
                          </span>
                        ) : null}
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            healthStatus === 'healthy'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : healthStatus === 'degraded'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        >
                          {healthStatus}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400">
                        {m.id} · v{m.version}
                        {m.dependencies.length > 0 ? ` · Requires: ${m.dependencies.join(', ')}` : ''}
                      </p>
                      <p className="text-xs text-slate-600">{m.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isActive && m.navSection?.viewId && onNavigateView ? (
                        <button
                          type="button"
                          onClick={() => onNavigateView(m.navSection!.viewId)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <span>Open View</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={!canManage || Boolean(m.mandatory) || busyModuleId === m.id}
                        onClick={() => void handleToggleModule(m.id, isActive)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                          isActive
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        {m.mandatory ? 'Locked Core' : isActive ? 'Active' : 'Activate'}
                      </button>
                    </div>
                  </div>
                  <div className="bg-slate-50/60 p-4">
                    <ModuleConfigPanel
                      key={`${m.id}-${rec?.lastUpdatedAt ?? 'init'}`}
                      def={def}
                      stateRec={rec}
                      controller={controller}
                      canManage={canManage}
                    />
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
