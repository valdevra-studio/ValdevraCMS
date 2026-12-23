import { z } from '@/src/valdevra/zodCompat';
import { valdevraReviewScoreManifest } from './manifest';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const reviewScoreSettingsSchema = z.object({
  placement: z
    .enum(['bottom', 'top', 'sidebar', 'split-top-bottom'])
    .describe('Default position where the automatic article scorecard renders.'),
  showTopSummaryStrip: z
    .boolean()
    .describe('Show a compact score & verdict bar above the article body when placement is bottom.'),
  showSidebarGauge: z
    .boolean()
    .describe('Pin a compact circular score gauge inside the theme sidebar slot.'),
  showOnPages: z
    .boolean()
    .describe('Also render automatic scorecards on static pages that have review scores.'),
  defaultNiche: z
    .enum([
      'games',
      'movies',
      'electronics',
      'products',
      'audio',
      'software',
      'cameras',
      'books',
      'fitness',
      'home',
    ])
    .describe('Fallback niche preset used when an article does not specify a review category.'),
  scoreScale: z
    .enum(['10', '100'])
    .describe('Display scores on a 0–10 decimal scale (e.g. 9.4) or 0–100 integer scale (e.g. 94).'),
  scoreCirclePosition: z
    .enum(['top-right', 'bottom-right'])
    .describe('Preferred corner anchor when pinning the circular score badge on cover artwork.'),
  showCriteriaNotes: z
    .boolean()
    .describe('Show optional explanatory notes below each criterion progress bar.'),
  showVerdictSummary: z
    .boolean()
    .describe('Show the short verdict summary paragraph beside the overall score ring.'),
  headingOverride: z
    .string()
    .max(80)
    .describe('Optional custom scorecard heading (leave empty to use the niche verdict heading).'),
  barStyle: z
    .enum(['gradient', 'segmented', 'minimal'])
    .describe('Visual treatment for individual review criterion bars.'),
  useCustomGradient: z
    .boolean()
    .describe('Override the niche preset gradient with your custom start and end colors below.'),
  gradientStartColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #E11D48')
    .describe('Start color for custom score rings and criterion bars.'),
  gradientEndColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #F59E0B')
    .describe('End color for custom score rings and criterion bars.'),
  enableAnimations: z
    .boolean()
    .describe('Smoothly animate the score ring sweep and criterion progress bars.'),
  animationStyle: z
    .enum(['cinematic', 'energetic', 'subtle', 'none'])
    .describe('Timing profile for animated ring sweeps and criterion bar fills.'),
  avoidThemeDuplication: z
    .boolean()
    .describe('Automatically yield built-in slots on Valdevra CineReview Pro so scorecards never duplicate.'),
});

export type ReviewScoreSettings = z.infer<typeof reviewScoreSettingsSchema>;

export const reviewScoreSettingsDefaults: ReviewScoreSettings = {
  placement: 'bottom',
  showTopSummaryStrip: true,
  showSidebarGauge: true,
  showOnPages: false,
  defaultNiche: 'games',
  scoreScale: '10',
  scoreCirclePosition: 'top-right',
  showCriteriaNotes: true,
  showVerdictSummary: true,
  headingOverride: '',
  barStyle: 'gradient',
  useCustomGradient: false,
  gradientStartColor: '#E11D48',
  gradientEndColor: '#F59E0B',
  enableAnimations: true,
  animationStyle: 'cinematic',
  avoidThemeDuplication: true,
};

export const reviewScoreSettingsConfig = {
  id: valdevraReviewScoreManifest.id,
  title: 'Review Scorecard Pro Settings',
  description: 'Configure rating scale, animated score ring gradients, placement, and theme coexistence.',
  schema: reviewScoreSettingsSchema,
  defaults: reviewScoreSettingsDefaults,
};
