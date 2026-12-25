import {
  API_VERSION,
  type ValdevraCatalogDashboardThemeEntry,
  type ValdevraDashboardTheme,
  type ValdevraDashboardWidgetLayoutItem,
} from '@cmsvaldevra/sdk';
import { aiWebBuilderProDashboardTheme } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/manifest';

export const DEFAULT_DASHBOARD_THEME_ID = 'dashboard-classic-cms';

export interface CoreDashboardWidgetDescriptor {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: 'Overview' | 'Content' | 'Governance' | 'System' | 'Plugins';
  readonly defaultSize: 'half' | 'full';
}

export const CORE_DASHBOARD_WIDGET_REGISTRY: readonly CoreDashboardWidgetDescriptor[] = Object.freeze([
  {
    id: 'core-kpis',
    title: 'KPI Summary Strip',
    description: 'Live published entries, content schemas, media count, and route health status.',
    category: 'Overview',
    defaultSize: 'full',
  },
  {
    id: 'core-plugin-slots',
    title: 'Dashboard Plugin Widgets',
    description: 'Renders active plugins mounted into admin.dashboard.widgets.',
    category: 'Plugins',
    defaultSize: 'half',
  },
  {
    id: 'core-recent-entries',
    title: 'Recent Entries',
    description: 'Latest content items with direct edit links and publication status.',
    category: 'Content',
    defaultSize: 'half',
  },
  {
    id: 'core-content-breakdown',
    title: 'Content & Media Breakdown',
    description: 'Real counts across content types, draft vs. published statuses, and stored media bytes.',
    category: 'Content',
    defaultSize: 'half',
  },
  {
    id: 'core-governance-summary',
    title: 'Governance & RBAC Summary',
    description: 'Active users, roles, route collisions, and quarantined or enabled plugin counts.',
    category: 'Governance',
    defaultSize: 'half',
  },
  {
    id: 'core-runtime-health',
    title: 'Valdevra.js Runtime & Diagnostics',
    description: 'Live framework phase, modules, DI services, query cache stats, and diagnostic logs.',
    category: 'System',
    defaultSize: 'full',
  },
  {
    id: 'core-quick-actions',
    title: 'Workspace Quick Actions',
    description: 'Direct shortcuts to content, media, menus, themes, plugins, and dashboard configurator.',
    category: 'Overview',
    defaultSize: 'full',
  },
]);

function makeDefaultWidgets(order: Array<{ id: string; size: 'half' | 'full'; visible?: boolean }>): ValdevraDashboardWidgetLayoutItem[] {
  return order.map((item) => ({
    id: item.id,
    size: item.size,
    visible: item.visible ?? true,
  }));
}

