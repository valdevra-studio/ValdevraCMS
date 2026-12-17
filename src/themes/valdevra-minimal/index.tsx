import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraMinimalManifest } from './manifest';
import { valdevraMinimalTokens } from './tokens';
import { minimalCustomizerDefaults, minimalCustomizerSchema } from './customizer';
import { valdevraMinimalTemplates } from './templates';

export {
  minimalCustomizerDefaults,
  minimalCustomizerSchema,
  valdevraMinimalManifest,
  valdevraMinimalTokens,
};

export const valdevraMinimalTheme = defineValdevraTheme({
  manifest: valdevraMinimalManifest,
  tokens: valdevraMinimalTokens,
  customizer: {
    schema: minimalCustomizerSchema,
    defaults: minimalCustomizerDefaults,
  },
  templates: valdevraMinimalTemplates,
});

export default valdevraMinimalTheme;
