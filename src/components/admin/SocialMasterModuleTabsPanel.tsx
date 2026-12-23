import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Check, Layers, RotateCcw, Search } from '@/src/valdevra/iconsReact';
import { useValdevraStore } from '@/src/core/store';
import type { SocialMasterController } from '@/src/plugins/valdevra-social-master/core/socialController';

interface SocialMasterModuleTabsPanelProps {
  canManage: boolean;
  onOpenModuleTab?: (moduleId: string) => void;
}

export function SocialMasterModuleTabsPanel({
  canManage,
  onOpenModuleTab,
}: SocialMasterModuleTabsPanelProps) {
  const { kernel } = useValdevraStore();
  const controller = kernel?.getRegisteredService<SocialMasterController>('social-master:core');
  if (!controller) return null;
  return (
    <SocialMasterModuleTabsInner
      controller={controller}
      canManage={canManage}
      onOpenModuleTab={onOpenModuleTab}
    />
  );
}

interface SocialMasterModuleSinglePanelProps {
  moduleId: string;
  canManage: boolean;
  onJumpToMaster?: () => void;
}

export function SocialMasterModuleSinglePanel({
  moduleId,
  canManage,
  onJumpToMaster,
}: SocialMasterModuleSinglePanelProps) {
  const { kernel } = useValdevraStore();
  const controller = kernel?.getRegisteredService<SocialMasterController>('social-master:core');
  if (!controller) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-600">
        Valdevra Social Network Master plugin is currently inactive.
      </div>
    );
  }
  return (
    <SocialMasterModuleSingleInner
      controller={controller}
      moduleId={moduleId}
      canManage={canManage}
      onJumpToMaster={onJumpToMaster}
    />
  );
}

