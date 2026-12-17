import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraMidnightInkManifest } from './manifest';
import { valdevraMidnightInkTokens } from './tokens';
import {
  midnightInkCustomizerDefaults,
  midnightInkCustomizerSchema,
} from './customizer';
import { valdevraMidnightInkTemplates } from './templates';

export {
  midnightInkCustomizerDefaults,
  midnightInkCustomizerSchema,
  valdevraMidnightInkManifest,
  valdevraMidnightInkTokens,
};

export const valdevraMidnightInkTheme = defineValdevraTheme({
  manifest: valdevraMidnightInkManifest,
  tokens: valdevraMidnightInkTokens,
  customizer: {
    schema: midnightInkCustomizerSchema,
    defaults: midnightInkCustomizerDefaults,
  },
  templates: valdevraMidnightInkTemplates,
});

export default valdevraMidnightInkTheme;
