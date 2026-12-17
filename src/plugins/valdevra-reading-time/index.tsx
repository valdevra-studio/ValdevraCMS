import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraReadingTimeManifest } from './manifest';
import { readingTimeSettingsConfig, type ReadingTimeSettings } from './settings';
import {
  createReadingTimeBeforeContentSlot,
  createReadingTimeEditorToolbarSlot,
} from './components/ReadingTimeSlots';

export { valdevraReadingTimeManifest, readingTimeSettingsConfig };

export const valdevraReadingTimePlugin = defineValdevraPlugin<ReadingTimeSettings>({
  manifest: valdevraReadingTimeManifest,
  settings: readingTimeSettingsConfig,
  slots: (_api, ctx) => [
    {
      slotName: 'editor.toolbar',
      priority: 10,
      Component: createReadingTimeEditorToolbarSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.beforeContent',
      priority: 10,
      Component: createReadingTimeBeforeContentSlot(ctx.getSettings),
    },
  ],
});

export default valdevraReadingTimePlugin;
