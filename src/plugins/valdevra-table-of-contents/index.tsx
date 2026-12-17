import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraTocManifest } from './manifest';
import { tocSettingsConfig, type TocSettings } from './settings';
import { createTocSidebarWidget } from './components/TocSidebarWidget';

export { valdevraTocManifest, tocSettingsConfig };

export const valdevraTocPlugin = defineValdevraPlugin<TocSettings>({
  manifest: valdevraTocManifest,
  settings: tocSettingsConfig,
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.sidebar',
      priority: 10,
      Component: createTocSidebarWidget(ctx.getSettings),
    },
  ],
});

export default valdevraTocPlugin;
