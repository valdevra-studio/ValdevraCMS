import { validateExternalPlugin, type ValdevraCatalogPluginEntry, type ValdevraStandardPlugin } from '@cmsvaldevra/sdk';
import {
  CORE_PRO_DEFAULTS,
  CORE_PRO_PLUGIN_ID,
  coreProPlugin,
  coreProUnifiedSchema,
} from '@/src/modules/core-pro';
import { coreContentPlugin } from '@/src/modules/core-content';
import { coreAdminPlugin } from '@/src/modules/core-admin';
import { valdevraSeoProPlugin } from '@/src/plugins/valdevra-seo-pro';
import { valdevraAnalyticsWidgetPlugin } from '@/src/plugins/valdevra-analytics-widget';
import { valdevraReadingTimePlugin } from '@/src/plugins/valdevra-reading-time';
import { valdevraTocPlugin } from '@/src/plugins/valdevra-table-of-contents';
import { valdevraAnnouncementBarPlugin } from '@/src/plugins/valdevra-announcement-bar';
import { valdevraNewsletterPlugin } from '@/src/plugins/valdevra-newsletter-cta';
import { valdevraAuthorBioPlugin } from '@/src/plugins/valdevra-author-bio';
import { valdevraSocialSharePlugin } from '@/src/plugins/valdevra-social-share';
import { valdevraSchemaJsonLdPlugin } from '@/src/plugins/valdevra-schema-jsonld';
import { valdevraContentGuardPlugin } from '@/src/plugins/valdevra-content-guard';
import { valdevraReviewScorePlugin } from '@/src/plugins/valdevra-review-score';
import { valdevraVideoStudioPlugin } from '@/src/plugins/valdevra-video-studio';
import { valdevraAffiliateProPlugin } from '@/src/plugins/valdevra-affiliate-pro';
import { valdevraSpecsMatrixPlugin } from '@/src/plugins/valdevra-specs-matrix';
import { valdevraCommerceProPlugin } from '@/src/plugins/valdevra-commerce-pro';
import { valdevraContactLeadsPlugin } from '@/src/plugins/valdevra-contact-leads';
import { valdevraBookingSchedulerPlugin } from '@/src/plugins/valdevra-booking-scheduler';
import { valdevraLiveSupportPlugin } from '@/src/plugins/valdevra-live-support';
import { valdevraInvoiceQuotePlugin } from '@/src/plugins/valdevra-invoice-quote';
import { valdevraPricingTablesPlugin } from '@/src/plugins/valdevra-pricing-tables';
import { valdevraTrustBadgesPlugin } from '@/src/plugins/valdevra-trust-badges';
import { valdevraCountdownTimerPlugin } from '@/src/plugins/valdevra-countdown-timer';
import { valdevraPromoPopupPlugin } from '@/src/plugins/valdevra-promo-popup';
import { valdevraTestimonialsProPlugin } from '@/src/plugins/valdevra-testimonials-pro';
import { valdevraFaqAccordionPlugin } from '@/src/plugins/valdevra-faq-accordion';
import { valdevraTeamDirectoryPlugin } from '@/src/plugins/valdevra-team-directory';
import { valdevraBusinessHoursPlugin } from '@/src/plugins/valdevra-business-hours';
import { valdevraCookieConsentPlugin } from '@/src/plugins/valdevra-cookie-consent';
import { valdevraRedirectManagerPlugin } from '@/src/plugins/valdevra-redirect-manager';
import { valdevraMaintenanceModePlugin } from '@/src/plugins/valdevra-maintenance-mode';
import { valdevraAccessibilityKitPlugin } from '@/src/plugins/valdevra-accessibility-kit';
import { valdevraReturnToProjectPlugin } from '@/src/plugins/valdevra-return-to-project';
import { valdevraDashEditorialCalendarPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-editorial-calendar';
import { valdevraDashContentInsightsPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-content-insights';
import { valdevraDashQuickDockPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-quick-dock';
import { valdevraDashGovernanceAuditPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-governance-audit';
import { valdevraDashRuntimeConsolePlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-runtime-console';
import { valdevraDashLayoutStudioPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-layout-studio';
import { valdevraDashSnapshotStudioPlugin } from '@/src/catalog/dashboard-plugins/valdevra-dash-snapshot-studio';
import { valdevraAiPlatformPlugin } from '@/src/plugins/valdevra-ai-agent-development-platform';
import { valdevraUiStudioPlugin } from '@/src/plugins/valdevra-ui-studio';
import { valdevraFormBuilderPlugin } from '@/src/plugins/valdevra-form-builder';
import { valdevraIconStudioPlugin } from '@/src/plugins/valdevra-icon-studio';
import { valdevraDesignSystemStudioPlugin } from '@/src/plugins/valdevra-design-system-studio';
import { valdevraStateInspectorPlugin } from '@/src/plugins/valdevra-state-inspector';
import { valdevraMotionStudioPlugin } from '@/src/plugins/valdevra-motion-studio';
import { valdevraDeveloperToolsPlugin } from '@/src/plugins/valdevra-developer-tools';
import { valdevraLoadingPagePlugin } from '@/src/plugins/valdevra-loading-page';
import { valdevraMultiDatabasePlugin } from '@/src/plugins/valdevra-multi-database';
import { valdevraDbPostgresPlugin } from '@/src/plugins/valdevra-db-postgres';
import { valdevraDbFirestorePlugin } from '@/src/plugins/valdevra-db-firestore';
import { valdevraSocialMasterPlugin } from '@/src/plugins/valdevra-social-master';
import { valdevraAiEngBuilderPlugin } from '@/src/plugins/valdevra-ai-software-engineering-builder';
import { valdevraAiEngMasterPlugin } from '@/src/plugins/valdevra-ai-software-engineering';
import { valdevraPackagesRegistryPlugin } from '@/src/plugins/valdevra-packages-registry';
import { valdevraWebAiPlugin } from '@/src/plugins/valdevra-web-ai';

export {
  coreProPlugin,
  coreContentPlugin,
  coreAdminPlugin,
  valdevraSeoProPlugin,
  valdevraAnalyticsWidgetPlugin,
  valdevraReadingTimePlugin,
  valdevraTocPlugin,
  valdevraAnnouncementBarPlugin,
  valdevraNewsletterPlugin,
  valdevraAuthorBioPlugin,
  valdevraSocialSharePlugin,
  valdevraSchemaJsonLdPlugin,
  valdevraContentGuardPlugin,
  valdevraReviewScorePlugin,
  valdevraVideoStudioPlugin,
  valdevraAffiliateProPlugin,
  valdevraSpecsMatrixPlugin,
  valdevraCommerceProPlugin,
  valdevraContactLeadsPlugin,
  valdevraBookingSchedulerPlugin,
  valdevraLiveSupportPlugin,
  valdevraInvoiceQuotePlugin,
  valdevraPricingTablesPlugin,
  valdevraTrustBadgesPlugin,
  valdevraCountdownTimerPlugin,
  valdevraPromoPopupPlugin,
  valdevraTestimonialsProPlugin,
  valdevraFaqAccordionPlugin,
  valdevraTeamDirectoryPlugin,
  valdevraBusinessHoursPlugin,
  valdevraCookieConsentPlugin,
  valdevraRedirectManagerPlugin,
  valdevraMaintenanceModePlugin,
  valdevraAccessibilityKitPlugin,
  valdevraReturnToProjectPlugin,
  valdevraDashEditorialCalendarPlugin,
  valdevraDashContentInsightsPlugin,
  valdevraDashQuickDockPlugin,
  valdevraDashGovernanceAuditPlugin,
  valdevraDashRuntimeConsolePlugin,
  valdevraDashLayoutStudioPlugin,
  valdevraDashSnapshotStudioPlugin,
  valdevraAiPlatformPlugin,
  valdevraUiStudioPlugin,
  valdevraLoadingPagePlugin,
  valdevraFormBuilderPlugin,
  valdevraIconStudioPlugin,
  valdevraDesignSystemStudioPlugin,
  valdevraStateInspectorPlugin,
  valdevraMotionStudioPlugin,
  valdevraDeveloperToolsPlugin,
  valdevraMultiDatabasePlugin,
  valdevraDbPostgresPlugin,
  valdevraDbFirestorePlugin,
  valdevraSocialMasterPlugin,
  valdevraAiEngBuilderPlugin,
  valdevraAiEngMasterPlugin,
  valdevraPackagesRegistryPlugin,
  valdevraWebAiPlugin,
};

const CURATED_PLUGIN_CATALOG: ValdevraCatalogPluginEntry[] = [
  {
    id: coreProPlugin.manifest.id,
    category: 'Core',
    tags: ['core-pro', 'content', 'blocks', 'governance', 'rbac', 'security', 'cache'],
    isCore: true,
    settingsConfig: {
      id: CORE_PRO_PLUGIN_ID,
      title: 'ValdevraCMS Core Pro Settings',
      description:
        'All-in-one configuration for Content & Block Engine, Admin Governance, Security Isolation, and Runtime Performance.',
      schema: coreProUnifiedSchema,
      defaults: CORE_PRO_DEFAULTS,
    },
    plugin: coreProPlugin,
  },
  {
    id: valdevraSeoProPlugin.manifest.id,
    category: 'SEO & Growth',
    tags: ['seo', 'meta', 'opengraph', 'audit'],
    settingsConfig: valdevraSeoProPlugin.settingsConfig,
    plugin: valdevraSeoProPlugin,
  },
  {
    id: valdevraAnalyticsWidgetPlugin.manifest.id,
    category: 'Analytics',
    tags: ['traffic', 'metrics', 'dashboard'],
    settingsConfig: valdevraAnalyticsWidgetPlugin.settingsConfig,
    plugin: valdevraAnalyticsWidgetPlugin,
  },
  {
    id: valdevraReadingTimePlugin.manifest.id,
    category: 'Content & Editorial',
    tags: ['reading-time', 'words', 'editor'],
    settingsConfig: valdevraReadingTimePlugin.settingsConfig,
    plugin: valdevraReadingTimePlugin,
  },
  {
    id: valdevraTocPlugin.manifest.id,
    category: 'Content & Editorial',
    tags: ['toc', 'headings', 'sidebar'],
    settingsConfig: valdevraTocPlugin.settingsConfig,
    plugin: valdevraTocPlugin,
  },
  {
    id: valdevraAnnouncementBarPlugin.manifest.id,
    category: 'Site Utilities',
    tags: ['banner', 'header', 'notices'],
    settingsConfig: valdevraAnnouncementBarPlugin.settingsConfig,
    plugin: valdevraAnnouncementBarPlugin,
  },
  {
    id: valdevraNewsletterPlugin.manifest.id,
    category: 'Marketing & Growth',
    tags: ['newsletter', 'blocks', 'subscribers'],
    settingsConfig: valdevraNewsletterPlugin.settingsConfig,
    plugin: valdevraNewsletterPlugin,
  },
  {
    id: valdevraAuthorBioPlugin.manifest.id,
    category: 'Content & Editorial',
    tags: ['author', 'attribution', 'editorial'],
    settingsConfig: valdevraAuthorBioPlugin.settingsConfig,
    plugin: valdevraAuthorBioPlugin,
  },
  {
    id: valdevraSocialSharePlugin.manifest.id,
    category: 'Marketing & Growth',
    tags: ['social', 'sharing', 'links'],
    settingsConfig: valdevraSocialSharePlugin.settingsConfig,
    plugin: valdevraSocialSharePlugin,
  },
  {
    id: valdevraSchemaJsonLdPlugin.manifest.id,
    category: 'SEO & Growth',
    tags: ['json-ld', 'schema.org', 'structured-data'],
    settingsConfig: valdevraSchemaJsonLdPlugin.settingsConfig,
    plugin: valdevraSchemaJsonLdPlugin,
  },
  {
    id: valdevraContentGuardPlugin.manifest.id,
    category: 'Security & Compliance',
    tags: ['guardrails', 'callout', 'compliance'],
    settingsConfig: valdevraContentGuardPlugin.settingsConfig,
    plugin: valdevraContentGuardPlugin,
  },
  {
    id: valdevraReviewScorePlugin.manifest.id,
    category: 'Reviews & Commerce',
    tags: ['review', 'scorecard', 'ratings', 'criteria', 'verdict', 'blocks'],
    settingsConfig: valdevraReviewScorePlugin.settingsConfig,
    plugin: valdevraReviewScorePlugin,
  },
  {
    id: valdevraVideoStudioPlugin.manifest.id,
    category: 'Media & Video',
    tags: ['video', 'youtube', 'vimeo', 'cover', 'lightbox', 'blocks'],
    settingsConfig: valdevraVideoStudioPlugin.settingsConfig,
    plugin: valdevraVideoStudioPlugin,
  },
  {
    id: valdevraAffiliateProPlugin.manifest.id,
    category: 'Reviews & Commerce',
    tags: ['affiliate', 'deals', 'pricing', 'coupons', 'retailers', 'blocks'],
    settingsConfig: valdevraAffiliateProPlugin.settingsConfig,
    plugin: valdevraAffiliateProPlugin,
  },
  {
    id: valdevraSpecsMatrixPlugin.manifest.id,
    category: 'Content & Editorial',
    tags: ['specifications', 'pros-cons', 'comparison', 'technical', 'blocks'],
    settingsConfig: valdevraSpecsMatrixPlugin.settingsConfig,
    plugin: valdevraSpecsMatrixPlugin,
  },
  {
    id: valdevraCommerceProPlugin.manifest.id,
    category: 'Reviews & Commerce',
    tags: ['store', 'cart', 'checkout', 'orders', 'wishlist', 'coupons', 'blocks'],
    settingsConfig: valdevraCommerceProPlugin.settingsConfig,
    plugin: valdevraCommerceProPlugin,
  },
  {
    id: valdevraContactLeadsPlugin.manifest.id,
    category: 'Leads & CRM',
    tags: ['contact', 'leads', 'crm', 'inbox', 'forms', 'consent', 'blocks'],
    settingsConfig: valdevraContactLeadsPlugin.settingsConfig,
    plugin: valdevraContactLeadsPlugin,
  },
  {
    id: valdevraBookingSchedulerPlugin.manifest.id,
    category: 'Business Operations',
    tags: ['booking', 'appointments', 'calendar', 'scheduling', 'services', 'blocks'],
    settingsConfig: valdevraBookingSchedulerPlugin.settingsConfig,
    plugin: valdevraBookingSchedulerPlugin,
  },
  {
    id: valdevraLiveSupportPlugin.manifest.id,
    category: 'Customer Support',
    tags: ['chat', 'support', 'helpdesk', 'tickets', 'whatsapp', 'widget', 'blocks'],
    settingsConfig: valdevraLiveSupportPlugin.settingsConfig,
    plugin: valdevraLiveSupportPlugin,
  },
  {
    id: valdevraInvoiceQuotePlugin.manifest.id,
    category: 'Business Operations',
    tags: ['quote', 'estimator', 'calculator', 'invoice', 'pricing', 'pipeline', 'blocks'],
    settingsConfig: valdevraInvoiceQuotePlugin.settingsConfig,
    plugin: valdevraInvoiceQuotePlugin,
  },
  {
    id: valdevraPricingTablesPlugin.manifest.id,
    category: 'Sales & Conversion',
    tags: ['pricing', 'plans', 'tiers', 'saas', 'subscriptions', 'billing', 'blocks'],
    settingsConfig: valdevraPricingTablesPlugin.settingsConfig,
    plugin: valdevraPricingTablesPlugin,
  },
  {
    id: valdevraTrustBadgesPlugin.manifest.id,
    category: 'Sales & Conversion',
    tags: ['trust', 'badges', 'guarantee', 'ssl', 'payments', 'conversion', 'blocks'],
    settingsConfig: valdevraTrustBadgesPlugin.settingsConfig,
    plugin: valdevraTrustBadgesPlugin,
  },
  {
    id: valdevraCountdownTimerPlugin.manifest.id,
    category: 'Marketing & Growth',
    tags: ['countdown', 'flash-sale', 'urgency', 'promo', 'timer', 'coupons', 'blocks'],
    settingsConfig: valdevraCountdownTimerPlugin.settingsConfig,
    plugin: valdevraCountdownTimerPlugin,
  },
  {
    id: valdevraPromoPopupPlugin.manifest.id,
    category: 'Marketing & Growth',
    tags: ['popup', 'modal', 'offer', 'campaign', 'lead-magnet', 'conversion', 'blocks'],
    settingsConfig: valdevraPromoPopupPlugin.settingsConfig,
    plugin: valdevraPromoPopupPlugin,
  },
  {
    id: valdevraTestimonialsProPlugin.manifest.id,
    category: 'Social Proof',
    tags: ['testimonials', 'reviews', 'quotes', 'social-proof', 'customers', 'blocks'],
    settingsConfig: valdevraTestimonialsProPlugin.settingsConfig,
    plugin: valdevraTestimonialsProPlugin,
  },
  {
    id: valdevraFaqAccordionPlugin.manifest.id,
    category: 'Customer Support',
    tags: ['faq', 'accordion', 'help-center', 'knowledge-base', 'search', 'blocks'],
    settingsConfig: valdevraFaqAccordionPlugin.settingsConfig,
    plugin: valdevraFaqAccordionPlugin,
  },
  {
    id: valdevraTeamDirectoryPlugin.manifest.id,
    category: 'Company Profile',
    tags: ['team', 'staff', 'directory', 'departments', 'about', 'leadership', 'blocks'],
    settingsConfig: valdevraTeamDirectoryPlugin.settingsConfig,
    plugin: valdevraTeamDirectoryPlugin,
  },
  {
    id: valdevraBusinessHoursPlugin.manifest.id,
    category: 'Company Profile',
    tags: ['hours', 'locations', 'storefront', 'address', 'open-now', 'contact', 'blocks'],
    settingsConfig: valdevraBusinessHoursPlugin.settingsConfig,
    plugin: valdevraBusinessHoursPlugin,
  },
  {
    id: valdevraCookieConsentPlugin.manifest.id,
    category: 'Security & Compliance',
    tags: ['cookies', 'gdpr', 'privacy', 'consent', 'banner', 'compliance'],
    settingsConfig: valdevraCookieConsentPlugin.settingsConfig,
    plugin: valdevraCookieConsentPlugin,
  },
  {
    id: valdevraRedirectManagerPlugin.manifest.id,
    category: 'Site Utilities',
    tags: ['redirects', '301', '302', 'urls', 'seo', 'routing', 'migration'],
    settingsConfig: valdevraRedirectManagerPlugin.settingsConfig,
    plugin: valdevraRedirectManagerPlugin,
  },
  {
    id: valdevraMaintenanceModePlugin.manifest.id,
    category: 'Site Utilities',
    tags: ['maintenance', 'coming-soon', 'launch', 'offline', 'splash'],
    settingsConfig: valdevraMaintenanceModePlugin.settingsConfig,
    plugin: valdevraMaintenanceModePlugin,
  },
  {
    id: valdevraAccessibilityKitPlugin.manifest.id,
    category: 'Security & Compliance',
    tags: ['accessibility', 'a11y', 'wcag', 'contrast', 'text-size', 'toolbar'],
    settingsConfig: valdevraAccessibilityKitPlugin.settingsConfig,
    plugin: valdevraAccessibilityKitPlugin,
  },
  {
    id: valdevraReturnToProjectPlugin.manifest.id,
    category: 'Site Utilities',
    tags: ['dashboard', 'project', 'navigation', 'rbac', 'floating-button', 'themes'],
    settingsConfig: valdevraReturnToProjectPlugin.settingsConfig,
    plugin: valdevraReturnToProjectPlugin,
  },
  {
    id: valdevraDashEditorialCalendarPlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'editorial', 'queue', 'timeline', 'drafts'],
    settingsConfig: valdevraDashEditorialCalendarPlugin.settingsConfig,
    plugin: valdevraDashEditorialCalendarPlugin,
  },
  {
    id: valdevraDashContentInsightsPlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'analytics', 'insights', 'content-types', 'media'],
    settingsConfig: valdevraDashContentInsightsPlugin.settingsConfig,
    plugin: valdevraDashContentInsightsPlugin,
  },
  {
    id: valdevraDashQuickDockPlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'shortcuts', 'commands', 'quick-actions'],
    settingsConfig: valdevraDashQuickDockPlugin.settingsConfig,
    plugin: valdevraDashQuickDockPlugin,
  },
  {
    id: valdevraDashGovernanceAuditPlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'governance', 'rbac', 'roles', 'audit'],
    settingsConfig: valdevraDashGovernanceAuditPlugin.settingsConfig,
    plugin: valdevraDashGovernanceAuditPlugin,
  },
  {
    id: valdevraDashRuntimeConsolePlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'runtime', 'console', 'diagnostics', 'cache'],
    settingsConfig: valdevraDashRuntimeConsolePlugin.settingsConfig,
    plugin: valdevraDashRuntimeConsolePlugin,
  },
  {
    id: valdevraDashLayoutStudioPlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'layout', 'banner', 'customization'],
    settingsConfig: valdevraDashLayoutStudioPlugin.settingsConfig,
    plugin: valdevraDashLayoutStudioPlugin,
  },
  {
    id: valdevraDashSnapshotStudioPlugin.manifest.id,
    category: 'Dashboard Extensions',
    tags: ['dashboard', 'print-screen', 'screenshots', 'featured-image', 'catalog'],
    settingsConfig: valdevraDashSnapshotStudioPlugin.settingsConfig,
    plugin: valdevraDashSnapshotStudioPlugin,
  },
  {
    id: valdevraAiPlatformPlugin.manifest.id,
    category: 'AI Development',
    tags: ['master-plugin', 'ai', 'agents', 'multi-agent', 'workflows', 'rag', 'mcp', 'a2a', 'sdk', 'developer-tools'],
    settingsConfig: valdevraAiPlatformPlugin.settingsConfig,
    plugin: valdevraAiPlatformPlugin,
  },
  {
    id: valdevraSocialMasterPlugin.manifest.id,
    category: 'Social Ecosystem',
    tags: ['master-plugin', 'social', 'network', 'community', 'messaging', 'stories', 'events', 'moderation'],
    settingsConfig: valdevraSocialMasterPlugin.settingsConfig,
    plugin: valdevraSocialMasterPlugin,
  },
  {
    id: valdevraAiEngBuilderPlugin.manifest.id,
    category: 'AI Development',
    tags: ['master-plugin', 'factory', 'builder', 'code-generation', 'contracts', 'releases', 'ai-engineering'],
    settingsConfig: valdevraAiEngBuilderPlugin.settingsConfig,
    plugin: valdevraAiEngBuilderPlugin,
  },
  {
    id: valdevraAiEngMasterPlugin.manifest.id,
    category: 'AI Development',
    tags: ['master-plugin', 'ai-engineering', 'agents', 'codegen', 'debugging', 'testing', 'project-scoped'],
    settingsConfig: valdevraAiEngMasterPlugin.settingsConfig,
    plugin: valdevraAiEngMasterPlugin,
  },
  {
    id: valdevraUiStudioPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['ui-studio', 'components', 'variants', 'classes', 'styles', 'native', 'playground'],
    settingsConfig: valdevraUiStudioPlugin.settingsConfig,
    plugin: valdevraUiStudioPlugin,
  },
  {
    id: valdevraFormBuilderPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['form-builder', 'schema', 'validation', 'json-schema', 'native'],
    settingsConfig: valdevraFormBuilderPlugin.settingsConfig,
    plugin: valdevraFormBuilderPlugin,
  },
  {
    id: valdevraIconStudioPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['icons', 'svg', 'registry', 'design', 'native'],
    settingsConfig: valdevraIconStudioPlugin.settingsConfig,
    plugin: valdevraIconStudioPlugin,
  },
  {
    id: valdevraDesignSystemStudioPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['design-system', 'tokens', 'styles', 'variants', 'conflicts', 'native'],
    settingsConfig: valdevraDesignSystemStudioPlugin.settingsConfig,
    plugin: valdevraDesignSystemStudioPlugin,
  },
  {
    id: valdevraStateInspectorPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['state', 'store', 'inspector', 'snapshots', 'undo-redo', 'native'],
    settingsConfig: valdevraStateInspectorPlugin.settingsConfig,
    plugin: valdevraStateInspectorPlugin,
  },
  {
    id: valdevraMotionStudioPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['motion', 'animation', 'spring', 'keyframes', 'reduced-motion', 'native'],
    settingsConfig: valdevraMotionStudioPlugin.settingsConfig,
    plugin: valdevraMotionStudioPlugin,
  },
  {
    id: valdevraDeveloperToolsPlugin.manifest.id,
    category: 'Developer Studios',
    tags: ['devtools', 'diagnostics', 'runtime', 'migration', 'native'],
    settingsConfig: valdevraDeveloperToolsPlugin.settingsConfig,
    plugin: valdevraDeveloperToolsPlugin,
  },
  {
    id: valdevraLoadingPagePlugin.manifest.id,
    category: 'Utilities',
    tags: ['loading', 'spinner', 'preloader', 'boot', 'native'],
    settingsConfig: valdevraLoadingPagePlugin.settingsConfig,
    plugin: valdevraLoadingPagePlugin,
  },
  {
    id: valdevraMultiDatabasePlugin.manifest.id,
    category: 'Infrastructure',
    tags: ['master-plugin', 'database', 'multi-database', 'project-only', 'routing', 'migrations', 'backups'],
    settingsConfig: valdevraMultiDatabasePlugin.settingsConfig,
    plugin: valdevraMultiDatabasePlugin,
  },
  {
    id: valdevraDbPostgresPlugin.manifest.id,
    category: 'Infrastructure',
    tags: ['database-provider', 'postgresql', 'sql', 'project-only', 'server-only'],
    plugin: valdevraDbPostgresPlugin,
  },
  {
    id: valdevraDbFirestorePlugin.manifest.id,
    category: 'Infrastructure',
    tags: ['database-provider', 'firestore', 'document', 'gcp', 'project-only', 'server-only'],
    plugin: valdevraDbFirestorePlugin,
  },
  {
    id: valdevraPackagesRegistryPlugin.manifest.id,
    category: 'Infrastructure',
    tags: ['master-plugin', 'packages-registry', 'package-factory', 'dependencies', 'project-isolation', 'native'],
    settingsConfig: valdevraPackagesRegistryPlugin.settingsConfig,
    plugin: valdevraPackagesRegistryPlugin,
  },
  {
    id: valdevraWebAiPlugin.manifest.id,
    category: 'AI Development',
    tags: ['master-plugin', 'web-ai', 'compute-engine', 'cpu-native', 'ecosystem-registry', 'component-generator', 'project-isolation'],
    settingsConfig: valdevraWebAiPlugin.settingsConfig,
    plugin: valdevraWebAiPlugin,
  },
];