export const classicCmsDashboardTheme: ValdevraDashboardTheme = {
  manifest: {
    id: 'dashboard-classic-cms',
    name: 'Classic CMS',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Balanced light administration workspace with a classic accordion sidebar, crisp slate hierarchy, and guaranteed Safe Mode recovery.',
    category: 'Core & General',
    tags: ['classic', 'sidebar', 'light', 'balanced', 'fallback'],
    navStyle: 'sidebar-classic',
    density: 'comfortable',
    appearance: 'light',
    homePreset: 'balanced',
    headerStyle: 'clean',
    supports: {
      lightMode: true,
      darkMode: true,
      topNav: true,
      compactRail: true,
      widgetGrid: true,
    },
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'bottom-tabs',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
    dependencies: [
      {
        pluginId: 'valdevra-dash-quick-dock',
        required: false,
        reason: 'Adds customizable quick-create shortcuts to the overview header area.',
      },
      {
        pluginId: 'valdevra-analytics-widget',
        required: false,
        reason: 'Displays real local frontend page-view counters on the dashboard.',
      },
    ],
    isCoreFallback: true,
  },
  tokens: {
    colors: {
      background: '#f8fafc',
      surface: '#ffffff',
      surfaceMuted: '#f1f5f9',
      surfaceHover: '#e2e8f0',
      text: '#0f172a',
      textMuted: '#475569',
      border: '#e2e8f0',
      borderStrong: '#cbd5e1',
      accent: '#0f172a',
      accentText: '#ffffff',
      navBg: '#0f172a',
      navText: '#f1f5f9',
      navMuted: '#94a3b8',
      navActiveBg: '#ffffff',
      navActiveText: '#0f172a',
      navBorder: '#1e293b',
      headerBg: '#ffffff',
    },
    typography: {
      displayFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      bodyFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      monoFont: 'var(--font-jetbrains-mono), ui-monospace, monospace',
    },
    radii: {
      card: '0.5rem',
      control: '0.375rem',
    },
  },
  configDefaults: {
    accentColor: '#0f172a',
    appearanceOverride: 'default',
    densityOverride: 'default',
    navStyleOverride: 'default',
    cornerRadius: 'rounded',
    showBreadcrumbs: true,
    showQuickStats: true,
    showRecoveryBanner: true,
    welcomeMessage: '',
  },
  defaultWidgets: makeDefaultWidgets([
    { id: 'core-kpis', size: 'full', visible: true },
    { id: 'core-plugin-slots', size: 'half', visible: true },
    { id: 'core-recent-entries', size: 'half', visible: true },
    { id: 'core-content-breakdown', size: 'half', visible: false },
    { id: 'core-governance-summary', size: 'half', visible: false },
    { id: 'core-runtime-health', size: 'full', visible: false },
    { id: 'core-quick-actions', size: 'full', visible: false },
  ]),
  previewSwatches: ['#0f172a', '#f8fafc', '#2563eb'],
};

export const enterpriseAdminDashboardTheme: ValdevraDashboardTheme = {
  manifest: {
    id: 'dashboard-enterprise-admin',
    name: 'Enterprise Administration',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'High-structure dual-rail administration shell designed for multi-role governance, audit visibility, compact tables, and strict compliance workflows.',
    category: 'Enterprise & Governance',
    tags: ['enterprise', 'dual-rail', 'compact', 'rbac', 'governance'],
    navStyle: 'dual-rail',
    density: 'compact',
    appearance: 'light',
    homePreset: 'governance',
    headerStyle: 'bordered',
    supports: {
      lightMode: true,
      darkMode: true,
      topNav: true,
      compactRail: true,
      widgetGrid: true,
    },
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'bottom-tabs',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
    dependencies: [
      {
        pluginId: 'valdevra-dash-governance-audit',
        required: false,
        reason: 'Adds role coverage, active plugin health, and audit log snapshots.',
      },
      {
        pluginId: 'valdevra-content-guard',
        required: false,
        reason: 'Enforces excerpt and duplicate-headline governance rules.',
      },
    ],
  },
  tokens: {
    colors: {
      background: '#f1f5f9',
      surface: '#ffffff',
      surfaceMuted: '#f8fafc',
      surfaceHover: '#e2e8f0',
      text: '#0f172a',
      textMuted: '#334155',
      border: '#cbd5e1',
      borderStrong: '#94a3b8',
      accent: '#1d4ed8',
      accentText: '#ffffff',
      navBg: '#172554',
      navText: '#eff6ff',
      navMuted: '#93c5fd',
      navActiveBg: '#ffffff',
      navActiveText: '#172554',
      navBorder: '#1e3a8a',
      headerBg: '#ffffff',
    },
    typography: {
      displayFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      bodyFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      monoFont: 'var(--font-jetbrains-mono), ui-monospace, monospace',
    },
    radii: {
      card: '0.25rem',
      control: '0.25rem',
    },
  },
  configDefaults: {
    accentColor: '#1d4ed8',
    appearanceOverride: 'default',
    densityOverride: 'default',
    navStyleOverride: 'default',
    cornerRadius: 'sharp',
    showBreadcrumbs: true,
    showQuickStats: true,
    showRecoveryBanner: true,
    welcomeMessage: 'Governance & operational oversight across roles, content, and active extensions.',
  },
  defaultWidgets: makeDefaultWidgets([
    { id: 'core-kpis', size: 'full', visible: true },
    { id: 'core-governance-summary', size: 'half', visible: true },
    { id: 'core-plugin-slots', size: 'half', visible: true },
    { id: 'core-runtime-health', size: 'full', visible: true },
    { id: 'core-recent-entries', size: 'half', visible: true },
    { id: 'core-content-breakdown', size: 'half', visible: true },
    { id: 'core-quick-actions', size: 'full', visible: false },
  ]),
  previewSwatches: ['#172554', '#1d4ed8', '#f1f5f9'],
};

