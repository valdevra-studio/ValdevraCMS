import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { LOADING_PAGE_PLUGIN_ID, valdevraLoadingPageManifest } from './manifest';
import {
  loadingPageSettingsConfig,
  type LoadingPageSettings,
} from './settings';
import { syncLoadingPageRuntime } from './runtime';
import { LoadingPageView } from './components/LoadingPageView';

export {
  LOADING_PAGE_PLUGIN_ID,
  valdevraLoadingPageManifest,
  loadingPageSettingsConfig,
};

export const valdevraLoadingPagePlugin = defineValdevraPlugin<LoadingPageSettings>({
  manifest: valdevraLoadingPageManifest,
  settings: loadingPageSettingsConfig,
  onActivate: (_api, ctx) => {
    syncLoadingPageRuntime({
      active: true,
      settings: ctx.getSettings(),
    });
  },
  onDeactivate: () => {
    syncLoadingPageRuntime({
      active: false,
    });
  },
  adminRoutes: (api, ctx) => [
    {
      id: 'loading-page-settings',
      path: '/admin/loading-page',
      title: 'Loading Page',
      priority: 48,
      Component: () => <LoadingPageView api={api} getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'loading-page-menu',
      label: 'Loading Page',
      path: '/admin/loading-page',
      group: 'Extensions',
      icon: 'Loader',
      order: 49,
    },
  ],
  commands: () => [
    {
      id: 'open-loading-page-settings',
      label: 'Open Loading Page Settings',
      group: 'Extensions',
      action: () => navigateValdevra('/admin/loading-page'),
    },
  ],
});

export default valdevraLoadingPagePlugin;
