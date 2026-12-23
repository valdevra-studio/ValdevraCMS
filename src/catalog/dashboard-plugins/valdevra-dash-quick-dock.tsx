import React from 'react';
import { Files, Image as ImageIcon, Navigation, Palette, Sliders, Zap } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  heading: z.string().min(2).max(60),
  showMediaShortcut: z.boolean(),
  showMenusShortcut: z.boolean(),
  showThemeShortcut: z.boolean(),
});

export type QuickDockSettings = z.infer<typeof settingsSchema>;

const quickDockSettings = definePluginSettings({
  id: 'valdevra-dash-quick-dock',
  title: 'Quick Actions Command Dock',
  description: 'Customize shortcuts shown in the dashboard quick-actions widget.',
  schema: settingsSchema,
  defaults: {
    heading: 'Quick Actions',
    showMediaShortcut: true,
    showMenusShortcut: true,
    showThemeShortcut: true,
  },
});

function createQuickDockWidget(api: ValdevraPluginAPI) {
  return function QuickDockWidget() {
    const [cfg, setCfg] = React.useState<QuickDockSettings>(quickDockSettings.defaults);

    React.useEffect(() => {
      let alive = true;
      void api.settings.get<QuickDockSettings>().then((val) => {
        if (alive && val) setCfg({ ...quickDockSettings.defaults, ...val });
      });
      return () => {
        alive = false;
      };
    }, []);

    const actions = [
      { label: 'Content Engine', href: '/admin/content', icon: Files, show: true },
      { label: 'Media Library', href: '/admin/media', icon: ImageIcon, show: cfg.showMediaShortcut },
      { label: 'Menus', href: '/admin/menus', icon: Navigation, show: cfg.showMenusShortcut },
      { label: 'Dashboard Theme', href: '/admin/dashboard-theme', icon: Sliders, show: cfg.showThemeShortcut },
      { label: 'Website Themes', href: '/admin/themes', icon: Palette, show: cfg.showThemeShortcut },
    ].filter((a) => a.show);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">{cfg.heading}</h3>
        </div>
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.href}
                type="button"
                onClick={() => api.routes.navigate(action.href)}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 text-left min-h-9"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };
}

export const valdevraDashQuickDockPlugin = defineValdevraPlugin<QuickDockSettings>({
  manifest: {
    id: 'valdevra-dash-quick-dock',
    name: 'Quick Actions Command Dock',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Provides a configurable grid of high-frequency CMS shortcuts tailored to your active dashboard workflow.',
    permissions: ['ui:slots', 'content:read', 'commands:register', 'settings:read', 'settings:write', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'none',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: quickDockSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 12,
      Component: createQuickDockWidget(api),
    },
  ],
  commands: (api) => [
    {
      id: 'open-dashboard-theme-config',
      label: 'Configure Active Dashboard Theme',
      group: 'Appearance',
      action: () => api.routes.navigate('/admin/dashboard-theme'),
    },
  ],
});

export default valdevraDashQuickDockPlugin;
