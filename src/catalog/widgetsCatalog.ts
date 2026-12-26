import {
  CORE_DASHBOARD_WIDGET_REGISTRY,
  type CoreDashboardWidgetDescriptor,
} from './dashboardThemesCatalog';
import { getScopedStorageId } from '@/src/valdevra/navigationScope';

export type WidgetSurface = 'dashboard' | 'website';

export type DashboardWidgetCategory =
  | 'Overview'
  | 'Content'
  | 'Media'
  | 'SEO'
  | 'Governance'
  | 'System'
  | 'Plugins'
  | 'Schedule';

export type WebsiteWidgetCategory =
  | 'Hero'
  | 'Content'
  | 'Conversion'
  | 'Media'
  | 'Commerce & Review'
  | 'Navigation'
  | 'Editorial';

export type DashboardWidgetStylePreset =
  | 'theme-default'
  | 'minimal'
  | 'elevated'
  | 'accent-rail';

export interface DashboardWidgetCatalogItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: DashboardWidgetCategory;
  readonly defaultSize: 'half' | 'full';
  readonly tags: readonly string[];
  /** 'all' or specific dashboard theme IDs */
  readonly compatibleThemes: 'all' | readonly string[];
  readonly isCore: boolean;
  readonly previewKind:
    | 'kpis'
    | 'plugin-slots'
    | 'recent-entries'
    | 'content-breakdown'
    | 'governance'
    | 'runtime-health'
    | 'quick-actions'
    | 'publishing-pulse'
    | 'editorial-queue'
    | 'media-spotlight'
    | 'seo-readiness'
    | 'plugin-matrix'
    | 'activity-timeline'
    | 'content-calendar';
}

export interface WebsiteWidgetCatalogItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: WebsiteWidgetCategory;
  readonly slotTarget: 'hero' | 'content' | 'sidebar' | 'footer';
  readonly tags: readonly string[];
  /** 'all' or specific website theme IDs */
  readonly compatibleThemes: 'all' | readonly string[];
  readonly previewKind:
    | 'hero-spotlight'
    | 'featured-grid'
    | 'trust-strip'
    | 'newsletter-banner'
    | 'review-scorecard'
    | 'pricing-tiers'
    | 'media-masonry'
    | 'testimonial-quote'
    | 'faq-accordion'
    | 'category-rail'
    | 'author-card'
    | 'cta-split';
  readonly recommendedFor: readonly string[];
  readonly usageSnippet: string;
}

export const DASHBOARD_WIDGET_STYLE_PRESETS: readonly {
  readonly id: DashboardWidgetStylePreset;
  readonly label: string;
  readonly description: string;
}[] = Object.freeze([
  {
    id: 'theme-default',
    label: 'Theme Default',
    description: 'Matches active dashboard theme borders and spacing.',
  },
  {
    id: 'minimal',
    label: 'Minimal Hairline',
    description: 'Flat transparent surface with subtle hairline dividers.',
  },
  {
    id: 'elevated',
    label: 'Elevated Card',
    description: 'Crisp surface separation with gentle drop shadow.',
  },
  {
    id: 'accent-rail',
    label: 'Accent Top Rail',
    description: 'Highlights every widget with the active theme accent strip.',
  },
]);

const CORE_WIDGET_EXTRA_META: Record<
  string,
  {
    tags: readonly string[];
    compatibleThemes: 'all' | readonly string[];
    previewKind: DashboardWidgetCatalogItem['previewKind'];
  }
> = {
  'core-kpis': {
    tags: ['metrics', 'published', 'media', 'health'],
    compatibleThemes: 'all',
    previewKind: 'kpis',
  },
  'core-plugin-slots': {
    tags: ['plugins', 'slots', 'extensible'],
    compatibleThemes: 'all',
    previewKind: 'plugin-slots',
  },
  'core-recent-entries': {
    tags: ['articles', 'pages', 'editing'],
    compatibleThemes: 'all',
    previewKind: 'recent-entries',
  },
  'core-content-breakdown': {
    tags: ['types', 'status', 'storage'],
    compatibleThemes: 'all',
    previewKind: 'content-breakdown',
  },
  'core-governance-summary': {
    tags: ['rbac', 'users', 'roles', 'security'],
    compatibleThemes: [
      'dashboard-classic-cms',
      'dashboard-enterprise-admin',
      'dashboard-control-center',
    ],
    previewKind: 'governance',
  },
  'core-runtime-health': {
    tags: ['diagnostics', 'modules', 'cache', 'sdk'],
    compatibleThemes: 'all',
    previewKind: 'runtime-health',
  },
  'core-quick-actions': {
    tags: ['shortcuts', 'navigation', 'productivity'],
    compatibleThemes: 'all',
    previewKind: 'quick-actions',
  },
};