function discoverDropInPlugins(existingIds: Set<string>): ValdevraCatalogPluginEntry[] {
  const discovered: ValdevraCatalogPluginEntry[] = [];

  try {
    const modules = import.meta.glob('../plugins/*/index.tsx', { eager: true }) as Record<
      string,
      {
        default?: ValdevraStandardPlugin;
        catalogMeta?: { category?: string; tags?: string[] };
      }
    >;
    for (const mod of Object.values(modules)) {
      const candidate = mod?.default;
      if (!candidate || !candidate.manifest?.id || existingIds.has(candidate.manifest.id)) {
        continue;
      }
      const report = validateExternalPlugin(candidate);
      if (!report.valid) {
        continue;
      }
      existingIds.add(candidate.manifest.id);
      discovered.push({
        id: candidate.manifest.id,
        category: mod.catalogMeta?.category ?? 'Auto-Discovered',
        tags: mod.catalogMeta?.tags ?? ['auto-discovered', 'sdk'],
        ...(candidate.settingsConfig ? { settingsConfig: candidate.settingsConfig } : {}),
        plugin: candidate,
      });
    }
  } catch {
    // Non-Vite Node runners rely on curated exports + FS discovery API
  }

  return discovered;
}

/* -------------------------------------------------------------------------- */
/* Immutable Default Plugin Catalog Database                                   */
/* -------------------------------------------------------------------------- */
const seenPluginIds = new Set(CURATED_PLUGIN_CATALOG.map((p) => p.id));

export const PLUGIN_CATALOG_DATABASE: readonly ValdevraCatalogPluginEntry[] = Object.freeze([
  ...CURATED_PLUGIN_CATALOG,
  ...discoverDropInPlugins(seenPluginIds),
]);
