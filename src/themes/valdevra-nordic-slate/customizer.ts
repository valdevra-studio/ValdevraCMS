import { z } from '@/src/valdevra/zodCompat';

export const nordicSlateCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['1040px', '1180px', '1280px']),
  gridColumns: z.enum(['1', '2']),
  showSidebar: z.boolean(),
  compactHeader: z.boolean(),
});

export type NordicSlateCustomizer = z.infer<typeof nordicSlateCustomizerSchema>;

export const nordicSlateCustomizerDefaults: NordicSlateCustomizer = {
  accentColor: '#0369a1',
  containerWidth: '1180px',
  gridColumns: '2',
  showSidebar: true,
  compactHeader: true,
};
