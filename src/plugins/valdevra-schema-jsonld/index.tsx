import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraSchemaJsonLdManifest } from './manifest';
import { schemaJsonLdSettingsConfig, type SchemaJsonLdSettings } from './settings';
import {
  createSchemaOrgAdminPage,
  createSchemaOrgHeadSlot,
} from './components/SchemaOrgComponents';

export { valdevraSchemaJsonLdManifest, schemaJsonLdSettingsConfig };

export const valdevraSchemaJsonLdPlugin = defineValdevraPlugin<SchemaJsonLdSettings>({
  manifest: valdevraSchemaJsonLdManifest,
  settings: schemaJsonLdSettingsConfig,
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.head',
      priority: 10,
      Component: createSchemaOrgHeadSlot(ctx.getSettings),
    },
  ],
  adminRoutes: (api, ctx) => [
    {
      id: 'schema-org-admin',
      path: '/admin/schema-org',
      title: 'Structured Data',
      priority: 20,
      Component: createSchemaOrgAdminPage(api, ctx.getSettings),
    },
  ],
  adminMenus: [
    {
      id: 'schema-org-menu',
      label: 'Structured Data',
      path: '/admin/schema-org',
      group: 'Extensions',
      icon: 'ShieldCheck',
      order: 35,
    },
  ],
});

export default valdevraSchemaJsonLdPlugin;
