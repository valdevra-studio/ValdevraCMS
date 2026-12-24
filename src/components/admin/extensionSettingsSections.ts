/**
 * Pure, deterministic settings section categorizer for every ValdevraCMS Pro
 * theme and plugin (built-in and external/user-installed).
 *
 * Guarantees that every declared Zod field key appears in exactly one vertical
 * menu section (zero dropped fields, zero duplicates).
 */

export type ExtensionSectionIcon =
  | 'sparkles'
  | 'layout'
  | 'palette'
  | 'image'
  | 'star'
  | 'shopping-bag'
  | 'type'
  | 'sliders'
  | 'eye'
  | 'globe'
  | 'shield'
  | 'share'
  | 'code'
  | 'bar-chart'
  | 'bell'
  | 'search'
  | 'book'
  | 'info'
  | 'plug'
  | 'wand';

export interface ExtensionSettingsSection {
  id: string;
  label: string;
  shortSubtitle: string;
  description: string;
  icon: ExtensionSectionIcon;
  group: 'Configure' | 'Plugins' | 'Social Plugins' | 'System';
  /** Zod field keys rendered inside this section. Empty for custom/info panels. */
  fieldKeys: string[];
  /** Custom non-field panel identifier. */
  specialPanel?:
    | 'theme-presets'
    | 'cine-presets'
    | 'store-demo'
    | 'theme-plugins-hub'
    | 'linked-plugin-settings'
    | 'social-module-settings'
    | 'theme-tokens'
    | 'project-dashboard'
    | 'plugin-manifest';
  /** Present when this section hosts settings for a plugin activated from inside a theme. */
  linkedPluginId?: string;
  linkedPluginName?: string;
  /** Present when this section hosts settings for an active specialist social module. */
  socialModuleId?: string;
}

export interface ThemeLinkedPluginTabMeta {
  id: string;
  name: string;
  version?: string;
  fieldCount?: number;
}

export interface ThemeSocialModuleTabMeta {
  id: string;
  name: string;
  category: string;
  version?: string;
  fieldCount?: number;
}

interface CuratedSectionBlueprint {
  id: string;
  label: string;
  shortSubtitle: string;
  description: string;
  icon: ExtensionSectionIcon;
  keys: readonly string[];
}

const CURATED_THEME_BLUEPRINTS: Record<string, readonly CuratedSectionBlueprint[]> = {
  'valdevra-social-network': [
    {
      id: 'identity',
      label: 'Identity & Brand',
      shortSubtitle: 'Name, tagline & header',
      description: 'Configure your network wordmark, subtitle, header behavior, verification badges, and module status cue.',
      icon: 'globe',
      keys: [
        'networkBrandName',
        'networkTagline',
        'showVerifiedBadges',
        'showActiveModulesCount',
        'stickyTopBar',
      ],
    },
    {
      id: 'palette',
      label: 'Appearance & Palette',
      shortSubtitle: 'Modes, accent & density',
      description: 'Choose from 7 light and dark reading surfaces, accent color, card corner radius, text scale, and density.',
      icon: 'palette',
      keys: [
        'colorMode',
        'accentColor',
        'cardRadius',
        'fontScale',
        'compactCards',
      ],
    },
    {
      id: 'feed',
      label: 'Feed & Stories',
      shortSubtitle: 'Timeline, filters & rings',
      description: 'Set default feed tab, format filter, 24h stories visibility, ring styling, timestamps, and keyboard shortcuts.',
      icon: 'layout',
      keys: [
        'defaultFeedTab',
        'defaultContentFilter',
        'showStories',
        'storyRingStyle',
        'showPostTimestamps',
        'enableKeyboardShortcuts',
      ],
    },
    {
      id: 'rails',
      label: 'Layout & Rails',
      shortSubtitle: 'Templates, width & rails',
      description: 'Choose structural layout template, shell width, right discovery sidebar cards, and mobile bottom navigation labels.',
      icon: 'sliders',
      keys: [
        'layoutTemplate',
        'showRightRail',
        'containerMaxWidth',
        'showTrendingPanel',
        'showPeopleToFollow',
        'showUpcomingEvents',
        'mobileNavLabels',
      ],
    },
    {
      id: 'composer',
      label: 'Composer & Reading',
      shortSubtitle: 'Prompt, counter & polls',
      description: 'Control composer placeholder copy, character counter, topic chips, media alt-text input, and inline polls.',
      icon: 'type',
      keys: [
        'composerPlaceholder',
        'showCharCounter',
        'showTopicChips',
        'showAltTextField',
        'enablePollsInFeed',
      ],
    },
  ],
  'valdevra-store-pro': [
    {
      id: 'layout',
      label: 'Store Layout',
      shortSubtitle: 'Posters, grid & bar',
      description: 'Choose from 5 product display modes including vertical movie-style posters, column density, container width, and live filters.',
      icon: 'layout',
      keys: [
        'storeLayout',
        'gridColumns',
        'containerWidth',
        'compactHeader',
        'showSidebar',
        'showCategoryBar',
        'showLayoutSwitcher',
      ],
    },
    {
      id: 'palette',
      label: 'Surface & Gradient',
      shortSubtitle: 'Modes & ring colors',
      description: 'Switch between Obsidian Noir, Porcelain Light, and Midnight Cobalt and customize your signature gradient.',
      icon: 'palette',
      keys: [
        'colorMode',
        'accentColor',
        'gradientStartColor',
        'gradientEndColor',
      ],
    },
    {
      id: 'hero',
      label: 'Hero Showcase',
      shortSubtitle: 'Spotlight & headline',
      description: 'Configure the home storefront hero composition, eyebrow, headline, supporting copy, and primary action label.',
      icon: 'image',
      keys: [
        'showHeroShowcase',
        'heroStyle',
        'heroEyebrow',
        'heroHeadline',
        'heroSubheadline',
        'heroCtaLabel',
      ],
    },
    {
      id: 'cards',
      label: 'Product Cards',
      shortSubtitle: 'Notes, price & buy',
      description: 'Control gradient circular rating rings, score scale, prices, quick Add to Cart buttons, and partner line on cards.',
      icon: 'shopping-bag',
      keys: [
        'storeHeadingText',
        'defaultCurrencySymbol',
        'showScoreRingOnCards',
        'cardScoreScale',
        'showPriceOnCards',
        'showQuickAddOnCards',
        'showAffiliateBadge',
      ],
    },
    {
      id: 'single',
      label: 'Product Page',
      shortSubtitle: 'Gallery & related',
      description: 'Customize the single product gallery rating note, quick-buy summary column, related store shelf, and footer tagline.',
      icon: 'type',
      keys: [
        'singleShowGalleryScore',
        'singleShowBuySummary',
        'singleShowRelatedShelf',
        'relatedHeading',
        'footerTagline',
      ],
    },
  ],
  'valdevra-cine-review': [
    {
      id: 'layout',
      label: 'Niche & Layout',
      shortSubtitle: 'Store grid & width',
      description: 'Configure storefront display mode, card aspect ratio, columns, container width, and structural toggles.',
      icon: 'layout',
      keys: [
        'reviewPreset',
        'storeLayout',
        'cardAspectRatio',
        'gridColumns',
        'containerWidth',
        'showHeroSection',
        'showCategoryFilterBar',
        'showSidebar',
      ],
    },
    {
      id: 'palette',
      label: 'Surface & Gradient',
      shortSubtitle: 'Modes & colors',
      description: 'Switch canvas surface mode and customize the signature gradient used across rings, rating bars, and buttons.',
      icon: 'palette',
      keys: [
        'colorMode',
        'gradientPreset',
        'accentColor',
        'gradientStartColor',
        'gradientEndColor',
      ],
    },
    {
      id: 'header-video',
      label: 'Header & Video',
      shortSubtitle: 'Ring, scrim & clips',
      description: 'Control score circle overlays on cover images, clickable header links, scrim styles, and video duration badges.',
      icon: 'image',
      keys: [
        'showScoreCircleOnImages',
        'scoreCirclePosition',
        'scoreScale',
        'showHeaderImageLink',
        'showAffiliateButtonOnHeader',
        'headerImageOverlayStyle',
        'showVideoDurationBadge',
      ],
    },
    {
      id: 'review-motion',
      label: 'Review & Motion',
      shortSubtitle: 'Verdict & animations',
      description: 'Set default article formats, video and scorecard placements, progress bar styles, and animation intensity.',
      icon: 'star',
      keys: [
        'defaultArticleFormat',
        'defaultVideoPosition',
        'defaultReviewBoxPosition',
        'animationStyle',
        'scoreBarStyle',
        'showProsCons',
        'showSpecsTable',
        'showReadingProgress',
      ],
    },
    {
      id: 'affiliate',
      label: 'Affiliate & CTA',
      shortSubtitle: 'Buttons & disclosure',
      description: 'Customize global partner branding, affiliate button labels, styles, gradient colors, and legal disclosure copy.',
      icon: 'shopping-bag',
      keys: [
        'showAffiliateButtonOnCards',
        'affiliateBrandLabel',
        'affiliateButtonText',
        'affiliateButtonStyle',
        'affiliateButtonStartColor',
        'affiliateButtonEndColor',
        'affiliateButtonTextColor',
        'affiliateDisclosureText',
      ],
    },
    {
      id: 'labels',
      label: 'Copy & Labels',
      shortSubtitle: 'Headings & text',
      description: 'Override storefront headlines, navigation CTA text, and review scorecard section headings.',
      icon: 'type',
      keys: [
        'storeHeadingText',
        'storeSubtitleText',
        'heroActionLabel',
        'verdictHeadingText',
        'videoSectionTitle',
        'prosHeadingText',
        'consHeadingText',
        'specsSectionTitle',
      ],
    },
  ],
  'valdevra-editorial-pro': [
    {
      id: 'layout',
      label: 'Layout & Grid',
      shortSubtitle: 'Front page & width',
      description: 'Adjust front-page editorial composition, maximum reading width, and sidebar visibility.',
      icon: 'layout',
      keys: ['frontPageLayout', 'containerWidth', 'showSidebar'],
    },
    {
      id: 'palette',
      label: 'Colors & Mode',
      shortSubtitle: 'Surface & accent',
      description: 'Choose base surface mode and primary editorial accent color.',
      icon: 'palette',
      keys: ['colorMode', 'accentColor'],
    },
    {
      id: 'typography',
      label: 'Editorial & Copy',
      shortSubtitle: 'Reading & CTA',
      description: 'Toggle editorial flourishes like edition ribbons, drop caps, reading progress, and header CTA text.',
      icon: 'type',
      keys: ['showEditionRibbon', 'showDropCaps', 'showReadingProgress', 'heroActionLabel'],
    },
  ],
};

