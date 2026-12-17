import type { ValdevraThemeTemplates } from '@cmsvaldevra/sdk';
import { createPresetThemeTemplates } from '../../shared/createPresetTheme';
import { valdevraSwissGridManifest } from '../manifest';

export const valdevraSwissGridTemplates: ValdevraThemeTemplates = createPresetThemeTemplates({
  themeName: valdevraSwissGridManifest.name,
  editionLabel: 'Swiss Grid Edition',
});
