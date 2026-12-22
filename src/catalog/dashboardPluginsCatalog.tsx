import type { ValdevraDashboardHomePreset, ValdevraDashboardPluginMeta } from '@cmsvaldevra/sdk';

export const DASHBOARD_PLUGIN_CATALOG_META: readonly ValdevraDashboardPluginMeta[] = Object.freeze([
  {
    pluginId: 'valdevra-dash-editorial-calendar',
    category: 'Editorial & Queue',
    compatibleDashboardTypes: ['editorial', 'balanced', 'governance'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['editorial', 'queue', 'timeline', 'drafts', 'scheduled'],
    summary: 'Real-time draft, scheduled, and published content queue with a full table view.',
  },
  {
    pluginId: 'valdevra-dash-content-insights',
    category: 'Analytics & Insights',
    compatibleDashboardTypes: ['analytics', 'editorial', 'balanced'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['insights', 'words', 'content-types', 'media-storage'],
    summary: 'Live content-type distribution bars, word count totals, and media footprint.',
  },
  {
    pluginId: 'valdevra-dash-quick-dock',
    category: 'Productivity & Navigation',
    compatibleDashboardTypes: ['balanced', 'editorial', 'analytics', 'governance', 'console'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['shortcuts', 'commands', 'quick-actions'],
    summary: 'Configurable CMS shortcut grid adapted for any active dashboard theme.',
  },
  {
    pluginId: 'valdevra-dash-governance-audit',
    category: 'Governance & RBAC',
    compatibleDashboardTypes: ['governance', 'console', 'balanced'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['rbac', 'roles', 'users', 'permissions', 'governance'],
    summary: 'Live user accounts, role permission coverage, and active plugin monitoring.',
  },
  {
    pluginId: 'valdevra-dash-runtime-console',
    category: 'System & Diagnostics',
    compatibleDashboardTypes: ['console', 'analytics', 'governance'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['runtime', 'diagnostics', 'cache', 'jobs', 'storage'],
    summary: 'Real @cmsvaldevra/sdk runtime diagnostics, cache hits/misses, and storage quota.',
  },
  {
    pluginId: 'valdevra-dash-layout-studio',
    category: 'Dashboard Customization',
    compatibleDashboardTypes: ['balanced', 'editorial', 'analytics', 'governance', 'console'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['layout', 'banner', 'customization', 'theme-link'],
    summary: 'Customizable dashboard focus notice card and quick configurator shortcut.',
  },
  {
    pluginId: 'valdevra-analytics-widget',
    category: 'Analytics & Insights',
    compatibleDashboardTypes: ['analytics', 'balanced', 'editorial'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['traffic', 'pageviews', 'local-analytics'],
    summary: 'Local storefront route view tracker rendered directly inside the dashboard.',
  },
  {
    pluginId: 'valdevra-content-guard',
    category: 'Governance & RBAC',
    compatibleDashboardTypes: ['governance', 'editorial', 'balanced'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['guardrails', 'quality', 'excerpt', 'headlines'],
    summary: 'Enforces excerpt requirements and unique headlines during editorial workflows.',
  },
  {
    pluginId: 'valdevra-dash-snapshot-studio',
    category: 'Dashboard Customization',
    compatibleDashboardTypes: ['balanced', 'editorial', 'analytics', 'governance', 'console'],
    targetSlots: ['admin.dashboard.widgets'],
    tags: ['print-screen', 'screenshots', 'featured-image', 'catalog', 'settings-ui'],
    summary: 'Automatic UI & background settings screenshots as featured images. Deactivating hides and disables all featured screenshots across the CMS.',
  },
]);

const DASHBOARD_PLUGIN_ID_SET = new Set(DASHBOARD_PLUGIN_CATALOG_META.map((m) => m.pluginId));

export function isDashboardPluginId(pluginId: string): boolean {
  return DASHBOARD_PLUGIN_ID_SET.has(pluginId);
}

export function getDashboardPluginMeta(pluginId: string): ValdevraDashboardPluginMeta | undefined {
  return DASHBOARD_PLUGIN_CATALOG_META.find((m) => m.pluginId === pluginId);
}

export function getDashboardPluginsForPreset(
  preset: ValdevraDashboardHomePreset
): ValdevraDashboardPluginMeta[] {
  return DASHBOARD_PLUGIN_CATALOG_META.filter((m) =>
    m.compatibleDashboardTypes.includes(preset)
  );
}