const CURATED_PLUGIN_BLUEPRINTS: Record<string, readonly CuratedSectionBlueprint[]> = {
  'valdevra-dash-snapshot-studio': [
    {
      id: 'automation',
      label: 'Automation',
      shortSubtitle: 'Auto-generate & sync',
      description:
        'Control automatic screenshot generation when activating the plugin, saving catalog items, and syncing to Media Library.',
      icon: 'sparkles',
      keys: ['autoGenerateAllOnActivate', 'autoCaptureOnSave', 'autoSyncToMedia'],
    },
    {
      id: 'buttons',
      label: 'Buttons & Auto-Hide',
      shortSubtitle: 'Update, Capture, Remove',
      description:
        'Automatically hide manual Update, Capture, Remove, and toolbar controls while automation is active, or toggle each control individually.',
      icon: 'shield',
      keys: [
        'hideManualButtonsWhenAutoActive',
        'showCardCaptureButtons',
        'showRemoveButtons',
        'showBatchToolbar',
        'showSettingsCaptureButtons',
      ],
    },
    {
      id: 'display',
      label: 'Display & Preview',
      shortSubtitle: 'Banners & badges',
      description:
        'Choose whether featured images, source badges, fullscreen inspect, and Live Preview toggles appear on cards.',
      icon: 'eye',
      keys: [
        'showFeaturedImages',
        'showSourceBadge',
        'showInspectButton',
        'showLivePreviewToggle',
      ],
    },
    {
      id: 'output',
      label: 'Output & Export',
      shortSubtitle: 'Format, quality & modal',
      description:
        'Configure screenshot image encoding and control Download and Save to Media buttons inside the preview modal.',
      icon: 'sliders',
      keys: ['imageFormat', 'imageQuality', 'showDownloadButton', 'showSaveToMediaButton'],
    },
  ],
  'valdevra-seo-pro': [
    {
      id: 'metadata',
      label: 'Meta Titles',
      shortSubtitle: 'Title suffix',
      description: 'Configure default document title formatting appended across published pages and articles.',
      icon: 'globe',
      keys: ['titleSuffix'],
    },
    {
      id: 'indexing',
      label: 'Indexing & Social',
      shortSubtitle: 'Robots & OpenGraph',
      description: 'Manage crawler directives and OpenGraph social metadata generation.',
      icon: 'search',
      keys: ['defaultRobots', 'enableOpenGraph'],
    },
  ],
  'valdevra-analytics-widget': [
    {
      id: 'tracking',
      label: 'Tracking',
      shortSubtitle: 'Metrics & limits',
      description: 'Control local analytics collection and top-route dashboard display limits.',
      icon: 'bar-chart',
      keys: ['enableTracking', 'maxTopRoutes'],
    },
    {
      id: 'privacy',
      label: 'Privacy Filter',
      shortSubtitle: 'Referrer exclusions',
      description: 'Exclude internal admin traffic and sensitive referrers from pageview tallies.',
      icon: 'shield',
      keys: ['ignoreAdminReferrers'],
    },
  ],
  'valdevra-announcement-bar': [
    {
      id: 'content',
      label: 'Message & CTA',
      shortSubtitle: 'Banner copy & link',
      description: 'Edit the announcement text, action button label, and destination link.',
      icon: 'bell',
      keys: ['message', 'ctaLabel', 'ctaHref'],
    },
    {
      id: 'display',
      label: 'Display',
      shortSubtitle: 'Dismiss behavior',
      description: 'Control whether visitors can dismiss the announcement bar.',
      icon: 'eye',
      keys: ['dismissible'],
    },
  ],
  'valdevra-author-bio': [
    {
      id: 'labels',
      label: 'Attribution',
      shortSubtitle: 'Byline label',
      description: 'Customize the prefix label shown above the author spotlight card.',
      icon: 'type',
      keys: ['labelPrefix'],
    },
    {
      id: 'visibility',
      label: 'Visibility',
      shortSubtitle: 'Badges & placement',
      description: 'Toggle role badge display and whether the author box appears on static pages.',
      icon: 'eye',
      keys: ['showRoleBadge', 'showOnPages'],
    },
  ],
  'valdevra-content-guard': [
    {
      id: 'rules',
      label: 'Editorial Rules',
      shortSubtitle: 'Publish checks',
      description: 'Enforce pre-publish quality checks such as unique headlines and required excerpts.',
      icon: 'shield',
      keys: ['enforceUniqueHeadline', 'requireExcerptOnPublish'],
    },
    {
      id: 'callout',
      label: 'Callout Copy',
      shortSubtitle: 'Warning label',
      description: 'Customize the label displayed inside validation callout notices.',
      icon: 'type',
      keys: ['calloutLabel'],
    },
  ],
  'valdevra-newsletter-cta': [
    {
      id: 'content',
      label: 'Content & CTA',
      shortSubtitle: 'Headline & button',
      description: 'Customize the newsletter card headline, supporting copy, and subscribe button text.',
      icon: 'type',
      keys: ['headline', 'description', 'buttonLabel'],
    },
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Slot visibility',
      description: 'Choose whether the newsletter block renders automatically after article content.',
      icon: 'eye',
      keys: ['showAfterContent'],
    },
  ],
  'valdevra-reading-time': [
    {
      id: 'calculation',
      label: 'Reading Speed',
      shortSubtitle: 'Words per minute',
      description: 'Adjust the average words-per-minute formula used to estimate article reading time.',
      icon: 'sliders',
      keys: ['wordsPerMinute'],
    },
    {
      id: 'visibility',
      label: 'Display & Progress',
      shortSubtitle: 'Counts, bar & pages',
      description: 'Control word-count visibility, reading progress bar, and static page display.',
      icon: 'eye',
      keys: ['showWordCount', 'showProgressBar', 'progressBarHeightPx', 'displayOnPages'],
    },
  ],
  'valdevra-schema-jsonld': [
    {
      id: 'publisher',
      label: 'Publisher',
      shortSubtitle: 'Org & site URL',
      description: 'Set the canonical Schema.org organization name and publisher URL.',
      icon: 'globe',
      keys: ['organizationName', 'publisherUrl'],
    },
    {
      id: 'rules',
      label: 'Schema Output',
      shortSubtitle: 'Article JSON-LD',
      description: 'Enable or disable structured Article JSON-LD injection in the document head.',
      icon: 'code',
      keys: ['enableArticleSchema'],
    },
  ],
  'valdevra-social-share': [
    {
      id: 'heading',
      label: 'Heading',
      shortSubtitle: 'Share bar label',
      description: 'Customize the title displayed beside the article share controls.',
      icon: 'type',
      keys: ['headingText'],
    },
    {
      id: 'channels',
      label: 'Share Channels',
      shortSubtitle: 'Buttons & links',
      description: 'Enable or disable individual social sharing networks and one-click link copy.',
      icon: 'share',
      keys: ['enableCopyLink', 'enableXShare', 'enableLinkedIn'],
    },
  ],
  'valdevra-table-of-contents': [
    {
      id: 'heading',
      label: 'Heading',
      shortSubtitle: 'Outline title',
      description: 'Customize the heading displayed at the top of the sidebar outline.',
      icon: 'type',
      keys: ['headingTitle'],
    },
    {
      id: 'structure',
      label: 'Outline Rules',
      shortSubtitle: 'Depth & threshold',
      description: 'Control the minimum heading count and whether nested subheadings are included.',
      icon: 'book',
      keys: ['minHeadings', 'includeSubheadings'],
    },
  ],
  'valdevra-review-score': [
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Slots & visibility',
      description: 'Control where automatic scorecards, top ribbons, and sidebar gauges appear.',
      icon: 'layout',
      keys: ['placement', 'showTopSummaryStrip', 'showSidebarGauge', 'showOnPages'],
    },
    {
      id: 'scoring',
      label: 'Score & Criteria',
      shortSubtitle: 'Scale, niche & copy',
      description: 'Set the fallback niche preset, 10/100 rating scale, ring anchor, notes, verdict text, and heading.',
      icon: 'star',
      keys: [
        'defaultNiche',
        'scoreScale',
        'scoreCirclePosition',
        'showCriteriaNotes',
        'showVerdictSummary',
        'headingOverride',
      ],
    },
    {
      id: 'style',
      label: 'Style & Motion',
      shortSubtitle: 'Bars & gradients',
      description: 'Customize criterion progress bar treatment, gradient ring colors, and animation profile.',
      icon: 'palette',
      keys: [
        'barStyle',
        'useCustomGradient',
        'gradientStartColor',
        'gradientEndColor',
        'enableAnimations',
        'animationStyle',
      ],
    },
    {
      id: 'harmony',
      label: 'Theme Harmony',
      shortSubtitle: 'Conflict protection',
      description: 'Control automatic slot yielding when a native review theme like CineReview Pro is active.',
      icon: 'shield',
      keys: ['avoidThemeDuplication'],
    },
  ],
  'valdevra-video-studio': [
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Slots & sidebar',
      description: 'Choose automatic placement mode, sidebar preview card, and static page support.',
      icon: 'layout',
      keys: ['placement', 'showSidebarThumbnail', 'showOnPages'],
    },
    {
      id: 'playback',
      label: 'Video & Cover',
      shortSubtitle: 'Poster & playback',
      description: 'Configure thumbnail source priority, aspect ratio, fast lite facades, and cinema lightbox.',
      icon: 'image',
      keys: ['coverSourceMode', 'aspectRatio', 'liteFacade', 'enableLightbox'],
    },
    {
      id: 'controls',
      label: 'Controls & Badges',
      shortSubtitle: 'Chrome & accent',
      description: 'Toggle platform labels, duration badges, theater width, external links, and play button color.',
      icon: 'sliders',
      keys: [
        'showPlatformBadge',
        'showDurationBadge',
        'showTheaterToggle',
        'showOpenExternalLink',
        'playButtonColor',
        'sectionHeading',
      ],
    },
    {
      id: 'harmony',
      label: 'Theme Harmony',
      shortSubtitle: 'Conflict protection',
      description: 'Control automatic slot yielding when a native review theme like CineReview Pro is active.',
      icon: 'shield',
      keys: ['avoidThemeDuplication'],
    },
  ],
  'valdevra-affiliate-pro': [
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Header & deal slots',
      description: 'Position full deal tables, quick header buy strips, and sidebar partner cards.',
      icon: 'layout',
      keys: ['placement', 'showHeaderDealBar', 'showSidebarDealCard', 'showOnPages'],
    },
    {
      id: 'offers',
      label: 'Offers & Pricing',
      shortSubtitle: 'Stores & coupons',
      description: 'Configure partner brand label, default CTA labels, multi-retailer comparisons, savings badges, and coupons.',
      icon: 'shopping-bag',
      keys: [
        'brandLabel',
        'defaultCtaLabel',
        'showPriceComparison',
        'highlightBestPrice',
        'showDiscountBadges',
        'showCouponCopy',
      ],
    },
    {
      id: 'style',
      label: 'Button Style',
      shortSubtitle: 'Colors & variant',
      description: 'Customize gradient, solid, or outline affiliate button treatment and text colors.',
      icon: 'palette',
      keys: ['buttonStyle', 'buttonStartColor', 'buttonEndColor', 'buttonTextColor'],
    },
    {
      id: 'compliance',
      label: 'Disclosure & Guard',
      shortSubtitle: 'Rel, FTC & harmony',
      description: 'Set partner disclosure copy, sponsored rel attributes, and native theme deduplication.',
      icon: 'shield',
      keys: ['showDisclosure', 'disclosureText', 'addSponsoredRel', 'avoidThemeDuplication'],
    },
  ],
  'valdevra-specs-matrix': [
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Slots & quick facts',
      description: 'Configure automatic slot position, sidebar quick-facts card, row limit, and page display.',
      icon: 'layout',
      keys: ['placement', 'showSidebarQuickSpecs', 'sidebarSpecLimit', 'showOnPages'],
    },
    {
      id: 'pros-cons',
      label: 'Pros & Cons',
      shortSubtitle: 'Balance & headings',
      description: 'Customize strengths and trade-offs headings, ratio meter bar, and indicator colors.',
      icon: 'star',
      keys: [
        'showProsCons',
        'prosHeading',
        'consHeading',
        'showBalanceMeter',
        'prosAccentColor',
        'consAccentColor',
      ],
    },
    {
      id: 'specs',
      label: 'Specs Matrix',
      shortSubtitle: 'Table layout & filter',
      description: 'Select grid, striped table, or card layout and toggle instant specification filtering.',
      icon: 'book',
      keys: ['showSpecs', 'specsHeading', 'specsLayout', 'enableSpecFilter'],
    },
    {
      id: 'harmony',
      label: 'Theme Harmony',
      shortSubtitle: 'Conflict protection',
      description: 'Control automatic slot yielding when a native review theme like CineReview Pro is active.',
      icon: 'shield',
      keys: ['avoidThemeDuplication'],
    },
  ],
  'valdevra-commerce-pro': [
    {
      id: 'general',
      label: 'Store & Currency',
      shortSubtitle: 'Brand & defaults',
      description: 'Set your direct store name, ISO currency code, symbol, fallback unit price, and checkout assurance message.',
      icon: 'shopping-bag',
      keys: [
        'storeName',
        'currencyCode',
        'currencySymbol',
        'defaultProductPrice',
        'checkoutNotice',
      ],
    },
    {
      id: 'pricing',
      label: 'Tax, Shipping & Promo',
      shortSubtitle: 'Checkout rules',
      description: 'Configure estimated sales tax, flat shipping, free-shipping threshold, and storewide promo coupon codes.',
      icon: 'bar-chart',
      keys: [
        'taxRatePercent',
        'shippingFlatRate',
        'freeShippingThreshold',
        'enableCoupons',
        'storeCouponCode',
        'storeCouponPercent',
      ],
    },
    {
      id: 'placement',
      label: 'Buy Boxes & Bag',
      shortSubtitle: 'Slot visibility',
      description: 'Choose where the shopping bag button, wishlist toggles, and automatic product buy boxes appear on any theme.',
      icon: 'eye',
      keys: [
        'showHeaderCartButton',
        'enableBuyBoxTop',
        'enableBuyBoxBottom',
        'showSidebarBuyCard',
        'enableWishlist',
        'showOnPages',
      ],
    },
    {
      id: 'style',
      label: 'Button Gradient',
      shortSubtitle: 'CTA colors',
      description: 'Customize the gradient start and end hex colors for Add to Cart and Checkout buttons.',
      icon: 'palette',
      keys: ['buttonStartColor', 'buttonEndColor'],
    },
  ],
  'valdevra-contact-leads': [
    {
      id: 'copy',
      label: 'Form Copy',
      shortSubtitle: 'Title & confirmation',
      description: 'Configure form heading, intro text, submit button label, and post-submission confirmation.',
      icon: 'type',
      keys: ['heading', 'subheading', 'submitLabel', 'successMessage'],
    },
    {
      id: 'fields',
      label: 'Fields & Consent',
      shortSubtitle: 'Topics, inbox & GDPR',
      description: 'Manage inquiry service options, recipient email, phone field visibility, and consent checkbox.',
      icon: 'shield',
      keys: ['serviceOptions', 'recipientEmail', 'showPhoneField', 'requireConsent', 'consentText'],
    },
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Automatic slot',
      description: 'Choose whether the lead capture form appears automatically after content, in the sidebar, or manual block only.',
      icon: 'layout',
      keys: ['autoPlacement'],
    },
  ],
  'valdevra-booking-scheduler': [
    {
      id: 'copy',
      label: 'Copy & Reference',
      shortSubtitle: 'Heading & prefix',
      description: 'Customize the booking widget heading, intro copy, and booking confirmation code prefix.',
      icon: 'type',
      keys: ['heading', 'subheading', 'confirmationPrefix'],
    },
    {
      id: 'schedule',
      label: 'Availability',
      shortSubtitle: 'Services & slots',
      description: 'Define bookable services, time slots, session duration, timezone label, and weekend availability.',
      icon: 'sliders',
      keys: ['serviceTypes', 'timeSlots', 'durationMinutes', 'timezoneLabel', 'allowWeekendBookings'],
    },
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Automatic slot',
      description: 'Control where the appointment scheduler renders automatically across site pages.',
      icon: 'layout',
      keys: ['autoPlacement'],
    },
  ],
  'valdevra-live-support': [
    {
      id: 'identity',
      label: 'Identity & Greeting',
      shortSubtitle: 'Title & welcome',
      description: 'Set the support widget brand header, welcome greeting, launcher button text, and operating hours.',
      icon: 'type',
      keys: ['brandTitle', 'welcomeMessage', 'buttonLabel', 'hoursLabel'],
    },
    {
      id: 'channels',
      label: 'Channels & FAQs',
      shortSubtitle: 'Email, phone & replies',
      description: 'Configure direct support contact details, WhatsApp routing, and instant quick-answer responses.',
      icon: 'globe',
      keys: ['supportEmail', 'supportPhone', 'whatsappNumber', 'quickAnswers'],
    },
    {
      id: 'placement',
      label: 'Launcher',
      shortSubtitle: 'Corner & visibility',
      description: 'Toggle the floating customer support launcher and select left or right corner alignment.',
      icon: 'eye',
      keys: ['position', 'showFloatingLauncher'],
    },
  ],
  'valdevra-invoice-quote': [
    {
      id: 'copy',
      label: 'Heading & Currency',
      shortSubtitle: 'Title & symbol',
      description: 'Customize the estimator heading, supporting description, and displayed currency symbol.',
      icon: 'type',
      keys: ['heading', 'subheading', 'currencySymbol'],
    },
    {
      id: 'pricing',
      label: 'Rates & Add-ons',
      shortSubtitle: 'Formula & tax',
      description: 'Set the base fee, unit label, per-unit rate, maximum units, tax percentage, and optional line-item add-ons.',
      icon: 'bar-chart',
      keys: ['baseFee', 'unitLabel', 'unitRate', 'maxUnits', 'taxPercent', 'addonsList'],
    },
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Slot visibility',
      description: 'Choose whether the interactive quote estimator renders automatically below content.',
      icon: 'eye',
      keys: ['autoShowAfterContent'],
    },
  ],
  'valdevra-pricing-tables': [
    {
      id: 'copy',
      label: 'Header & Highlight',
      shortSubtitle: 'Title & featured tier',
      description: 'Configure section heading, subheading, currency symbol, and highlighted plan column.',
      icon: 'type',
      keys: ['heading', 'subheading', 'currencySymbol', 'highlightTier'],
    },
    {
      id: 'billing',
      label: 'Billing & Cart',
      shortSubtitle: 'Annual toggle & sync',
      description: 'Control annual billing discount toggle and direct integration with the shopping cart drawer.',
      icon: 'shopping-bag',
      keys: ['enableAnnualToggle', 'annualDiscountPercent', 'connectToCart'],
    },
    {
      id: 'tiers',
      label: 'Plan Specifications',
      shortSubtitle: 'Starter, Pro & Enterprise',
      description: 'Edit tier names, monthly prices, taglines, feature lists, and button labels.',
      icon: 'sliders',
      keys: ['starterPlanSpec', 'proPlanSpec', 'enterprisePlanSpec'],
    },
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Slot visibility',
      description: 'Control automatic pricing table insertion below published articles and pages.',
      icon: 'eye',
      keys: ['autoShowAfterContent'],
    },
  ],
  'valdevra-trust-badges': [
    {
      id: 'copy',
      label: 'Copy & Payments',
      shortSubtitle: 'Heading & methods',
      description: 'Set the assurance heading, money-back guarantee window, and accepted payment labels.',
      icon: 'type',
      keys: ['heading', 'guaranteeDays', 'paymentMethods'],
    },
    {
      id: 'badges',
      label: 'Visible Badges',
      shortSubtitle: 'Security & support',
      description: 'Toggle SSL encryption, guarantee, fast shipping, and responsive support badges.',
      icon: 'shield',
      keys: ['showSslBadge', 'showGuaranteeBadge', 'showShippingBadge', 'showSupportBadge'],
    },
    {
      id: 'display',
      label: 'Layout & Slot',
      shortSubtitle: 'Style & placement',
      description: 'Choose compact bar or card grid style and select footer or post-content placement.',
      icon: 'layout',
      keys: ['layoutStyle', 'placement'],
    },
  ],
  'valdevra-countdown-timer': [
    {
      id: 'campaign',
      label: 'Campaign Copy',
      shortSubtitle: 'Title & promo code',
      description: 'Customize flash-sale headline, subtitle, one-click coupon code, and expiration notice.',
      icon: 'bell',
      keys: ['campaignTitle', 'campaignSubtitle', 'couponCode', 'expiredMessage'],
    },
    {
      id: 'schedule',
      label: 'Timer Schedule',
      shortSubtitle: 'Target date & fallback',
      description: 'Set an ISO target timestamp or an evergreen countdown duration in hours.',
      icon: 'sliders',
      keys: ['targetIsoDate', 'evergreenHours'],
    },
    {
      id: 'cta',
      label: 'Action & Slot',
      shortSubtitle: 'Button & placement',
      description: 'Configure destination CTA button label, link URL, and automatic slot position.',
      icon: 'layout',
      keys: ['ctaLabel', 'ctaHref', 'autoPlacement'],
    },
  ],
  'valdevra-promo-popup': [
    {
      id: 'content',
      label: 'Offer Content',
      shortSubtitle: 'Copy, code & CTA',
      description: 'Edit the popup modal headline, message body, promo code, and primary CTA button.',
      icon: 'bell',
      keys: ['headline', 'bodyText', 'offerCode', 'ctaLabel', 'ctaHref'],
    },
    {
      id: 'triggers',
      label: 'Trigger Rules',
      shortSubtitle: 'Delay & visibility',
      description: 'Control modal delay seconds, dismissal cooldown days, auto-open behavior, and corner trigger.',
      icon: 'eye',
      keys: ['delaySeconds', 'dismissDays', 'autoShowOnLoad', 'showCornerTrigger'],
    },
  ],
  'valdevra-testimonials-pro': [
    {
      id: 'content',
      label: 'Reviews & Copy',
      shortSubtitle: 'Heading & quotes',
      description: 'Customize the social proof section heading, summary line, and client testimonial entries.',
      icon: 'star',
      keys: ['heading', 'subheading', 'verifiedSummary', 'entriesText'],
    },
    {
      id: 'display',
      label: 'Layout & Display',
      shortSubtitle: 'Stars & placement',
      description: 'Pick grid or featured spotlight layout, toggle star ratings, verified note, and auto-placement.',
      icon: 'layout',
      keys: ['layoutStyle', 'showStars', 'showVerifiedNote', 'autoShowAfterContent'],
    },
  ],
  'valdevra-faq-accordion': [
    {
      id: 'content',
      label: 'Questions & Copy',
      shortSubtitle: 'Heading & items',
      description: 'Configure the help center heading, intro line, and structured FAQ entries.',
      icon: 'book',
      keys: ['heading', 'subheading', 'faqEntriesText'],
    },
    {
      id: 'behavior',
      label: 'Search & Accordion',
      shortSubtitle: 'Filters & open state',
      description: 'Toggle live keyword search, category filtering, multi-expand mode, initial state, and slot placement.',
      icon: 'search',
      keys: [
        'enableSearch',
        'showCategoryFilter',
        'allowMultipleOpen',
        'expandFirstByDefault',
        'autoShowAfterContent',
      ],
    },
  ],
  'valdevra-team-directory': [
    {
      id: 'content',
      label: 'Directory Content',
      shortSubtitle: 'Heading & members',
      description: 'Edit directory title, intro subtitle, and pipe-delimited team member profiles.',
      icon: 'type',
      keys: ['heading', 'subheading', 'membersText'],
    },
    {
      id: 'display',
      label: 'Grid & Visibility',
      shortSubtitle: 'Columns & filters',
      description: 'Set column density, department filter bar, email links, bio summaries, and automatic page display.',
      icon: 'layout',
      keys: ['columns', 'showDepartmentFilter', 'showEmailLinks', 'showSummaryBio', 'autoShowOnPages'],
    },
  ],
  'valdevra-business-hours': [
    {
      id: 'location',
      label: 'Location & Contact',
      shortSubtitle: 'Address & phone',
      description: 'Configure business name, street address, city/country, phone number, and public email.',
      icon: 'globe',
      keys: ['locationName', 'streetAddress', 'cityCountry', 'phone', 'email'],
    },
    {
      id: 'hours',
      label: 'Opening Hours',
      shortSubtitle: 'Schedule & timezone',
      description: 'Set weekday, Saturday, and Sunday schedules alongside your display timezone label.',
      icon: 'sliders',
      keys: ['weekdayHours', 'saturdayHours', 'sundayHours', 'timezoneLabel'],
    },
    {
      id: 'placement',
      label: 'Placement',
      shortSubtitle: 'Automatic slot',
      description: 'Choose whether to display the hours card in the sidebar, footer, or manual editor block only.',
      icon: 'layout',
      keys: ['placement'],
    },
  ],
  'valdevra-cookie-consent': [
    {
      id: 'copy',
      label: 'Banner Copy',
      shortSubtitle: 'Message & buttons',
      description: 'Customize the GDPR cookie banner title, explanation text, and accept/reject labels.',
      icon: 'type',
      keys: ['bannerTitle', 'bannerMessage', 'acceptAllLabel', 'rejectLabel'],
    },
    {
      id: 'policy',
      label: 'Policy & Controls',
      shortSubtitle: 'Granular preferences',
      description: 'Link your privacy policy, enable granular category toggles, and show a footer preferences link.',
      icon: 'shield',
      keys: ['policyLabel', 'policyHref', 'enableGranularCategories', 'showFooterReopenLink'],
    },
  ],
  'valdevra-redirect-manager': [
    {
      id: 'rules',
      label: 'Redirect Rules',
      shortSubtitle: 'Enable & routes',
      description: 'Toggle client-side routing redirects, choose default HTTP status label, and seed path mappings.',
      icon: 'globe',
      keys: ['enableRedirects', 'defaultStatusCode', 'seedRulesText'],
    },
    {
      id: 'matching',
      label: 'Matching Options',
      shortSubtitle: 'Case & query string',
      description: 'Control case-insensitive matching, query parameter forwarding, and redirect notice toasts.',
      icon: 'sliders',
      keys: ['caseInsensitiveMatch', 'preserveQueryParams', 'showRedirectToast'],
    },
  ],
  'valdevra-maintenance-mode': [
    {
      id: 'status',
      label: 'Mode & Access',
      shortSubtitle: 'Active toggle & preview',
      description: 'Enable or disable the storefront maintenance screen, ETA label, admin sign-in link, and preview bypass.',
      icon: 'shield',
      keys: ['maintenanceActive', 'etaLabel', 'showAdminLoginLink', 'allowPreviewDismiss'],
    },
    {
      id: 'copy',
      label: 'Screen Copy',
      shortSubtitle: 'Headline & contact',
      description: 'Customize the maintenance page headline, explanatory message, and support email address.',
      icon: 'type',
      keys: ['headline', 'message', 'contactEmail'],
    },
  ],
  'valdevra-accessibility-kit': [
    {
      id: 'display',
      label: 'Button & Placement',
      shortSubtitle: 'Label & location',
      description: 'Customize the accessibility toolbar trigger label and choose footer or floating placement.',
      icon: 'eye',
      keys: ['buttonLabel', 'placement'],
    },
    {
      id: 'tools',
      label: 'Available Controls',
      shortSubtitle: 'Text, links & contrast',
      description: 'Enable or disable visitor text scaling, link underlining, readable spacing, and high-contrast modes.',
      icon: 'sliders',
      keys: ['enableTextScale', 'enableUnderlineLinks', 'enableReadableSpacing', 'enableHighContrast'],
    },
  ],
  'valdevra-core-i18n-pro': [
    {
      id: 'locales',
      label: 'Fallback & RTL',
      shortSubtitle: 'Locales & direction',
      description: 'Configure primary/secondary fallback locales, RTL auto-detection, and RTL locale codes.',
      icon: 'globe',
      keys: ['primaryFallbackLocale', 'secondaryFallbackLocale', 'enableRtlAutoSwitch', 'rtlLocalesCsv'],
    },
    {
      id: 'routing',
      label: 'Slugs & Formatting',
      shortSubtitle: 'Prefixes & dates',
      description: 'Control localized slug prefixes, missing translation diagnostics, and date formatting.',
      icon: 'type',
      keys: ['localizeSlugsWithPrefix', 'warnOnMissingTranslation', 'dateFormatPattern'],
    },
  ],
  'valdevra-core-search-pro': [
    {
      id: 'weights',
      label: 'Ranking Weights',
      shortSubtitle: 'Title, excerpt & body',
      description: 'Tune relative relevance weights across title, excerpt, and rich body content.',
      icon: 'search',
      keys: ['titleWeight', 'excerptWeight', 'bodyWeight'],
    },
    {
      id: 'queries',
      label: 'Query Rules',
      shortSubtitle: 'Min chars & limits',
      description: 'Set query length minimums, admin draft visibility, result limits, and fuzzy stemming.',
      icon: 'sliders',
      keys: ['minQueryLength', 'includeDraftsInAdminSearch', 'maxResultsPerQuery', 'enableFuzzyStemming'],
    },
  ],
  'valdevra-core-revisions-pro': [
    {
      id: 'retention',
      label: 'Retention Policy',
      shortSubtitle: 'Pruning & snapshot cap',
      description: 'Configure automatic revision pruning, max stored snapshots per entry, and tag prefixes.',
      icon: 'book',
      keys: ['autoPruneBeyondLimit', 'retainedRevisionsCap', 'snapshotTagPrefix'],
    },
    {
      id: 'audit',
      label: 'Diffs & Guards',
      shortSubtitle: 'Notes & protection',
      description: 'Enforce publish notes, track field-level diffs, protect published snapshots, and warn on thresholds.',
      icon: 'shield',
      keys: ['requireNoteOnPublish', 'trackFieldLevelDiffs', 'protectPublishedSnapshots', 'warnWhenUnsavedRevisionsExceed'],
    },
  ],
  'valdevra-core-schema-architect': [
    {
      id: 'slugs',
      label: 'Slugs & Relations',
      shortSubtitle: 'Kebab format & links',
      description: 'Enforce strict slug formatting, auto-slug generation, relation caps, and orphan safeguards.',
      icon: 'code',
      keys: ['enforceStrictSlugFormat', 'autoSlugifyFromTitle', 'maxRelationsPerEntry', 'allowOrphanReferences'],
    },
    {
      id: 'validation',
      label: 'Fields & Migration',
      shortSubtitle: 'Validation & modes',
      description: 'Validate required custom fields, choose relation displays, and set schema migration behavior.',
      icon: 'shield',
      keys: ['validateRequiredCustomFields', 'defaultRelationDisplay', 'schemaMigrationMode'],
    },
  ],
  'valdevra-core-media-pro': [
    {
      id: 'focal',
      label: 'Focal Point & Alt',
      shortSubtitle: 'Accessibility & crop',
      description: 'Enforce alt text compliance and define default responsive focal point coordinates.',
      icon: 'image',
      keys: ['requireAltText', 'defaultFocalPointX', 'defaultFocalPointY'],
    },
    {
      id: 'delivery',
      label: 'Formats & Quotas',
      shortSubtitle: 'Size limits & srcset',
      description: 'Configure upload caps, preferred delivery formats, responsive srcset hints, and size alerts.',
      icon: 'sliders',
      keys: ['maxUploadSizeKb', 'preferredDeliveryFormat', 'generateResponsiveSrcsetHints', 'autoFlagOversizedAssets'],
    },
  ],
  'valdevra-core-scheduler-pro': [
    {
      id: 'queue',
      label: 'Worker Concurrency',
      shortSubtitle: 'Parallelism & retries',
      description: 'Control worker concurrency, queue capacities, sweep intervals, and retry attempts.',
      icon: 'sliders',
      keys: ['jobConcurrency', 'maxQueuedJobs', 'autoPublishSweepSec', 'retryFailedJobsCount'],
    },
    {
      id: 'controls',
      label: 'Queue Lifecycle',
      shortSubtitle: 'Pause & notifications',
      description: 'Pause background processing, prune finished jobs, and emit scheduled publish alerts.',
      icon: 'bell',
      keys: ['pauseBackgroundQueue', 'pruneCompletedJobsAfterMin', 'notifyOnScheduledPublish'],
    },
  ],
  'valdevra-core-cache-pro': [
    {
      id: 'ttl',
      label: 'TTL & Capacity',
      shortSubtitle: 'Expiration & prefix',
      description: 'Define cache key prefixes, TTL durations, namespace entry caps, and stale-while-revalidate.',
      icon: 'bar-chart',
      keys: ['cacheKeyPrefix', 'defaultTtlSeconds', 'maxEntriesPerNamespace', 'staleWhileRevalidate'],
    },
    {
      id: 'invalidation',
      label: 'Purge & Warmup',
      shortSubtitle: 'Invalidation hooks',
      description: 'Auto-purge on content publish or theme switches, and warm published entries on boot.',
      icon: 'wand',
      keys: ['purgeOnContentPublish', 'purgeOnThemeSwitch', 'warmPublishedEntriesOnBoot'],
    },
  ],
  'valdevra-core-backup-snapshots': [
    {
      id: 'scope',
      label: 'Snapshot Scope',
      shortSubtitle: 'Media, plugins & themes',
      description: 'Select whether media manifests, plugin configurations, and theme customizers are captured.',
      icon: 'book',
      keys: ['includeMediaManifest', 'includePluginSettings', 'includeThemeCustomizers'],
    },
    {
      id: 'policy',
      label: 'Checkpoints & Format',
      shortSubtitle: 'Caps & prefixes',
      description: 'Enable automatic pre-edit checkpoints, set checkpoint caps, compression, and naming prefixes.',
      icon: 'sliders',
      keys: ['autoCheckpointBeforeBulkEdit', 'maxStoredCheckpoints', 'compressionHint', 'snapshotLabelPrefix'],
    },
  ],
  'valdevra-core-rbac-audit-pro': [
    {
      id: 'policy',
      label: 'Privilege Guards',
      shortSubtitle: 'Least privilege & roles',
      description: 'Scan for overly broad capabilities, wildcard admin grants, and viewer read-only enforcement.',
      icon: 'shield',
      keys: ['requireLeastPrivilegeWarnings', 'flagWildcardAdminRoles', 'enforceViewerReadOnly', 'allowCustomPluginPermissions'],
    },
    {
      id: 'audit',
      label: 'Audit & Role Limits',
      shortSubtitle: 'Logs & role caps',
      description: 'Audit permission mutations, cap custom roles, and toggle session RBAC indicator badges.',
      icon: 'eye',
      keys: ['auditPermissionChanges', 'maxCustomRoles', 'sessionAuditBadge'],
    },
  ],
  'valdevra-core-content-shield': [
    {
      id: 'sanitization',
      label: 'HTML & Link Shield',
      shortSubtitle: 'Scripts, HTTPS & rel',
      description: 'Strip inline event scripts, enforce HTTPS outbound links, and attach noopener noreferrer attributes.',
      icon: 'shield',
      keys: ['stripScriptAndEventAttrs', 'enforceHttpsOutboundLinks', 'addNoopenerNoreferrer', 'strictMarkdownHtmlFilter'],
    },
    {
      id: 'embeds',
      label: 'Media & Embed Hosts',
      shortSubtitle: 'Data URIs & iframes',
      description: 'Block base64 data URIs, warn on untrusted iframes, and define the approved embed hostname allowlist.',
      icon: 'globe',
      keys: ['blockDataUriImages', 'warnOnExternalIframe', 'allowedEmbedHostsCsv'],
    },
  ],
  'valdevra-core-rate-shield': [
    {
      id: 'windows',
      label: 'Quota Windows',
      shortSubtitle: 'Window & max actions',
      description: 'Configure sliding window durations, per-window action ceilings, publish quotas, and cooldowns.',
      icon: 'sliders',
      keys: ['windowSeconds', 'maxActionsPerWindow', 'maxPublishPerMinute', 'cooldownSeconds'],
    },
    {
      id: 'behavior',
      label: 'Burst & Filtering',
      shortSubtitle: 'Bursts & duplicate saves',
      description: 'Control burst allowances, anonymous event tracking, and duplicate consecutive save deduplication.',
      icon: 'shield',
      keys: ['enableBurstBuffer', 'trackAnonymousEvents', 'blockRepeatedIdenticalSaves'],
    },
  ],
  'valdevra-core-webhooks-pro': [
    {
      id: 'signing',
      label: 'Signing & Mode',
      shortSubtitle: 'HMAC & local dry-run',
      description: 'Configure HMAC-style envelope signing, replay tolerances, queue retention, and local-only mode.',
      icon: 'shield',
      keys: ['signPayloadsWithHmac', 'replayToleranceSeconds', 'maxQueueRetention', 'dryRunLocalOnly'],
    },
    {
      id: 'events',
      label: 'Event Triggers',
      shortSubtitle: 'Publish, theme & plugin',
      description: 'Choose which Core SDK lifecycle mutations emit signed local webhook envelopes.',
      icon: 'bell',
      keys: ['dispatchOnContentPublish', 'dispatchOnThemeSwitch', 'dispatchOnPluginToggle'],
    },
  ],
  'valdevra-core-telemetry-profiler': [
    {
      id: 'sampling',
      label: 'Tracing & Sampling',
      shortSubtitle: 'Latency & buffer size',
      description: 'Enable hook latency tracing, slow threshold flags, sample rate, and trace buffer capacity.',
      icon: 'bar-chart',
      keys: ['traceHookLatency', 'slowHookThresholdMs', 'sampleRatePercent', 'maxTraceBufferEntries'],
    },
    {
      id: 'alerts',
      label: 'Mesh Warnings',
      shortSubtitle: 'Service calls & depth',
      description: 'Monitor inter-plugin service lookups and alert when chained hook depth exceeds your ceiling.',
      icon: 'bell',
      keys: ['recordServiceLookups', 'warnOnDeepHookChain', 'deepChainAlertDepth'],
    },
  ],
  'valdevra-core-workflow-stages': [
    {
      id: 'gates',
      label: 'Editorial Gates',
      shortSubtitle: 'Staging, notes & words',
      description: 'Enforce staging transitions, review notes, minimum word counts, and locked archive protection.',
      icon: 'shield',
      keys: ['enableStagingWorkflow', 'requireEditorialReviewNote', 'minimumWordCountToPublish', 'lockArchivedEdits'],
    },
    {
      id: 'routing',
      label: 'Reviewers & Labels',
      shortSubtitle: 'Role routing & stage name',
      description: 'Auto-assign default reviewer roles, emit promotion notices, and customize stage labels.',
      icon: 'sliders',
      keys: ['autoAssignReviewerRole', 'notifyOnDraftPromotion', 'defaultStageLabel'],
    },
  ],
  'valdevra-core-theme-token-bridge': [
    {
      id: 'contrast',
      label: 'Contrast & Constraints',
      shortSubtitle: 'WCAG & width bounds',
      description: 'Verify WCAG contrast compliance, fallback accent hex tokens, width limits, and slot checks.',
      icon: 'palette',
      keys: ['enforceContrastFloor', 'fallbackAccentHex', 'maxContainerWidthPx', 'validateMandatorySlots'],
    },
    {
      id: 'tokens',
      label: 'CSS Token Export',
      shortSubtitle: 'Vars, motion & prefix',
      description: 'Control CSS custom property injection, reduced-motion tokens, and token namespace prefixes.',
      icon: 'code',
      keys: ['enableReducedMotionToken', 'injectCssCustomVars', 'tokenNamespacePrefix'],
    },
  ],
  'valdevra-core-cli-sync': [
    {
      id: 'format',
      label: 'Bundle & Checksums',
      shortSubtitle: 'Schema & metadata',
      description: 'Set portable package schema versions, SHA checksums, settings schemas, and author tags.',
      icon: 'code',
      keys: ['bundleSchemaVersion', 'includeManifestChecksums', 'includeSettingsSchemas', 'defaultExportAuthor'],
    },
    {
      id: 'hygiene',
      label: 'Naming & Hygiene',
      shortSubtitle: 'Kebab names & README',
      description: 'Strip sensitive defaults during export, enforce kebab-case folders, and require README docs.',
      icon: 'shield',
      keys: ['stripSensitiveDefaults', 'enforceKebabFolderNaming', 'requireReadmeInBundles'],
    },
  ],
};

