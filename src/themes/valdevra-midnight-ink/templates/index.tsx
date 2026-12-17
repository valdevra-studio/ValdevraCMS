import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import { createPresetThemeTemplates } from '../../shared/createPresetTheme';
import { valdevraMidnightInkManifest } from '../manifest';

export const valdevraMidnightInkTemplates: ValdevraThemeTemplates = createPresetThemeTemplates({
  themeName: valdevraMidnightInkManifest.name,
  editionLabel: 'Midnight Ink',
});
