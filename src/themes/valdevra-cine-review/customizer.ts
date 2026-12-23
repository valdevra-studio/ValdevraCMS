import { z } from '@/src/valdevra/zodCompat';

export const cineReviewCustomizerSchema = z.object({
  // 1. Niche & Store Layout
  reviewPreset: z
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
    .describe('10 specialized review niche presets (games, movies, electronics, products, audio, software, cameras, books, fitness, home).'),
  storeLayout: z
    .enum([
      'cinema-showcase',
      'poster-wall',
      'magazine-grid',
      'video-shelf',
      'compact-store',
      'split-spotlight',
    ])
    .describe('Homepage & affiliate store display style (movie hero showcase, vertical poster wall, magazine grid, horizontal video shelves, compact deal store, or asymmetric split).'),
  cardAspectRatio: z
    .enum(['16:9', '4:3', '3:4-poster', '1:1'])
    .describe('Default image/poster aspect ratio across review store cards.'),
  gridColumns: z
    .enum(['2', '3', '4'])
    .describe('Number of card columns on desktop screens.'),
  containerWidth: z
    .enum(['1160px', '1280px', '1400px'])
    .describe('Maximum storefront container width.'),
  showHeroSection: z
    .boolean()
    .describe('Display the flagship featured review backdrop hero at top of homepage.'),
  showCategoryFilterBar: z
    .boolean()
    .describe('Show interactive niche/category & sorting bar inside the store catalog.'),
  showSidebar: z
    .boolean()
    .describe('Show contextual sidebar and plugin widget slot on articles and archives.'),

  // 2. Surface & Gradient Palette
  colorMode: z
    .enum(['cinema', 'slate', 'obsidian', 'studio-light'])
    .describe('Base canvas surface theme (dark cinema, midnight slate, pure obsidian, or bright studio light).'),
  gradientPreset: z
    .enum([
      'crimson-amber',
      'emerald-teal',
      'cobalt-indigo',
      'sunset-coral',
      'gold-bronze',
      'violet-rose',
      'custom',
    ])
    .describe('Signature gradient used for score circles, animated rating lines, and affiliate buttons.'),
  accentColor: z
    .string()
    .min(4)
    .describe('Primary accent highlight color (hex).'),
  gradientStartColor: z
    .string()
    .min(4)
    .describe('Custom gradient start color when Gradient Preset is set to "custom" (or as override).'),
  gradientEndColor: z
    .string()
    .min(4)
    .describe('Custom gradient end color when Gradient Preset is set to "custom" (or as override).'),

  // 3. Header Image, Circle Note & Video Defaults
  showScoreCircleOnImages: z
    .boolean()
    .describe('Render animated SVG gradient circle note on the right side of cover images.'),
  scoreCirclePosition: z
    .enum(['top-right', 'bottom-right'])
    .describe('Vertical anchor on the right side of cover images for the gradient score ring.'),
  scoreScale: z
    .enum(['10', '100'])
    .describe('Display review scores out of 10 (e.g. 9.4) or 100 (e.g. 94).'),
  showHeaderImageLink: z
    .boolean()
    .describe('Allow clicking the article header cover image to open its configured link or affiliate offer.'),
  showAffiliateButtonOnHeader: z
    .boolean()
    .describe('Display the affiliate CTA button overlaid directly on the hero header image next to the circle note.'),
  headerImageOverlayStyle: z
    .enum(['cinematic-scrim', 'bottom-bar', 'minimal'])
    .describe('Visual scrim treatment over featured header images.'),
  showVideoDurationBadge: z
    .boolean()
    .describe('Show video platform and duration metadata on cards with attached clips.'),

  // 4. Article Review & Animation Defaults
  defaultArticleFormat: z
    .enum(['review', 'movie', 'product', 'tutorial', 'comparison'])
    .describe('Default layout template when an article does not specify a custom format.'),
  defaultVideoPosition: z
    .enum(['after-image', 'replace-image', 'center', 'before-review', 'bottom', 'manual', 'none'])
    .describe('Default placement for embedded social videos inside review articles.'),
  defaultReviewBoxPosition: z
    .enum(['bottom', 'top', 'after-video', 'center', 'sidebar', 'split-top-bottom'])
    .describe('Default placement for the full animated review scorecard (down at bottom by default).'),
  animationStyle: z
    .enum(['cinematic', 'energetic', 'subtle', 'none'])
    .describe('Animation intensity for circle notes, gradient line fills, and section reveals.'),
  scoreBarStyle: z
    .enum(['gradient-shimmer', 'segmented', 'neon-line', 'minimal-thin'])
    .describe('Animated progress bar style for individual aspect review notes.'),
  showProsCons: z
    .boolean()
    .describe('Show animated Pros & Cons breakdown inside review scorecards.'),
  showSpecsTable: z
    .boolean()
    .describe('Show structured product / movie / game technical facts strip.'),
  showReadingProgress: z
    .boolean()
    .describe('Render thin animated gradient scroll progress bar along the sticky header.'),

  // 5. Affiliate Store & Button Customization
  showAffiliateButtonOnCards: z
    .boolean()
    .describe('Display quick affiliate link buttons directly on storefront review cards.'),
  affiliateBrandLabel: z
    .string()
    .min(1)
    .describe('Global partner/store name displayed above affiliate buttons when not overridden per post.'),
  affiliateButtonText: z
    .string()
    .min(1)
    .describe('Default affiliate button label (can be overridden per article).'),
  affiliateButtonStyle: z
    .enum(['gradient', 'solid', 'outline-glow'])
    .describe('Visual style for affiliate action buttons across the site.'),
  affiliateButtonStartColor: z
    .string()
    .min(4)
    .describe('Affiliate button gradient start (or solid fill) color.'),
  affiliateButtonEndColor: z
    .string()
    .min(4)
    .describe('Affiliate button gradient end color.'),
  affiliateButtonTextColor: z
    .string()
    .min(4)
    .describe('Affiliate button label text color.'),
  affiliateDisclosureText: z
    .string()
    .describe('Short transparent affiliate disclosure line shown near purchase buttons.'),

  // 6. Storefront Copy & Section Labels
  storeHeadingText: z
    .string()
    .describe('Optional custom storefront headline (leave empty to auto-adapt to the active review niche).'),
  storeSubtitleText: z
    .string()
    .describe('Optional custom storefront subtitle (leave empty to auto-adapt to the active review niche).'),
  heroActionLabel: z
    .string()
    .min(1)
    .describe('Primary button label on the top navigation bar.'),
  verdictHeadingText: z
    .string()
    .describe('Custom heading for the full review scorecard box (leave empty for preset default).'),
  videoSectionTitle: z
    .string()
    .min(1)
    .describe('Heading label displayed above the formatted cinema video frame.'),
  prosHeadingText: z
    .string()
    .min(1)
    .describe('Heading label for the positive review highlights column.'),
  consHeadingText: z
    .string()
    .min(1)
    .describe('Heading label for the drawback highlights column.'),
  specsSectionTitle: z
    .string()
    .min(1)
    .describe('Heading label for the quick facts & specifications grid.'),
});

