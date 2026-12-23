import { z } from '@/src/valdevra/zodCompat';

export const obsidianCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['1040px', '1160px', '1280px']),
  showSidebar: z.boolean(),
  compactHeader: z.boolean(),
});

export type ObsidianCustomizer = z.infer<typeof obsidianCustomizerSchema>;

export const obsidianCustomizerDefaults: ObsidianCustomizer = {
  accentColor: '#38bdf8',
  containerWidth: '1160px',
  showSidebar: true,
  compactHeader: false,
};
