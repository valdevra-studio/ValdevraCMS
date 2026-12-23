import type { ValdevraApplicationBlueprint } from './types.js';

export const BUILTIN_APPLICATION_BLUEPRINTS: readonly ValdevraApplicationBlueprint[] = [
  {
    id: 'editorial-review',
    name: 'Editorial & Review Studio',
    category: 'Media & Publishing',
    description:
      'Long-form articles, structured reviews, media galleries, SEO metadata, and affiliate scorecards.',
    icon: 'Newspaper',
    recommendedThemeId: 'valdevra-cine-review',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-seo-pro', 'valdevra-analytics-widget', 'valdevra-loading-page'],
    version: '1.0.0',
    defaultSiteTagline: 'Independent publishing and product reviews.',
    defaultPages: [
      {
        title: 'Welcome Home',
        slug: '/',
        excerpt: 'Featured stories, latest reviews, and editorial highlights.',
        body: 'Start editing this homepage inside your project Content Studio.',
      },
      {
        title: 'About',
        slug: '/about',
        excerpt: 'Learn more about this publication and editorial standards.',
        body: 'Update this page to describe your mission, team, and review methodology.',
      },
    ],
    defaultMenus: [
      { location: 'header', label: 'Home', href: '/' },
      { location: 'header', label: 'About', href: '/about' },
      { location: 'header', label: 'Archive', href: '/archive/post' },
    ],
    defaultIsolation: 'shared-db-tenant',
    requiredCapabilities: ['projects:content:read', 'projects:content:write', 'projects:themes:manage'],
    tags: ['editorial', 'reviews', 'seo', 'publishing'],
  },
  {
    id: 'corporate-website',
    name: 'Corporate Website',
    category: 'Marketing',
    description:
      'Multi-page company presence with landing sections, services overview, team directory, and lead capture.',
    icon: 'Building2',
    recommendedThemeId: 'valdevra-editorial-pro',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-seo-pro', 'valdevra-analytics-widget'],
    version: '1.0.0',
    defaultSiteTagline: 'Enterprise solutions built for lasting reliability.',
    defaultPages: [
      {
        title: 'Enterprise Home',
        slug: '/',
        excerpt: 'Clear value proposition, case studies, and direct conversion paths.',
        body: 'Customize hero messaging, product highlights, and customer proof in the Block Editor.',
      },
      {
        title: 'About Us',
        slug: '/about',
        excerpt: 'Company story, leadership principles, and global offices.',
        body: 'Share your organization history and core capabilities.',
      },
      {
        title: 'Contact',
        slug: '/contact',
        excerpt: 'Connect with our sales, engineering, and support teams.',
        body: 'Configure your contact channels and inquiry workflows.',
      },
    ],
    defaultMenus: [
      { location: 'header', label: 'Home', href: '/' },
      { location: 'header', label: 'About', href: '/about' },
      { location: 'header', label: 'Contact', href: '/contact' },
    ],
    defaultIsolation: 'shared-db-tenant',
    requiredCapabilities: ['projects:content:read', 'projects:content:write', 'projects:domains:read'],
    tags: ['corporate', 'marketing', 'landing'],
  },
  {
    id: 'ecommerce-store',
    name: 'E-Commerce Storefront',
    category: 'Commerce',
    description:
      'Product catalog, storefront merchandising, affiliate/direct offers, and conversion-focused templates.',
    icon: 'ShoppingBag',
    recommendedThemeId: 'valdevra-store-pro',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-seo-pro', 'valdevra-analytics-widget'],
    version: '1.0.0',
    defaultSiteTagline: 'Curated products with transparent specifications and instant deals.',
    defaultPages: [
      {
        title: 'Storefront Home',
        slug: '/',
        excerpt: 'Trending drops, featured categories, and verified product ratings.',
        body: 'Manage collections, product pages, and storefront promotions inside Content Studio.',
      },
      {
        title: 'Shipping & Returns',
        slug: '/about',
        excerpt: 'Delivery timelines, warranty coverage, and customer guarantees.',
        body: 'Document your fulfillment policies and customer care process.',
      },
    ],
    defaultMenus: [
      { location: 'header', label: 'Shop', href: '/' },
      { location: 'header', label: 'Catalog', href: '/archive/post' },
      { location: 'header', label: 'Policies', href: '/about' },
    ],
    defaultIsolation: 'separate-schema',
    requiredCapabilities: ['projects:content:write', 'projects:media:write', 'projects:plugins:manage'],
    tags: ['commerce', 'products', 'store'],
  },
  {
    id: 'saas-application',
    name: 'SaaS Application & Docs',
    category: 'Software',
    description:
      'Product marketing site paired with structured release notes, onboarding docs, and API configuration.',
    icon: 'Layers',
    recommendedThemeId: 'valdevra-obsidian',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-seo-pro', 'valdevra-analytics-widget'],
    version: '1.0.0',
    defaultSiteTagline: 'Ship faster with reliable cloud infrastructure and clean APIs.',
    defaultPages: [
      {
        title: 'Product Overview',
        slug: '/',
        excerpt: 'Capabilities, pricing overview, and interactive onboarding guides.',
        body: 'Connect your product APIs, webhooks, and release notes directly from this project.',
      },
      {
        title: 'Documentation',
        slug: '/docs',
        excerpt: 'Guides, SDK references, and integration walkthroughs.',
        body: 'Organize technical documentation and tutorials as structured content.',
      },
    ],
    defaultMenus: [
      { location: 'header', label: 'Product', href: '/' },
      { location: 'header', label: 'Docs', href: '/docs' },
      { location: 'header', label: 'Updates', href: '/archive/post' },
    ],
    defaultIsolation: 'dedicated-db',
    requiredCapabilities: ['projects:api:manage', 'projects:deployments:manage', 'projects:plugins:manage'],
    tags: ['saas', 'docs', 'api'],
  },
  {
    id: 'blog-minimal',
    name: 'Minimal Blog & Journal',
    category: 'Media & Publishing',
    description:
      'Focused reading experience with crisp typography, fast archive browsing, and clean author pages.',
    icon: 'PenLine',
    recommendedThemeId: 'valdevra-minimal',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-seo-pro'],
    version: '1.0.0',
    defaultSiteTagline: 'Notes on craft, software, and design.',
    defaultPages: [
      {
        title: 'Journal Home',
        slug: '/',
        excerpt: 'Recent essays, field notes, and featured writing.',
        body: 'Write essays and organize series from your project Content Studio.',
      },
    ],
    defaultMenus: [
      { location: 'header', label: 'Journal', href: '/' },
      { location: 'header', label: 'Essays', href: '/archive/post' },
    ],
    defaultIsolation: 'shared-db-tenant',
    requiredCapabilities: ['projects:content:read', 'projects:content:write'],
    tags: ['blog', 'minimal', 'writing'],
  },
  {
    id: 'community-portal',
    name: 'Community & Knowledge Portal',
    category: 'Community',
    description:
      'Member-driven portal structure with role-based permissions, announcements, and curated resource directories.',
    icon: 'Users',
    recommendedThemeId: 'valdevra-core-theme',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-analytics-widget'],
    version: '1.0.0',
    defaultSiteTagline: 'Shared knowledge, discussions, and member programs.',
    defaultPages: [
      {
        title: 'Community Hub',
        slug: '/',
        excerpt: 'Highlights, upcoming events, and member resources.',
        body: 'Configure community roles and member access inside Project Users.',
      },
    ],
    defaultMenus: [
      { location: 'header', label: 'Hub', href: '/' },
      { location: 'header', label: 'Guides', href: '/archive/post' },
    ],
    defaultIsolation: 'separate-schema',
    requiredCapabilities: ['projects:users:manage', 'projects:content:write'],
    tags: ['community', 'portal', 'members'],
  },
  {
    id: 'custom-application',
    name: 'Custom Application',
    category: 'Custom',
    description:
      'Blank isolated project canvas powered by the full ValdevraCMS microkernel, themes, and plugin catalogs.',
    icon: 'Box',
    recommendedThemeId: 'valdevra-core-theme',
    requiredPluginIds: ['valdevra-core-pro'],
    optionalPluginIds: ['valdevra-seo-pro', 'valdevra-analytics-widget'],
    version: '1.0.0',
    defaultSiteTagline: 'Custom application powered by ValdevraCMS Studio.',
    defaultPages: [
      {
        title: 'Home',
        slug: '/',
        excerpt: 'Your new isolated project application is ready.',
        body: 'Install plugins, swap themes, and add content types tailored to your application.',
      },
    ],
    defaultMenus: [{ location: 'header', label: 'Home', href: '/' }],
    defaultIsolation: 'shared-db-tenant',
    requiredCapabilities: ['projects:read', 'projects:write'],
    tags: ['custom', 'blank', 'starter'],
  },
];

export class ApplicationBlueprintRegistry {
  private blueprints = new Map<string, ValdevraApplicationBlueprint>();

  constructor(initial: readonly ValdevraApplicationBlueprint[] = BUILTIN_APPLICATION_BLUEPRINTS) {
    for (const bp of initial) {
      this.blueprints.set(bp.id, bp);
    }
  }

  register(blueprint: ValdevraApplicationBlueprint): void {
    this.blueprints.set(blueprint.id, blueprint);
  }

  list(): ValdevraApplicationBlueprint[] {
    return Array.from(this.blueprints.values());
  }

  get(id: string): ValdevraApplicationBlueprint | undefined {
    return this.blueprints.get(id);
  }
}

export const defaultBlueprintRegistry = new ApplicationBlueprintRegistry();
