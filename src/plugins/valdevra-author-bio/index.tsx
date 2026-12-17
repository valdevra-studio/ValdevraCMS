import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraAuthorBioManifest } from './manifest';
import { authorBioSettingsConfig, type AuthorBioSettings } from './settings';
import { createAuthorBioSlot } from './components/AuthorBioCard';

export { valdevraAuthorBioManifest, authorBioSettingsConfig };

export const valdevraAuthorBioPlugin = defineValdevraPlugin<AuthorBioSettings>({
  manifest: valdevraAuthorBioManifest,
  settings: authorBioSettingsConfig,
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 15,
      Component: createAuthorBioSlot(ctx.getSettings),
    },
  ],
});

export default valdevraAuthorBioPlugin;
