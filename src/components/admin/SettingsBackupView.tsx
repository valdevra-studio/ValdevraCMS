import React, { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { SiteSettingsSchemaZod } from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';
import { ExternalApiSettingsCard } from './ExternalApiSettingsCard';
import { SchemaForm, inspectZodObject } from './SchemaForm';
import { VerticalSchemaWorkspace } from './ExtensionSettingsStudio';
import { buildPluginSettingsSections } from './extensionSettingsSections';

export function SettingsBackupView() {
  const { kernel, snapshot } = useValdevraStore();
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  if (!kernel || !snapshot) return null;
  const canWriteSettings = kernel.can('settings:write');

  const handleDownloadBackup = () => {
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
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteSettings) return;
    setImportError(null);
    try {
      const parsed = JSON.parse(importJson) as unknown;
      await kernel.importBackup(parsed);
      setImportJson('');
      kernel.notify({ title: 'Site backup restored cleanly', variant: 'success' });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON backup payload');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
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

      <div className="grid gap-6 lg:grid-cols-2">
        {/* General Site Settings */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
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

        {/* Auto-Generated Plugin Settings */}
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
      </div>

      {/* Visual-only External API Allowlist */}
      <ExternalApiSettingsCard
        apis={snapshot.externalApis}
        canWrite={canWriteSettings}
        onAdd={(input) => kernel.addExternalApi(input)}
        onToggle={(id, enabled) => kernel.toggleExternalApi(id, enabled)}
        onRemove={(id) => kernel.removeExternalApi(id)}
      />

      {/* JSON Export & Import */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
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
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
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
    </div>
  );
}