interface HeuristicBucket {
  id: string;
  label: string;
  shortSubtitle: string;
  description: string;
  icon: ExtensionSectionIcon;
  pattern: RegExp;
}

const THEME_HEURISTIC_BUCKETS: readonly HeuristicBucket[] = [
  {
    id: 'palette',
    label: 'Colors & Mode',
    shortSubtitle: 'Accent & surfaces',
    description: 'Configure theme color mode, accents, backgrounds, and gradient tokens.',
    icon: 'palette',
    pattern: /(color|mode|gradient|accent|surface|palette|theme|dark|light|bg)/i,
  },
  {
    id: 'layout',
    label: 'Layout & Grid',
    shortSubtitle: 'Structure & spacing',
    description: 'Adjust container widths, column counts, headers, sidebars, and card proportions.',
    icon: 'layout',
    pattern: /(layout|width|grid|column|container|sidebar|header|footer|compact|aspect|radius|spacing|hero)/i,
  },
  {
    id: 'media',
    label: 'Media & Video',
    shortSubtitle: 'Images & clips',
    description: 'Control featured images, video embeds, overlays, logos, and duration badges.',
    icon: 'image',
    pattern: /(image|video|cover|media|poster|overlay|duration|banner|logo|thumb|clip)/i,
  },
  {
    id: 'reviews',
    label: 'Reviews & Motion',
    shortSubtitle: 'Scores & effects',
    description: 'Configure review score displays, progress bars, and animation preferences.',
    icon: 'star',
    pattern: /(review|score|animat|motion|rating|verdict|pros|cons|specs|progress|preset)/i,
  },
  {
    id: 'commerce',
    label: 'Affiliate & CTA',
    shortSubtitle: 'Store & buttons',
    description: 'Customize affiliate links, pricing options, partner names, and call-to-action buttons.',
    icon: 'shopping-bag',
    pattern: /(affiliate|price|deal|store|button|cta|shop|buy|coupon|discount|disclosure|brand)/i,
  },
  {
    id: 'typography',
    label: 'Typography & Copy',
    shortSubtitle: 'Fonts & labels',
    description: 'Tune typography styles, custom headings, labels, and editorial flourishes.',
    icon: 'type',
    pattern: /(font|text|title|label|heading|subtitle|copy|ribbon|dropcap|caption|excerpt|serif)/i,
  },
];

