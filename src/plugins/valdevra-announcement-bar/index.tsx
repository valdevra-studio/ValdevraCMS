import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraAnnouncementBarManifest } from './manifest';
import { announcementBarSettingsConfig, type AnnouncementBarSettings } from './settings';
import { createAnnouncementBannerSlot } from './components/AnnouncementBanner';

export { valdevraAnnouncementBarManifest, announcementBarSettingsConfig };

export const valdevraAnnouncementBarPlugin = defineValdevraPlugin<AnnouncementBarSettings>({
  manifest: valdevraAnnouncementBarManifest,
  settings: announcementBarSettingsConfig,
  slots: (api, ctx) => [
    {
      slotName: 'frontend.header',
      priority: 10,
      Component: createAnnouncementBannerSlot(api, ctx.getSettings),
    },
  ],
});

export default valdevraAnnouncementBarPlugin;
