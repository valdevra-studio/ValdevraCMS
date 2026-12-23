import { z } from '@/src/valdevra/zodCompat';
import { valdevraSpecsMatrixManifest } from './manifest';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const specsMatrixSettingsSchema = z.object({
  placement: z
    .enum(['bottom', 'top', 'sidebar'])
    .describe('Default position where the automatic Pros, Cons & Specs panel renders.'),
  showSidebarQuickSpecs: z
    .boolean()
    .describe('Show a compact Quick Facts specifications card in the theme sidebar.'),
  sidebarSpecLimit: z
    .number()
    .int()
    .min(2)
    .max(12)
    .describe('Maximum number of key specification rows displayed inside the sidebar card.'),
  showOnPages: z
    .boolean()
    .describe('Also render automatic specification sheets on static pages that define pros/cons or specs.'),
  showProsCons: z
    .boolean()
    .describe('Display the two-column Strengths (Pros) and Trade-offs (Cons) comparison grid.'),
  prosHeading: z
    .string()
    .min(1)
    .max(60)
    .describe('Heading label for the positive highlights column.'),
  consHeading: z
    .string()
    .min(1)
    .max(60)
    .describe('Heading label for the trade-offs / drawbacks column.'),
  showBalanceMeter: z
    .boolean()
    .describe('Display a visual ratio bar comparing the number of pros versus cons.'),
  prosAccentColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #10B981')
    .describe('Accent color for pros icons, heading, and balance meter segment.'),
  consAccentColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #F43F5E')
    .describe('Accent color for cons icons, heading, and balance meter segment.'),
  showSpecs: z
    .boolean()
    .describe('Display the technical Key Specifications & Quick Facts section.'),
  specsHeading: z
    .string()
    .min(1)
    .max(60)
    .describe('Heading label displayed above the specifications matrix.'),
  specsLayout: z
    .enum(['grid', 'striped-table', 'compact-cards'])
    .describe('Visual layout mode for displaying technical specification label/value pairs.'),
  enableSpecFilter: z
    .boolean()
    .describe('Show a live filter input above the specifications when 4 or more rows exist.'),
  avoidThemeDuplication: z
    .boolean()
    .describe('Automatically yield built-in slots on Valdevra CineReview Pro so specs never duplicate.'),
});

export type SpecsMatrixSettings = z.infer<typeof specsMatrixSettingsSchema>;

export const specsMatrixSettingsDefaults: SpecsMatrixSettings = {
  placement: 'bottom',
  showSidebarQuickSpecs: true,
  sidebarSpecLimit: 6,
  showOnPages: false,
  showProsCons: true,
  prosHeading: 'What Stands Out',
  consHeading: 'Keep In Mind',
  showBalanceMeter: true,
  prosAccentColor: '#10B981',
  consAccentColor: '#F43F5E',
  showSpecs: true,
  specsHeading: 'Key Specs & Quick Facts',
  specsLayout: 'grid',
  enableSpecFilter: true,
  avoidThemeDuplication: true,
};

export const specsMatrixSettingsConfig = {
  id: valdevraSpecsMatrixManifest.id,
  title: 'Pros, Cons & Specs Pro Settings',
  description: 'Configure Pros/Cons labels, balance bar, technical spec table styles, filtering, and sidebar facts.',
  schema: specsMatrixSettingsSchema,
  defaults: specsMatrixSettingsDefaults,
};
