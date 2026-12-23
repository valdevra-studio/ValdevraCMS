import { z } from '@/src/valdevra/zodCompat';

export const editorialProCustomizerSchema = z.object({
  accentColor: z.string().min(4).describe('Primary editorial accent color'),
  colorMode: z.enum(['paper', 'gallery', 'ink']).describe('Surface palette mode'),
  containerWidth: z.enum(['1040px', '1200px', '1280px']).describe('Max layout container width'),
  frontPageLayout: z
    .enum(['broadsheet', 'curatorial', 'minimal'])
    .describe('Homepage monograph hero style'),
  showSidebar: z.boolean().describe('Show 30% editorial sidebar and plugin widget zone'),
  showEditionRibbon: z.boolean().describe('Show live edition summary strip below hero'),
  showDropCaps: z.boolean().describe('Render literary drop caps on lead paragraphs'),
  showReadingProgress: z.boolean().describe('Show scroll reading progress bar on articles and pages'),
  heroActionLabel: z.string().min(1).describe('Primary homepage CTA button label'),
});

export type EditorialProCustomizer = z.infer<typeof editorialProCustomizerSchema>;

export const editorialProCustomizerDefaults: EditorialProCustomizer = {
  accentColor: '#1E3A8A',
  colorMode: 'paper',
  containerWidth: '1200px',
  frontPageLayout: 'broadsheet',
  showSidebar: true,
  showEditionRibbon: true,
  showDropCaps: true,
  showReadingProgress: true,
  heroActionLabel: 'Browse Dispatches',
};
