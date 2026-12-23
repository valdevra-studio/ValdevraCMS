import { z } from '@/src/valdevra/zodCompat';

export const vermilionPressCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['1040px', '1160px', '1280px']),
  gridColumns: z.enum(['1', '2']),
  showSidebar: z.boolean(),
  compactHeader: z.boolean(),
});

export type VermilionPressCustomizer = z.infer<typeof vermilionPressCustomizerSchema>;

export const vermilionPressCustomizerDefaults: VermilionPressCustomizer = {
  accentColor: '#b91c1c',
  containerWidth: '1160px',
  gridColumns: '2',
  showSidebar: true,
  compactHeader: false,
};
