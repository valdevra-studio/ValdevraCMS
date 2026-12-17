import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraAtelierSerifManifest } from './manifest';
import { valdevraAtelierSerifTokens } from './tokens';
import {
  atelierSerifCustomizerDefaults,
  atelierSerifCustomizerSchema,
} from './customizer';
import { valdevraAtelierSerifTemplates } from './templates';

export {
  atelierSerifCustomizerDefaults,
  atelierSerifCustomizerSchema,
  valdevraAtelierSerifManifest,
  valdevraAtelierSerifTokens,
};

export const valdevraAtelierSerifTheme = defineValdevraTheme({
  manifest: valdevraAtelierSerifManifest,
  tokens: valdevraAtelierSerifTokens,
  customizer: {
    schema: atelierSerifCustomizerSchema,
    defaults: atelierSerifCustomizerDefaults,
  },
  templates: valdevraAtelierSerifTemplates,
});

export default valdevraAtelierSerifTheme;
