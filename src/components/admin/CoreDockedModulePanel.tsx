import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Link2,
  Play,
  PowerOff,
  RotateCcw,
  Unlink,
} from '@/src/valdevra/iconsReact';
import { safeParseSettingsSchema } from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';
import { SchemaFieldControl, inspectZodObject } from './SchemaForm';
import { buildPluginSettingsSections } from './extensionSettingsSections';

interface CoreDockedModulePanelProps {
  moduleId: string;
  canManage: boolean;
  services: ReadonlyArray<{ key: string; pluginId: string }>;
  onJumpToCatalog: () => void;
}

export function CoreDockedModulePanel({
  moduleId,
  canManage,
  services,
  onJumpToCatalog,
}: CoreDockedModulePanelProps) {
  const { kernel, snapshot } = useValdevraStore();
  const [activeSubTab, setActiveSubTab] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastCommandRun, setLastCommandRun] = useState<{ label: string; timestamp: string } | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const entry = kernel?.getCoreCatalogEntry(moduleId);
  const plugin = entry?.plugin ?? kernel?.getCorePluginById(moduleId);
  const settingsCfg = kernel?.getPluginSettingsConfig(moduleId) ?? null;

  const currentValues = useMemo(
    () => (kernel ? kernel.getPluginSettingsValues(moduleId) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kernel, moduleId, snapshot?.pluginSettings, snapshot?.revision]
  );

  const serialized = JSON.stringify(currentValues);
  const [prevSerialized, setPrevSerialized] = useState(serialized);
  const [draft, setDraft] = useState<Record<string, unknown>>(currentValues);

  if (serialized !== prevSerialized) {
    setPrevSerialized(serialized);
    setDraft(currentValues);
    setErrorMsg(null);
  }

  const allFields = useMemo(
    () => (settingsCfg ? inspectZodObject(settingsCfg.schema) : []),
    [settingsCfg]
  );

  const fieldMap = useMemo(() => new Map(allFields.map((f) => [f.key, f])), [allFields]);

  const subSections = useMemo(
    () =>
      buildPluginSettingsSections(
        moduleId,
        allFields.map((f) => f.key),
        { includeManifestPanel: false }
      ),
    [moduleId, allFields]
  );

  if (!kernel || !snapshot || !plugin) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
        Core SDK module <code className="font-mono">{moduleId}</code> is no longer available.
      </div>
    );
  }

  const isDockedInCorePro = (snapshot.coreLinkedModules ?? []).includes(moduleId);
  const pluginCommands = snapshot.commands.filter((cmd) => cmd.registeredBy === moduleId);
  const trackedDisposals = kernel.disposal.getCount(moduleId);
  const pluginPermissions = plugin.manifest.permissions;
  const hookChannels = kernel.hooks.getDetailedChannelSummary();
  const pluginHooks = [
    ...hookChannels.filters
      .filter((ch) => ch.handlers.some((l) => l.pluginId === moduleId))
      .map((ch) => `filter:${ch.name}`),
    ...hookChannels.actions
      .filter((ch) => ch.handlers.some((l) => l.pluginId === moduleId))
      .map((ch) => `action:${ch.name}`),
  ];

  const resolvedSubId = subSections.some((s) => s.id === activeSubTab)
    ? activeSubTab
    : (subSections[0]?.id ?? '');
  const activeSub = subSections.find((s) => s.id === resolvedSubId) ?? subSections[0];
  const visibleFields = activeSub
    ? activeSub.fieldKeys
        .map((k) => fieldMap.get(k))
        .filter((f): f is NonNullable<typeof f> => Boolean(f))
    : allFields;

  const dirtyCount = allFields.filter(
    (f) => JSON.stringify(draft[f.key]) !== JSON.stringify(currentValues[f.key])
  ).length;

  const handleSave = async () => {
    if (!canManage || !settingsCfg) return;
    const parsed = safeParseSettingsSchema(settingsCfg.schema, draft);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setErrorMsg(issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid module settings.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await kernel.updatePluginSettings(settingsCfg.id, parsed.data as Record<string, unknown>);
      kernel.notify({
        title: `${plugin.manifest.name} updated`,
        description: 'Synced Core SDK module settings inside ValdevraCMS Core Pro.',
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save Core module settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canManage || !settingsCfg) return;
    const defs = (settingsCfg.defaults ?? {}) as Record<string, unknown>;
    setDraft(defs);
    setSaving(true);
    try {
      await kernel.updatePluginSettings(settingsCfg.id, defs);
      kernel.notify({
        title: `${plugin.manifest.name} reset`,
        description: 'Restored default Core SDK module configuration.',
        variant: 'default',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRunCommand = async (cmd: { id: string; label: string; action: () => void | Promise<void> }) => {
    setBusyAction(cmd.id);
    try {
      await Promise.resolve(cmd.action());
      setLastCommandRun({
        label: cmd.label,
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Explicit Core Module Source Attribution Banner */}
      <div className="rounded-lg border border-sky-200 bg-sky-50/75 p-4 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Core SDK Pro Extension · {plugin.manifest.name}
            </p>
            <p className="text-xs text-sky-950/85 leading-relaxed">
              {plugin.manifest.description}
            </p>
            <p className="text-[11px] text-sky-900/80 leading-relaxed">
              Exclusive Core SDK Pro module{' '}
              <code className="font-mono font-semibold">{plugin.manifest.id}</code> (v
              {plugin.manifest.version}) extending{' '}
              <strong>{entry?.coreSubsystem ?? plugin.manifest.coreSubsystem ?? 'ValdevraCMS Core Pro'}</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onJumpToCatalog}
            className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            All Core Modules
          </button>

          {canManage ? (
            isDockedInCorePro ? (
              <button
                type="button"
                onClick={async () => {
                  await kernel.unlinkModuleFromCorePro(moduleId, { deactivate: false });
                  onJumpToCatalog();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Unlink className="h-3 w-3" aria-hidden="true" />
                Unlink from Core Pro
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void kernel.activateModuleFromCorePro(moduleId)}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
              >
                <Link2 className="h-3 w-3" aria-hidden="true" />
                Pin Tab in Core Pro
              </button>
            )
          ) : null}

          {canManage ? (
            <button
              type="button"
              onClick={async () => {
                await kernel.unlinkModuleFromCorePro(moduleId, { deactivate: true });
                onJumpToCatalog();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
            >
              <PowerOff className="h-3 w-3" aria-hidden="true" />
              Deactivate Module
            </button>
          ) : null}
        </div>
      </div>

      {/* Live Core SDK Capabilities Added by This Module */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">
              Core SDK Services &amp; Hooks ({services.length} svc · {pluginHooks.length} hooks)
            </p>
            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
              {trackedDisposals} tracked · {pluginPermissions.length} perms
            </span>
          </div>
          {services.length > 0 ? (
            <div className="space-y-1">
              {services.map((svc) => (
                <p
                  key={svc.key}
                  className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{svc.key} · Active on api.services</span>
                </p>
              ))}
            </div>
          ) : null}
          {pluginHooks.length > 0 ? (
            <p className="font-mono text-[10px] text-slate-600 leading-relaxed">
              Live Hooks: {pluginHooks.join(' · ')}
            </p>
          ) : null}
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
          <p className="font-semibold text-slate-900">
            Module Diagnostics &amp; Actions ({pluginCommands.length})
          </p>
          {pluginCommands.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {pluginCommands.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleRunCommand(cmd)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="h-3 w-3 text-slate-700" aria-hidden="true" />
                    <span>{busyAction === cmd.id ? 'Running...' : cmd.label}</span>
                  </button>
                ))}
              </div>
              {lastCommandRun ? (
                <p className="font-mono text-[11px] text-emerald-700">
                  Executed &ldquo;{lastCommandRun.label}&rdquo; at {lastCommandRun.timestamp}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              Runs automatically on Core SDK events and hooks.
            </p>
          )}
        </div>
      </div>

      {/* Curated Module Settings Form (matching Theme LinkedPluginSettingsPanel) */}
      {!settingsCfg || allFields.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
          {plugin.manifest.name} runs autonomously and does not declare additional settings fields.
        </p>
      ) : (
        <>
          {subSections.length > 1 ? (
            <div
              role="tablist"
              aria-label={`${plugin.manifest.name} setting groups`}
              className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5"
            >
              {subSections.map((sub) => {
                const active = sub.id === resolvedSubId;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveSubTab(sub.id)}
                    className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {sub.label} ({sub.fieldKeys.length})
                  </button>
                );
              })}
            </div>
          ) : null}

          {errorMsg ? (
            <p
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              {errorMsg}
            </p>
          ) : null}

          <fieldset disabled={!canManage || saving} className="space-y-4 disabled:opacity-70">
            {visibleFields.map((field) => (
              <SchemaFieldControl
                key={field.key}
                field={field}
                value={draft[field.key]}
                onChange={(nextVal) =>
                  setDraft((prev) => ({
                    ...prev,
                    [field.key]: nextVal,
                  }))
                }
              />
            ))}
          </fieldset>

          {/* Sticky Bottom Save / Reset Action Bar */}
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white pt-3 pb-1">
            <span className="text-[11px] text-slate-500 tabular-nums">
              {dirtyCount > 0
                ? `${dirtyCount} unsaved module ${dirtyCount === 1 ? 'change' : 'changes'}`
                : 'Synced with Core SDK settings'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canManage || saving}
                onClick={() => void handleReset()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                disabled={!canManage || saving}
                onClick={() => void handleSave()}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                {saving ? 'Saving...' : `Save ${plugin.manifest.name}`}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