export type CineReviewCustomizer = z.infer<typeof cineReviewCustomizerSchema>;

export const cineReviewCustomizerDefaults: CineReviewCustomizer = {
  reviewPreset: 'games',
  storeLayout: 'cinema-showcase',
  cardAspectRatio: '16:9',
  gridColumns: '3',
  containerWidth: '1280px',
  showHeroSection: true,
  showCategoryFilterBar: true,
  showSidebar: true,

  colorMode: 'cinema',
  gradientPreset: 'crimson-amber',
  accentColor: '#D61F4B',
  gradientStartColor: '#E11D48',
  gradientEndColor: '#F59E0B',

  showScoreCircleOnImages: true,
  scoreCirclePosition: 'top-right',
  scoreScale: '10',
  showHeaderImageLink: true,
  showAffiliateButtonOnHeader: true,
  headerImageOverlayStyle: 'cinematic-scrim',
  showVideoDurationBadge: true,

  defaultArticleFormat: 'review',
  defaultVideoPosition: 'after-image',
  defaultReviewBoxPosition: 'bottom',
  animationStyle: 'cinematic',
  scoreBarStyle: 'gradient-shimmer',
  showProsCons: true,
  showSpecsTable: true,
  showReadingProgress: true,

  showAffiliateButtonOnCards: true,
  affiliateBrandLabel: 'Verified Partner Store',
  affiliateButtonText: 'Check Best Deal',
  affiliateButtonStyle: 'gradient',
  affiliateButtonStartColor: '#E11D48',
  affiliateButtonEndColor: '#F59E0B',
  affiliateButtonTextColor: '#FFFFFF',
  affiliateDisclosureText:
    'Affiliate disclosure: qualifying purchases via partner links may earn a commission at no extra cost to you.',

  storeHeadingText: '',
  storeSubtitleText: '',
  heroActionLabel: 'Admin Studio',
  verdictHeadingText: '',
  videoSectionTitle: 'Featured Video & Walkthrough',
  prosHeadingText: 'What Stands Out',
  consHeadingText: 'Keep In Mind',
  specsSectionTitle: 'Key Specs & Quick Facts',
};
