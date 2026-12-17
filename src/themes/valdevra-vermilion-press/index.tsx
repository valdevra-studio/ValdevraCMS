import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraVermilionPressManifest } from './manifest';
import { valdevraVermilionPressTokens } from './tokens';
import {
  vermilionPressCustomizerDefaults,
  vermilionPressCustomizerSchema,
} from './customizer';
import { valdevraVermilionPressTemplates } from './templates';

export {
  vermilionPressCustomizerDefaults,
  vermilionPressCustomizerSchema,
  valdevraVermilionPressManifest,
  valdevraVermilionPressTokens,
};

export const valdevraVermilionPressTheme = defineValdevraTheme({
  manifest: valdevraVermilionPressManifest,
  tokens: valdevraVermilionPressTokens,
  customizer: {
    schema: vermilionPressCustomizerSchema,
    defaults: vermilionPressCustomizerDefaults,
  },
  templates: valdevraVermilionPressTemplates,
});

export default valdevraVermilionPressTheme;
