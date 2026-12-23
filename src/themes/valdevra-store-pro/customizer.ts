import { z } from '@/src/valdevra/zodCompat';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const storeProCustomizerSchema = z.object({
  colorMode: z
    .enum(['obsidian-noir', 'porcelain-light', 'midnight-cobalt'])
    .describe('Overall storefront canvas palette with WCAG AA auto-contrasted typography.'),
  storeLayout: z
    .enum([
      'cinema-posters',
      'boutique-grid',
      'editorial-bento',
      'catalog-list',
      'streaming-shelf',
    ])
    .describe('Default product catalog presentation including vertical 2:3 movie-style posters.'),
  gridColumns: z
    .enum(['2', '3', '4'])
    .describe('Desktop column count for poster and boutique grid layouts.'),
  containerWidth: z
    .enum(['1120px', '1280px', '1400px'])
    .describe('Maximum content container width aligned across header, grids, slots, and footer.'),
  accentColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #E11D48')
    .describe('Primary brand highlight color for active links, tabs, and subtle controls.'),
  gradientStartColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #E11D48')
    .describe('Start color of the signature gradient circular rating ring and buy buttons.'),
  gradientEndColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #F59E0B')
    .describe('End color of the signature gradient circular rating ring and buy buttons.'),
  showHeroShowcase: z
    .boolean()
    .describe('Display the featured storefront hero spotlight at the top of the home page.'),
  heroStyle: z
    .enum(['cinematic-split', 'poster-spotlight', 'minimal-banner'])
    .describe('Visual composition of the storefront hero section.'),
  heroEyebrow: z
    .string()
    .max(80)
    .describe('Short uppercase eyebrow line above the storefront hero headline.'),
  heroHeadline: z
    .string()
    .min(1)
    .max(120)
    .describe('Main display headline on the storefront home hero.'),
  heroSubheadline: z
    .string()
    .max(260)
    .describe('Supporting copy introducing your reviewed products and direct checkout.'),
  heroCtaLabel: z
    .string()
    .min(1)
    .max(40)
    .describe('Primary hero action button label.'),
  showCategoryBar: z
    .boolean()
    .describe('Display interactive product category filter tabs above the catalog.'),
  showLayoutSwitcher: z
    .boolean()
    .describe('Allow shoppers to toggle between Movie Posters, Grid, Bento, List, and Shelves live.'),
  showScoreRingOnCards: z
    .boolean()
    .describe('Display the gradient circular review note overlay on product cover artwork.'),
  cardScoreScale: z
    .enum(['10', '100'])
    .describe('Format product review notes on a 0–10 decimal or 0–100 integer scale.'),
  showPriceOnCards: z
    .boolean()
    .describe('Display product sale price, original MSRP strikethrough, and savings percentage on cards.'),
  showQuickAddOnCards: z
    .boolean()
    .describe('Display instant Add to Cart buttons directly on storefront product cards.'),
  showAffiliateBadge: z
    .boolean()
    .describe('Display subtle partner availability line when an item includes external retailer links.'),
  showSidebar: z
    .boolean()
    .describe('Render the theme frontend.sidebar slot column on single product articles and archives.'),
  singleShowGalleryScore: z
    .boolean()
    .describe('Pin the gradient circular rating note to the top-right corner of the product gallery image.'),
  singleShowBuySummary: z
    .boolean()
    .describe('Show the 2-column direct purchase summary beside the hero cover on product pages.'),
  singleShowRelatedShelf: z
    .boolean()
    .describe('Show the curated More from the Store shelf below product articles.'),
  relatedHeading: z
    .string()
    .min(1)
    .max(80)
    .describe('Heading label for the related products shelf at the bottom of article pages.'),
  storeHeadingText: z
    .string()
    .min(1)
    .max(80)
    .describe('Heading above the primary storefront catalog section.'),
  defaultCurrencySymbol: z
    .string()
    .min(1)
    .max(4)
    .describe('Fallback currency prefix used on cards when rendering numeric prices.'),
  footerTagline: z
    .string()
    .max(220)
    .describe('Brand description shown in the storefront footer.'),
  compactHeader: z
    .boolean()
    .describe('Use a tighter single-row navigation header height.'),
});

export type StoreProCustomizer = z.infer<typeof storeProCustomizerSchema>;

export const storeProCustomizerDefaults: StoreProCustomizer = {
  colorMode: 'obsidian-noir',
  storeLayout: 'cinema-posters',
  gridColumns: '3',
  containerWidth: '1280px',
  accentColor: '#E11D48',
  gradientStartColor: '#E11D48',
  gradientEndColor: '#F59E0B',
  showHeroShowcase: true,
  heroStyle: 'cinematic-split',
  heroEyebrow: 'Curated Storefront · Verified Reviews',
  heroHeadline: 'Cinema-Grade Gear & Direct Store Releases',
  heroSubheadline:
    'Shop independently scored hardware, games, audio, and creator cinema editions — complete with video walkthroughs, multi-retailer comparisons, and instant cart checkout.',
  heroCtaLabel: 'Explore Catalog',
  showCategoryBar: true,
  showLayoutSwitcher: true,
  showScoreRingOnCards: true,
  cardScoreScale: '10',
  showPriceOnCards: true,
  showQuickAddOnCards: true,
  showAffiliateBadge: true,
  showSidebar: true,
  singleShowGalleryScore: true,
  singleShowBuySummary: true,
  singleShowRelatedShelf: true,
  relatedHeading: 'More from the Store',
  storeHeadingText: 'Featured Store Releases',
  defaultCurrencySymbol: '$',
  footerTagline:
    'Direct commerce, independent reviews, and verified partner pricing powered by StoreValdevra Pro.',
  compactHeader: false,
};
