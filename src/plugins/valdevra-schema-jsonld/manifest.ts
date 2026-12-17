import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraSchemaJsonLdManifest: ValdevraPluginManifest = {
  id: 'valdevra-schema-jsonld',
  name: 'JSON-LD Structured Data',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra SEO Lab',
  description: 'Registers a Structured Data admin page and Schema.org metadata generator.',
  permissions: ['routes:admin', 'ui:menus', 'ui:slots', 'hooks:read', 'settings:read', 'settings:write'],
};