export const editorialStudioDashboardTheme: ValdevraDashboardTheme = {
  manifest: {
    id: 'dashboard-editorial-studio',
    name: 'Editorial Studio',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Calm, spacious publishing studio with warm stone surfaces, light sidebar navigation, serif display headlines, and authoring-first workspace layout.',
    category: 'Editorial & Publishing',
    tags: ['editorial', 'spacious', 'warm', 'serif', 'writing'],
    navStyle: 'sidebar-classic',
    density: 'spacious',
    appearance: 'light',
    homePreset: 'editorial',
    headerStyle: 'clean',
    supports: {
      lightMode: true,
      darkMode: true,
      topNav: true,
      compactRail: true,
      widgetGrid: true,
    },
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'bottom-tabs',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
    dependencies: [
      {
        pluginId: 'valdevra-dash-editorial-calendar',
        required: false,
        reason: 'Displays draft, scheduled, and published entries inside an authoring timeline.',
      },
      {
        pluginId: 'valdevra-dash-layout-studio',
        required: false,
        reason: 'Adds custom studio welcome banners and editorial focus notes.',
      },
    ],
  },
  tokens: {
    colors: {
      background: '#faf8f4',
      surface: '#ffffff',
      surfaceMuted: '#f4f0e8',
      surfaceHover: '#eae3d5',
      text: '#1c1917',
      textMuted: '#57534e',
      border: '#e7e0d2',
      borderStrong: '#d6cbb8',
      accent: '#9f1239',
      accentText: '#ffffff',
      navBg: '#f4f0e8',
      navText: '#1c1917',
      navMuted: '#78716c',
      navActiveBg: '#1c1917',
      navActiveText: '#faf8f4',
      navBorder: '#e7e0d2',
      headerBg: '#faf8f4',
    },
    typography: {
      displayFont: 'var(--font-playfair), ui-serif, Georgia, serif',
      bodyFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      monoFont: 'var(--font-jetbrains-mono), ui-monospace, monospace',
    },
    radii: {
      card: '0.75rem',
      control: '0.5rem',
    },
  },
  configDefaults: {
    accentColor: '#9f1239',
    appearanceOverride: 'default',
    densityOverride: 'default',
    navStyleOverride: 'default',
    cornerRadius: 'soft',
    showBreadcrumbs: true,
    showQuickStats: true,
    showRecoveryBanner: false,
    welcomeMessage: 'Focus on stories, drafts, and media cadence without clutter.',
  },
  defaultWidgets: makeDefaultWidgets([
    { id: 'core-quick-actions', size: 'full', visible: true },
    { id: 'core-recent-entries', size: 'full', visible: true },
    { id: 'core-content-breakdown', size: 'half', visible: true },
    { id: 'core-plugin-slots', size: 'half', visible: true },
    { id: 'core-kpis', size: 'full', visible: false },
    { id: 'core-governance-summary', size: 'half', visible: false },
    { id: 'core-runtime-health', size: 'full', visible: false },
  ]),
  previewSwatches: ['#faf8f4', '#9f1239', '#1c1917'],
};

