import { z } from '@/src/valdevra/zodCompat';

export const swissGridCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['1040px', '1200px', '1280px']),
  gridColumns: z.enum(['1', '2']),
  showSidebar: z.boolean(),
  compactHeader: z.boolean(),
});

export type SwissGridCustomizer = z.infer<typeof swissGridCustomizerSchema>;

export const swissGridCustomizerDefaults: SwissGridCustomizer = {
  accentColor: '#dc2626',
  containerWidth: '1200px',
  gridColumns: '2',
  showSidebar: true,
  compactHeader: false,
};