const PLUGIN_HEURISTIC_BUCKETS: readonly HeuristicBucket[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    shortSubtitle: 'Colors & layout',
    description: 'Customize visual styling, color tokens, and layout density.',
    icon: 'palette',
    pattern: /(color|theme|style|gradient|accent|layout|width|position|compact|icon)/i,
  },
  {
    id: 'content',
    label: 'Content & Copy',
    shortSubtitle: 'Titles & text',
    description: 'Edit displayed headlines, messages, prefixes, descriptions, and button labels.',
    icon: 'type',
    pattern: /(title|headline|heading|label|text|message|description|prefix|suffix|caption|copy|button|callout|name)/i,
  },
  {
    id: 'links',
    label: 'Links & Channels',
    shortSubtitle: 'URLs & sharing',
    description: 'Configure external URLs, endpoints, publisher links, and social channels.',
    icon: 'globe',
    pattern: /(url|href|link|share|social|endpoint|webhook|email|domain|channel|linkedin|twitter|openGraph)/i,
  },
  {
    id: 'rules',
    label: 'Rules & Privacy',
    shortSubtitle: 'Guards & policy',
    description: 'Manage validation rules, privacy filters, security policies, and crawler directives.',
    icon: 'shield',
    pattern: /(enforce|require|ignore|guard|rule|robot|privacy|strict|block|allow|token|secret|auth|permission|schema)/i,
  },
  {
    id: 'analytics',
    label: 'Limits & Metrics',
    shortSubtitle: 'Counts & speeds',
    description: 'Tune numeric limits, tracking toggles, thresholds, and calculation rates.',
    icon: 'bar-chart',
    pattern: /(max|min|limit|count|rate|speed|minute|track|metric|interval|timeout|ttl|size|depth|words)/i,
  },
  {
    id: 'visibility',
    label: 'Visibility',
    shortSubtitle: 'Where it appears',
    description: 'Toggle visibility across pages, articles, slots, and dismiss behavior.',
    icon: 'eye',
    pattern: /(show|display|hide|visible|enable|dismiss|include|after|before|page|post|sidebar)/i,
  },
];

