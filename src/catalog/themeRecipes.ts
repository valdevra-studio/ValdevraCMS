/**
 * Declarative per-theme catalog plugin recommendations and 1-click Demo
 * Configuration recipes. Works universally across any registered theme without
 * creating circular or sibling-folder imports inside src/themes/* or src/plugins/*.
 */

export interface ThemeRecommendedPluginSpec {
  id: string;
  role: 'required' | 'optional';
  reason: string;
}

export interface ThemePluginRecipe {
  themeId: string;
  headline: string;
  summary: string;
  plugins: readonly ThemeRecommendedPluginSpec[];
  demoLabel: string;
  demoDescription: string;
  demoThemeCustomizer: Record<string, unknown>;
  demoPluginSettings: Record<string, Record<string, unknown>>;
}

export const STORE_PRO_REQUIRED_PLUGINS: readonly string[] = Object.freeze([
  'valdevra-commerce-pro',
  'valdevra-review-score',
  'valdevra-video-studio',
  'valdevra-affiliate-pro',
  'valdevra-specs-matrix',
  'valdevra-announcement-bar',
]);

export const STORE_PRO_DEMO_CUSTOMIZER: Record<string, unknown> = Object.freeze({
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
});

export const STORE_PRO_DEMO_PLUGIN_SETTINGS: Record<string, Record<string, unknown>> = Object.freeze({
  'valdevra-commerce-pro': {
    storeName: 'StoreValdevra Direct',
    currencyCode: 'USD',
    currencySymbol: '$',
    defaultProductPrice: 59.99,
    taxRatePercent: 8,
    shippingFlatRate: 9.95,
    freeShippingThreshold: 75,
    enableCoupons: true,
    storeCouponCode: 'STORE10',
    storeCouponPercent: 10,
    enableWishlist: true,
    enableBuyBoxTop: false,
    enableBuyBoxBottom: true,
    showSidebarBuyCard: true,
    buttonStartColor: '#E11D48',
    buttonEndColor: '#F59E0B',
    showHeaderCartButton: true,
    checkoutNotice: 'Simulated direct checkout · Free express shipping on orders over $75.',
    showOnPages: false,
  },
  'valdevra-review-score': {
    placement: 'bottom',
    showTopSummaryStrip: true,
    showSidebarGauge: true,
    showOnPages: false,
    defaultNiche: 'games',
    scoreScale: '10',
    showCriteriaNotes: true,
    showVerdictSummary: true,
    headingOverride: 'Store Review Verdict & Breakdown',
    barStyle: 'gradient',
    useCustomGradient: true,
    gradientStartColor: '#E11D48',
    gradientEndColor: '#F59E0B',
    enableAnimations: true,
    avoidThemeDuplication: true,
  },
  'valdevra-video-studio': {
    placement: 'auto',
    showSidebarThumbnail: true,
    showOnPages: false,
    coverSourceMode: 'auto',
    aspectRatio: '16:9',
    liteFacade: true,
    enableLightbox: true,
    showPlatformBadge: true,
    showDurationBadge: true,
    showTheaterToggle: true,
    showOpenExternalLink: true,
    playButtonColor: '#E11D48',
    sectionHeading: 'Product Trailer & Hands-On Clip',
    avoidThemeDuplication: true,
  },
  'valdevra-affiliate-pro': {
    placement: 'bottom',
    showHeaderDealBar: false,
    showSidebarDealCard: false,
    showOnPages: false,
    defaultCtaLabel: 'Compare Partner Price',
    showPriceComparison: true,
    highlightBestPrice: true,
    showDiscountBadges: true,
    showCouponCopy: true,
    buttonStyle: 'gradient',
    buttonStartColor: '#E11D48',
    buttonEndColor: '#F59E0B',
    showDisclosure: true,
    disclosureText:
      'Partner disclosure: optional external retailer links may earn a commission at no extra cost to you.',
    addSponsoredRel: true,
    avoidThemeDuplication: true,
  },
  'valdevra-specs-matrix': {
    placement: 'bottom',
    showSidebarQuickSpecs: true,
    sidebarSpecLimit: 6,
    showOnPages: false,
    showProsCons: true,
    prosHeading: 'Why Buyers Love It',
    consHeading: 'Things to Consider',
    showBalanceMeter: true,
    prosAccentColor: '#10B981',
    consAccentColor: '#F43F5E',
    showSpecs: true,
    specsHeading: 'Technical Specifications',
    specsLayout: 'striped-table',
    enableSpecFilter: true,
    avoidThemeDuplication: true,
  },
  'valdevra-announcement-bar': {
    message: 'Free express shipping on orders over $75 · Use promo code STORE10 for 10% off.',
    ctaLabel: 'Browse Catalog',
    ctaHref: '/archive/post',
    dismissible: true,
  },
});

