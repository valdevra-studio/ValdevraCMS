import { z } from '@/src/valdevra/zodCompat';

export const coreCustomizerSchema = z.object({
  accentColor: z.string(),
  showSidebar: z.boolean(),
});

export type CoreCustomizer = z.infer<typeof coreCustomizerSchema>;

export const coreCustomizerDefaults: CoreCustomizer = {
  accentColor: '#0f172a',
  showSidebar: true,
};