function partitionWithBlueprintsAndHeuristics(
  fieldKeys: readonly string[],
  curated: readonly CuratedSectionBlueprint[] | undefined,
  heuristics: readonly HeuristicBucket[]
): ExtensionSettingsSection[] {
  const uniqueKeys: string[] = [];
  const seen = new Set<string>();
  for (const key of fieldKeys) {
    if (!seen.has(key)) {
      seen.add(key);
      uniqueKeys.push(key);
    }
  }

  const assigned = new Set<string>();
  const sections: ExtensionSettingsSection[] = [];

  if (curated) {
    for (const bp of curated) {
      const matched = bp.keys.filter((k) => seen.has(k) && !assigned.has(k));
      if (matched.length > 0) {
        for (const k of matched) assigned.add(k);
        sections.push({
          id: bp.id,
          label: bp.label,
          shortSubtitle: bp.shortSubtitle,
          description: bp.description,
          icon: bp.icon,
          group: 'Configure',
          fieldKeys: matched,
        });
      }
    }
  }

  const remaining = uniqueKeys.filter((k) => !assigned.has(k));
  if (remaining.length > 0) {
    const bucketMap = new Map<string, string[]>();
    const uncategorized: string[] = [];

    for (const key of remaining) {
      const bucket = heuristics.find((b) => b.pattern.test(key));
      if (bucket) {
        const list = bucketMap.get(bucket.id) ?? [];
        list.push(key);
        bucketMap.set(bucket.id, list);
      } else {
        uncategorized.push(key);
      }
    }

    for (const bucket of heuristics) {
      const matched = bucketMap.get(bucket.id);
      if (matched && matched.length > 0) {
        // Merge into existing section if same id came from curated blueprint
        const existing = sections.find((s) => s.id === bucket.id);
        if (existing) {
          existing.fieldKeys.push(...matched);
        } else {
          sections.push({
            id: bucket.id,
            label: bucket.label,
            shortSubtitle: bucket.shortSubtitle,
            description: bucket.description,
            icon: bucket.icon,
            group: 'Configure',
            fieldKeys: matched,
          });
        }
      }
    }

    if (uncategorized.length > 0) {
      sections.push({
        id: 'general',
        label: 'General',
        shortSubtitle: 'Core options',
        description: 'General configuration options declared by this extension.',
        icon: 'sliders',
        group: 'Configure',
        fieldKeys: uncategorized,
      });
    }
  }

  return sections;
}

