import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Plug,
  ShieldCheck,
  Wand2,
  XCircle,
} from 'lucide-react';
import type { ValdevraComplianceReport } from '@cmsvaldevra/sdk';
import {
  getRequiredPluginIdsForTheme,
  getThemeRecipe,
  resolveThemeDependencyStatus,
} from '@/src/catalog/themeRecipes';
import { checkThemeCompliance } from '@/src/core/compliance';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import {
  cmsRoutes,
  resolveBackTarget,
  type RouteOriginKey,
} from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { ThemeSettingsStudio } from './ExtensionSettingsStudio';

interface ThemeSettingsPageProps {
  themeId: string;
  sectionId?: string;
  source: 'library' | 'catalog';
}

export function ThemeSettingsPage({
  themeId,
  sectionId,
  source,
}: ThemeSettingsPageProps) {
  const { kernel, snapshot } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const query = parseQueryString(navSearch);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [recipeBusy, setRecipeBusy] = useState<'install' | 'demo' | null>(null);
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);

  const theme = useMemo(() => {
    if (!kernel) return undefined;
    return kernel.getThemeById(themeId) ?? kernel.getCatalogThemeEntry(themeId)?.theme;
  }, [kernel, themeId]);

  if (!kernel || !snapshot) return null;

  const fallbackBack =
    source === 'catalog'
      ? { label: 'Theme Catalog', href: cmsRoutes.catalog('themes') }
      : { label: 'My Themes', href: cmsRoutes.themes() };
  const backTarget = resolveBackTarget(query.from, fallbackBack);
  const originKey = query.from as RouteOriginKey | undefined;

  if (!theme) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
        <button
          type="button"
          onClick={() => navigateWithValdevra(backTarget.href)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backTarget.label}</span>
        </button>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-slate-900">Theme Not Found</h1>
          <p className="text-sm text-slate-600">
            No installed or catalog theme matches <code className="font-mono text-xs">{themeId}</code>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigateWithValdevra(cmsRoutes.themes())}
            className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Open My Themes
          </button>
          <button
            type="button"
            onClick={() => navigateWithValdevra(cmsRoutes.catalog('themes'))}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Browse Theme Catalog
          </button>
        </div>
      </div>
    );
  }

  const canManage = kernel.can('settings:write');
  const inAccount = kernel.getUserThemeIds().includes(theme.manifest.id);
  const isActive = snapshot.activeThemeId === theme.manifest.id;
  const themeValues = snapshot.themeCustomizers[theme.manifest.id] ?? {};
  const recipe = getThemeRecipe(theme.manifest.id);
  const depStatus = resolveThemeDependencyStatus(
    theme.manifest.id,
    snapshot.enabledPlugins,
    snapshot.themeLinkedPlugins?.[theme.manifest.id] ?? []
  );

  const handleSectionChange = (nextSectionId: string) => {
    const nextUrl =
      source === 'catalog'
        ? cmsRoutes.catalogTheme(theme.manifest.id, nextSectionId, { from: originKey })
        : cmsRoutes.themeSettings(theme.manifest.id, nextSectionId, { from: originKey });
    navigateWithValdevra(nextUrl, { replace: true });
  };

  const handleInstallAllRecommended = async () => {
    const ids = getRequiredPluginIdsForTheme(theme.manifest.id);
    if (ids.length === 0) return;
    setRecipeBusy('install');
    try {
      await kernel.installRecommendedPluginsForTheme(theme.manifest.id, ids);
    } finally {
      setRecipeBusy(null);
    }
  };

  const handleInstallSingleDependency = async (pluginId: string) => {
    setBusyPluginId(pluginId);
    try {
      await kernel.activatePluginFromTheme(theme.manifest.id, pluginId);
    } finally {
      setBusyPluginId(null);
    }
  };

  const handleApplyDemo = async () => {
    if (!recipe) return;
    setRecipeBusy('demo');
    try {
      if (depStatus.missingRequiredIds.length > 0) {
        await kernel.installRecommendedPluginsForTheme(
          theme.manifest.id,
          depStatus.missingRequiredIds
        );
      }
      await kernel.applyThemeDemoConfig(
        theme.manifest.id,
        recipe.demoThemeCustomizer,
        recipe.demoPluginSettings
      );
    } finally {
      setRecipeBusy(null);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Dedicated Window Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateWithValdevra(backTarget.href)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to {backTarget.label}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {source === 'catalog' && inAccount ? (
              <button
                type="button"
                onClick={() =>
                  navigateWithValdevra(
                    cmsRoutes.themeSettings(theme.manifest.id, sectionId, { from: 'catalog-themes' })
                  )
                }
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Open in My Themes
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setComplianceReport(checkThemeCompliance(theme))}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SDK Check</span>
            </button>
            <button
              type="button"
              onClick={() => navigateWithValdevra(cmsRoutes.home())}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Site</span>
            </button>
            {!inAccount ? (
              <button
                type="button"
                disabled={!canManage}
                onClick={async () => {
                  await kernel.addThemeToAccount(theme.manifest.id);
                }}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Add to My Themes
              </button>
            ) : !isActive ? (
              <button
                type="button"
                disabled={!canManage}
                onClick={async () => {
                  await kernel.switchTheme(theme.manifest.id);
                }}
                className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Activate Theme
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {theme.manifest.name}
            </h1>
            {isActive ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                Active
              </span>
            ) : inAccount ? (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Installed
              </span>
            ) : (
              <span className="rounded bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                Catalog Preview
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 max-w-3xl">{theme.manifest.description}</p>
          <p className="font-mono text-[11px] text-slate-400 break-all">
            {theme.manifest.id} · v{theme.manifest.version} · API {theme.manifest.apiVersion} · by {theme.manifest.author}
          </p>
        </div>
      </div>

      {/* Inline Required Plugin Notice (if any missing) */}
      {isActive && depStatus.missingRequiredIds.length > 0 ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Plug className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-amber-950">
                  {depStatus.missingRequiredIds.length} Recommended Plugin
                  {depStatus.missingRequiredIds.length === 1 ? '' : 's'} Missing for {theme.manifest.name}
                </p>
                <p className="text-xs text-amber-900/90">
                  Install and connect them to unlock their live settings right inside this theme workspace.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canManage || recipeBusy !== null}
                onClick={() => void handleInstallAllRecommended()}
                className="rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950 disabled:opacity-45 cursor-pointer"
              >
                {recipeBusy === 'install' ? 'Installing...' : 'Install All Required'}
              </button>
              {recipe ? (
                <button
                  type="button"
                  disabled={!canManage || recipeBusy !== null}
                  onClick={() => void handleApplyDemo()}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-45 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{recipeBusy === 'demo' ? 'Applying...' : 'Apply Demo Preset'}</span>
                </button>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {depStatus.missingRequiredIds.map((pid) => {
              const pObj = kernel.getPluginById(pid) ?? kernel.getCatalogPluginEntry(pid)?.plugin;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={!canManage || busyPluginId !== null}
                  onClick={() => void handleInstallSingleDependency(pid)}
                  className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-45 cursor-pointer"
                >
                  <span>+ {pObj?.manifest.name ?? pid}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Inline Compliance Report */}
      {complianceReport ? (
        <div
          className={`rounded-lg border p-4 text-xs space-y-2 ${
            complianceReport.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {complianceReport.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
              )}
              SDK Contract Audit: {complianceReport.targetId} (
              {complianceReport.valid ? 'COMPLIANT' : 'FAILED'})
            </span>
            <button
              type="button"
              onClick={() => setComplianceReport(null)}
              className="underline text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 pt-1">
            {complianceReport.items.map((item) => (
              <div key={item.id} className="flex items-start gap-2">
                {item.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="font-medium">{item.label}</p>
                  <p className="opacity-85 break-words">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Full-Page Responsive Theme Settings Workspace */}
      <ThemeSettingsStudio
        theme={theme}
        values={themeValues}
        canManage={canManage}
        isActive={isActive}
        inAccount={inAccount}
        fullPage
        initialSectionId={sectionId}
        onSectionChange={handleSectionChange}
        onSave={async (next) => {
          await kernel.updateThemeCustomizer(theme.manifest.id, next);
          kernel.notify({ title: `${theme.manifest.name} settings saved`, variant: 'success' });
        }}
        onQuickApply={async (next, msg) => {
          await kernel.updateThemeCustomizer(theme.manifest.id, next);
          if (msg) {
            kernel.notify({ title: msg.title, description: msg.description, variant: 'success' });
          }
        }}
        onActivate={async () => {
          await kernel.switchTheme(theme.manifest.id);
        }}
        onAddToAccount={async () => {
          await kernel.addThemeToAccount(theme.manifest.id);
        }}
        onRunSdkCheck={() => setComplianceReport(checkThemeCompliance(theme))}
      />
    </div>
  );
}
