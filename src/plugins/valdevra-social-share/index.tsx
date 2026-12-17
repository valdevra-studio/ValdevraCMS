import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraSocialShareManifest } from './manifest';
import { socialShareSettingsConfig, type SocialShareSettings } from './settings';
import { createSocialShareSlot } from './components/SocialShareToolbar';

export { valdevraSocialShareManifest, socialShareSettingsConfig };

export const valdevraSocialSharePlugin = defineValdevraPlugin<SocialShareSettings>({
  manifest: valdevraSocialShareManifest,
  settings: socialShareSettingsConfig,
  slots: (api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 20,
      Component: createSocialShareSlot(api, ctx.getSettings),
    },
  ],
});

export default valdevraSocialSharePlugin;
