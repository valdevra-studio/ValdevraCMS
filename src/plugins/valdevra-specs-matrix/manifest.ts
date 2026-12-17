import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraSpecsMatrixManifest: ValdevraPluginManifest = {
  id: 'valdevra-specs-matrix',
  name: 'Pros, Cons & Specs Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Studio Lab',
  description:
    'Independent Pros & Cons balance matrix and technical Key Specifications sheets with grid/table/card layouts, instant spec filtering, sidebar fact cards, and an inline Pros, Cons & Specs block.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read',
    'settings:read',
    'settings:write',
  ],
};
