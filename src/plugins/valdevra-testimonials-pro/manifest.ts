import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraTestimonialsProManifest: ValdevraPluginManifest = {
  id: 'valdevra-testimonials-pro',
  name: 'Testimonials & Social Proof',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Verified customer testimonials and client quotes with grid, carousel, or compact stack layouts, star ratings, company attribution, inline block, and automatic content slot.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
