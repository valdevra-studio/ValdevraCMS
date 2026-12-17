import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCommerceProManifest: ValdevraPluginManifest = {
  id: 'valdevra-commerce-pro',
  name: 'Valdevra Commerce Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Modular online storefront plugin for any theme with slide-over shopping bag, quantity & variant selector, promo coupon codes, wishlist saving, simulated checkout receipts, product buy boxes, and an orders ledger widget.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'settings:read',
    'settings:write',
    'hooks:read',
    'commands:register',
  ],
};