function mapCoreWidget(core: CoreDashboardWidgetDescriptor): DashboardWidgetCatalogItem {
  const extra = CORE_WIDGET_EXTRA_META[core.id] ?? {
    tags: [core.category.toLowerCase()],
    compatibleThemes: 'all' as const,
    previewKind: 'kpis' as const,
  };
  return {
    id: core.id,
    title: core.title,
    description: core.description,
    category: core.category,
    defaultSize: core.defaultSize,
    tags: extra.tags,
    compatibleThemes: extra.compatibleThemes,
    isCore: true,
    previewKind: extra.previewKind,
  };
}

export const EXTENDED_DASHBOARD_WIDGETS: readonly DashboardWidgetCatalogItem[] = Object.freeze([
  {
    id: 'dash-publishing-pulse',
    title: 'Publishing Velocity Pulse',
    description:
      'Visual distribution bar chart across published, draft, scheduled, and archived entries adapted to your theme accent.',
    category: 'Overview',
    defaultSize: 'half',
    tags: ['chart', 'velocity', 'status', 'analytics'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'publishing-pulse',
  },
  {
    id: 'dash-editorial-queue',
    title: 'Editorial Review Queue',
    description:
      'Prioritized list of drafts and scheduled items awaiting publication with instant jump-to-editor links.',
    category: 'Content',
    defaultSize: 'half',
    tags: ['workflow', 'drafts', 'review', 'queue'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'editorial-queue',
  },
  {
    id: 'dash-media-spotlight',
    title: 'Media Asset Spotlight',
    description:
      'Live thumbnail strip of recent uploads with real MIME format breakdown and indexed storage total.',
    category: 'Media',
    defaultSize: 'half',
    tags: ['images', 'gallery', 'storage', 'uploads'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'media-spotlight',
  },
  {
    id: 'dash-seo-readiness',
    title: 'SEO & Slug Readiness',
    description:
      'Real-time quality score checking featured images, excerpts/meta descriptions, title length, and duplicate slugs.',
    category: 'SEO',
    defaultSize: 'half',
    tags: ['seo', 'audit', 'slugs', 'metadata'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'seo-readiness',
  },
  {
    id: 'dash-plugin-matrix',
    title: 'Extension & Theme Matrix',
    description:
      'At-a-glance pairing status for active website theme, dashboard theme, enabled plugins, and core SDK modules.',
    category: 'Plugins',
    defaultSize: 'half',
    tags: ['themes', 'plugins', 'matrix', 'compatibility'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'plugin-matrix',
  },
  {
    id: 'dash-activity-timeline',
    title: 'Live Activity & Audit Feed',
    description:
      'Chronological stream combining real entry revisions and system diagnostic logs across your workspace.',
    category: 'Governance',
    defaultSize: 'half',
    tags: ['audit', 'revisions', 'timeline', 'events'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'activity-timeline',
  },
  {
    id: 'dash-content-calendar',
    title: 'Upcoming Schedule Strip',
    description:
      'Horizontal publication timeline for scheduled entries sorted by publish date with quick edit actions.',
    category: 'Schedule',
    defaultSize: 'full',
    tags: ['calendar', 'scheduled', 'releases', 'editorial'],
    compatibleThemes: 'all',
    isCore: false,
    previewKind: 'content-calendar',
  },
]);

export const DASHBOARD_WIDGET_CATALOG: readonly DashboardWidgetCatalogItem[] = Object.freeze([
  ...CORE_DASHBOARD_WIDGET_REGISTRY.map(mapCoreWidget),
  ...EXTENDED_DASHBOARD_WIDGETS,
]);

export const WEBSITE_WIDGET_CATALOG: readonly WebsiteWidgetCatalogItem[] = Object.freeze([
  {
    id: 'site-hero-spotlight',
    title: 'Editorial Hero Spotlight',
    description:
      'Full-width lead story banner with eyebrow label, display headline, summary copy, featured visual frame, and primary CTA.',
    category: 'Hero',
    slotTarget: 'hero',
    tags: ['hero', 'banner', 'featured', 'above-the-fold'],
    compatibleThemes: 'all',
    previewKind: 'hero-spotlight',
    recommendedFor: ['Editorial', 'Broadsheet', 'SaaS & Docs'],
    usageSnippet: `<ValdevraWidget id="site-hero-spotlight" slot="hero" adaptToTheme />`,
  },
  {
    id: 'site-featured-grid',
    title: 'Featured Content Grid',
    description:
      'Responsive 3-column article and page card deck pulling live published entries with theme-matched borders and radii.',
    category: 'Content',
    slotTarget: 'content',
    tags: ['cards', 'grid', 'posts', 'responsive'],
    compatibleThemes: 'all',
    previewKind: 'featured-grid',
    recommendedFor: ['Editorial', 'Magazine', 'Core'],
    usageSnippet: `<ValdevraWidget id="site-featured-grid" slot="content" columns={3} />`,
  },
  {
    id: 'site-kpi-trust-strip',
    title: 'Trust & Metrics Strip',
    description:
      'Crisp horizontal counter row highlighting live catalog figures, readership milestones, or store guarantees.',
    category: 'Conversion',
    slotTarget: 'content',
    tags: ['stats', 'metrics', 'trust', 'social-proof'],
    compatibleThemes: 'all',
    previewKind: 'trust-strip',
    recommendedFor: ['SaaS & Docs', 'E-Commerce & Store Pro'],
    usageSnippet: `<ValdevraWidget id="site-kpi-trust-strip" slot="content" />`,
  },
  {
    id: 'site-newsletter-banner',
    title: 'Newsletter Capture Banner',
    description:
      'High-contrast email subscription band that automatically inherits the active website theme accent and typography.',
    category: 'Conversion',
    slotTarget: 'footer',
    tags: ['newsletter', 'email', 'signup', 'cta'],
    compatibleThemes: 'all',
    previewKind: 'newsletter-banner',
    recommendedFor: ['Editorial Pro', 'Magazine', 'Broadsheet'],
    usageSnippet: `<ValdevraWidget id="site-newsletter-banner" slot="footer" />`,
  },
  {
    id: 'site-review-scorecard',
    title: 'Review Scorecard Box',
    description:
      'Structured verdict card featuring numeric score badge, pros/cons checklist, and action button for review hubs.',
    category: 'Commerce & Review',
    slotTarget: 'content',
    tags: ['review', 'score', 'verdict', 'affiliate'],
    compatibleThemes: [
      'valdevra-cine-review',
      'valdevra-store-pro',
      'valdevra-obsidian',
      'valdevra-midnight-ink',
    ],
    previewKind: 'review-scorecard',
    recommendedFor: ['Review & Affiliate Pro', 'E-Commerce & Store Pro'],
    usageSnippet: `<ValdevraWidget id="site-review-scorecard" slot="content" />`,
  },
  {
    id: 'site-pricing-tiers',
    title: 'Comparison & Pricing Tiers',
    description:
      'Three-column plan comparison matrix highlighting the recommended tier using your active website theme accent token.',
    category: 'Commerce & Review',
    slotTarget: 'content',
    tags: ['pricing', 'plans', 'comparison', 'conversion'],
    compatibleThemes: [
      'valdevra-core-theme',
      'valdevra-store-pro',
      'valdevra-nordic-slate',
      'valdevra-swiss-grid',
      'valdevra-obsidian',
    ],
    previewKind: 'pricing-tiers',
    recommendedFor: ['SaaS & Docs', 'E-Commerce & Store Pro'],
    usageSnippet: `<ValdevraWidget id="site-pricing-tiers" slot="content" />`,
  },
  {
    id: 'site-media-masonry',
    title: 'Visual Media Showcase',
    description:
      'Balanced multi-aspect gallery block pulling real uploaded imagery with theme-matched gutters and captions.',
    category: 'Media',
    slotTarget: 'content',
    tags: ['gallery', 'masonry', 'images', 'portfolio'],
    compatibleThemes: 'all',
    previewKind: 'media-masonry',
    recommendedFor: ['Magazine', 'Editorial', 'Dark Studio'],
    usageSnippet: `<ValdevraWidget id="site-media-masonry" slot="content" limit={6} />`,
  },
  {
    id: 'site-testimonial-quote',
    title: 'Editorial Pull Quote',
    description:
      'Refined typographic quote showcase tuned for serif literary magazines, broadsheets, and modern case studies.',
    category: 'Editorial',
    slotTarget: 'content',
    tags: ['quote', 'testimonial', 'serif', 'storytelling'],
    compatibleThemes: 'all',
    previewKind: 'testimonial-quote',
    recommendedFor: ['Magazine', 'Editorial Pro', 'Broadsheet'],
    usageSnippet: `<ValdevraWidget id="site-testimonial-quote" slot="content" />`,
  },
  {
    id: 'site-faq-accordion',
    title: 'Structured FAQ Accordion',
    description:
      'Accessible keyboard-friendly Q&A module with hairline dividers ideal for product pages, stores, and documentation.',
    category: 'Content',
    slotTarget: 'content',
    tags: ['faq', 'accordion', 'docs', 'support'],
    compatibleThemes: 'all',
    previewKind: 'faq-accordion',
    recommendedFor: ['SaaS & Docs', 'E-Commerce & Store Pro', 'Core'],
    usageSnippet: `<ValdevraWidget id="site-faq-accordion" slot="content" />`,
  },
  {
    id: 'site-category-rail',
    title: 'Topic & Category Rail',
    description:
      'Compact horizontal taxonomy strip linking live content types and editorial sections with active theme highlights.',
    category: 'Navigation',
    slotTarget: 'hero',
    tags: ['navigation', 'taxonomy', 'filters', 'topics'],
    compatibleThemes: 'all',
    previewKind: 'category-rail',
    recommendedFor: ['Broadsheet', 'Editorial Pro', 'Review & Affiliate Pro'],
    usageSnippet: `<ValdevraWidget id="site-category-rail" slot="hero" />`,
  },
  {
    id: 'site-author-card',
    title: 'Author Spotlight Card',
    description:
      'Clean byline card showcasing contributor portrait, role, and published count for articles and sidebar rails.',
    category: 'Editorial',
    slotTarget: 'sidebar',
    tags: ['author', 'byline', 'profile', 'sidebar'],
    compatibleThemes: 'all',
    previewKind: 'author-card',
    recommendedFor: ['Editorial', 'Magazine', 'Broadsheet'],
    usageSnippet: `<ValdevraWidget id="site-author-card" slot="sidebar" />`,
  },
  {
    id: 'site-cta-split',
    title: 'Split Action Showcase',
    description:
      'Balanced media-and-copy conversion section with primary and secondary actions styled to the active site palette.',
    category: 'Conversion',
    slotTarget: 'content',
    tags: ['cta', 'split', 'landing', 'promo'],
    compatibleThemes: 'all',
    previewKind: 'cta-split',
    recommendedFor: ['SaaS & Docs', 'E-Commerce & Store Pro', 'Dark Studio'],
    usageSnippet: `<ValdevraWidget id="site-cta-split" slot="content" />`,
  },
]);

export function findDashboardWidgetDescriptor(id: string): DashboardWidgetCatalogItem | undefined {
  return DASHBOARD_WIDGET_CATALOG.find((w) => w.id === id);
}

export function isDashboardWidgetCompatible(
  widget: DashboardWidgetCatalogItem,
  dashboardThemeId: string
): boolean {
  return (
    widget.compatibleThemes === 'all' || widget.compatibleThemes.includes(dashboardThemeId)
  );
}

export function isWebsiteWidgetCompatible(
  widget: WebsiteWidgetCatalogItem,
  websiteThemeId: string
): boolean {
  return widget.compatibleThemes === 'all' || widget.compatibleThemes.includes(websiteThemeId);
}

export function getDashboardWidgetStylePresetKey(
  themeId: string,
  projectId?: string | null
): string {
  return `valdevra:dashboard-widget-style:${getScopedStorageId(projectId)}:${themeId}`;
}

export function getDashboardWidgetStylePreset(
  themeId: string,
  projectId?: string | null
): DashboardWidgetStylePreset {
  if (typeof window === 'undefined') return 'theme-default';
  try {
    const raw = window.localStorage.getItem(getDashboardWidgetStylePresetKey(themeId, projectId));
    if (
      raw === 'theme-default' ||
      raw === 'minimal' ||
      raw === 'elevated' ||
      raw === 'accent-rail'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return 'theme-default';
}

export function setDashboardWidgetStylePreset(
  themeId: string,
  preset: DashboardWidgetStylePreset,
  projectId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getDashboardWidgetStylePresetKey(themeId, projectId), preset);
  } catch {
    // Ignore storage access restrictions
  }
}