function SocialMasterModuleSingleInner({
  controller,
  moduleId,
  canManage,
  onJumpToMaster,
}: {
  controller: SocialMasterController;
  moduleId: string;
  canManage: boolean;
  onJumpToMaster?: () => void;
}) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const activeMod = useMemo(
    () => (snap.moduleConfigs ?? []).find((m) => m.id === moduleId && m.active),
    [snap.moduleConfigs, moduleId]
  );
  const [draft, setDraft] = useState<Record<string, string | number | boolean> | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!activeMod) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-2 text-xs text-slate-600">
        <p>This specialist social module is currently disabled.</p>
        {onJumpToMaster ? (
          <button
            type="button"
            onClick={onJumpToMaster}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Back to Social Network Master
          </button>
        ) : null}
      </div>
    );
  }

  const currentValues = draft ?? activeMod.config;
  const dirty = JSON.stringify(currentValues) !== JSON.stringify(activeMod.config);

  const updateField = (key: string, value: string | number | boolean) => {
    setDraft((prev) => ({
      ...(prev ?? activeMod.config),
      [key]: value,
    }));
  };

  const handleSave = async () => {
    if (!canManage) return;
    setSaving(true);
    try {
      await controller.updateModuleConfig(activeMod.id, currentValues);
      setDraft(null);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canManage) return;
    setSaving(true);
    try {
      await controller.resetModuleConfig(activeMod.id);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <p className="font-semibold text-sky-900 uppercase tracking-wide text-[10px]">
            Social Specialist Plugin · {activeMod.category}
          </p>
          <p className="text-slate-600">
            Provides <span className="font-mono text-[10px]">{activeMod.providesCapabilities.join(', ')}</span> · Syncs live with the social network frontend.
          </p>
        </div>
        {onJumpToMaster ? (
          <button
            type="button"
            onClick={onJumpToMaster}
            className="shrink-0 rounded-md border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 cursor-pointer"
          >
            All Social Plugins
          </button>
        ) : null}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="min-w-0 space-y-0.5">
            <h4 className="text-sm font-semibold text-slate-900">{activeMod.name}</h4>
            <p className="text-xs text-slate-600">{activeMod.description}</p>
          </div>
          <span className="shrink-0 font-mono text-[10px] text-slate-400">
            {activeMod.id} · v{activeMod.version}
          </span>
        </div>

        <fieldset disabled={!canManage || saving} className="space-y-3.5">
          {activeMod.configSchema.map((field) => {
            const val = currentValues[field.key] ?? field.defaultValue;
            if (field.type === 'boolean') {
              return (
                <label
                  key={field.key}
                  className="flex items-start justify-between gap-4 rounded-md border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{field.label}</p>
                    <p className="text-[11px] text-slate-500">{field.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => updateField(field.key, e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-slate-900 shrink-0"
                  />
                </label>
              );
            }
            if (field.type === 'select') {
              return (
                <label key={field.key} className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-900">{field.label}</span>
                  <p className="text-[11px] text-slate-500">{field.description}</p>
                  <select
                    value={String(val)}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-500 focus:outline-none"
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }
            if (field.type === 'number') {
              return (
                <label key={field.key} className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-900">{field.label}</span>
                  <p className="text-[11px] text-slate-500">{field.description}</p>
                  <input
                    type="number"
                    value={Number(val)}
                    onChange={(e) => updateField(field.key, Number(e.target.value) || 0)}
                    className="w-full max-w-[180px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 tabular-nums focus:border-slate-500 focus:outline-none"
                  />
                </label>
              );
            }
            return (
              <label key={field.key} className="block space-y-1">
                <span className="text-xs font-semibold text-slate-900">{field.label}</span>
                <p className="text-[11px] text-slate-500">{field.description}</p>
                <input
                  type="text"
                  value={String(val)}
                  onChange={(e) => updateField(field.key, e.target.value)}
                  className="w-full max-w-md rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-500 focus:outline-none"
                />
              </label>
            );
          })}
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] text-slate-500">
            {saved ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved & synced live
              </span>
            ) : dirty ? (
              'Unsaved changes'
            ) : (
              'Synced with Social Network Master'
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canManage || saving}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              disabled={!canManage || saving || !dirty}
              onClick={() => void handleSave()}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
            >
              {saving ? 'Saving...' : `Save ${activeMod.name}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SocialMasterModuleTabsInner({
  controller,
  canManage,
  onOpenModuleTab,
}: {
  controller: SocialMasterController;
  canManage: boolean;
  onOpenModuleTab?: (moduleId: string) => void;
}) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const activeModules = useMemo(
    () => (snap.moduleConfigs ?? []).filter((m) => m.active),
    [snap.moduleConfigs]
  );

  const [query, setQuery] = useState('');
  const [selectedModuleId, setSelectedModuleId] = useState<string>(activeModules[0]?.id ?? '');
  const [drafts, setDrafts] = useState<Record<string, Record<string, string | number | boolean>>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeModules;
    return activeModules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
    );
  }, [activeModules, query]);

  const activeMod =
    activeModules.find((m) => m.id === selectedModuleId) ??
    filteredModules[0] ??
    activeModules[0];

  if (activeModules.length === 0 || !activeMod) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-600">
        No specialist social modules are currently active.
      </div>
    );
  }

  const currentValues = drafts[activeMod.id] ?? activeMod.config;
  const dirty = JSON.stringify(currentValues) !== JSON.stringify(activeMod.config);

  const updateField = (key: string, value: string | number | boolean) => {
    setDrafts((prev) => ({
      ...prev,
      [activeMod.id]: {
        ...(prev[activeMod.id] ?? activeMod.config),
        [key]: value,
      },
    }));
  };

  const handleSave = async () => {
    if (!canManage) return;
    setSavingId(activeMod.id);
    try {
      await controller.updateModuleConfig(activeMod.id, currentValues);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[activeMod.id];
        return next;
      });
      setSavedId(activeMod.id);
      window.setTimeout(() => setSavedId((cur) => (cur === activeMod.id ? null : cur)), 1800);
    } finally {
      setSavingId(null);
    }
  };

  const handleReset = async () => {
    if (!canManage) return;
    setSavingId(activeMod.id);
    try {
      await controller.resetModuleConfig(activeMod.id);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[activeMod.id];
        return next;
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="space-y-4 border-t border-slate-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-900">
            <Layers className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
            <span>Activated Social Plugins ({activeModules.length})</span>
          </h4>
          <p className="text-[11px] text-slate-500">
            Each active specialist plugin has its own settings tab below. Changes sync immediately with the live social network.
          </p>
        </div>
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter active social plugin tabs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find plugin tab..."
            className="w-44 rounded-md border border-slate-300 bg-white py-1 pl-8 pr-2.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
          />
        </label>
      </div>

      {/* Horizontal Scrollable Plugin Tabs */}
      <div
        role="tablist"
        aria-label="Activated social specialist plugin settings"
        className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3"
      >
        {filteredModules.map((mod) => {
          const isSelected = mod.id === activeMod.id;
          return (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedModuleId(mod.id)}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {mod.name}
            </button>
          );
        })}
      </div>

      {/* Active Specialist Plugin Settings Form */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="min-w-0 space-y-0.5">
            <h5 className="text-sm font-semibold text-slate-900">{activeMod.name}</h5>
            <p className="text-[11px] text-slate-500">
              {activeMod.category} · v{activeMod.version} · {activeMod.providesCapabilities.join(', ')}
            </p>
            <p className="text-xs text-slate-600">{activeMod.description}</p>
          </div>
          <div className="shrink-0 flex items-center gap-2">
            {onOpenModuleTab ? (
              <button
                type="button"
                onClick={() => onOpenModuleTab(activeMod.id)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Open Tab
              </button>
            ) : null}
            <span className="font-mono text-[10px] text-slate-400">{activeMod.id}</span>
          </div>
        </div>

        <fieldset disabled={!canManage || savingId === activeMod.id} className="space-y-3.5">
          {activeMod.configSchema.map((field) => {
            const val = currentValues[field.key] ?? field.defaultValue;
            if (field.type === 'boolean') {
              return (
                <label
                  key={field.key}
                  className="flex items-start justify-between gap-4 rounded-md border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{field.label}</p>
                    <p className="text-[11px] text-slate-500">{field.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => updateField(field.key, e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-slate-900 shrink-0"
                  />
                </label>
              );
            }
            if (field.type === 'select') {
              return (
                <label key={field.key} className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-900">{field.label}</span>
                  <p className="text-[11px] text-slate-500">{field.description}</p>
                  <select
                    value={String(val)}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-500 focus:outline-none"
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }
            if (field.type === 'number') {
              return (
                <label key={field.key} className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-900">{field.label}</span>
                  <p className="text-[11px] text-slate-500">{field.description}</p>
                  <input
                    type="number"
                    value={Number(val)}
                    onChange={(e) => updateField(field.key, Number(e.target.value) || 0)}
                    className="w-full max-w-[180px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 tabular-nums focus:border-slate-500 focus:outline-none"
                  />
                </label>
              );
            }
            return (
              <label key={field.key} className="block space-y-1">
                <span className="text-xs font-semibold text-slate-900">{field.label}</span>
                <p className="text-[11px] text-slate-500">{field.description}</p>
                <input
                  type="text"
                  value={String(val)}
                  onChange={(e) => updateField(field.key, e.target.value)}
                  className="w-full max-w-md rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-500 focus:outline-none"
                />
              </label>
            );
          })}
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] text-slate-500">
            {savedId === activeMod.id ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved & synced live
              </span>
            ) : dirty ? (
              'Unsaved changes in this plugin tab'
            ) : (
              'Synced with Social Network Master'
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canManage || savingId === activeMod.id}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              disabled={!canManage || savingId === activeMod.id || !dirty}
              onClick={() => void handleSave()}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
            >
              {savingId === activeMod.id ? 'Saving...' : `Save ${activeMod.name}`}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
