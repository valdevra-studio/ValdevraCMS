import { z } from '@/src/valdevra/zodCompat';

export const minimalCustomizerSchema = z.object({
  accentColor: z.string(),
  containerWidth: z.enum(['960px', '1120px', '1280px']),
  showSidebar: z.boolean(),
  heroLayout: z.enum(['split', 'editorial']),
});

export type MinimalCustomizer = z.infer<typeof minimalCustomizerSchema>;

export const minimalCustomizerDefaults: MinimalCustomizer = {
  accentColor: '#1d4ed8',
  containerWidth: '1120px',
  showSidebar: true,
  heroLayout: 'split',
};
