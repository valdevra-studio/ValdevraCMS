import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraFormBuilderManifest } from './manifest';
import { formBuilderSettingsConfig, type FormBuilderSettings } from './settings';
import { FormBuilderView } from './components/FormBuilderView';

export { valdevraFormBuilderManifest, formBuilderSettingsConfig };

export const valdevraFormBuilderPlugin = defineValdevraPlugin<FormBuilderSettings>({
  manifest: valdevraFormBuilderManifest,
  settings: formBuilderSettingsConfig,
  adminRoutes: (_api, ctx) => [
    {
      id: 'form-builder-page',
      path: '/admin/form-builder',
      title: 'Form Builder',
      priority: 41,
      Component: () => <FormBuilderView getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'form-builder-menu',
      label: 'Form Builder',
      path: '/admin/form-builder',
      group: 'Extensions',
      icon: 'ClipboardList',
      order: 42,
    },
  ],
  commands: () => [
    {
      id: 'open-form-builder',
      label: 'Open Valdevra Form Builder',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath('valdevra-form-builder', 'form-builder-page', '/admin/form-builder')
        ),
    },
  ],
});

export default valdevraFormBuilderPlugin;
