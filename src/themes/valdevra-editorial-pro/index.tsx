import { defineValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraEditorialProManifest } from './manifest';
import { valdevraEditorialProTokens } from './tokens';
import {
  editorialProCustomizerDefaults,
  editorialProCustomizerSchema,
} from './customizer';
import { valdevraEditorialProTemplates } from './templates';

export {
  editorialProCustomizerDefaults,
  editorialProCustomizerSchema,
  valdevraEditorialProManifest,
  valdevraEditorialProTokens,
};

export const valdevraEditorialProTheme = defineValdevraTheme({
  manifest: valdevraEditorialProManifest,
  tokens: valdevraEditorialProTokens,
  customizer: {
    schema: editorialProCustomizerSchema,
    defaults: editorialProCustomizerDefaults,
  },
  templates: valdevraEditorialProTemplates,
});

export default valdevraEditorialProTheme;
