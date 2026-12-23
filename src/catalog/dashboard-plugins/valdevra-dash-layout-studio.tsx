import React, { useEffect, useState } from 'react';
import { Sliders, Sparkles } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  bannerTitle: z.string().min(2).max(80),
  bannerMessage: z.string().min(2).max(200),
  showConfigureLink: z.boolean(),
});

export type LayoutStudioSettings = z.infer<typeof settingsSchema>;

const layoutStudioSettings = definePluginSettings({
  id: 'valdevra-dash-layout-studio',
  title: 'Dashboard Layout Studio',
  description: 'Add a customizable workspace notice card and direct link to Dashboard Theme settings.',
  schema: settingsSchema,
  defaults: {
    bannerTitle: 'Workspace Configured',
    bannerMessage:
      'Customize navigation style, density, widgets, and light or dark mode from Dashboard Theme settings.',
    showConfigureLink: true,
  },
});

function createLayoutStudioWidget(api: ValdevraPluginAPI) {
  return function LayoutStudioWidget() {
    const [cfg, setCfg] = useState<LayoutStudioSettings>(layoutStudioSettings.defaults);

    useEffect(() => {
      let alive = true;
      void api.settings.get<LayoutStudioSettings>().then((val) => {
        if (alive && val) setCfg({ ...layoutStudioSettings.defaults, ...val });
      });
      return () => {
        alive = false;
      };
    }, []);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 truncate">{cfg.bannerTitle}</h3>
          </div>
          {cfg.showConfigureLink ? (
            <button
              type="button"
              onClick={() => api.routes.navigate('/admin/dashboard-theme')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 shrink-0 whitespace-nowrap"
            >
              <Sliders className="h-3 w-3" aria-hidden="true" />
              Configure
            </button>
          ) : null}
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">{cfg.bannerMessage}</p>
      </div>
    );
  };
}

export const valdevraDashLayoutStudioPlugin = defineValdevraPlugin<LayoutStudioSettings>({
  manifest: {
    id: 'valdevra-dash-layout-studio',
    name: 'Dashboard Layout Studio',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Adds a customizable workspace focus banner and direct shortcut to the Dashboard Theme configurator.',
    permissions: ['ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'none',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: layoutStudioSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 8,
      Component: createLayoutStudioWidget(api),
    },
  ],
});

export default valdevraDashLayoutStudioPlugin;
