import { z } from '@/src/valdevra/zodCompat';

export const midnightInkCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['1040px', '1160px', '1280px']),
  gridColumns: z.enum(['1', '2']),
  showSidebar: z.boolean(),
  compactHeader: z.boolean(),
});

export type MidnightInkCustomizer = z.infer<typeof midnightInkCustomizerSchema>;

export const midnightInkCustomizerDefaults: MidnightInkCustomizer = {
  accentColor: '#f59e0b',
  containerWidth: '1160px',
  gridColumns: '2',
  showSidebar: true,
  compactHeader: false,
};
