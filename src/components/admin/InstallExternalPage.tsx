import React from 'react';
import { ArrowLeft } from '@/src/valdevra/iconsReact';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveProjectBackTarget } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { InstallExternalModal } from './InstallExternalModal';

interface InstallExternalPageProps {
  expectedKind: 'plugin' | 'theme';
}

export function InstallExternalPage({ expectedKind }: InstallExternalPageProps) {
  const { kernel, activeProjectId } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const query = parseQueryString(navSearch);

  const fromProjectId = activeProjectId || query.fromProjectId?.trim() || null;

  const fallbackBack = fromProjectId
    ? expectedKind === 'theme'
      ? { label: 'Project Themes', href: cmsRoutes.projectThemes(fromProjectId) }
      : { label: 'Project Plugins', href: cmsRoutes.projectPlugins(fromProjectId) }
    : expectedKind === 'theme'
      ? { label: 'My Themes', href: cmsRoutes.themes() }
      : { label: 'My Plugins', href: cmsRoutes.plugins() };
  const backTarget = resolveProjectBackTarget(query.from, fromProjectId, fallbackBack);

  return (
    <div className="space-y-5 min-w-0 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateWithValdevra(backTarget.href)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backTarget.label}</span>
        </button>
      </div>

      <InstallExternalModal
        open
        variant="page"
        expectedKind={expectedKind}
        onClose={() => navigateWithValdevra(backTarget.href)}
        onInstalled={(res) => {
          kernel?.notify({
            title: res.upgradedFrom
              ? `Upgraded ${res.kind} "${res.id}" to v${res.version}`
              : `Installed external ${res.kind} "${res.id}"`,
            variant: 'success',
          });
          navigateWithValdevra(
            fromProjectId
              ? res.kind === 'theme'
                ? cmsRoutes.projectThemeSettings(fromProjectId, res.id)
                : cmsRoutes.projectPluginSettings(fromProjectId, res.id)
              : res.kind === 'theme'
                ? cmsRoutes.themeSettings(res.id, undefined, { from: 'themes' })
                : cmsRoutes.pluginSettings(res.id, undefined, { from: 'plugins' })
          );
        }}
      />
    </div>
  );
}
