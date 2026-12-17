import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraSwissGridManifest } from './manifest';
import { valdevraSwissGridTokens } from './tokens';
import {
  swissGridCustomizerDefaults,
  swissGridCustomizerSchema,
} from './customizer';
import { valdevraSwissGridTemplates } from './templates';

export {
  swissGridCustomizerDefaults,
  swissGridCustomizerSchema,
  valdevraSwissGridManifest,
  valdevraSwissGridTokens,
};

export const valdevraSwissGridTheme = defineValdevraTheme({
  manifest: valdevraSwissGridManifest,
  tokens: valdevraSwissGridTokens,
  customizer: {
    schema: swissGridCustomizerSchema,
    defaults: swissGridCustomizerDefaults,
  },
  templates: valdevraSwissGridTemplates,
});

export default valdevraSwissGridTheme;