/**
 * Builds the ordered vertical menu sections for any CMS theme (built-in or external).
 */
export function buildThemeSettingsSections(
  themeId: string,
  fieldKeys: readonly string[],
  options?: {
    includeTokensPanel?: boolean;
    includePluginsHub?: boolean;
    linkedPlugins?: readonly ThemeLinkedPluginTabMeta[];
    socialModules?: readonly ThemeSocialModuleTabMeta[];
  }
): ExtensionSettingsSection[] {
  const includeTokens = options?.includeTokensPanel ?? true;
  const includePluginsHub = options?.includePluginsHub ?? false;
  const linkedPlugins = options?.linkedPlugins ?? [];
  const socialModules = options?.socialModules ?? [];
  const sections: ExtensionSettingsSection[] = [];

  if (themeId === 'valdevra-cine-review') {
    sections.push({
      id: 'presets',
      label: 'Presets',
      shortSubtitle: '1-click setup',
      description: 'Switch between lightweight and full-stack CineReview presets (each listing required plugins), 10 review niches, layouts, and surface modes.',
      icon: 'sparkles',
      group: 'Configure',
      fieldKeys: [],
      specialPanel: 'cine-presets',
    });
  } else if (themeId === 'valdevra-store-pro') {
    sections.push({
      id: 'store-demo',
      label: 'Presets',
      shortSubtitle: '1-click store',
      description: 'Switch between lightweight and full-stack StoreValdevra presets, storefront layout modes, and color palettes.',
      icon: 'sparkles',
      group: 'Configure',
      fieldKeys: [],
      specialPanel: 'store-demo',
    });
  } else {
    sections.push({
      id: 'presets',
      label: 'Presets',
      shortSubtitle: 'Layout & plugins',
      description: 'Apply ready-made layout, color, and plugin bundle presets tailored to this theme.',
      icon: 'sparkles',
      group: 'Configure',
      fieldKeys: [],
      specialPanel: 'theme-presets',
    });
  }

  sections.push(
    ...partitionWithBlueprintsAndHeuristics(
      fieldKeys,
      CURATED_THEME_BLUEPRINTS[themeId],
      THEME_HEURISTIC_BUCKETS
    )
  );

  if (includePluginsHub) {
    sections.push({
      id: 'theme-plugins-hub',
      label: 'Theme Plugins',
      shortSubtitle:
        linkedPlugins.length > 0
          ? `${linkedPlugins.length} linked active`
          : 'Search catalog',
      description:
        'Search the plugin catalog and activate plugins directly inside this theme. Only plugins activated from here show their settings in this menu.',
      icon: 'plug',
      group: 'Plugins',
      fieldKeys: [],
      specialPanel: 'theme-plugins-hub',
    });

    for (const lp of linkedPlugins) {
      sections.push({
        id: `linked-plugin:${lp.id}`,
        label: lp.name,
        shortSubtitle: `Plugin · ${lp.fieldCount ?? 0} opts`,
        description: `Settings provided by plugin "${lp.name}" (${lp.id}${lp.version ? ` · v${lp.version}` : ''}) activated inside this theme.`,
        icon: 'sliders',
        group: 'Plugins',
        fieldKeys: [],
        specialPanel: 'linked-plugin-settings',
        linkedPluginId: lp.id,
        linkedPluginName: lp.name,
      });
    }
  }

  if (socialModules.length > 0) {
    for (const sm of socialModules) {
      sections.push({
        id: `social-module:${sm.id}`,
        label: sm.name,
        shortSubtitle: `${sm.category} · ${sm.fieldCount ?? 0} opts`,
        description: `Specialist social plugin "${sm.name}" (${sm.id}${sm.version ? ` · v${sm.version}` : ''}). Changes sync live with the social network frontend.`,
        icon: 'sliders',
        group: 'Social Plugins',
        fieldKeys: [],
        specialPanel: 'social-module-settings',
        socialModuleId: sm.id,
      });
    }
  }

  sections.push({
    id: 'project-dashboard',
    label: 'Project Dashboard',
    shortSubtitle: 'Redirect & button',
    description:
      'Configure the unified Project Dashboard button shown on this theme. Redirects are locked strictly to the owning project and never leave to Studio or another project.',
    icon: 'layout',
    group: 'System',
    fieldKeys: [],
    specialPanel: 'project-dashboard',
  });

  if (includeTokens) {
    sections.push({
      id: 'tokens',
      label: 'Tokens & Info',
      shortSubtitle: 'Manifest & CSS',
      description: 'Inspect scoped design tokens, widget slots, and theme SDK metadata.',
      icon: 'code',
      group: 'System',
      fieldKeys: [],
      specialPanel: 'theme-tokens',
    });
  }

  return sections;
}

