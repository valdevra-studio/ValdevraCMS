export type MasterPluginStatus = 'active' | 'partial' | 'inactive';

export interface MasterPluginMember {
  /** Exact manifest.id of a real catalog plugin in PLUGIN_CATALOG_DATABASE. */
  pluginId: string;
  /** Role this plugin fulfills inside the Master Plugin suite. */
  role: string;
  /** Whether this plugin is part of the suite's recommended preset. */
  defaultEnabled: boolean;
}

export interface ValdevraMasterPlugin {
  id: string;
  name: string;
  version: string;
  category: string;
  summary: string;
  description: string;
  tags: readonly string[];
  members: readonly MasterPluginMember[];
}

export interface MasterPluginStatusReport {
  status: MasterPluginStatus;
  activeCount: number;
  totalCount: number;
  enabledMemberIds: string[];
  inactiveMemberIds: string[];
  recommendedMemberIds: string[];
  progressPercent: number;
}

export const MASTER_PLUGIN_CATALOG: readonly ValdevraMasterPlugin[] = Object.freeze([
  {
    id: 'master-editorial-publishing',
    name: 'Editorial & Publishing Suite',
    version: '1.0.0',
    category: 'Editorial & Content',
    summary: 'Complete newsroom toolkit for authoring, readability, media, and workflow governance.',
    description:
      'Bundles reading-time indicators, table of contents, author attribution, specs matrices, video embedding, content guardrails, and the editorial calendar dashboard into one manageable suite. Toggle individual modules anytime to fit your editorial team.',
    tags: ['editorial', 'publishing', 'articles', 'newsroom', 'video', 'guardrails'],
    members: Object.freeze([
      { pluginId: 'valdevra-reading-time', role: 'Reading time & word count', defaultEnabled: true },
      { pluginId: 'valdevra-table-of-contents', role: 'Auto heading navigation', defaultEnabled: true },
      { pluginId: 'valdevra-author-bio', role: 'Author profiles & attribution', defaultEnabled: true },
      { pluginId: 'valdevra-specs-matrix', role: 'Technical specs & comparisons', defaultEnabled: true },
      { pluginId: 'valdevra-video-studio', role: 'Video covers & embeds', defaultEnabled: false },
      { pluginId: 'valdevra-content-guard', role: 'Editorial quality guardrails', defaultEnabled: true },
      { pluginId: 'valdevra-dash-editorial-calendar', role: 'Publishing queue widget', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-seo-growth',
    name: 'SEO, Schema & Growth Suite',
    version: '1.0.0',
    category: 'SEO & Growth',
    summary: 'Search optimization, structured data, redirects, analytics, and audience capture.',
    description:
      'Combines technical SEO audits, JSON-LD schema markup, 301/302 redirect control, local route analytics, content insights, newsletter capture, and social sharing. Activate the entire growth stack together or disable specific channels as needed.',
    tags: ['seo', 'schema', 'analytics', 'redirects', 'newsletter', 'growth'],
    members: Object.freeze([
      { pluginId: 'valdevra-seo-pro', role: 'Meta tags & SEO audit', defaultEnabled: true },
      { pluginId: 'valdevra-schema-jsonld', role: 'Structured data markup', defaultEnabled: true },
      { pluginId: 'valdevra-redirect-manager', role: 'URL redirects (301/302)', defaultEnabled: true },
      { pluginId: 'valdevra-analytics-widget', role: 'Traffic & route metrics', defaultEnabled: true },
      { pluginId: 'valdevra-dash-content-insights', role: 'Content distribution insights', defaultEnabled: false },
      { pluginId: 'valdevra-newsletter-cta', role: 'Subscriber capture blocks', defaultEnabled: true },
      { pluginId: 'valdevra-social-share', role: 'Social sharing controls', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-commerce-reviews',
    name: 'Commerce, Reviews & Affiliate Suite',
    version: '1.0.0',
    category: 'Reviews & Commerce',
    summary: 'Full monetization suite for storefronts, product reviews, pricing, and conversion.',
    description:
      'Unites the store & checkout engine, affiliate deal cards, review scorecards, pricing tables, trust badges, countdown urgency timers, promo popups, and customer testimonials. Customize your exact monetization stack without leaving the suite.',
    tags: ['commerce', 'store', 'affiliate', 'reviews', 'pricing', 'conversion'],
    members: Object.freeze([
      { pluginId: 'valdevra-commerce-pro', role: 'Store, cart & checkout', defaultEnabled: true },
      { pluginId: 'valdevra-affiliate-pro', role: 'Affiliate deals & coupons', defaultEnabled: false },
      { pluginId: 'valdevra-review-score', role: 'Criteria review scorecards', defaultEnabled: true },
      { pluginId: 'valdevra-pricing-tables', role: 'Tiered pricing & plans', defaultEnabled: true },
      { pluginId: 'valdevra-trust-badges', role: 'Security & guarantee badges', defaultEnabled: true },
      { pluginId: 'valdevra-countdown-timer', role: 'Flash-sale countdowns', defaultEnabled: false },
      { pluginId: 'valdevra-promo-popup', role: 'Offer modals & popups', defaultEnabled: false },
      { pluginId: 'valdevra-testimonials-pro', role: 'Customer social proof', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-business-crm',
    name: 'Business Operations & CRM Suite',
    version: '1.0.0',
    category: 'Business Operations',
    summary: 'Lead capture, booking, live support, quotes, FAQs, team directory, and hours.',
    description:
      'Equips service businesses and agencies with contact lead forms, appointment scheduling, live support chat, quote calculators, searchable FAQs, staff directories, and storefront business hours under one unified Master Plugin.',
    tags: ['crm', 'leads', 'booking', 'support', 'quotes', 'faq', 'team'],
    members: Object.freeze([
      { pluginId: 'valdevra-contact-leads', role: 'Contact forms & lead inbox', defaultEnabled: true },
      { pluginId: 'valdevra-booking-scheduler', role: 'Appointments & scheduling', defaultEnabled: true },
      { pluginId: 'valdevra-live-support', role: 'Live chat & helpdesk', defaultEnabled: false },
      { pluginId: 'valdevra-invoice-quote', role: 'Quote & price estimator', defaultEnabled: true },
      { pluginId: 'valdevra-faq-accordion', role: 'Help center & FAQ search', defaultEnabled: true },
      { pluginId: 'valdevra-team-directory', role: 'Staff & leadership directory', defaultEnabled: true },
      { pluginId: 'valdevra-business-hours', role: 'Locations & open hours', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-compliance-guard',
    name: 'Compliance, Accessibility & Site Guard',
    version: '1.0.0',
    category: 'Security & Compliance',
    summary: 'Privacy consent, WCAG accessibility, editorial safety, notices, and RBAC auditing.',
    description:
      'Centralizes GDPR cookie consent, WCAG accessibility tools, content guardrails, maintenance mode, site-wide announcement banners, redirect protection, and governance audit widgets into a single site-readiness suite.',
    tags: ['gdpr', 'cookies', 'accessibility', 'a11y', 'maintenance', 'governance'],
    members: Object.freeze([
      { pluginId: 'valdevra-cookie-consent', role: 'GDPR cookie consent banner', defaultEnabled: true },
      { pluginId: 'valdevra-accessibility-kit', role: 'WCAG contrast & font toolbar', defaultEnabled: true },
      { pluginId: 'valdevra-content-guard', role: 'Headline & excerpt guardrails', defaultEnabled: true },
      { pluginId: 'valdevra-maintenance-mode', role: 'Offline & launch splash mode', defaultEnabled: false },
      { pluginId: 'valdevra-announcement-bar', role: 'Top site notice bar', defaultEnabled: true },
      { pluginId: 'valdevra-redirect-manager', role: 'Legacy URL redirect safety', defaultEnabled: true },
      { pluginId: 'valdevra-dash-governance-audit', role: 'RBAC & plugin audit widget', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-admin-workspace',
    name: 'Admin Workspace & Runtime Suite',
    version: '1.0.0',
    category: 'Dashboard Extensions',
    summary: 'All admin dashboard extensions bundled into one operator control suite.',
    description:
      'Brings together the editorial calendar, content insights, quick action dock, governance audit, runtime diagnostics console, layout studio, and snapshot studio. Enable the whole workspace or tailor only the widgets your operators need.',
    tags: ['dashboard', 'workspace', 'runtime', 'diagnostics', 'shortcuts', 'snapshots'],
    members: Object.freeze([
      { pluginId: 'valdevra-dash-editorial-calendar', role: 'Editorial queue timeline', defaultEnabled: true },
      { pluginId: 'valdevra-dash-content-insights', role: 'Content & media insights', defaultEnabled: true },
      { pluginId: 'valdevra-dash-quick-dock', role: 'Quick command shortcuts', defaultEnabled: true },
      { pluginId: 'valdevra-dash-governance-audit', role: 'Users & RBAC monitor', defaultEnabled: true },
      { pluginId: 'valdevra-dash-runtime-console', role: 'Runtime & cache diagnostics', defaultEnabled: false },
      { pluginId: 'valdevra-dash-layout-studio', role: 'Dashboard layout notice card', defaultEnabled: true },
      { pluginId: 'valdevra-dash-snapshot-studio', role: 'Automated UI snapshots', defaultEnabled: false },
    ]),
  },
  {
    id: 'master-native-studios',
    name: 'Native Framework & Studio Suite',
    version: '1.0.0',
    category: 'Developer Studios',
    summary: 'All seven native Valdevra developer studios powered by zero-dependency framework engines.',
    description:
      'Bundles UI Studio, Form Builder, Icon Studio, Design System Studio, State Inspector, Motion Studio, and Developer Tools into one manageable suite. Every studio executes the real native Valdevra Runtime, DOM, Schema, Icons, Classes, Styles, Variants, Store, and Motion modules.',
    tags: ['native', 'runtime', 'ui-studio', 'form-builder', 'icons', 'design-system', 'state', 'motion', 'devtools'],
    members: Object.freeze([
      { pluginId: 'valdevra-ui-studio', role: 'Component playground & variant inspector', defaultEnabled: true },
      { pluginId: 'valdevra-form-builder', role: 'Visual form designer & Valdevra Schema', defaultEnabled: true },
      { pluginId: 'valdevra-icon-studio', role: 'SVG icon registry & exporter', defaultEnabled: true },
      { pluginId: 'valdevra-design-system-studio', role: 'Tokens, conflict resolver & variants', defaultEnabled: true },
      { pluginId: 'valdevra-state-inspector', role: 'Store browser, diffs & undo/redo', defaultEnabled: false },
      { pluginId: 'valdevra-motion-studio', role: 'Spring curves, stagger & WAAPI preview', defaultEnabled: false },
      { pluginId: 'valdevra-developer-tools', role: 'Diagnostics & migration matrix', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-multi-database',
    name: 'MULTI-DATABASE Orchestration Suite',
    version: '1.0.0',
    category: 'Infrastructure',
    summary: 'Project-scoped database orchestration with independent PostgreSQL and Firestore provider plugins.',
    description:
      'Bundles the MULTI-DATABASE Master Plugin with official PostgreSQL and Google Cloud Firestore provider plugins. Strictly project-scoped — cannot be installed into the global Studio root. Planned roadmap providers (MySQL, MariaDB, SQLite, MongoDB, Redis) are documented inside each project workspace.',
    tags: ['multi-database', 'postgresql', 'firestore', 'routing', 'migrations', 'backups', 'project-only'],
    members: Object.freeze([
      { pluginId: 'valdevra-multi-database', role: 'Master orchestration, routing & portability', defaultEnabled: true },
      { pluginId: 'valdevra-db-postgres', role: 'PostgreSQL relational provider (server-only)', defaultEnabled: true },
      { pluginId: 'valdevra-db-firestore', role: 'Google Cloud Firestore provider (server-only)', defaultEnabled: false },
    ]),
  },
  {
    id: 'master-ai-software-engineering',
    name: 'AI Software Engineering Ecosystem',
    version: '1.0.0',
    category: 'AI Development',
    summary: 'Factory Builder, independent Engineering Master Engine (24 modules), and existing AI Agent Development Platform.',
    description:
      'Pairs the AI Software Engineering Builder factory with the runtime Engineering Master Plugin (24 capability modules, 12 specialized agents, 10-stage executable app generator) and the existing AI Agent Development Platform. Install the companion AI Software Engineering Studio Theme inside any project to turn that project into an isolated engineering environment.',
    tags: ['ai-engineering', 'builder', 'codegen', 'agents', 'debugging', 'testing', 'project-studio'],
    members: Object.freeze([
      { pluginId: 'valdevra-ai-software-engineering-builder', role: 'Factory, contracts, validation & releases', defaultEnabled: true },
      { pluginId: 'valdevra-ai-software-engineering', role: 'Runtime engineering engine (24 modules)', defaultEnabled: true },
      { pluginId: 'valdevra-ai-agent-development-platform', role: 'Shared AI models, agents, RAG, MCP & guardrails', defaultEnabled: true },
    ]),
  },
  {
    id: 'master-valdevra-web-ai',
    name: 'Valdevra Web AI Master Ecosystem',
    version: '1.0.0',
    category: 'AI Development',
    summary: 'CPU-first Web AI Master Plugin coordinating 45 modules, 3-level registries, reuse engine, and existing Valdevra plugins.',
    description:
      'Combines the Valdevra Web AI Master Plugin (45 modular contracts, independent CPU-native Compute Engine with zero WebGPU, honest deterministic planner + loopback model adapters, 12-step component generator, 13 specialist agents) with existing reusable ecosystem plugins via their documented public APIs.',
    tags: ['web-ai', 'compute-engine', 'cpu-native', 'registry', 'reuse', 'component-generator', 'master-plugin'],
    members: Object.freeze([
      { pluginId: 'valdevra-web-ai', role: 'Web AI orchestrator, AI engine & CPU compute runtime', defaultEnabled: true },
      { pluginId: 'valdevra-packages-registry', role: 'Global 150-package registry & dependency resolution', defaultEnabled: true },
      { pluginId: 'valdevra-ai-software-engineering', role: 'Engineering runtime & code analysis (public API)', defaultEnabled: true },
      { pluginId: 'valdevra-ai-agent-development-platform', role: 'Shared AI agents, RAG, MCP & guardrails', defaultEnabled: true },
      { pluginId: 'valdevra-multi-database', role: 'Project-scoped PostgreSQL & Firestore orchestration', defaultEnabled: false },
    ]),
  },
]);

export function getMasterPluginById(masterId: string): ValdevraMasterPlugin | undefined {
  return MASTER_PLUGIN_CATALOG.find((m) => m.id === masterId);
}

export function getMasterPluginCategories(): string[] {
  return ['All', ...Array.from(new Set(MASTER_PLUGIN_CATALOG.map((m) => m.category)))];
}

export function getMasterPluginsContainingPlugin(pluginId: string): ValdevraMasterPlugin[] {
  return MASTER_PLUGIN_CATALOG.filter((m) => m.members.some((member) => member.pluginId === pluginId));
}

export function computeMasterPluginStatus(
  master: ValdevraMasterPlugin,
  enabledPluginIds: ReadonlySet<string> | readonly string[]
): MasterPluginStatusReport {
  const enabledSet =
    enabledPluginIds instanceof Set ? enabledPluginIds : new Set(enabledPluginIds);

  const enabledMemberIds: string[] = [];
  const inactiveMemberIds: string[] = [];
  const recommendedMemberIds: string[] = [];

  for (const member of master.members) {
    if (member.defaultEnabled) {
      recommendedMemberIds.push(member.pluginId);
    }
    if (enabledSet.has(member.pluginId)) {
      enabledMemberIds.push(member.pluginId);
    } else {
      inactiveMemberIds.push(member.pluginId);
    }
  }

  const totalCount = master.members.length;
  const activeCount = enabledMemberIds.length;
  const status: MasterPluginStatus =
    totalCount > 0 && activeCount === totalCount
      ? 'active'
      : activeCount > 0
        ? 'partial'
        : 'inactive';
  const progressPercent = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 0;

  return {
    status,
    activeCount,
    totalCount,
    enabledMemberIds,
    inactiveMemberIds,
    recommendedMemberIds,
    progressPercent,
  };
}
