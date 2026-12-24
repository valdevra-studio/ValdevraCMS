import { getMasterPluginById } from './masterPluginsCatalog';

/**
 * Declarative per-theme dependency plugin recipes, Business Starter Bundles,
 * and Theme Presets (with per-preset plugin requirements).
 *
 * Works universally across all registered themes without creating circular or
 * sibling-folder imports inside src/themes/* or src/plugins/*.
 */

export const STANDALONE_MASTER_PLUGIN_IDS: readonly string[] = Object.freeze([
  'valdevra-social-master',
  'valdevra-ai-software-engineering',
  'valdevra-ai-agent-development-platform',
  'valdevra-ai-software-engineering-builder',
  'valdevra-multi-database',
]);

export interface ThemeRecommendedPluginSpec {
  id: string;
  role: 'required' | 'optional';
  reason: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  badge?: string;
  previewColors: readonly [string, string, string];
  /** Plugins required for this preset (different presets can request fewer or more plugins). */
  requiredPlugins: readonly string[];
  /** Optional companion plugins that pair well with this preset. */
  optionalPlugins?: readonly string[];
  /** Theme customizer fields applied immediately when selecting this preset. */
  themeCustomizer: Record<string, unknown>;
  /** Initial plugin settings synced into linked plugins when applying this preset. */
  pluginSettings?: Record<string, Record<string, unknown>>;
}

export interface ThemePluginRecipe {
  themeId: string;
  headline: string;
  summary: string;
  /**
   * Optional list of 1 or more Master Plugin IDs required by this theme.
   * Accepts both standalone master orchestrator plugin IDs (e.g.
   * `valdevra-social-master`, `valdevra-ai-software-engineering`) and suite IDs
   * from `MASTER_PLUGIN_CATALOG` (expanded to their default-enabled members).
   */
  requiredMasterPlugins?: readonly string[];
  plugins: readonly ThemeRecommendedPluginSpec[];
  demoLabel: string;
  demoDescription: string;
  demoThemeCustomizer: Record<string, unknown>;
  demoPluginSettings: Record<string, Record<string, unknown>>;
  presets: readonly ThemePreset[];
}

export interface ThemeDependencyStatus {
  requiredIds: string[];
  requiredMasterIds: string[];
  expandedMasterPluginIds: string[];
  missingMasterIds: string[];
  optionalIds: string[];
  activeLinkedIds: string[];
  globalOnlyRequiredIds: string[];
  missingRequiredIds: string[];
  allRequiredSatisfied: boolean;
}

