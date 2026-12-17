import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraNordicSlateManifest } from './manifest';
import { valdevraNordicSlateTokens } from './tokens';
import {
  nordicSlateCustomizerDefaults,
  nordicSlateCustomizerSchema,
} from './customizer';
import { valdevraNordicSlateTemplates } from './templates';

export {
  nordicSlateCustomizerDefaults,
  nordicSlateCustomizerSchema,
  valdevraNordicSlateManifest,
  valdevraNordicSlateTokens,
};

export const valdevraNordicSlateTheme = defineValdevraTheme({
  manifest: valdevraNordicSlateManifest,
  tokens: valdevraNordicSlateTokens,
  customizer: {
    schema: nordicSlateCustomizerSchema,
    defaults: nordicSlateCustomizerDefaults,
  },
  templates: valdevraNordicSlateTemplates,
});

export default valdevraNordicSlateTheme;
