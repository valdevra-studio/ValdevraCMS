import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraFaqAccordionManifest: ValdevraPluginManifest = {
  id: 'valdevra-faq-accordion',
  name: 'FAQ Accordion & Help Base',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Searchable, accessible FAQ accordion and customer knowledge base with category filters, single or multi-expand modes, inline editor block, and optional article footer slot.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
