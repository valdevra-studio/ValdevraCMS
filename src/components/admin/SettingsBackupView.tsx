import React, { useEffect, useState } from 'react';
import { Download, ShieldAlert, Upload, X } from '@/src/valdevra/iconsReact';
import { SiteBackupSchemaZod, SiteSettingsSchemaZod } from '@cmsvaldevra/sdk';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes, type SystemSettingsSectionId } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { ExternalApiSettingsCard } from './ExternalApiSettingsCard';
import { SchemaForm, inspectZodObject } from './SchemaForm';
import { VerticalSchemaWorkspace } from './ExtensionSettingsStudio';
import { buildPluginSettingsSections } from './extensionSettingsSections';
import { StudioEnvSettingsPanel } from './StudioEnvSettingsPanel';

interface SettingsBackupViewProps {
  initialSection?: SystemSettingsSectionId;
}

const SETTINGS_TABS: readonly { id: SystemSettingsSectionId; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'environment', label: 'Environment' },
  { id: 'plugins', label: 'Plugin Configs' },
  { id: 'api', label: 'External APIs' },
  { id: 'backup', label: 'Backup & Restore' },
];

export function SettingsBackupView({ initialSection = 'general' }: SettingsBackupViewProps) {
  const { kernel, snapshot } = useValdevraStore();
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    raw: unknown;
    summary: {
      entries: number;
      contentTypes: number;
      media: number;
      menus: number;
      users: number;
      roles: number;
      plugins: number;
      activeThemeId: string;
      activeDashboardThemeId: string;
      exportedAt: string;
    };
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const activeSection: SystemSettingsSectionId = initialSection;

  useEffect(() => {
    if (!pendingRestore) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingRestore(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingRestore]);

  if (!kernel || !snapshot) return null;
  const canWriteSettings = kernel.can('settings:write');

  const handleDownloadBackup = () => {
    try {
      const data = kernel.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `valdevracms-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      kernel.notify({ title: 'Site backup exported', variant: 'success' });
    } catch (err) {
      kernel.notify({
        title: 'Export failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteSettings) return;
    setImportError(null);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(importJson) as unknown;
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON backup payload');
      return;
    }
    const validated = SiteBackupSchemaZod.safeParse(parsedJson);
    if (!validated.success) {
      setImportError(`Backup validation failed: ${validated.error.issues[0]?.message ?? validated.error.message}`);
      return;
    }
    const b = validated.data;
    setPendingRestore({
      raw: parsedJson,
      summary: {
        entries: b.entries.length,
        contentTypes: b.contentTypes.length,
        media: b.media.length,
        menus: b.menus.length,
        users: b.users.length,
        roles: b.roles.length,
        plugins: b.enabledPlugins.length,
        activeThemeId: b.activeThemeId,
        activeDashboardThemeId: b.activeDashboardThemeId ?? 'dashboard-classic-cms',
        exportedAt: b.exportedAt,
      },
    });
  };

  const confirmRestore = async () => {
    if (!pendingRestore || !canWriteSettings) return;
    setRestoring(true);
    setImportError(null);
    try {
      await kernel.importBackup(pendingRestore.raw);
      setImportJson('');
      setPendingRestore(null);
      kernel.notify({ title: 'Site backup restored cleanly', variant: 'success' });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Backup restore failed');
      setPendingRestore(null);
    } finally {
      setRestoring(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    if (file.size > 10 * 1024 * 1024) {
      setImportError('Backup file exceeds the 10 MB safety limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Site Settings & Full-Site Backup
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Auto-generated Zod configuration panels for Core & Plugins, plus portable JSON export and restore.
        </p>
        {!canWriteSettings ? (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Read-only mode: Active role lacks <code className="font-mono">settings:write</code> permission.
          </p>
        ) : null}
      </div>

      {/* Section Tabs (URL-synced) */}
      <div
        role="tablist"
        aria-label="System settings sections"
        className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-full sm:w-fit max-w-full"
      >
        {SETTINGS_TABS.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => navigateWithValdevra(cmsRoutes.settings(tab.id))}
              className={`shrink-0 rounded-md px-3.5 py-2 sm:py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* General Site Settings */}
      {activeSection === 'general' ? (
        <div className="max-w-4xl rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">General Site Configuration</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Controls public site branding, default locale, and pagination.
            </p>
          </div>
          <SchemaForm
            schema={SiteSettingsSchemaZod}
            values={snapshot.siteSettings as unknown as Record<string, unknown>}
            submitLabel="Save Site Settings"
            disabled={!canWriteSettings}
            onSubmit={async (next) => {
              if (!canWriteSettings) return;
              await kernel.updateSiteSettings(next as Partial<typeof snapshot.siteSettings>);
              kernel.notify({ title: 'Site settings saved', variant: 'success' });
            }}
          />
        </div>
      ) : null}

      {/* Studio Global Environment Settings */}
      {activeSection === 'environment' ? <StudioEnvSettingsPanel /> : null}

      {/* Auto-Generated Plugin Settings */}
      {activeSection === 'plugins' ? (
        <div className="space-y-6">
          {snapshot.settingsSchemas.map((cfg) => {
            const fieldKeys = inspectZodObject(cfg.schema).map((f) => f.key);
            const sections = buildPluginSettingsSections(cfg.id, fieldKeys, {
              includeManifestPanel: false,
            });
            const defaultsObj = (cfg.defaults ?? {}) as Record<string, unknown>;
            const mergedVals = {
              ...defaultsObj,
              ...(snapshot.pluginSettings[cfg.id] ?? {}),
            };
            return (
              <div
                key={cfg.id}
                className="rounded-lg border border-slate-200 bg-white overflow-hidden"
              >
                <div className="border-b border-slate-200 px-4 py-3">
                  <h2 className="text-sm font-semibold text-slate-900">{cfg.title}</h2>
                  {cfg.description ? (
                    <p className="mt-0.5 text-xs text-slate-500">{cfg.description}</p>
                  ) : null}
                </div>
                <VerticalSchemaWorkspace
                  extensionName={cfg.title}
                  sections={sections}
                  schema={cfg.schema}
                  values={mergedVals}
                  defaults={defaultsObj}
                  submitLabel="Save Settings"
                  disabled={!canWriteSettings}
                  compact
                  onResetDefaults={async () => {
                    if (!canWriteSettings) return;
                    await kernel.updatePluginSettings(cfg.id, { ...defaultsObj });
                    kernel.notify({ title: `${cfg.title} reset to defaults`, variant: 'success' });
                  }}
                  onSubmit={async (next) => {
                    if (!canWriteSettings) return;
                    await kernel.updatePluginSettings(cfg.id, next);
                    kernel.notify({ title: `${cfg.title} updated`, variant: 'success' });
                  }}
                />
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Visual-only External API Allowlist */}
      {activeSection === 'api' ? (
        <ExternalApiSettingsCard
          apis={snapshot.externalApis}
          canWrite={canWriteSettings}
          onAdd={(input) => kernel.addExternalApi(input)}
          onToggle={(id, enabled) => kernel.toggleExternalApi(id, enabled)}
          onRemove={(id) => kernel.removeExternalApi(id)}
        />
      ) : null}

      {/* JSON Export & Import */}
      {activeSection === 'backup' ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Full-Site JSON Export & Restore
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Exports all content types, entries, revisions, media, menus, RBAC roles, and plugin configurations.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex self-start sm:self-auto items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Site JSON
          </button>
        </div>

        <form onSubmit={(e) => void handleImportSubmit(e)} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="valdevra-import-json" className="text-xs font-medium text-slate-700">
              Restore from JSON Backup
            </label>
            <label className="cursor-pointer rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
              Load .json file
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            id="valdevra-import-json"
            rows={5}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder="Paste exported ValdevraCMS Pro JSON backup here..."
            className="w-full rounded-md border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900"
          />

          {importError ? (
            <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {importError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={!canWriteSettings || !importJson.trim()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Validate & Restore Site
          </button>
        </form>
        </div>
      ) : null}

      {pendingRestore ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="valdevra-restore-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
                <h2 id="valdevra-restore-title" className="text-base font-bold text-slate-900">
                  Confirm Full-Site Restore
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close restore confirmation"
                onClick={() => setPendingRestore(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              This will replace your current site state with the validated backup exported{' '}
              <span className="font-mono">{new Date(pendingRestore.summary.exportedAt).toLocaleString()}</span>.
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div><span className="text-slate-500">Entries:</span> <strong className="font-mono tabular-nums">{pendingRestore.summary.entries}</strong></div>
              <div><span className="text-slate-500">Content Types:</span> <strong className="font-mono tabular-nums">{pendingRestore.summary.contentTypes}</strong></div>
              <div><span className="text-slate-500">Media:</span> <strong className="font-mono tabular-nums">{pendingRestore.summary.media}</strong></div>
              <div><span className="text-slate-500">Menus:</span> <strong className="font-mono tabular-nums">{pendingRestore.summary.menus}</strong></div>
              <div><span className="text-slate-500">Users / Roles:</span> <strong className="font-mono tabular-nums">{pendingRestore.summary.users} / {pendingRestore.summary.roles}</strong></div>
              <div><span className="text-slate-500">Plugins:</span> <strong className="font-mono tabular-nums">{pendingRestore.summary.plugins}</strong></div>
            </div>
            <p className="font-mono text-[11px] text-slate-500">
              Site theme: {pendingRestore.summary.activeThemeId} · Dashboard: {pendingRestore.summary.activeDashboardThemeId}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={() => void confirmRestore()}
                className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {restoring ? 'Restoring...' : 'Confirm Restore'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
