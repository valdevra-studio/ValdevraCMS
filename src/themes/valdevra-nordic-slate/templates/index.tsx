import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import { createPresetThemeTemplates } from '../../shared/createPresetTheme';
import { valdevraNordicSlateManifest } from '../manifest';

export const valdevraNordicSlateTemplates: ValdevraThemeTemplates = createPresetThemeTemplates({
  themeName: valdevraNordicSlateManifest.name,
  editionLabel: 'Nordic Docs',
});