export const THEME_PLUGIN_RECIPES: Readonly<Record<string, ThemePluginRecipe>> = Object.freeze({
  'valdevra-store-pro': {
    themeId: 'valdevra-store-pro',
    headline: 'Complete StoreValdevra Pro Plugin Stack',
    summary:
      'Install and activate the recommended catalog plugins directly inside StoreValdevra Pro to unlock shopping cart checkout, gradient review scorecards, video walkthroughs, partner price comparisons, specs matrices, and your promo bar — all managed right inside Theme Settings.',
    plugins: [
      {
        id: 'valdevra-commerce-pro',
        role: 'required',
        reason: 'Shopping cart drawer, coupon codes, wishlist, product buy boxes, and simulated checkout.',
      },
      {
        id: 'valdevra-review-score',
        role: 'required',
        reason: 'Gradient circular rating notes, animated criteria breakdown bars, and sidebar gauge.',
      },
      {
        id: 'valdevra-video-studio',
        role: 'required',
        reason: 'Social video trailers, lite click-to-play facade, theater mode, and cinema lightbox.',
      },
      {
        id: 'valdevra-affiliate-pro',
        role: 'required',
        reason: 'Multi-retailer price comparison table, coupon copy, and verified partner CTAs.',
      },
      {
        id: 'valdevra-specs-matrix',
        role: 'required',
        reason: 'Pros & Cons balance meter with filterable technical specifications matrix.',
      },
      {
        id: 'valdevra-announcement-bar',
        role: 'required',
        reason: 'Top store promo banner highlighting free shipping threshold and discount codes.',
      },
      {
        id: 'valdevra-social-share',
        role: 'optional',
        reason: 'One-click product sharing links below product descriptions.',
      },
      {
        id: 'valdevra-newsletter-cta',
        role: 'optional',
        reason: 'Drop alerts and subscriber capture block for new product launches.',
      },
      {
        id: 'valdevra-seo-pro',
        role: 'optional',
        reason: 'OpenGraph tags, meta suffix, and product SEO audit signals.',
      },
      {
        id: 'valdevra-schema-jsonld',
        role: 'optional',
        reason: 'Structured JSON-LD metadata emitted in frontend.head.',
      },
      {
        id: 'valdevra-trust-badges',
        role: 'optional',
        reason: 'SSL checkout security, money-back guarantee, and payment method strip.',
      },
      {
        id: 'valdevra-countdown-timer',
        role: 'optional',
        reason: 'Live flash-sale countdown bar with one-click coupon copy.',
      },
      {
        id: 'valdevra-live-support',
        role: 'optional',
        reason: 'Floating customer support widget with quick answers and ticket queue.',
      },
      {
        id: 'valdevra-cookie-consent',
        role: 'optional',
        reason: 'GDPR cookie preference banner with granular category controls.',
      },
    ],
    demoLabel: 'Apply Demo Store Configuration',
    demoDescription:
      'Applies the signature Obsidian Noir cinema-poster storefront layout, crimson-to-amber gradient rings, STORE10 promo code, and harmonized plugin placement.',
    demoThemeCustomizer: STORE_PRO_DEMO_CUSTOMIZER,
    demoPluginSettings: STORE_PRO_DEMO_PLUGIN_SETTINGS,
  },
  'valdevra-cine-review': {
    themeId: 'valdevra-cine-review',
    headline: 'Recommended Companion Plugins',
    summary:
      'Optional catalog plugins that complement CineReview Pro’s built-in review and affiliate engine without duplication.',
    plugins: [
      {
        id: 'valdevra-announcement-bar',
        role: 'optional',
        reason: 'Highlight seasonal affiliate deals or major review drops in the header.',
      },
      {
        id: 'valdevra-social-share',
        role: 'optional',
        reason: 'Clean social sharing buttons for published reviews.',
      },
      {
        id: 'valdevra-seo-pro',
        role: 'optional',
        reason: 'OpenGraph and robots metadata optimization.',
      },
      {
        id: 'valdevra-schema-jsonld',
        role: 'optional',
        reason: 'Structured JSON-LD publishing markup.',
      },
    ],
    demoLabel: 'Apply Companion Defaults',
    demoDescription: 'Configures the companion announcement banner for deal highlights.',
    demoThemeCustomizer: {},
    demoPluginSettings: {
      'valdevra-announcement-bar': {
        message: 'New verified hardware & game reviews published weekly.',
        ctaLabel: 'Browse Reviews',
        ctaHref: '/archive/post',
        dismissible: true,
      },
    },
  },
});

export interface BusinessPluginBundle {
  id: string;
  name: string;
  summary: string;
  pluginIds: readonly string[];
}

export const BUSINESS_PLUGIN_BUNDLES: readonly BusinessPluginBundle[] = Object.freeze([
  {
    id: 'ecommerce-conversion',
    name: 'E-Commerce Conversion',
    summary: 'Boost store checkout confidence with trust badges, flash timers, pricing plans, and promo offers.',
    pluginIds: [
      'valdevra-trust-badges',
      'valdevra-countdown-timer',
      'valdevra-pricing-tables',
      'valdevra-promo-popup',
    ],
  },
  {
    id: 'agency-services',
    name: 'Agency & Lead Gen',
    summary: 'Capture client leads, schedule consultations, send instant quote estimates, and highlight social proof.',
    pluginIds: [
      'valdevra-contact-leads',
      'valdevra-booking-scheduler',
      'valdevra-invoice-quote',
      'valdevra-testimonials-pro',
    ],
  },
  {
    id: 'company-profile',
    name: 'Company & Support',
    summary: 'Equip any business site with live chat tickets, searchable FAQs, staff directory, and opening hours.',
    pluginIds: [
      'valdevra-live-support',
      'valdevra-faq-accordion',
      'valdevra-team-directory',
      'valdevra-business-hours',
    ],
  },
  {
    id: 'compliance-ops',
    name: 'Compliance & Utilities',
    summary: 'Add GDPR cookie consent, WCAG accessibility controls, 301/302 URL redirects, and maintenance screens.',
    pluginIds: [
      'valdevra-cookie-consent',
      'valdevra-accessibility-kit',
      'valdevra-redirect-manager',
      'valdevra-maintenance-mode',
    ],
  },
]);

export function getThemeRecipe(themeId: string): ThemePluginRecipe | null {
  return THEME_PLUGIN_RECIPES[themeId] ?? null;
}

export function getRequiredPluginIdsForTheme(themeId: string): string[] {
  const recipe = getThemeRecipe(themeId);
  if (!recipe) return [];
  return recipe.plugins.filter((p) => p.role === 'required').map((p) => p.id);
}
