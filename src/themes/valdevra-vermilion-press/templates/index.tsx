import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import { createPresetThemeTemplates } from '../../shared/createPresetTheme';
import { valdevraVermilionPressManifest } from '../manifest';

export const valdevraVermilionPressTemplates: ValdevraThemeTemplates = createPresetThemeTemplates({
  themeName: valdevraVermilionPressManifest.name,
  editionLabel: 'Broadsheet Press',
});
