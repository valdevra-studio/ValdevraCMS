import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  FolderTree,
  Palette,
  Power,
  Puzzle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  API_VERSION,
  STANDARD_PLUGIN_STRUCTURE,
  STANDARD_SDK_REFERENCE,
  STANDARD_THEME_STRUCTURE,
  generateStarterPluginFiles,
  generateStarterThemeFiles,
  type ValdevraComplianceReport,
  type ValdevraPlugin,
} from '@cmsvaldevra/sdk';
import { checkPluginCompliance, checkThemeCompliance } from '@/src/core/compliance';
import { useValdevraStore } from '@/src/core/store';
import { ThemeSettingsStudio } from './ExtensionSettingsStudio';

type TabId = 'plugins' | 'themes' | 'compliance' | 'health';

interface ExtensionsHealthViewProps {
  initialTab?: TabId;
}

export function ExtensionsHealthView({ initialTab = 'plugins' }: ExtensionsHealthViewProps) {
  const { kernel, snapshot } = useValdevraStore();
  const [prevInitialTab, setPrevInitialTab] = useState<TabId>(initialTab);
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [selectedThemeForCustomizer, setSelectedThemeForCustomizer] = useState<string | null>(null);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [scaffoldKind, setScaffoldKind] = useState<'plugin' | 'theme'>('plugin');
  const [scaffoldId, setScaffoldId] = useState('valdevra-custom-addon');
  const [scaffoldName, setScaffoldName] = useState('Valdevra Custom Addon');
  const [scaffoldAuthor, setScaffoldAuthor] = useState('Studio Valdevra');
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
  }

  if (!kernel || !snapshot) return null;

  const canManageExtensions = kernel.can('settings:write');
  const plugins = kernel.getAllPlugins();
  const themes = kernel.getAllThemes();
  const customizerThemeId = selectedThemeForCustomizer ?? snapshot.activeThemeId;
  const customizerTheme = kernel.getThemeById(customizerThemeId) ?? kernel.getActiveTheme();
  const registeredServices = kernel.listRegisteredServices();
  const hookSummary = kernel.getHookSummary();
  const storageSummary = kernel.listPluginStorageSummary();

  const runPluginCheck = (pluginId: string) => {
    const plugin = kernel.getPluginById(pluginId);
    if (!plugin) return;
    const report = checkPluginCompliance(plugin, new Set(snapshot.registeredPluginIds));
    setComplianceReport(report);
    setActiveTab('compliance');
  };

  const runThemeCheck = (themeId: string) => {
    const theme = kernel.getThemeById(themeId);
    if (!theme) return;
    const report = checkThemeCompliance(theme);
    setComplianceReport(report);
    setActiveTab('compliance');
  };

  const runInvalidContractSimulation = () => {
    const faultyPlugin = {
      manifest: {
        id: 'Invalid_Plugin_ID',
        name: 'Faulty Test Extension',
        version: '0.1',
        apiVersion: '9.0.0',
        author: 'External',
        description: 'Demonstrates SDK compliance validation errors.',
        permissions: [],
        dependencies: { 'missing-dependency': '^1.0.0' },
      },
    } as unknown as ValdevraPlugin;
    setComplianceReport(
      checkPluginCompliance(faultyPlugin, new Set(snapshot.registeredPluginIds))
    );
  };

  const runSandboxLifecycleInstall = async () => {
    const sandboxId = 'valdevra-sandbox-demo';
    const sandboxPlugin: ValdevraPlugin = {
      manifest: {
        id: sandboxId,
        name: 'Sandbox SDK Demo Extension',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'ValdevraCMS Pro SDK Sandbox',
        description: 'Dynamically registered at runtime via @cmsvaldevra/sdk with zero core edits.',
        permissions: ['commands:register', 'hooks:read'],
      },
      onActivate(api) {
        api.commands.registerCommand({
          id: 'sandbox-ping',
          label: 'Sandbox Extension: Verify Runtime Registration',
          group: 'Extensions',
          action: () => {
            api.logger.info('Sandbox command invoked from Command Palette.');
          },
        });
        api.hooks.addFilter('content:beforeSave', (entry) => entry);
        api.logger.info('Sandbox extension activated cleanly.');
      },
    };
    kernel.registerPlugin(sandboxPlugin);
    await kernel.activatePlugin(sandboxId);
    setComplianceReport(checkPluginCompliance(sandboxPlugin, new Set(kernel.getSnapshot().registeredPluginIds)));
  };

  const runTransactionalRollbackSimulation = async () => {
    const crashId = `valdevra-crash-sim-${Date.now().toString(36)}`;
    const crashingPlugin: ValdevraPlugin = {
      manifest: {
        id: crashId,
        name: 'Simulated Crashing Plugin',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Sandbox Diagnostics',
        description: 'Registers a route and command then throws halfway through onActivate.',
        permissions: ['routes:admin', 'commands:register'],
      },
      onActivate(api) {
        api.routes.registerAdminRoute({
          id: 'sim-route',
          path: '/admin/should-rollback',
          title: 'Rolled Back Route',
          Component: () => null,
        });
        api.commands.registerCommand({
          id: 'sim-cmd',
          label: 'Rolled Back Command',
          action: () => {},
        });
        throw new Error('Simulated runtime crash during onActivate()');
      },
    };
    kernel.registerPlugin(crashingPlugin);
    await kernel.activatePlugin(crashId);
    setActiveTab('health');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Themes, Plugins & System Health
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage hot-swappable themes, capability-enforced plugins, SDK contract compliance, and runtime diagnostics.
        </p>
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Extensions and health sections"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
      >
        {(
          [
            { id: 'plugins', label: 'Plugins', icon: Puzzle },
            { id: 'themes', label: 'Themes & Customizer', icon: Palette },
            { id: 'compliance', label: 'SDK Compliance', icon: ShieldCheck },
            { id: 'health', label: 'System Health', icon: Activity },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'plugins' ? (
        <div className="space-y-4">
          {plugins.map((plugin) => {
            const enabled = snapshot.enabledPlugins.includes(plugin.manifest.id);
            const trackedDisposals = kernel.disposal.getCount(plugin.manifest.id);

            return (
              <div
                key={plugin.manifest.id}
                className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <h2 className="font-semibold text-slate-900">{plugin.manifest.name}</h2>
                    <span className="text-xs text-slate-500 font-mono">
                      v{plugin.manifest.version} · API {plugin.manifest.apiVersion}
                    </span>
                    <span className="text-xs text-slate-500">
                      · {plugin.manifest.isCoreModule ? 'Core Module' : enabled ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">{plugin.manifest.description}</p>
                  <p className="font-mono text-xs text-slate-500 break-words">
                    Permissions: {plugin.manifest.permissions.join(', ')} · Tracked disposals:{' '}
                    <span className="tabular-nums">{trackedDisposals}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label={`Run SDK Check for ${plugin.manifest.name}`}
                    onClick={() => runPluginCheck(plugin.manifest.id)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Run SDK Check
                  </button>
                  {!plugin.manifest.isCoreModule ? (
                    <button
                      type="button"
                      disabled={!canManageExtensions}
                      aria-label={`${enabled ? 'Deactivate' : 'Activate'} ${plugin.manifest.name}`}
                      onClick={() =>
                        void (enabled
                          ? kernel.deactivatePlugin(plugin.manifest.id)
                          : kernel.activatePlugin(plugin.manifest.id))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 ${
                        enabled
                          ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      {enabled ? 'Deactivate' : 'Activate'}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {activeTab === 'themes' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            {themes.map((theme) => {
              const isActive = snapshot.activeThemeId === theme.manifest.id;
              return (
                <div
                  key={theme.manifest.id}
                  className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900">
                          {theme.manifest.name}
                        </h2>
                        <span className="font-mono text-xs text-slate-500">
                          v{theme.manifest.version}
                        </span>
                        {isActive ? (
                          <span className="text-xs font-semibold text-emerald-700">· Active Theme</span>
                        ) : null}
                      </div>
                      <p className="text-sm text-slate-600">{theme.manifest.description}</p>
                      <p className="text-xs text-slate-500">
                        Author: {theme.manifest.author} · Dark mode:{' '}
                        {theme.manifest.supports.darkMode ? 'Yes' : 'No'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div
                        aria-hidden="true"
                        className="flex items-center gap-1 rounded border border-slate-200 p-1"
                      >
                        <span
                          className="h-4 w-4 rounded-sm border border-black/10"
                          style={{ backgroundColor: theme.tokens.colors.background }}
                        />
                        <span
                          className="h-4 w-4 rounded-sm border border-black/10"
                          style={{ backgroundColor: theme.tokens.colors.accent }}
                        />
                        <span
                          className="h-4 w-4 rounded-sm border border-black/10"
                          style={{ backgroundColor: theme.tokens.colors.text }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    {!isActive ? (
                      <button
                        type="button"
                        disabled={!canManageExtensions}
                        aria-label={`Activate ${theme.manifest.name}`}
                        onClick={() => {
                          void kernel.switchTheme(theme.manifest.id);
                          setSelectedThemeForCustomizer(theme.manifest.id);
                        }}
                        className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        Activate Theme
                      </button>
                    ) : (
                      <a
                        href="/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Preview Live Site
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={`Customize ${theme.manifest.name}`}
                      onClick={() => setSelectedThemeForCustomizer(theme.manifest.id)}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Customize Tokens
                    </button>
                    <button
                      type="button"
                      aria-label={`Verify ${theme.manifest.name}`}
                      onClick={() => runThemeCheck(theme.manifest.id)}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Verify Contract
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5">
            {customizerTheme ? (
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden sticky top-20">
                <div className="border-b border-slate-200 px-4 py-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Theme Customizer: {customizerTheme.manifest.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Grouped by vertical icon menu. Use the arrow button to expand section labels.
                  </p>
                </div>
                <ThemeSettingsStudio
                  key={customizerTheme.manifest.id}
                  theme={customizerTheme}
                  values={snapshot.themeCustomizers[customizerTheme.manifest.id] ?? {}}
                  canManage={canManageExtensions}
                  isActive={snapshot.activeThemeId === customizerTheme.manifest.id}
                  compact
                  onRunSdkCheck={() => runThemeCheck(customizerTheme.manifest.id)}
                  onQuickApply={async (next, message) => {
                    if (!canManageExtensions) return;
                    await kernel.updateThemeCustomizer(customizerTheme.manifest.id, next);
                    if (message) {
                      kernel.notify({
                        title: message.title,
                        description: message.description,
                        variant: 'success',
                      });
                    }
                  }}
                  onSave={async (next) => {
                    if (!canManageExtensions) return;
                    await kernel.updateThemeCustomizer(customizerTheme.manifest.id, next);
                    kernel.notify({
                      title: 'Theme customizer saved',
                      description: `Updated tokens for ${customizerTheme.manifest.name}.`,
                      variant: 'success',
                    });
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeTab === 'compliance' ? (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  SDK Contract Compliance Checker
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Validates manifests, SemVer apiVersion, templates, and dependency graphs against <code className="font-mono">@cmsvaldevra/sdk</code>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canManageExtensions}
                  onClick={() => void runSandboxLifecycleInstall()}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap disabled:opacity-40"
                >
                  Install Sandbox Extension
                </button>
                <button
                  type="button"
                  disabled={!canManageExtensions}
                  onClick={() => void runTransactionalRollbackSimulation()}
                  className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap disabled:opacity-40"
                >
                  Simulate Crash & Rollback
                </button>
                <button
                  type="button"
                  onClick={runInvalidContractSimulation}
                  className="rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                >
                  Test Broken Manifest
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {plugins.map((p) => (
                <button
                  key={p.manifest.id}
                  type="button"
                  onClick={() => runPluginCheck(p.manifest.id)}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Check Plugin: {p.manifest.id}
                </button>
              ))}
              {themes.map((t) => (
                <button
                  key={t.manifest.id}
                  type="button"
                  onClick={() => runThemeCheck(t.manifest.id)}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Check Theme: {t.manifest.id}
                </button>
              ))}
            </div>
          </div>

          {complianceReport ? (
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Compliance Report: <code className="font-mono">{complianceReport.targetId}</code>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Target type: {complianceReport.targetType} · Checked{' '}
                    {new Date(complianceReport.checkedAt).toLocaleTimeString()}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    complianceReport.valid ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {complianceReport.valid ? 'COMPLIANT' : 'FAILED CONTRACT'}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {complianceReport.items.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 py-3 text-xs">
                    {item.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : item.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-semibold text-slate-900">{item.label}</p>
                      <p className="mt-0.5 text-slate-600">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Standard Folder Structure Blueprints */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FolderTree className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Standard Plugin Folder Structure
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-slate-500">defineValdevraPlugin()</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {STANDARD_PLUGIN_STRUCTURE.map((item) => (
                  <li key={item.path} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-slate-900">{item.path}</code>
                      <span
                        className={`font-mono text-[11px] ${
                          item.required ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {item.required ? 'required' : 'optional'}
                      </span>
                    </div>
                    <p className="text-slate-600">{item.purpose}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FolderTree className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Standard Theme Folder Structure
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-slate-500">defineValdevraTheme()</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {STANDARD_THEME_STRUCTURE.map((item) => (
                  <li key={item.path} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-slate-900">{item.path}</code>
                      <span
                        className={`font-mono text-[11px] ${
                          item.required ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {item.required ? 'required' : 'optional'}
                      </span>
                    </div>
                    <p className="text-slate-600">{item.purpose}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* @cmsvaldevra/sdk Contract & API Reference */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-slate-700" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  @cmsvaldevra/sdk Standard API Surface
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-500">
                API v{STANDARD_SDK_REFERENCE.apiVersion}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-3 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-slate-900">Standard Action &amp; Filter Hooks</p>
                <div className="space-y-1 font-mono text-[11px] text-slate-600">
                  {STANDARD_SDK_REFERENCE.hooks.actions.map((h) => (
                    <div key={h}>action:{h}</div>
                  ))}
                  {STANDARD_SDK_REFERENCE.hooks.filters.map((h) => (
                    <div key={h}>filter:{h}</div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-slate-900">Mandatory Theme Slots &amp; UI Zones</p>
                <div className="space-y-1 font-mono text-[11px] text-slate-600">
                  {STANDARD_SDK_REFERENCE.slots.frontend.map((s) => (
                    <div key={s}>{s}</div>
                  ))}
                  {STANDARD_SDK_REFERENCE.slots.editor.map((s) => (
                    <div key={s}>{s}</div>
                  ))}
                  {STANDARD_SDK_REFERENCE.slots.admin.map((s) => (
                    <div key={s}>{s}</div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-slate-900">Required Templates &amp; Permissions</p>
                <div className="space-y-1 font-mono text-[11px] text-slate-600">
                  <div>
                    Templates: {STANDARD_SDK_REFERENCE.requiredThemeTemplates.join(', ')} (+{' '}
                    {STANDARD_SDK_REFERENCE.recommendedThemeTemplates.join(', ')})
                  </div>
                  <div>Menus: {STANDARD_SDK_REFERENCE.menuLocations.join(', ')}</div>
                  <div className="pt-1 text-slate-500">
                    Permissions ({STANDARD_SDK_REFERENCE.permissions.length}):{' '}
                    {STANDARD_SDK_REFERENCE.permissions.join(', ')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Standard Extension Starter Generator */}
          {(() => {
            const generatedFiles =
              scaffoldKind === 'plugin'
                ? generateStarterPluginFiles({
                    id: scaffoldId,
                    name: scaffoldName,
                    author: scaffoldAuthor,
                  })
                : generateStarterThemeFiles({
                    id: scaffoldId,
                    name: scaffoldName,
                    author: scaffoldAuthor,
                  });
            const safeIndex = Math.min(selectedFileIndex, Math.max(0, generatedFiles.length - 1));
            const activeFile = generatedFiles[safeIndex];

            return (
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Standard Extension Scaffold Generator
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Generate compliant starter module files strictly bound to{' '}
                      <code className="font-mono">@cmsvaldevra/sdk</code>.
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-md bg-slate-100 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setScaffoldKind('plugin');
                        setScaffoldId('valdevra-custom-addon');
                        setScaffoldName('Valdevra Custom Addon');
                        setSelectedFileIndex(0);
                      }}
                      className={`rounded px-3 py-1 font-semibold transition-colors ${
                        scaffoldKind === 'plugin'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Plugin Scaffold
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScaffoldKind('theme');
                        setScaffoldId('valdevra-custom-theme');
                        setScaffoldName('Valdevra Custom Theme');
                        setSelectedFileIndex(0);
                      }}
                      className={`rounded px-3 py-1 font-semibold transition-colors ${
                        scaffoldKind === 'theme'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Theme Scaffold
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700">Extension ID (kebab-case)</span>
                    <input
                      type="text"
                      value={scaffoldId}
                      onChange={(e) => setScaffoldId(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700">Display Name</span>
                    <input
                      type="text"
                      value={scaffoldName}
                      onChange={(e) => setScaffoldName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700">Author</span>
                    <input
                      type="text"
                      value={scaffoldAuthor}
                      onChange={(e) => setScaffoldAuthor(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
                  {generatedFiles.map((f, idx) => (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => setSelectedFileIndex(idx)}
                      className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors ${
                        idx === safeIndex
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {f.path}
                    </button>
                  ))}
                </div>

                {activeFile ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <code className="font-mono font-semibold text-slate-700">{activeFile.path}</code>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            void navigator.clipboard.writeText(activeFile.content);
                          }
                          setCopiedPath(activeFile.path);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedPath === activeFile.path ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copy File
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="max-h-80 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100">
                      {activeFile.content}
                    </pre>
                  </div>
                ) : null}
              </div>
            );
          })()}
        </div>
      ) : null}

      {activeTab === 'health' ? (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Service Registry ({registeredServices.length})
              </h2>
              {registeredServices.length === 0 ? (
                <p className="text-xs text-slate-500">No inter-plugin services registered.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {registeredServices.map((svc) => (
                    <li key={svc.key} className="flex items-center justify-between font-mono">
                      <span className="text-slate-900">{svc.key}</span>
                      <span className="text-slate-500">{svc.pluginId}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Active Hook Channels ({hookSummary.actions.length + hookSummary.filters.length})
              </h2>
              <div className="space-y-1 text-xs font-mono">
                {hookSummary.actions.map((a) => (
                  <div key={`a:${a.name}`} className="flex items-center justify-between text-slate-700">
                    <span>action:{a.name}</span>
                    <span className="tabular-nums text-slate-500">{a.count}</span>
                  </div>
                ))}
                {hookSummary.filters.map((f) => (
                  <div key={`f:${f.name}`} className="flex items-center justify-between text-slate-700">
                    <span>filter:{f.name}</span>
                    <span className="tabular-nums text-slate-500">{f.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Plugin Storage Buckets ({storageSummary.length})
              </h2>
              {storageSummary.length === 0 ? (
                <p className="text-xs text-slate-500">No plugin storage keys persisted yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs font-mono">
                  {storageSummary.map((bucket) => (
                    <li key={bucket.pluginId} className="flex items-center justify-between text-slate-700">
                      <span className="truncate">{bucket.pluginId}</span>
                      <span className="text-slate-500 shrink-0">
                        v{bucket.schemaVersion} · {bucket.keys.length} key(s)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Route Collision Detector ({snapshot.routeCollisions.length})
            </h2>
            {snapshot.routeCollisions.length === 0 ? (
              <p className="text-xs text-slate-600">
                Zero route path collisions detected across Admin and Public plugin routes.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {snapshot.routeCollisions.map((col) => (
                  <div key={`${col.surface}:${col.path}`} className="py-2.5">
                    <p className="font-mono font-semibold text-slate-900">
                      [{col.surface}] {col.path} → Winner: {col.winnerPlugin}
                    </p>
                    <p className="text-slate-500">
                      Shadowed: {col.shadowedIds.map((s) => `${s.pluginId} (p${s.priority})`).join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Kernel Diagnostic Stream ({snapshot.diagnostics.length})
              </h2>
              <span className="font-mono text-xs text-slate-500">
                Active Disposals: {kernel.disposal.getCount()}
              </span>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {snapshot.diagnostics.map((log) => (
                <div key={log.id} className="px-5 py-3 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-800">
                      [{log.level.toUpperCase()}] {log.source}
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-slate-700">{log.message}</p>
                  {log.details ? (
                    <p className="font-mono text-[11px] text-slate-500 break-words">{log.details}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
