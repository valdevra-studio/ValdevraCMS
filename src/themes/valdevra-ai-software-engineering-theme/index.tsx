import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { AI_ENG_THEME_ID, valdevraAiEngThemeManifest } from './manifest';
import { valdevraAiEngThemeTokens } from './tokens';
import {
  aiEngThemeCustomizerDefaults,
  aiEngThemeCustomizerSchema,
} from './customizer';
import { valdevraAiEngThemeTemplates } from './templates';

export {
  AI_ENG_THEME_ID,
  aiEngThemeCustomizerDefaults,
  aiEngThemeCustomizerSchema,
  valdevraAiEngThemeManifest,
  valdevraAiEngThemeTokens,
};

export const valdevraAiEngTheme = defineValdevraTheme({
  manifest: valdevraAiEngThemeManifest,
  tokens: valdevraAiEngThemeTokens,
  customizer: {
    schema: aiEngThemeCustomizerSchema,
    defaults: aiEngThemeCustomizerDefaults,
  },
  templates: valdevraAiEngThemeTemplates,
});

export default valdevraAiEngTheme;
