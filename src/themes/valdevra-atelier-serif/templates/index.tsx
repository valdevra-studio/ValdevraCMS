import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import { createPresetThemeTemplates } from '../../shared/createPresetTheme';
import { valdevraAtelierSerifManifest } from '../manifest';

export const valdevraAtelierSerifTemplates: ValdevraThemeTemplates = createPresetThemeTemplates({
  themeName: valdevraAtelierSerifManifest.name,
  editionLabel: 'Atelier Journal',
});
