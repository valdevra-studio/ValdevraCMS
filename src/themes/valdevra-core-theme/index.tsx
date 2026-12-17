import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraCoreThemeManifest } from './manifest';
import { valdevraCoreThemeTokens } from './tokens';
import { coreCustomizerDefaults, coreCustomizerSchema } from './customizer';
import { valdevraCoreThemeTemplates } from './templates';

export {
  coreCustomizerDefaults,
  coreCustomizerSchema,
  valdevraCoreThemeManifest,
  valdevraCoreThemeTokens,
};

export const valdevraCoreTheme = defineValdevraTheme({
  manifest: valdevraCoreThemeManifest,
  tokens: valdevraCoreThemeTokens,
  customizer: {
    schema: coreCustomizerSchema,
    defaults: coreCustomizerDefaults,
  },
  templates: valdevraCoreThemeTemplates,
});

export default valdevraCoreTheme;
