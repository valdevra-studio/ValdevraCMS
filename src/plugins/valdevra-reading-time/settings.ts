import { z } from 'zod';
import { valdevraReadingTimeManifest } from './manifest';

export const readingTimeSettingsSchema = z.object({
  wordsPerMinute: z.number().int().min(100).max(400),
  showWordCount: z.boolean(),
  displayOnPages: z.boolean(),
});

export type ReadingTimeSettings = z.infer<typeof readingTimeSettingsSchema>;

export const readingTimeSettingsDefaults: ReadingTimeSettings = {
  wordsPerMinute: 220,
  showWordCount: true,
  displayOnPages: false,
};

export const readingTimeSettingsConfig = {
  id: valdevraReadingTimeManifest.id,
  title: 'Reading Time Configuration',
  description: 'Configure reading speed and visibility across pages and articles.',
  schema: readingTimeSettingsSchema,
  defaults: readingTimeSettingsDefaults,
};
