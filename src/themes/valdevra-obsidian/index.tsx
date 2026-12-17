import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraObsidianManifest } from './manifest';
import { valdevraObsidianTokens } from './tokens';
import { obsidianCustomizerDefaults, obsidianCustomizerSchema } from './customizer';
import { valdevraObsidianTemplates } from './templates';

export {
  obsidianCustomizerDefaults,
  obsidianCustomizerSchema,
  valdevraObsidianManifest,
  valdevraObsidianTokens,
};

export const valdevraObsidianTheme = defineValdevraTheme({
  manifest: valdevraObsidianManifest,
  tokens: valdevraObsidianTokens,
  customizer: {
    schema: obsidianCustomizerSchema,
    defaults: obsidianCustomizerDefaults,
  },
  templates: valdevraObsidianTemplates,
});

export default valdevraObsidianTheme;