export interface PresetPluginStatus {
  requiredIds: string[];
  activeLinkedIds: string[];
  globalOnlyIds: string[];
  missingIds: string[];
  ready: boolean;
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
    scoreCirclePosition: 'top-right',
    showCriteriaNotes: true,
    showVerdictSummary: true,
    headingOverride: 'Store Review Verdict & Breakdown',
    barStyle: 'gradient',
    useCustomGradient: true,
    gradientStartColor: '#E11D48',
    gradientEndColor: '#F59E0B',
    enableAnimations: true,
    animationStyle: 'cinematic',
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
    brandLabel: 'Verified Partner Store',
    defaultCtaLabel: 'Compare Partner Price',
    showPriceComparison: true,
    highlightBestPrice: true,
    showDiscountBadges: true,
    showCouponCopy: true,
    buttonStyle: 'gradient',
    buttonStartColor: '#E11D48',
    buttonEndColor: '#F59E0B',
    buttonTextColor: '#FFFFFF',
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

export const THEME_PLUGIN_RECIPES: Readonly<Record<string, ThemePluginRecipe>> = Object.freeze<
  Record<string, ThemePluginRecipe>
>({
  'valdevra-store-pro': {
    themeId: 'valdevra-store-pro',
    headline: 'Complete StoreValdevra Pro Plugin Stack',
    summary:
      'Install and activate dependency plugins directly inside StoreValdevra Pro to unlock shopping cart checkout, review scorecards, video walkthroughs, partner price comparisons, specs matrices, and promo bars — all managed live inside Theme Settings.',
    plugins: [
      {
        id: 'valdevra-commerce-pro',
        role: 'required',
        reason: 'Shopping cart drawer, coupon codes, wishlist, product buy boxes, and checkout.',
      },
      {
        id: 'valdevra-review-score',
        role: 'required',
        reason: 'Circular rating notes, animated criteria breakdown bars, and sidebar gauge.',
      },
      {
        id: 'valdevra-video-studio',
        role: 'required',
        reason: 'Product trailers, lite click-to-play facade, theater mode, and cinema lightbox.',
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
        reason: 'Top store promo banner highlighting free shipping thresholds and discount codes.',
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
        id: 'valdevra-promo-popup',
        role: 'optional',
        reason: 'Timed promotional offer modal for campaign conversions.',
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
        id: 'valdevra-live-support',
        role: 'optional',
        reason: 'Floating customer support widget with quick answers.',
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
    presets: [
      {
        id: 'minimal-catalog',
        name: 'Minimal Catalog',
        tagline: 'Light boutique shop with lean plugin footprint',
        description: 'Clean Porcelain Light product grid with cart checkout and trust assurance only.',
        badge: 'Light',
        previewColors: ['#F7F6F2', '#FFFFFF', '#0F172A'],
        requiredPlugins: ['valdevra-commerce-pro', 'valdevra-trust-badges'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'porcelain-light',
          storeLayout: 'boutique-grid',
          gridColumns: '3',
          containerWidth: '1280px',
          accentColor: '#0F172A',
          gradientStartColor: '#0F172A',
          gradientEndColor: '#334155',
          showHeroShowcase: true,
          heroStyle: 'minimal-banner',
          showSidebar: false,
          showScoreRingOnCards: false,
          showAffiliateBadge: false,
          showQuickAddOnCards: true,
          showPriceOnCards: true,
          singleShowGalleryScore: false,
          compactHeader: true,
        },
        pluginSettings: {
          'valdevra-commerce-pro': {
            enableBuyBoxTop: false,
            enableBuyBoxBottom: true,
            showHeaderCartButton: true,
            buttonStartColor: '#0F172A',
            buttonEndColor: '#334155',
          },
        },
      },
      {
        id: 'cinema-storefront',
        name: 'Cinema Storefront',
        tagline: 'Flagship dark poster store with full review suite',
        description: 'Signature Obsidian Noir 2:3 poster showcase powered by all 6 core store plugins.',
        badge: 'Flagship',
        previewColors: ['#09090B', '#18181B', '#E11D48'],
        requiredPlugins: STORE_PRO_REQUIRED_PLUGINS,
        optionalPlugins: ['valdevra-trust-badges', 'valdevra-social-share'],
        themeCustomizer: STORE_PRO_DEMO_CUSTOMIZER,
        pluginSettings: STORE_PRO_DEMO_PLUGIN_SETTINGS,
      },
      {
        id: 'flash-deals-hub',
        name: 'Flash Deals Hub',
        tagline: 'High-conversion promo bento with countdown & popups',
        description: 'Midnight Cobalt bento showcase built for seasonal drops, coupons, and urgent offers.',
        badge: 'Full Stack',
        previewColors: ['#070C1A', '#0F172A', '#F59E0B'],
        requiredPlugins: [
          'valdevra-commerce-pro',
          'valdevra-affiliate-pro',
          'valdevra-announcement-bar',
          'valdevra-countdown-timer',
          'valdevra-promo-popup',
          'valdevra-trust-badges',
          'valdevra-newsletter-cta',
        ],
        themeCustomizer: {
          colorMode: 'midnight-cobalt',
          storeLayout: 'editorial-bento',
          gridColumns: '4',
          containerWidth: '1400px',
          accentColor: '#F59E0B',
          gradientStartColor: '#F59E0B',
          gradientEndColor: '#EF4444',
          showHeroShowcase: true,
          heroStyle: 'poster-spotlight',
          heroEyebrow: 'Limited-Time Drop · Partner Deals',
          heroHeadline: 'Flash Drops & Verified Savings',
          showCategoryBar: true,
          showLayoutSwitcher: true,
          showScoreRingOnCards: true,
          showPriceOnCards: true,
          showQuickAddOnCards: true,
          showAffiliateBadge: true,
          showSidebar: true,
          compactHeader: true,
        },
        pluginSettings: {
          'valdevra-announcement-bar': {
            message: 'Flash Sale live now · Extra 15% off select gear with code FLASH15.',
            ctaLabel: 'Shop Deals',
            ctaHref: '/archive/post',
            dismissible: true,
          },
          'valdevra-commerce-pro': {
            storeCouponCode: 'FLASH15',
            storeCouponPercent: 15,
            buttonStartColor: '#F59E0B',
            buttonEndColor: '#EF4444',
          },
        },
      },
      {
        id: 'editorial-review-shop',
        name: 'Editorial Review Shop',
        tagline: 'Detailed catalog list with scores & spec sheets',
        description: 'Bright catalog list presentation emphasizing scores, technical specs, and organic SEO.',
        badge: 'Balanced',
        previewColors: ['#F7F6F2', '#ECEAE4', '#1E3A8A'],
        requiredPlugins: [
          'valdevra-commerce-pro',
          'valdevra-review-score',
          'valdevra-specs-matrix',
          'valdevra-social-share',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          colorMode: 'porcelain-light',
          storeLayout: 'catalog-list',
          gridColumns: '2',
          containerWidth: '1120px',
          accentColor: '#1E3A8A',
          gradientStartColor: '#1E3A8A',
          gradientEndColor: '#0284C7',
          showHeroShowcase: true,
          heroStyle: 'minimal-banner',
          showScoreRingOnCards: true,
          cardScoreScale: '100',
          showPriceOnCards: true,
          showQuickAddOnCards: true,
          showAffiliateBadge: false,
          showSidebar: true,
          compactHeader: false,
        },
        pluginSettings: {
          'valdevra-review-score': {
            scoreScale: '100',
            useCustomGradient: true,
            gradientStartColor: '#1E3A8A',
            gradientEndColor: '#0284C7',
          },
        },
      },
    ],
  },

  'valdevra-cine-review': {
    themeId: 'valdevra-cine-review',
    headline: 'CineReview Pro Dependency & Companion Plugins',
    summary:
      'Power review scorecards, video embeds, affiliate comparisons, specs matrices, and reading progress through modular plugins synced live inside Theme Settings.',
    plugins: [
      {
        id: 'valdevra-review-score',
        role: 'required',
        reason: 'Modular review scorecards, rating rings, animation styles, and criteria breakdowns.',
      },
      {
        id: 'valdevra-video-studio',
        role: 'required',
        reason: 'Lite click-to-play trailer embeds, theater toggle, and fullscreen cinema lightbox.',
      },
      {
        id: 'valdevra-specs-matrix',
        role: 'optional',
        reason: 'Pros & Cons balance meter and filterable key specifications matrix.',
      },
      {
        id: 'valdevra-affiliate-pro',
        role: 'optional',
        reason: 'Partner store branding, deal comparisons, coupons, and FTC disclosures.',
      },
      {
        id: 'valdevra-reading-time',
        role: 'optional',
        reason: 'Estimated reading time and animated scroll progress bar.',
      },
      {
        id: 'valdevra-announcement-bar',
        role: 'optional',
        reason: 'Highlight seasonal affiliate deals or major review drops in the header.',
      },
      {
        id: 'valdevra-table-of-contents',
        role: 'optional',
        reason: 'Sidebar outline navigation for long-form reviews and comparisons.',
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
    demoDescription: 'Configures the companion announcement banner and modular review plugin defaults.',
    demoThemeCustomizer: {
      colorMode: 'cinema',
      storeLayout: 'cinema-showcase',
      gradientPreset: 'crimson-amber',
      accentColor: '#D61F4B',
      gradientStartColor: '#E11D48',
      gradientEndColor: '#F59E0B',
    },
    demoPluginSettings: {
      'valdevra-announcement-bar': {
        message: 'New verified hardware & game reviews published weekly.',
        ctaLabel: 'Browse Reviews',
        ctaHref: '/archive/post',
        dismissible: true,
      },
      'valdevra-review-score': {
        scoreScale: '10',
        scoreCirclePosition: 'top-right',
        animationStyle: 'cinematic',
        avoidThemeDuplication: true,
      },
    },
    presets: [
      {
        id: 'minimal-critic',
        name: 'Minimal Critic',
        tagline: 'Bright editorial review site with minimal plugins',
        description: 'Crisp Studio Light magazine grid focused on written critiques and reading pace.',
        badge: 'Light',
        previewColors: ['#F8FAFC', '#FFFFFF', '#0F172A'],
        requiredPlugins: ['valdevra-review-score', 'valdevra-reading-time'],
        themeCustomizer: {
          colorMode: 'studio-light',
          storeLayout: 'magazine-grid',
          cardAspectRatio: '16:9',
          gridColumns: '2',
          containerWidth: '1160px',
          showHeroSection: true,
          showCategoryFilterBar: true,
          showSidebar: true,
          showAffiliateButtonOnCards: false,
          showAffiliateButtonOnHeader: false,
          showVideoDurationBadge: false,
          accentColor: '#0F172A',
          gradientPreset: 'cobalt-indigo',
          gradientStartColor: '#1E293B',
          gradientEndColor: '#3B82F6',
        },
        pluginSettings: {
          'valdevra-review-score': {
            scoreScale: '10',
            barStyle: 'minimal',
            enableAnimations: false,
            animationStyle: 'subtle',
            avoidThemeDuplication: true,
          },
          'valdevra-reading-time': {
            showWordCount: true,
            showProgressBar: true,
          },
        },
      },
      {
        id: 'cinema-trailer-hub',
        name: 'Cinema & Trailer Hub',
        tagline: 'Dark theater showcase for film & game reviews',
        description: 'Cinematic backdrop hero with video player embeds, specs matrix, and social sharing.',
        badge: 'Balanced',
        previewColors: ['#0B0D12', '#131720', '#E11D48'],
        requiredPlugins: [
          'valdevra-review-score',
          'valdevra-video-studio',
          'valdevra-specs-matrix',
          'valdevra-social-share',
        ],
        themeCustomizer: {
          colorMode: 'cinema',
          storeLayout: 'cinema-showcase',
          cardAspectRatio: '16:9',
          gridColumns: '3',
          containerWidth: '1280px',
          showHeroSection: true,
          showCategoryFilterBar: true,
          showSidebar: true,
          showVideoDurationBadge: true,
          showScoreCircleOnImages: true,
          gradientPreset: 'crimson-amber',
          accentColor: '#E11D48',
          gradientStartColor: '#E11D48',
          gradientEndColor: '#F59E0B',
        },
      },
      {
        id: 'affiliate-review-store',
        name: 'Affiliate Review Store',
        tagline: 'Full monetization stack with poster wall & deals',
        description: 'Pure Obsidian poster wall equipped with reviews, video, affiliate tables, specs, promo bar, and SEO.',
        badge: 'Full Stack',
        previewColors: ['#050507', '#111114', '#F59E0B'],
        requiredPlugins: [
          'valdevra-review-score',
          'valdevra-video-studio',
          'valdevra-affiliate-pro',
          'valdevra-specs-matrix',
          'valdevra-announcement-bar',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          colorMode: 'obsidian',
          storeLayout: 'poster-wall',
          cardAspectRatio: '3:4-poster',
          gridColumns: '4',
          containerWidth: '1400px',
          showHeroSection: true,
          showCategoryFilterBar: true,
          showSidebar: true,
          showAffiliateButtonOnCards: true,
          showAffiliateButtonOnHeader: true,
          gradientPreset: 'gold-bronze',
          accentColor: '#F59E0B',
          gradientStartColor: '#F59E0B',
          gradientEndColor: '#EF4444',
        },
        pluginSettings: {
          'valdevra-affiliate-pro': {
            brandLabel: 'Verified Partner Store',
            defaultCtaLabel: 'Check Best Deal',
            buttonStyle: 'gradient',
            buttonStartColor: '#F59E0B',
            buttonEndColor: '#EF4444',
            buttonTextColor: '#09090B',
            showDisclosure: true,
          },
        },
      },
      {
        id: 'editorial-deep-dive',
        name: 'Editorial Deep Dive',
        tagline: 'Structured long-form comparisons & schema',
        description: 'Midnight Slate split spotlight layout built for authoritative in-depth critiques.',
        badge: 'Editorial',
        previewColors: ['#0F172A', '#1E293B', '#10B981'],
        requiredPlugins: [
          'valdevra-review-score',
          'valdevra-table-of-contents',
          'valdevra-schema-jsonld',
        ],
        themeCustomizer: {
          colorMode: 'slate',
          storeLayout: 'split-spotlight',
          cardAspectRatio: '4:3',
          gridColumns: '2',
          containerWidth: '1280px',
          showHeroSection: true,
          showSidebar: true,
          gradientPreset: 'emerald-teal',
          accentColor: '#10B981',
          gradientStartColor: '#10B981',
          gradientEndColor: '#06B6D4',
        },
      },
    ],
  },

  'valdevra-social-network': {
    themeId: 'valdevra-social-network',
    headline: 'Social Network Ecosystem Master Plugin',
    summary:
      'Pairs the pure presentation social theme with the Valdevra Social Network Master plugin (22 independent specialist modules, 10 network presets, setup wizard, messaging, stories, communities, events, and moderation).',
    requiredMasterPlugins: ['valdevra-social-master'],
    plugins: [
      {
        id: 'valdevra-social-master',
        role: 'required',
        reason: 'Provides live feed, stories, messaging, communities, events, presets, and moderation via the public social-master:core contract.',
      },
      {
        id: 'valdevra-seo-pro',
        role: 'optional',
        reason: 'OpenGraph previews and metadata for public network landing pages.',
      },
    ],
    demoLabel: 'Apply Valdevra Commons Defaults',
    demoDescription: 'Configures the crisp Snow light social surface with stories and discovery sidebar enabled.',
    demoThemeCustomizer: {
      colorMode: 'snow',
      accentColor: '#0F52BA',
      networkBrandName: 'Valdevra Commons',
      showStories: true,
      showRightRail: true,
      compactCards: false,
      defaultFeedTab: 'home',
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'template-classic-commons',
        name: 'Classic Commons',
        badge: 'Layout',
        tagline: 'Balanced 3-column social stream',
        description: 'Persistent left navigation rail, central stories and composer stream, and a right context sidebar.',
        previewColors: ['#F6F7F9', '#FFFFFF', '#0F52BA'],
        requiredPlugins: ['valdevra-social-master', 'valdevra-seo-pro'],
        optionalPlugins: [],
        themeCustomizer: {
          layoutTemplate: 'classic-commons',
          containerMaxWidth: '1240px',
          showRightRail: true,
          showStories: true,
          compactCards: false,
        },
      },
      {
        id: 'template-bento-magazine',
        name: 'Visual Grid Magazine',
        badge: 'Layout',
        tagline: 'Full-width 2-column editorial grid',
        description: 'Drops both sidebars for an expansive canvas with centered top navigation and a two-column magazine post grid.',
        previewColors: ['#FBF8F3', '#FFFDF9', '#9A3412'],
        requiredPlugins: ['valdevra-social-master', 'valdevra-seo-pro'],
        optionalPlugins: [],
        themeCustomizer: {
          layoutTemplate: 'bento-magazine',
          containerMaxWidth: '1360px',
          showRightRail: false,
          showStories: true,
          compactCards: false,
        },
      },
      {
        id: 'template-micro-timeline',
        name: 'Focused Micro-Stream',
        badge: 'Layout',
        tagline: 'Single-column hairline timeline',
        description: 'Centered distraction-free reading column with flat divider-separated notes and minimal navigation.',
        previewColors: ['#F6F7F9', '#FFFFFF', '#18181B'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          layoutTemplate: 'micro-timeline',
          containerMaxWidth: '1160px',
          showRightRail: false,
          showStories: false,
          compactCards: true,
        },
      },
      {
        id: 'template-forum-workspace',
        name: 'Structured Forum Hub',
        badge: 'Layout',
        tagline: 'High-density discussion workspace',
        description: 'Wide workspace with a directory sidebar, compact discussion rows, and right discovery rail.',
        previewColors: ['#11161F', '#18202C', '#38BDF8'],
        requiredPlugins: ['valdevra-social-master', 'valdevra-seo-pro'],
        optionalPlugins: [],
        themeCustomizer: {
          layoutTemplate: 'forum-workspace',
          containerMaxWidth: '1360px',
          showRightRail: true,
          showStories: false,
          compactCards: true,
        },
      },
      {
        id: 'template-media-showcase',
        name: 'Split Showcase Studio',
        badge: 'Layout',
        tagline: 'Icon dock + featured hero story',
        description: 'Compact icon-only vertical dock opening maximum room for a split hero feature story and showcase grid.',
        previewColors: ['#0A0D12', '#11161D', '#60A5FA'],
        requiredPlugins: ['valdevra-social-master', 'valdevra-seo-pro'],
        optionalPlugins: [],
        themeCustomizer: {
          layoutTemplate: 'media-showcase',
          containerMaxWidth: '1360px',
          showRightRail: false,
          showStories: true,
          compactCards: false,
        },
      },
      {
        id: 'commons-snow',
        name: 'Commons Snow',
        tagline: 'Clean daytime social stream',
        description: 'Crisp Snow surface with cobalt interactive accent.',
        previewColors: ['#F6F7F9', '#FFFFFF', '#0F52BA'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'snow',
          accentColor: '#0F52BA',
        },
      },
      {
        id: 'warm-paper',
        name: 'Warm Paper',
        tagline: 'Sunlit editorial reading room',
        description: 'Warm archival paper tone paired with deep terracotta ink.',
        previewColors: ['#FBF8F3', '#FFFDF9', '#9A3412'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'paper',
          accentColor: '#9A3412',
        },
      },
      {
        id: 'botanical-sage',
        name: 'Botanical Commons',
        tagline: 'Calm civic and nature palette',
        description: 'Soft mineral sage background with forest emerald highlights.',
        previewColors: ['#F4F7F5', '#FFFFFF', '#047857'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'sage',
          accentColor: '#047857',
        },
      },
      {
        id: 'atelier-plum',
        name: 'Atelier Plum',
        tagline: 'Studio culture and creator salon',
        description: 'Mist-lilac backdrop accented with rich royal violet.',
        previewColors: ['#F7F5FA', '#FFFFFF', '#6D28D9'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'plum',
          accentColor: '#6D28D9',
        },
      },
      {
        id: 'minimal-ink',
        name: 'Minimal Ink',
        tagline: 'Swiss monochrome broadsheet',
        description: 'Ultra-crisp carbon ink on white with zero visual noise.',
        previewColors: ['#F6F7F9', '#FFFFFF', '#18181B'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'snow',
          accentColor: '#18181B',
        },
      },
      {
        id: 'nordic-slate',
        name: 'Nordic Slate',
        tagline: 'Cool dusk engineering stream',
        description: 'Balanced slate-blue dark mode with high-legibility sky accents.',
        previewColors: ['#11161F', '#18202C', '#38BDF8'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'slate',
          accentColor: '#38BDF8',
        },
      },
      {
        id: 'creator-midnight',
        name: 'Creator Midnight',
        tagline: 'High-contrast dark showcase',
        description: 'Deep obsidian surface built for photography and film stills.',
        previewColors: ['#0A0D12', '#11161D', '#60A5FA'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'midnight',
          accentColor: '#60A5FA',
        },
      },
      {
        id: 'journal-graphite',
        name: 'Journal Graphite',
        tagline: 'Warm charcoal amber edition',
        description: 'Neutral matte graphite surface paired with warm amber signals.',
        previewColors: ['#141416', '#1C1C20', '#F59E0B'],
        requiredPlugins: ['valdevra-social-master'],
        optionalPlugins: ['valdevra-seo-pro'],
        themeCustomizer: {
          colorMode: 'graphite',
          accentColor: '#F59E0B',
        },
      },
    ],
  },

  'valdevra-ai-software-engineering-theme': {
    themeId: 'valdevra-ai-software-engineering-theme',
    headline: 'AI Software Engineering Runtime & AI Platform',
    summary:
      'Pairs the project-installable AI Software Engineering Studio Theme with the independent Engineering Master Plugin (24 capability modules, 12 specialized agents, 10-stage app builder) and the existing AI Agent Development Platform.',
    requiredMasterPlugins: [
      'valdevra-ai-software-engineering',
      'valdevra-ai-agent-development-platform',
    ],
    plugins: [
      {
        id: 'valdevra-ai-software-engineering',
        role: 'required',
        reason: 'Provides all 24 software engineering capabilities, 10-stage code generator, diff review, debugging, and security scans via ai-engineering:core.',
      },
      {
        id: 'valdevra-ai-agent-development-platform',
        role: 'required',
        reason: 'Shared AI model registry, agent runtime, memory, RAG, MCP, A2A, and prompt-injection guardrails.',
      },
      {
        id: 'valdevra-seo-pro',
        role: 'optional',
        reason: 'Optional OpenGraph and metadata support for public studio showcases.',
      },
    ],
    demoLabel: 'Apply Engineering Studio Defaults',
    demoDescription: 'Configures the high-contrast Slate engineering workspace with safe command runner enabled.',
    demoThemeCustomizer: {
      studioTitle: 'Engineering Studio',
      colorMode: 'slate',
      accentColor: '#4F46E5',
      defaultSection: 'dashboard',
      showTerminalPanel: true,
      compactSidebar: false,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'studio-slate',
        name: 'Slate Engineering',
        tagline: 'Balanced dark developer workspace',
        description: 'Cool slate sidebar and hairline panels designed for long build sessions.',
        badge: 'Default',
        previewColors: ['#0F172A', '#111827', '#4F46E5'],
        requiredPlugins: [
          'valdevra-ai-software-engineering',
          'valdevra-ai-agent-development-platform',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          colorMode: 'slate',
          accentColor: '#4F46E5',
          showTerminalPanel: true,
        },
      },
      {
        id: 'studio-obsidian',
        name: 'Obsidian Focus',
        tagline: 'Minimal carbon-dark coding surface',
        description: 'Deep monochrome obsidian surfaces with compact navigation spacing.',
        previewColors: ['#09090B', '#111113', '#4F46E5'],
        requiredPlugins: [
          'valdevra-ai-software-engineering',
          'valdevra-ai-agent-development-platform',
        ],
        themeCustomizer: {
          colorMode: 'obsidian',
          accentColor: '#4F46E5',
          compactSidebar: true,
        },
      },
      {
        id: 'studio-paper',
        name: 'Paper Daylight',
        tagline: 'Crisp high-contrast light studio',
        description: 'Daytime light workspace for specification reviews, docs, and architecture.',
        previewColors: ['#F8FAFC', '#FFFFFF', '#4F46E5'],
        requiredPlugins: [
          'valdevra-ai-software-engineering',
          'valdevra-ai-agent-development-platform',
        ],
        themeCustomizer: {
          colorMode: 'paper',
          accentColor: '#4F46E5',
          showTerminalPanel: true,
        },
      },
    ],
  },

  'valdevra-editorial-pro': {
    themeId: 'valdevra-editorial-pro',
    headline: 'Recommended Editorial Publishing Plugins',
    summary:
      'Keep the monograph theme focused on typography and layout while adding reading progress, author spotlights, outlines, newsletters, and SEO from modular plugins.',
    plugins: [
      {
        id: 'valdevra-reading-time',
        role: 'required',
        reason: 'Estimated reading time, word count, and optional scroll reading progress bar.',
      },
      {
        id: 'valdevra-author-bio',
        role: 'optional',
        reason: 'Editorial author spotlight card with role attribution below essays.',
      },
      {
        id: 'valdevra-table-of-contents',
        role: 'optional',
        reason: 'Sticky sidebar section outline for long-form essays and reports.',
      },
      {
        id: 'valdevra-newsletter-cta',
        role: 'optional',
        reason: 'Subscriber capture callout placed cleanly after published dispatches.',
      },
      {
        id: 'valdevra-announcement-bar',
        role: 'optional',
        reason: 'Subtle top banner for new print issues or live briefings.',
      },
      {
        id: 'valdevra-social-share',
        role: 'optional',
        reason: 'Minimal share actions and copy-link button for readers.',
      },
      {
        id: 'valdevra-seo-pro',
        role: 'optional',
        reason: 'OpenGraph previews, title suffixes, and robots directives.',
      },
      {
        id: 'valdevra-schema-jsonld',
        role: 'optional',
        reason: 'Structured Article JSON-LD publishing metadata.',
      },
    ],
    demoLabel: 'Apply Broadsheet Edition Defaults',
    demoDescription: 'Applies the classic paper broadsheet layout with reading time and newsletter defaults.',
    demoThemeCustomizer: {
      colorMode: 'paper',
      frontPageLayout: 'broadsheet',
      containerWidth: '1200px',
      accentColor: '#1E3A8A',
      showSidebar: true,
      showEditionRibbon: true,
      showDropCaps: true,
    },
    demoPluginSettings: {
      'valdevra-reading-time': {
        wordsPerMinute: 220,
        showWordCount: true,
        showProgressBar: true,
      },
    },
    presets: [
      {
        id: 'quiet-monograph',
        name: 'Quiet Monograph',
        tagline: 'Distraction-free single-column reading',
        description: 'Pure paper layout with zero clutter and only reading pace enabled.',
        badge: 'Light',
        previewColors: ['#FAF8F4', '#FFFFFF', '#1E3A8A'],
        requiredPlugins: ['valdevra-reading-time'],
        themeCustomizer: {
          colorMode: 'paper',
          frontPageLayout: 'minimal',
          containerWidth: '1040px',
          accentColor: '#1E3A8A',
          showSidebar: false,
          showEditionRibbon: false,
          showDropCaps: true,
          showReadingProgress: true,
        },
      },
      {
        id: 'broadsheet-magazine',
        name: 'Broadsheet Magazine',
        tagline: 'Flagship publication with outline & newsletter',
        description: 'Classic editorial grid with sidebar, author attribution, TOC, and subscriber CTA.',
        badge: 'Flagship',
        previewColors: ['#FAF8F4', '#EFECE4', '#1E3A8A'],
        requiredPlugins: [
          'valdevra-reading-time',
          'valdevra-author-bio',
          'valdevra-table-of-contents',
          'valdevra-newsletter-cta',
        ],
        themeCustomizer: {
          colorMode: 'paper',
          frontPageLayout: 'broadsheet',
          containerWidth: '1200px',
          accentColor: '#1E3A8A',
          showSidebar: true,
          showEditionRibbon: true,
          showDropCaps: true,
          showReadingProgress: true,
        },
      },
      {
        id: 'curatorial-gallery',
        name: 'Curatorial Gallery',
        tagline: 'Visual feature layout built for shareability',
        description: 'Spacious gallery surface paired with social sharing, SEO, and Article schema.',
        badge: 'Balanced',
        previewColors: ['#F4F4F5', '#FFFFFF', '#0F172A'],
        requiredPlugins: [
          'valdevra-social-share',
          'valdevra-seo-pro',
          'valdevra-schema-jsonld',
        ],
        themeCustomizer: {
          colorMode: 'gallery',
          frontPageLayout: 'curatorial',
          containerWidth: '1280px',
          accentColor: '#0F172A',
          showSidebar: false,
          showEditionRibbon: true,
          showDropCaps: false,
          showReadingProgress: false,
        },
      },
      {
        id: 'ink-evening-edition',
        name: 'Ink Evening Edition',
        tagline: 'Dark reading room with full audience toolkit',
        description: 'High-contrast ink mode with announcement banner, author bio, TOC, and newsletter.',
        badge: 'Full Stack',
        previewColors: ['#0F172A', '#1E293B', '#60A5FA'],
        requiredPlugins: [
          'valdevra-reading-time',
          'valdevra-author-bio',
          'valdevra-table-of-contents',
          'valdevra-announcement-bar',
          'valdevra-newsletter-cta',
        ],
        themeCustomizer: {
          colorMode: 'ink',
          frontPageLayout: 'broadsheet',
          containerWidth: '1200px',
          accentColor: '#60A5FA',
          showSidebar: true,
          showEditionRibbon: true,
          showDropCaps: true,
          showReadingProgress: true,
        },
      },
    ],
  },

  'valdevra-minimal': {
    themeId: 'valdevra-minimal',
    headline: 'Lightweight Companion Plugins',
    summary:
      'Minimal runs cleanly with zero plugins, or pair it with reader essentials for a crisp publishing blog.',
    plugins: [
      { id: 'valdevra-reading-time', role: 'optional', reason: 'Reading time estimates and progress bar.' },
      { id: 'valdevra-author-bio', role: 'optional', reason: 'Author attribution box beneath posts.' },
      { id: 'valdevra-newsletter-cta', role: 'optional', reason: 'Clean reader subscription block.' },
      { id: 'valdevra-social-share', role: 'optional', reason: 'Simple article sharing buttons.' },
      { id: 'valdevra-seo-pro', role: 'optional', reason: 'Meta titles, robots, and OpenGraph tags.' },
    ],
    demoLabel: 'Apply Reader Blog Defaults',
    demoDescription: 'Configures balanced editorial spacing and crisp blue accent.',
    demoThemeCustomizer: {
      accentColor: '#1d4ed8',
      containerWidth: '1120px',
      showSidebar: true,
      heroLayout: 'split',
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'pure-text',
        name: 'Pure Text',
        tagline: 'Zero extra plugins, maximum speed',
        description: 'Pure minimal typography with sidebar hidden and zero plugin overhead.',
        badge: '0 Plugins',
        previewColors: ['#FFFFFF', '#F8FAFC', '#1D4ED8'],
        requiredPlugins: [],
        themeCustomizer: {
          accentColor: '#1d4ed8',
          containerWidth: '960px',
          showSidebar: false,
          heroLayout: 'editorial',
        },
      },
      {
        id: 'reader-blog',
        name: 'Reader Blog',
        tagline: 'Editorial split hero with reading tools',
        description: 'Adds reading time estimates and author bios for personal blogs and essays.',
        badge: 'Light',
        previewColors: ['#FFFFFF', '#EFF6FF', '#2563EB'],
        requiredPlugins: ['valdevra-reading-time', 'valdevra-author-bio'],
        themeCustomizer: {
          accentColor: '#2563eb',
          containerWidth: '1120px',
          showSidebar: true,
          heroLayout: 'split',
        },
      },
      {
        id: 'growth-journal',
        name: 'Growth Journal',
        tagline: 'Full publishing setup with newsletter & SEO',
        description: 'Wide layout equipped for subscriber growth, social distribution, and search visibility.',
        badge: 'Full Stack',
        previewColors: ['#F8FAFC', '#FFFFFF', '#0F172A'],
        requiredPlugins: [
          'valdevra-reading-time',
          'valdevra-newsletter-cta',
          'valdevra-social-share',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          accentColor: '#0f172a',
          containerWidth: '1280px',
          showSidebar: true,
          heroLayout: 'split',
        },
      },
    ],
  },

  'valdevra-atelier-serif': {
    themeId: 'valdevra-atelier-serif',
    headline: 'Atelier & Agency Plugins',
    summary:
      'Pair warm serif typography with client testimonials, team profiles, consultation booking, and lead capture.',
    plugins: [
      { id: 'valdevra-reading-time', role: 'required', reason: 'Reading estimates for long monographs.' },
      { id: 'valdevra-author-bio', role: 'optional', reason: 'Creator signature card below essays.' },
      { id: 'valdevra-testimonials-pro', role: 'required', reason: 'Client quotes and verified ratings.' },
      { id: 'valdevra-contact-leads', role: 'required', reason: 'Lead capture inquiry form.' },
      { id: 'valdevra-booking-scheduler', role: 'optional', reason: 'Client consultation scheduling.' },
      { id: 'valdevra-team-directory', role: 'optional', reason: 'Studio staff directory grid.' },
      { id: 'valdevra-seo-pro', role: 'optional', reason: 'Search metadata and OpenGraph.' },
    ],
    demoLabel: 'Apply Atelier Studio Defaults',
    demoDescription: 'Applies refined single-column serif layout in deep forest green.',
    demoThemeCustomizer: {
      accentColor: '#14532d',
      containerWidth: '1080px',
      gridColumns: '1',
      showSidebar: true,
      compactHeader: false,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'quiet-atelier',
        name: 'Quiet Atelier',
        tagline: 'Intimate single-column journal',
        description: 'Generous serif margins without a sidebar for uninterrupted reading.',
        badge: 'Light',
        previewColors: ['#FAF8F5', '#FFFFFF', '#14532D'],
        requiredPlugins: ['valdevra-reading-time'],
        themeCustomizer: {
          accentColor: '#14532d',
          containerWidth: '960px',
          gridColumns: '1',
          showSidebar: false,
          compactHeader: false,
        },
      },
      {
        id: 'studio-monograph',
        name: 'Studio Monograph',
        tagline: 'Editorial showcase with social proof',
        description: 'Balanced 2-column archive featuring author notes and client testimonials.',
        badge: 'Balanced',
        previewColors: ['#FAF8F5', '#F3EFE9', '#78350F'],
        requiredPlugins: ['valdevra-reading-time', 'valdevra-author-bio', 'valdevra-testimonials-pro'],
        themeCustomizer: {
          accentColor: '#78350f',
          containerWidth: '1080px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
      {
        id: 'agency-portfolio',
        name: 'Agency Portfolio',
        tagline: 'Full client booking & lead-gen studio',
        description: 'Wide studio layout with inquiry form, booking scheduler, team profiles, testimonials, and SEO.',
        badge: 'Full Stack',
        previewColors: ['#F5F2ED', '#FFFFFF', '#14532D'],
        requiredPlugins: [
          'valdevra-contact-leads',
          'valdevra-booking-scheduler',
          'valdevra-testimonials-pro',
          'valdevra-team-directory',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          accentColor: '#14532d',
          containerWidth: '1200px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: true,
        },
      },
    ],
  },

  'valdevra-midnight-ink': {
    themeId: 'valdevra-midnight-ink',
    headline: 'Dark-Mode Creator Plugins',
    summary:
      'Enhance Midnight Ink with structured outlines, embedded videos, scorecards, and newsletter capture.',
    plugins: [
      { id: 'valdevra-reading-time', role: 'required', reason: 'Reading estimates and thin scroll bar.' },
      { id: 'valdevra-table-of-contents', role: 'required', reason: 'Sidebar outline for technical deep dives.' },
      { id: 'valdevra-social-share', role: 'optional', reason: 'Dark-friendly share buttons.' },
      { id: 'valdevra-review-score', role: 'required', reason: 'Animated rating rings and criteria bars.' },
      { id: 'valdevra-video-studio', role: 'optional', reason: 'Lite video embeds and theater mode.' },
      { id: 'valdevra-newsletter-cta', role: 'optional', reason: 'Evening dispatch signup card.' },
      { id: 'valdevra-schema-jsonld', role: 'optional', reason: 'Structured JSON-LD markup.' },
    ],
    demoLabel: 'Apply Midnight Ink Defaults',
    demoDescription: 'Applies amber-accented dark editorial layout.',
    demoThemeCustomizer: {
      accentColor: '#f59e0b',
      containerWidth: '1160px',
      gridColumns: '2',
      showSidebar: true,
      compactHeader: false,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'night-writer',
        name: 'Night Writer',
        tagline: 'Focused dark-mode essay layout',
        description: 'Single-column reading experience with reading pace tracking only.',
        badge: 'Light',
        previewColors: ['#0F172A', '#1E293B', '#F59E0B'],
        requiredPlugins: ['valdevra-reading-time'],
        themeCustomizer: {
          accentColor: '#f59e0b',
          containerWidth: '1040px',
          gridColumns: '1',
          showSidebar: false,
          compactHeader: true,
        },
      },
      {
        id: 'tech-dispatch',
        name: 'Tech Dispatch',
        tagline: 'Structured engineering & analysis blog',
        description: 'Sidebar TOC, reading time, and social sharing for long-form technical writing.',
        badge: 'Balanced',
        previewColors: ['#0F172A', '#1E293B', '#38BDF8'],
        requiredPlugins: [
          'valdevra-reading-time',
          'valdevra-table-of-contents',
          'valdevra-social-share',
        ],
        themeCustomizer: {
          accentColor: '#38bdf8',
          containerWidth: '1160px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
      {
        id: 'creator-review-desk',
        name: 'Creator Review Desk',
        tagline: 'Dark creator hub with scores & video',
        description: 'Adds modular review scorecards, video studio, newsletter signup, and schema JSON-LD.',
        badge: 'Full Stack',
        previewColors: ['#090D16', '#162033', '#F59E0B'],
        requiredPlugins: [
          'valdevra-review-score',
          'valdevra-video-studio',
          'valdevra-newsletter-cta',
          'valdevra-schema-jsonld',
        ],
        themeCustomizer: {
          accentColor: '#f59e0b',
          containerWidth: '1280px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
    ],
  },

  'valdevra-nordic-slate': {
    themeId: 'valdevra-nordic-slate',
    headline: 'Documentation & SaaS Plugins',
    summary:
      'Transform Nordic Slate from a clean docs portal into a complete SaaS product and knowledge-base site.',
    plugins: [
      { id: 'valdevra-table-of-contents', role: 'required', reason: 'Sidebar outline for documentation pages.' },
      { id: 'valdevra-faq-accordion', role: 'required', reason: 'Searchable FAQ and support accordions.' },
      { id: 'valdevra-reading-time', role: 'optional', reason: 'Estimated read time badges.' },
      { id: 'valdevra-pricing-tables', role: 'optional', reason: 'Interactive monthly/annual plan comparison.' },
      { id: 'valdevra-testimonials-pro', role: 'optional', reason: 'Verified customer quotes.' },
      { id: 'valdevra-contact-leads', role: 'optional', reason: 'Sales and demo request form.' },
      { id: 'valdevra-trust-badges', role: 'optional', reason: 'Security and guarantee trust bar.' },
      { id: 'valdevra-cookie-consent', role: 'optional', reason: 'GDPR cookie preference banner.' },
      { id: 'valdevra-seo-pro', role: 'required', reason: 'SEO metadata and OpenGraph tags.' },
    ],
    demoLabel: 'Apply Nordic Slate Defaults',
    demoDescription: 'Applies compact sky-blue Nordic Slate header and 2-column grid.',
    demoThemeCustomizer: {
      accentColor: '#0369a1',
      containerWidth: '1180px',
      gridColumns: '2',
      showSidebar: true,
      compactHeader: true,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'clean-docs',
        name: 'Clean Docs',
        tagline: 'Lightweight technical documentation portal',
        description: 'Fast compact header with sidebar table of contents only.',
        badge: 'Light',
        previewColors: ['#F8FAFC', '#FFFFFF', '#0369A1'],
        requiredPlugins: ['valdevra-table-of-contents'],
        themeCustomizer: {
          accentColor: '#0369a1',
          containerWidth: '1040px',
          gridColumns: '1',
          showSidebar: true,
          compactHeader: true,
        },
      },
      {
        id: 'saas-knowledge-base',
        name: 'SaaS Knowledge Base',
        tagline: 'Self-serve help center with FAQ search',
        description: 'Combines TOC, searchable FAQs, reading time, and SEO indexing.',
        badge: 'Balanced',
        previewColors: ['#F1F5F9', '#FFFFFF', '#0284C7'],
        requiredPlugins: [
          'valdevra-table-of-contents',
          'valdevra-faq-accordion',
          'valdevra-reading-time',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          accentColor: '#0284c7',
          containerWidth: '1180px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: true,
        },
      },
      {
        id: 'product-company',
        name: 'Product Company',
        tagline: 'Complete SaaS marketing & compliance stack',
        description: 'Equips the site with pricing tiers, FAQs, testimonials, lead form, trust badges, and GDPR consent.',
        badge: 'Full Stack',
        previewColors: ['#F8FAFC', '#E2E8F0', '#0F172A'],
        requiredPlugins: [
          'valdevra-pricing-tables',
          'valdevra-faq-accordion',
          'valdevra-testimonials-pro',
          'valdevra-contact-leads',
          'valdevra-trust-badges',
          'valdevra-cookie-consent',
        ],
        themeCustomizer: {
          accentColor: '#0f172a',
          containerWidth: '1280px',
          gridColumns: '2',
          showSidebar: false,
          compactHeader: false,
        },
      },
    ],
  },

  'valdevra-obsidian': {
    themeId: 'valdevra-obsidian',
    headline: 'Obsidian Launch & Media Plugins',
    summary:
      'Keep Obsidian razor-minimal with zero plugins, or arm it for product launches, trailers, and live support.',
    plugins: [
      { id: 'valdevra-video-studio', role: 'required', reason: 'Embedded product demos and trailers.' },
      { id: 'valdevra-social-share', role: 'optional', reason: 'Quick share controls.' },
      { id: 'valdevra-announcement-bar', role: 'required', reason: 'Top release banner.' },
      { id: 'valdevra-countdown-timer', role: 'optional', reason: 'Live launch countdown.' },
      { id: 'valdevra-pricing-tables', role: 'optional', reason: 'Plan tiers and annual billing toggle.' },
      { id: 'valdevra-live-support', role: 'optional', reason: 'Floating customer support widget.' },
      { id: 'valdevra-cookie-consent', role: 'optional', reason: 'GDPR cookie preference banner.' },
      { id: 'valdevra-seo-pro', role: 'required', reason: 'OpenGraph and robots tags.' },
    ],
    demoLabel: 'Apply Obsidian Defaults',
    demoDescription: 'Applies pure dark canvas with sky-blue accent.',
    demoThemeCustomizer: {
      accentColor: '#38bdf8',
      containerWidth: '1160px',
      showSidebar: true,
      compactHeader: false,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'stealth-notes',
        name: 'Stealth Notes',
        tagline: 'Pure dark canvas with zero plugins',
        description: 'Fastest possible setup for changelogs, essays, and dark minimal sites.',
        badge: '0 Plugins',
        previewColors: ['#09090B', '#18181B', '#38BDF8'],
        requiredPlugins: [],
        themeCustomizer: {
          accentColor: '#38bdf8',
          containerWidth: '1040px',
          showSidebar: false,
          compactHeader: true,
        },
      },
      {
        id: 'video-showcase',
        name: 'Video Showcase',
        tagline: 'Dark media showcase with SEO & sharing',
        description: 'Adds lite video embeds, social sharing, and OpenGraph optimization.',
        badge: 'Balanced',
        previewColors: ['#09090B', '#18181B', '#A855F7'],
        requiredPlugins: ['valdevra-video-studio', 'valdevra-social-share', 'valdevra-seo-pro'],
        themeCustomizer: {
          accentColor: '#a855f7',
          containerWidth: '1160px',
          showSidebar: true,
          compactHeader: false,
        },
      },
      {
        id: 'pro-launch-site',
        name: 'Pro Launch Site',
        tagline: 'High-contrast product launch toolkit',
        description: 'Equips Obsidian with announcement bar, countdown timer, pricing tables, live support, and cookie consent.',
        badge: 'Full Stack',
        previewColors: ['#050507', '#18181B', '#38BDF8'],
        requiredPlugins: [
          'valdevra-announcement-bar',
          'valdevra-countdown-timer',
          'valdevra-pricing-tables',
          'valdevra-live-support',
          'valdevra-cookie-consent',
        ],
        themeCustomizer: {
          accentColor: '#38bdf8',
          containerWidth: '1280px',
          showSidebar: true,
          compactHeader: false,
        },
      },
    ],
  },

  'valdevra-swiss-grid': {
    themeId: 'valdevra-swiss-grid',
    headline: 'Swiss Studio & Consulting Plugins',
    summary:
      'Add directory cards, consultation booking, quote estimators, and opening hours to the Swiss grid.',
    plugins: [
      { id: 'valdevra-reading-time', role: 'required', reason: 'Reading estimates for essays.' },
      { id: 'valdevra-team-directory', role: 'required', reason: 'Filterable team directory.' },
      { id: 'valdevra-contact-leads', role: 'required', reason: 'Structured inquiry capture form.' },
      { id: 'valdevra-booking-scheduler', role: 'optional', reason: 'Consultation appointment scheduling.' },
      { id: 'valdevra-invoice-quote', role: 'optional', reason: 'Interactive project quote estimator.' },
      { id: 'valdevra-business-hours', role: 'optional', reason: 'Office address and hours card.' },
      { id: 'valdevra-seo-pro', role: 'optional', reason: 'SEO metadata and OpenGraph.' },
      { id: 'valdevra-schema-jsonld', role: 'optional', reason: 'Structured JSON-LD markup.' },
    ],
    demoLabel: 'Apply Swiss Grid Defaults',
    demoDescription: 'Applies bold Swiss red accent with crisp 2-column grid.',
    demoThemeCustomizer: {
      accentColor: '#dc2626',
      containerWidth: '1200px',
      gridColumns: '2',
      showSidebar: true,
      compactHeader: false,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'swiss-core',
        name: 'Swiss Grid Core',
        tagline: 'Crisp typographic grid, minimal setup',
        description: 'Pure architectural rhythm with reading time only.',
        badge: 'Light',
        previewColors: ['#FFFFFF', '#F4F4F5', '#DC2626'],
        requiredPlugins: ['valdevra-reading-time'],
        themeCustomizer: {
          accentColor: '#dc2626',
          containerWidth: '1040px',
          gridColumns: '1',
          showSidebar: false,
          compactHeader: true,
        },
      },
      {
        id: 'design-studio',
        name: 'Design Studio',
        tagline: 'Team showcase & inquiry workflow',
        description: 'Includes team directory, lead capture form, and search metadata.',
        badge: 'Balanced',
        previewColors: ['#FFFFFF', '#FAFAFA', '#18181B'],
        requiredPlugins: ['valdevra-team-directory', 'valdevra-contact-leads', 'valdevra-seo-pro'],
        themeCustomizer: {
          accentColor: '#18181b',
          containerWidth: '1200px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
      {
        id: 'consulting-agency',
        name: 'Consulting Agency',
        tagline: 'Booking, quotes, hours & schema',
        description: 'Full services stack with lead forms, scheduling, quote calculator, office hours, and JSON-LD.',
        badge: 'Full Stack',
        previewColors: ['#F8FAFC', '#FFFFFF', '#DC2626'],
        requiredPlugins: [
          'valdevra-contact-leads',
          'valdevra-booking-scheduler',
          'valdevra-invoice-quote',
          'valdevra-business-hours',
          'valdevra-schema-jsonld',
        ],
        themeCustomizer: {
          accentColor: '#dc2626',
          containerWidth: '1280px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
    ],
  },

  'valdevra-vermilion-press': {
    themeId: 'valdevra-vermilion-press',
    headline: 'Newsroom & Review Press Plugins',
    summary:
      'Scale Vermilion Press from a daily briefing sheet to a sponsored review newsroom.',
    plugins: [
      { id: 'valdevra-reading-time', role: 'required', reason: 'Reading time and scroll progress bar.' },
      { id: 'valdevra-author-bio', role: 'required', reason: 'Journalist attribution card.' },
      { id: 'valdevra-social-share', role: 'optional', reason: 'Reader share controls.' },
      { id: 'valdevra-newsletter-cta', role: 'required', reason: 'Daily briefing subscription CTA.' },
      { id: 'valdevra-review-score', role: 'optional', reason: 'Modular product scorecards.' },
      { id: 'valdevra-affiliate-pro', role: 'optional', reason: 'Partner price comparison & disclosures.' },
      { id: 'valdevra-specs-matrix', role: 'optional', reason: 'Pros & cons and specs matrix.' },
      { id: 'valdevra-announcement-bar', role: 'optional', reason: 'Breaking news or deal banner.' },
      { id: 'valdevra-seo-pro', role: 'required', reason: 'News SEO and OpenGraph.' },
      { id: 'valdevra-schema-jsonld', role: 'optional', reason: 'Article structured JSON-LD.' },
    ],
    demoLabel: 'Apply Vermilion Newsroom Defaults',
    demoDescription: 'Applies vermilion crimson press styling with 2-column layout.',
    demoThemeCustomizer: {
      accentColor: '#b91c1c',
      containerWidth: '1160px',
      gridColumns: '2',
      showSidebar: true,
      compactHeader: false,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'press-briefing',
        name: 'Press Briefing',
        tagline: 'Fast single-column daily edition',
        description: 'Clean newsprint look with reading time only.',
        badge: 'Light',
        previewColors: ['#FAF8F4', '#FFFFFF', '#B91C1C'],
        requiredPlugins: ['valdevra-reading-time'],
        themeCustomizer: {
          accentColor: '#b91c1c',
          containerWidth: '1040px',
          gridColumns: '1',
          showSidebar: false,
          compactHeader: true,
        },
      },
      {
        id: 'editorial-newsroom',
        name: 'Editorial Newsroom',
        tagline: 'Byline, sharing, newsletter & schema',
        description: 'Built for independent publications growing daily subscribers and search trust.',
        badge: 'Balanced',
        previewColors: ['#FAF8F4', '#F3EFE6', '#B91C1C'],
        requiredPlugins: [
          'valdevra-author-bio',
          'valdevra-social-share',
          'valdevra-newsletter-cta',
          'valdevra-schema-jsonld',
        ],
        themeCustomizer: {
          accentColor: '#b91c1c',
          containerWidth: '1160px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
      {
        id: 'sponsored-reviews',
        name: 'Sponsored Reviews',
        tagline: 'Consumer press with scores & partner deals',
        description: 'Adds scorecards, affiliate comparisons, specs matrix, top banner, and SEO.',
        badge: 'Full Stack',
        previewColors: ['#FFFFFF', '#FEF2F2', '#991B1B'],
        requiredPlugins: [
          'valdevra-review-score',
          'valdevra-affiliate-pro',
          'valdevra-specs-matrix',
          'valdevra-announcement-bar',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          accentColor: '#991b1b',
          containerWidth: '1280px',
          gridColumns: '2',
          showSidebar: true,
          compactHeader: false,
        },
      },
    ],
  },

  'valdevra-core-theme': {
    themeId: 'valdevra-core-theme',
    headline: 'Core Fallback Companion Plugins',
    summary:
      'Use Core Fallback cleanly with zero plugins, or add baseline SEO, reading pace, and compliance helpers.',
    plugins: [
      { id: 'valdevra-seo-pro', role: 'optional', reason: 'Standard meta tags and OpenGraph previews.' },
      { id: 'valdevra-reading-time', role: 'optional', reason: 'Estimated reading time indicator.' },
      { id: 'valdevra-cookie-consent', role: 'optional', reason: 'GDPR cookie preference banner.' },
      { id: 'valdevra-accessibility-kit', role: 'optional', reason: 'Visitor WCAG accessibility toolbar.' },
    ],
    demoLabel: 'Apply Core Standard Defaults',
    demoDescription: 'Resets to clean slate accent with sidebar enabled.',
    demoThemeCustomizer: {
      accentColor: '#0f172a',
      showSidebar: true,
    },
    demoPluginSettings: {},
    presets: [
      {
        id: 'clean-core',
        name: 'Clean Core',
        tagline: 'Zero plugins safe-mode baseline',
        description: 'Ultra-clean fallback layout with no sidebar and zero extra plugins.',
        badge: '0 Plugins',
        previewColors: ['#FFFFFF', '#F8FAFC', '#0F172A'],
        requiredPlugins: [],
        themeCustomizer: {
          accentColor: '#0f172a',
          showSidebar: false,
        },
      },
      {
        id: 'standard-site',
        name: 'Standard Site',
        tagline: 'Minimal publishing baseline',
        description: 'Enables sidebar with reading time and core SEO metadata.',
        badge: 'Light',
        previewColors: ['#FFFFFF', '#F1F5F9', '#2563EB'],
        requiredPlugins: ['valdevra-seo-pro', 'valdevra-reading-time'],
        themeCustomizer: {
          accentColor: '#2563eb',
          showSidebar: true,
        },
      },
      {
        id: 'compliance-ready',
        name: 'Compliance Ready',
        tagline: 'GDPR & WCAG ready baseline',
        description: 'Adds cookie consent, accessibility controls, and SEO tags.',
        badge: 'Balanced',
        previewColors: ['#F8FAFC', '#FFFFFF', '#0F766E'],
        requiredPlugins: [
          'valdevra-cookie-consent',
          'valdevra-accessibility-kit',
          'valdevra-seo-pro',
        ],
        themeCustomizer: {
          accentColor: '#0f766e',
          showSidebar: true,
        },
      },
    ],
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

export function isMasterPluginId(id: string): boolean {
  return Boolean(getMasterPluginById(id)) || STANDALONE_MASTER_PLUGIN_IDS.includes(id);
}

/**
 * Expands 1 or more Master Plugin references (suite IDs from MASTER_PLUGIN_CATALOG
 * and/or standalone master orchestrator plugin IDs) into ordered, deduplicated
 * concrete plugin IDs ready for installation and activation.
 */
export function expandMasterPluginIds(masterIds: readonly string[]): {
  pluginIds: string[];
  standaloneMasterIds: string[];
  suiteIds: string[];
} {
  const seen = new Set<string>();
  const pluginIds: string[] = [];
  const standaloneMasterIds: string[] = [];
  const suiteIds: string[] = [];

  for (const rawId of masterIds) {
    const id = rawId.trim();
    if (!id) continue;
    const suite = getMasterPluginById(id);
    if (suite) {
      if (!suiteIds.includes(id)) suiteIds.push(id);
      const defaultMembers = suite.members.filter((m) => m.defaultEnabled);
      const targetMembers = defaultMembers.length > 0 ? defaultMembers : suite.members;
      for (const member of targetMembers) {
        if (!seen.has(member.pluginId)) {
          seen.add(member.pluginId);
          pluginIds.push(member.pluginId);
        }
      }
    } else {
      if (!standaloneMasterIds.includes(id)) standaloneMasterIds.push(id);
      if (!seen.has(id)) {
        seen.add(id);
        pluginIds.push(id);
      }
    }
  }

  return { pluginIds, standaloneMasterIds, suiteIds };
}

export function getRequiredMasterPluginIdsForTheme(themeId: string): string[] {
  const recipe = getThemeRecipe(themeId);
  if (!recipe) return [];
  const combined: string[] = [];
  const seen = new Set<string>();
  for (const id of recipe.requiredMasterPlugins ?? []) {
    if (id && !seen.has(id)) {
      seen.add(id);
      combined.push(id);
    }
  }
  for (const spec of recipe.plugins) {
    if (spec.role === 'required' && isMasterPluginId(spec.id) && !seen.has(spec.id)) {
      seen.add(spec.id);
      combined.push(spec.id);
    }
  }
  return combined;
}

export function getRequiredPluginIdsForTheme(themeId: string): string[] {
  const recipe = getThemeRecipe(themeId);
  if (!recipe) return [];
  const requiredMasterIds = getRequiredMasterPluginIdsForTheme(themeId);
  const { pluginIds: expandedMasterPluginIds } = expandMasterPluginIds(requiredMasterIds);
  const seen = new Set<string>();
  const ordered: string[] = [];

  // Activate required Master Plugins first so their core services register before dependents.
  for (const id of expandedMasterPluginIds) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const spec of recipe.plugins) {
    if (spec.role === 'required' && !seen.has(spec.id)) {
      seen.add(spec.id);
      ordered.push(spec.id);
    }
  }
  return ordered;
}

export function getThemePresets(themeId: string): readonly ThemePreset[] {
  return getThemeRecipe(themeId)?.presets ?? [];
}

export function getThemePreset(themeId: string, presetId: string): ThemePreset | null {
  return getThemePresets(themeId).find((p) => p.id === presetId) ?? null;
}

export function resolveThemeDependencyStatus(
  themeId: string,
  enabledPlugins: readonly string[],
  linkedPlugins: readonly string[]
): ThemeDependencyStatus {
  const recipe = getThemeRecipe(themeId);
  const requiredMasterIds = getRequiredMasterPluginIdsForTheme(themeId);
  const { pluginIds: expandedMasterPluginIds } = expandMasterPluginIds(requiredMasterIds);
  const requiredIds = getRequiredPluginIdsForTheme(themeId);
  const optionalIds = recipe
    ? recipe.plugins
        .filter((p) => p.role === 'optional' && !requiredIds.includes(p.id))
        .map((p) => p.id)
    : [];
  const enabledSet = new Set(enabledPlugins);
  const activeLinkedSet = new Set(linkedPlugins.filter((id) => enabledSet.has(id)));

  const activeLinkedIds = requiredIds.filter((id) => activeLinkedSet.has(id));
  const globalOnlyRequiredIds = requiredIds.filter(
    (id) => enabledSet.has(id) && !activeLinkedSet.has(id)
  );
  const missingRequiredIds = requiredIds.filter((id) => !activeLinkedSet.has(id));

  const missingMasterIds = requiredMasterIds.filter((masterId) => {
    const suite = getMasterPluginById(masterId);
    if (suite) {
      const defaultMembers = suite.members.filter((m) => m.defaultEnabled);
      const targetMembers = defaultMembers.length > 0 ? defaultMembers : suite.members;
      return targetMembers.some((m) => !activeLinkedSet.has(m.pluginId));
    }
    return !activeLinkedSet.has(masterId);
  });

  return {
    requiredIds,
    requiredMasterIds,
    expandedMasterPluginIds,
    missingMasterIds,
    optionalIds,
    activeLinkedIds,
    globalOnlyRequiredIds,
    missingRequiredIds,
    allRequiredSatisfied: missingRequiredIds.length === 0,
  };
}

export function resolvePresetPluginStatus(
  preset: ThemePreset,
  enabledPlugins: readonly string[],
  linkedPlugins: readonly string[]
): PresetPluginStatus {
  const requiredIds = [...preset.requiredPlugins];
  const enabledSet = new Set(enabledPlugins);
  const activeLinkedSet = new Set(linkedPlugins.filter((id) => enabledSet.has(id)));

  const activeLinkedIds = requiredIds.filter((id) => activeLinkedSet.has(id));
  const globalOnlyIds = requiredIds.filter((id) => enabledSet.has(id) && !activeLinkedSet.has(id));
  const missingIds = requiredIds.filter((id) => !activeLinkedSet.has(id));

  return {
    requiredIds,
    activeLinkedIds,
    globalOnlyIds,
    missingIds,
    ready: missingIds.length === 0,
  };
}
