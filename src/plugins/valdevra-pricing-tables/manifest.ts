import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraPricingTablesManifest: ValdevraPluginManifest = {
  id: 'valdevra-pricing-tables',
  name: 'Pricing Tables & Plans Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Multi-tier SaaS and service pricing matrices with interactive Monthly/Annual billing toggle, automatic annual savings calculation, featured tier highlight, inline block, and direct cart handoff.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
