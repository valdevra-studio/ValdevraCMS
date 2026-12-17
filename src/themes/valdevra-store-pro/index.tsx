import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraStoreProManifest } from './manifest';
import { valdevraStoreProTokens } from './tokens';
import {
  storeProCustomizerDefaults,
  storeProCustomizerSchema,
} from './customizer';
import { valdevraStoreProTemplates } from './templates';

export {
  storeProCustomizerDefaults,
  storeProCustomizerSchema,
  valdevraStoreProManifest,
  valdevraStoreProTokens,
};

export const valdevraStoreProTheme = defineValdevraTheme({
  manifest: valdevraStoreProManifest,
  tokens: valdevraStoreProTokens,
  customizer: {
    schema: storeProCustomizerSchema,
    defaults: storeProCustomizerDefaults,
  },
  templates: valdevraStoreProTemplates,
});

export default valdevraStoreProTheme;
