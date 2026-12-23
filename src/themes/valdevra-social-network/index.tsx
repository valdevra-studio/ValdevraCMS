import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { SOCIAL_THEME_ID, valdevraSocialNetworkManifest } from './manifest';
import { valdevraSocialNetworkTokens } from './tokens';
import {
  socialNetworkCustomizerDefaults,
  socialNetworkCustomizerSchema,
} from './customizer';
import { valdevraSocialNetworkTemplates } from './templates';

export {
  SOCIAL_THEME_ID,
  socialNetworkCustomizerDefaults,
  socialNetworkCustomizerSchema,
  valdevraSocialNetworkManifest,
  valdevraSocialNetworkTokens,
};

export const valdevraSocialNetworkTheme = defineValdevraTheme({
  manifest: valdevraSocialNetworkManifest,
  tokens: valdevraSocialNetworkTokens,
  customizer: {
    schema: socialNetworkCustomizerSchema,
    defaults: socialNetworkCustomizerDefaults,
  },
  templates: valdevraSocialNetworkTemplates,
});

export default valdevraSocialNetworkTheme;
