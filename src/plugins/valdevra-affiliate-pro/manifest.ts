import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraAffiliateProManifest: ValdevraPluginManifest = {
  id: 'valdevra-affiliate-pro',
  name: 'Affiliate & Header Link Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Studio Lab',
  description:
    'Independent affiliate partner links, quick header buy strip, multi-retailer price comparison tables, copyable coupon codes, disclosures, and an inline Affiliate Deal Box block.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'hooks:read',
    'settings:read',
    'settings:write',
  ],
};
