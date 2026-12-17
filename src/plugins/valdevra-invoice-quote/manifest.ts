import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraInvoiceQuoteManifest: ValdevraPluginManifest = {
  id: 'valdevra-invoice-quote',
  name: 'Instant Quote & Estimator',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Interactive project & service cost calculator with quantity slider, add-on packages, tax computation, saved QTE- estimate records, inline block, and admin pipeline widget.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