/**
 * Builds the ordered vertical menu sections for any CMS plugin (built-in or external).
 */
export function buildPluginSettingsSections(
  pluginId: string,
  fieldKeys: readonly string[],
  options?: { includeManifestPanel?: boolean }
): ExtensionSettingsSection[] {
  const includeManifest = options?.includeManifestPanel ?? true;
  const sections = partitionWithBlueprintsAndHeuristics(
    fieldKeys,
    CURATED_PLUGIN_BLUEPRINTS[pluginId],
    PLUGIN_HEURISTIC_BUCKETS
  );

  if (sections.length === 0 && !includeManifest) {
    sections.push({
      id: 'general',
      label: 'Overview',
      shortSubtitle: 'No schema fields',
      description: 'This plugin does not expose configurable Zod settings.',
      icon: 'info',
      group: 'Configure',
      fieldKeys: [],
    });
  }

  if (includeManifest) {
    sections.push({
      id: 'manifest',
      label: 'SDK & Manifest',
      shortSubtitle: 'Permissions',
      description: 'Review declared permissions, runtime isolation stats, and run SDK contract verification.',
      icon: 'info',
      group: 'System',
      fieldKeys: [],
      specialPanel: 'plugin-manifest',
    });
  }

  return sections;
}

const EXPLICIT_ADVANCED_THEME_KEYS = new Set<string>([
  'containerWidth',
  'compactHeader',
  'gradientStartColor',
  'gradientEndColor',
  'headerImageOverlayStyle',
  'scoreCirclePosition',
  'defaultArticleFormat',
  'defaultVideoPosition',
  'defaultReviewBoxPosition',
  'animationStyle',
  'scoreBarStyle',
  'affiliateButtonStartColor',
  'affiliateButtonEndColor',
  'affiliateButtonTextColor',
  'affiliateDisclosureText',
  'defaultCurrencySymbol',
  'showHeaderImageLink',
  'showAffiliateBadge',
  'showAffiliateButtonOnHeader',
  'showAffiliateButtonOnCards',
  'affiliateBrandLabel',
  'affiliateButtonText',
  'affiliateButtonStyle',
  'showScoreCircleOnImages',
  'scoreScale',
  'showVideoDurationBadge',
  'showProsCons',
  'showSpecsTable',
  'showReadingProgress',
  'verdictHeadingText',
  'videoSectionTitle',
  'prosHeadingText',
  'consHeadingText',
  'specsSectionTitle',
]);

