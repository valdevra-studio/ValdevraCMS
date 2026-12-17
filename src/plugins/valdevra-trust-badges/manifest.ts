import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraTrustBadgesManifest: ValdevraPluginManifest = {
  id: 'valdevra-trust-badges',
  name: 'Trust Badges & Guarantee Bar',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Conversion-focused storefront credibility strip showcasing TLS encryption, money-back guarantees, fast dispatch assurance, verified support, and accepted payment methods.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
