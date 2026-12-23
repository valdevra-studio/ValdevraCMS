import { z } from '@/src/valdevra/zodCompat';
import { valdevraReadingTimeManifest } from './manifest';

export const readingTimeSettingsSchema = z.object({
  wordsPerMinute: z.number().int().min(100).max(400),
  showWordCount: z.boolean(),
  displayOnPages: z.boolean(),
  showProgressBar: z.boolean().describe('Show a thin accent scroll reading progress bar along the top of the viewport.'),
  progressBarHeightPx: z.number().int().min(2).max(6).describe('Height in pixels for the reading progress indicator bar.'),
});

export type ReadingTimeSettings = z.infer<typeof readingTimeSettingsSchema>;

export const readingTimeSettingsDefaults: ReadingTimeSettings = {
  wordsPerMinute: 220,
  showWordCount: true,
  displayOnPages: false,
  showProgressBar: true,
  progressBarHeightPx: 3,
};

export const readingTimeSettingsConfig = {
  id: valdevraReadingTimeManifest.id,
  title: 'Reading Time Configuration',
  description: 'Configure reading speed, scroll progress bar, and visibility across pages and articles.',
  schema: readingTimeSettingsSchema,
  defaults: readingTimeSettingsDefaults,
};
