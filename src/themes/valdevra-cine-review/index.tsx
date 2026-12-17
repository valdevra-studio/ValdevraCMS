import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import {
  cineReviewCustomizerDefaults,
  cineReviewCustomizerSchema,
} from './customizer';
import { valdevraCineReviewManifest } from './manifest';
import { valdevraCineReviewTemplates } from './templates';
import { valdevraCineReviewTokens } from './tokens';

export {
  cineReviewCustomizerDefaults,
  cineReviewCustomizerSchema,
  valdevraCineReviewManifest,
  valdevraCineReviewTokens,
};

export const valdevraCineReviewTheme = defineValdevraTheme({
  manifest: valdevraCineReviewManifest,
  tokens: valdevraCineReviewTokens,
  customizer: {
    schema: cineReviewCustomizerSchema,
    defaults: cineReviewCustomizerDefaults,
  },
  templates: valdevraCineReviewTemplates,
});

export default valdevraCineReviewTheme;
