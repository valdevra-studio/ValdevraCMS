import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraPromoPopupManifest: ValdevraPluginManifest = {
  id: 'valdevra-promo-popup',
  name: 'Promo Popup Modal Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Timed promotional popup modal with frequency capping, copyable discount voucher, optional corner trigger, inline CTA trigger block, and instant command palette preview.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
    'commands:register',
  ],
};
