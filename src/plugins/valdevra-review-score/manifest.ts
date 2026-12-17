import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraReviewScoreManifest: ValdevraPluginManifest = {
  id: 'valdevra-review-score',
  name: 'Review Scorecard Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Studio Lab',
  description:
    'Independent Score & Criteria studio with animated gradient rating rings, aspect bars, 10 niche presets, sidebar gauges, and an inline Review Scorecard block.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read',
    'settings:read',
    'settings:write',
  ],
};
