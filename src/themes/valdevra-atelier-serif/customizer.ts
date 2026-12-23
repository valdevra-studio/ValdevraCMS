import { z } from '@/src/valdevra/zodCompat';

export const atelierSerifCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['960px', '1080px', '1200px']),
  gridColumns: z.enum(['1', '2']),
  showSidebar: z.boolean(),
  compactHeader: z.boolean(),
});

export type AtelierSerifCustomizer = z.infer<typeof atelierSerifCustomizerSchema>;

export const atelierSerifCustomizerDefaults: AtelierSerifCustomizer = {
  accentColor: '#14532d',
  containerWidth: '1080px',
  gridColumns: '1',
  showSidebar: true,
  compactHeader: false,
};