export const analyticsStudioDashboardTheme: ValdevraDashboardTheme = {
  manifest: {
    id: 'dashboard-analytics-studio',
    name: 'Analytics Studio',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Wide-canvas bento layout powered by a horizontal top navigation ribbon so metrics, content breakdowns, and charts use full viewport width.',
    category: 'Analytics & Insights',
    tags: ['analytics', 'top-nav', 'bento', 'compact', 'metrics'],
    navStyle: 'top-nav',
    density: 'compact',
    appearance: 'light',
    homePreset: 'analytics',
    headerStyle: 'ribbon',
    supports: {
      lightMode: true,
      darkMode: true,
      topNav: true,
      compactRail: true,
      widgetGrid: true,
    },
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'bottom-tabs',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
    dependencies: [
      {
        pluginId: 'valdevra-dash-content-insights',
        required: false,
        reason: 'Adds real content-type distribution bars, word volume, and media storage metrics.',
      },
      {
        pluginId: 'valdevra-analytics-widget',
        required: false,
        reason: 'Tracks local frontend page views directly inside the Analytics Studio canvas.',
      },
    ],
  },
  tokens: {
    colors: {
      background: '#f5f6fa',
      surface: '#ffffff',
      surfaceMuted: '#eef0f6',
      surfaceHover: '#e2e6f0',
      text: '#111827',
      textMuted: '#4b5563',
      border: '#dde1ec',
      borderStrong: '#c5cbd9',
      accent: '#4338ca',
      accentText: '#ffffff',
      navBg: '#1e1b4b',
      navText: '#eef2ff',
      navMuted: '#a5b4fc',
      navActiveBg: '#4338ca',
      navActiveText: '#ffffff',
      navBorder: '#312e81',
      headerBg: '#ffffff',
    },
    typography: {
      displayFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      bodyFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      monoFont: 'var(--font-jetbrains-mono), ui-monospace, monospace',
    },
    radii: {
      card: '0.5rem',
      control: '0.375rem',
    },
  },
  configDefaults: {
    accentColor: '#4338ca',
    appearanceOverride: 'default',
    densityOverride: 'default',
    navStyleOverride: 'default',
    cornerRadius: 'rounded',
    showBreadcrumbs: true,
    showQuickStats: true,
    showRecoveryBanner: false,
    welcomeMessage: 'Live publishing throughput, schema utilization, and extension metrics.',
  },
  defaultWidgets: makeDefaultWidgets([
    { id: 'core-kpis', size: 'full', visible: true },
    { id: 'core-content-breakdown', size: 'half', visible: true },
    { id: 'core-plugin-slots', size: 'half', visible: true },
    { id: 'core-recent-entries', size: 'half', visible: true },
    { id: 'core-runtime-health', size: 'full', visible: true },
    { id: 'core-governance-summary', size: 'half', visible: false },
    { id: 'core-quick-actions', size: 'full', visible: false },
  ]),
  previewSwatches: ['#1e1b4b', '#4338ca', '#f5f6fa'],
};