const EXPLICIT_ADVANCED_PLUGIN_KEYS = new Set<string>([
  'avoidThemeDuplication',
  'showOnPages',
  'displayOnPages',
  'autoShowOnPages',
  'ignoreAdminReferrers',
  'maxTopRoutes',
  'defaultRobots',
  'publisherUrl',
  'enforceUniqueHeadline',
  'requireExcerptOnPublish',
  'calloutLabel',
  'progressBarHeightPx',
  'minHeadings',
  'includeSubheadings',
  'gradientStartColor',
  'gradientEndColor',
  'buttonStartColor',
  'buttonEndColor',
  'buttonTextColor',
  'prosAccentColor',
  'consAccentColor',
  'animationStyle',
  'scoreCirclePosition',
  'coverSourceMode',
  'liteFacade',
  'showTheaterToggle',
  'showOpenExternalLink',
  'addSponsoredRel',
  'disclosureText',
  'sidebarSpecLimit',
  'enableSpecFilter',
  'taxRatePercent',
  'shippingFlatRate',
  'freeShippingThreshold',
  'checkoutNotice',
  'currencyCode',
  'targetIsoDate',
  'evergreenHours',
  'delaySeconds',
  'dismissDays',
  'caseInsensitiveMatch',
  'preserveQueryParams',
  'defaultStatusCode',
  'seedRulesText',
  'allowPreviewDismiss',
  'etaLabel',
  'confirmationPrefix',
  'timezoneLabel',
  'taxPercent',
  'maxUnits',
  'annualDiscountPercent',
  'cacheKeyPrefix',
  'defaultTtlSeconds',
  'maxEntriesPerNamespace',
  'staleWhileRevalidate',
  'sampleRatePercent',
  'maxTraceBufferEntries',
  'slowHookThresholdMs',
  'deepChainAlertDepth',
  'replayToleranceSeconds',
  'maxQueueRetention',
  'dryRunLocalOnly',
  'bundleSchemaVersion',
  'stripSensitiveDefaults',
  'enforceKebabFolderNaming',
  'requireReadmeInBundles',
  'tokenNamespacePrefix',
  'allowedEmbedHostsCsv',
  'rtlLocalesCsv',
  'dateFormatPattern',
  'schemaMigrationMode',
  'retainedRevisionsCap',
  'snapshotTagPrefix',
  'warnWhenUnsavedRevisionsExceed',
  'maxCustomRoles',
  'maxActionsPerWindow',
  'maxPublishPerMinute',
  'cooldownSeconds',
  'windowSeconds',
  'jobConcurrency',
  'maxQueuedJobs',
  'autoPublishSweepSec',
  'retryFailedJobsCount',
  'pruneCompletedJobsAfterMin',
  'maxUploadSizeKb',
  'defaultFocalPointX',
  'defaultFocalPointY',
  'compressionHint',
  'snapshotLabelPrefix',
  'maxStoredCheckpoints',
  'enableAnimations',
  'animationStyle',
]);

const ADVANCED_KEY_PATTERN =
  /(override|fallback|prefix|suffix|threshold|timeout|ttl|interval|concurrency|sampleRate|retention|checksum|migration|robots|sponsored|duplication|animation|overlay|focalPoint|timezone|disclosure|couponCode|webhook|hmac|replay|queue|buffer|max[A-Z]|min[A-Z]|StartColor|EndColor|TextColor|HeightPx|Compact|Width$)/;

/**
 * Classifies whether a schema field key belongs inside the collapsible
 * "Advanced Settings" drawer (hidden behind a toggle button by default).
 */
export function isAdvancedSettingKey(
  key: string,
  kind: 'theme' | 'plugin',
  _extensionId?: string
): boolean {
  if (kind === 'theme' && EXPLICIT_ADVANCED_THEME_KEYS.has(key)) return true;
  if (kind === 'plugin' && EXPLICIT_ADVANCED_PLUGIN_KEYS.has(key)) return true;
  return ADVANCED_KEY_PATTERN.test(key);
}

/**
 * Splits a list of field keys into standard (always visible) vs advanced
 * (hidden behind the collapsible "Advanced Settings" button).
 */
export function partitionAdvancedKeys(
  fieldKeys: readonly string[],
  kind: 'theme' | 'plugin',
  extensionId?: string
): { standardKeys: string[]; advancedKeys: string[] } {
  const standardKeys: string[] = [];
  const advancedKeys: string[] = [];
  for (const key of fieldKeys) {
    if (isAdvancedSettingKey(key, kind, extensionId)) {
      advancedKeys.push(key);
    } else {
      standardKeys.push(key);
    }
  }
  return { standardKeys, advancedKeys };
}