export const controlCenterDashboardTheme: ValdevraDashboardTheme = {
  manifest: {
    id: 'dashboard-control-center',
    name: 'System Control Center',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Dark-mode operational console with a compact icon rail, high-contrast hairline surfaces, monospace telemetry tokens, and live runtime diagnostics.',
    category: 'System & Operations',
    tags: ['dark', 'console', 'compact-rail', 'diagnostics', 'telemetry'],
    navStyle: 'command-console',
    density: 'compact',
    appearance: 'dark',
    homePreset: 'console',
    headerStyle: 'console',
    supports: {
      lightMode: true,
      darkMode: true,
      topNav: true,
      compactRail: true,
      widgetGrid: true,
    },
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'bottom-tabs',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
    dependencies: [
      {
        pluginId: 'valdevra-dash-runtime-console',
        required: false,
        reason: 'Displays real plugin cache hits, active timers, storage usage, and job queue stats.',
      },
      {
        pluginId: 'valdevra-dash-governance-audit',
        required: false,
        reason: 'Monitors RBAC coverage, active plugins, and diagnostic event counts.',
      },
    ],
  },
  tokens: {
    colors: {
      background: '#0b0f17',
      surface: '#111827',
      surfaceMuted: '#161f30',
      surfaceHover: '#1f293d',
      text: '#f1f5f9',
      textMuted: '#94a3b8',
      border: '#253147',
      borderStrong: '#334155',
      accent: '#10b981',
      accentText: '#052e16',
      navBg: '#080c13',
      navText: '#e2e8f0',
      navMuted: '#64748b',
      navActiveBg: '#10b981',
      navActiveText: '#052e16',
      navBorder: '#1e293b',
      headerBg: '#0f1623',
    },
    typography: {
      displayFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      bodyFont: 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif',
      monoFont: 'var(--font-jetbrains-mono), ui-monospace, monospace',
    },
    radii: {
      card: '0.375rem',
      control: '0.25rem',
    },
  },
  configDefaults: {
    accentColor: '#10b981',
    appearanceOverride: 'default',
    densityOverride: 'default',
    navStyleOverride: 'default',
    cornerRadius: 'sharp',
    showBreadcrumbs: true,
    showQuickStats: true,
    showRecoveryBanner: true,
    welcomeMessage: 'Microkernel operational console · live DI services, cache health, and extensions.',
  },
  defaultWidgets: makeDefaultWidgets([
    { id: 'core-runtime-health', size: 'full', visible: true },
    { id: 'core-kpis', size: 'full', visible: true },
    { id: 'core-governance-summary', size: 'half', visible: true },
    { id: 'core-plugin-slots', size: 'half', visible: true },
    { id: 'core-content-breakdown', size: 'half', visible: false },
    { id: 'core-recent-entries', size: 'half', visible: true },
    { id: 'core-quick-actions', size: 'full', visible: false },
  ]),
  previewSwatches: ['#0b0f17', '#10b981', '#1f293d'],
};

export const BUILTIN_DASHBOARD_THEMES: readonly ValdevraDashboardTheme[] = Object.freeze([
  classicCmsDashboardTheme,
  enterpriseAdminDashboardTheme,
  editorialStudioDashboardTheme,
  analyticsStudioDashboardTheme,
  controlCenterDashboardTheme,
  aiWebBuilderProDashboardTheme,
]);

export const DASHBOARD_THEME_CATALOG_DATABASE: readonly ValdevraCatalogDashboardThemeEntry[] =
  Object.freeze([
    {
      id: classicCmsDashboardTheme.manifest.id,
      category: classicCmsDashboardTheme.manifest.category,
      tags: classicCmsDashboardTheme.manifest.tags,
      isCoreFallback: true,
      theme: classicCmsDashboardTheme,
    },
    {
      id: enterpriseAdminDashboardTheme.manifest.id,
      category: enterpriseAdminDashboardTheme.manifest.category,
      tags: enterpriseAdminDashboardTheme.manifest.tags,
      theme: enterpriseAdminDashboardTheme,
    },
    {
      id: editorialStudioDashboardTheme.manifest.id,
      category: editorialStudioDashboardTheme.manifest.category,
      tags: editorialStudioDashboardTheme.manifest.tags,
      theme: editorialStudioDashboardTheme,
    },
    {
      id: analyticsStudioDashboardTheme.manifest.id,
      category: analyticsStudioDashboardTheme.manifest.category,
      tags: analyticsStudioDashboardTheme.manifest.tags,
      theme: analyticsStudioDashboardTheme,
    },
    {
      id: controlCenterDashboardTheme.manifest.id,
      category: controlCenterDashboardTheme.manifest.category,
      tags: controlCenterDashboardTheme.manifest.tags,
      theme: controlCenterDashboardTheme,
    },
    {
      id: aiWebBuilderProDashboardTheme.manifest.id,
      category: aiWebBuilderProDashboardTheme.manifest.category,
      tags: aiWebBuilderProDashboardTheme.manifest.tags,
      theme: aiWebBuilderProDashboardTheme,
    },
  ]);

export function getBuiltinDashboardThemeById(themeId: string): ValdevraDashboardTheme | undefined {
  return BUILTIN_DASHBOARD_THEMES.find((t) => t.manifest.id === themeId);
}
