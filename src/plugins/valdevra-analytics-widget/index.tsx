import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraAnalyticsManifest } from './manifest';
import { analyticsSettingsConfig, type AnalyticsSettings } from './settings';
import {
  createAnalyticsDashboardWidget,
  DEFAULT_ANALYTICS,
  type AnalyticsPayload,
} from './components/AnalyticsDashboardWidget';

export { valdevraAnalyticsManifest, analyticsSettingsConfig };

export const valdevraAnalyticsWidgetPlugin = defineValdevraPlugin<AnalyticsSettings>({
  manifest: valdevraAnalyticsManifest,
  settings: analyticsSettingsConfig,
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'frontend:routeChanged',
        handler: async (payload) => {
          const settings = ctx.getSettings();
          if (!settings.enableTracking) return;
          const record =
            payload && typeof payload === 'object'
              ? (payload as {
                  pathname?: unknown;
                  referrer?: unknown;
                  previousPathname?: unknown;
                })
              : {};
          const path = typeof record.pathname === 'string' && record.pathname ? record.pathname : '/';
          if (settings.ignoreAdminReferrers) {
            const ref =
              typeof record.referrer === 'string'
                ? record.referrer
                : typeof document !== 'undefined'
                  ? document.referrer
                  : '';
            const prevPath =
              typeof record.previousPathname === 'string' ? record.previousPathname : '';
            const isAdminRoute =
              path.startsWith('/admin') ||
              prevPath.startsWith('/admin') ||
              /(?:^|\/)admin(?:\/|\?|#|$)/.test(ref);
            if (isAdminRoute) return;
          }
          const current = (await api.storage.get<AnalyticsPayload>('traffic')) ?? DEFAULT_ANALYTICS;
          const next: AnalyticsPayload = {
            totalViews: current.totalViews + 1,
            routes: {
              ...current.routes,
              [path]: (current.routes[path] ?? 0) + 1,
            },
            lastVisitedAt: new Date().toISOString(),
          };
          await api.storage.set('traffic', next, 1);
        },
      },
    ],
  }),
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 10,
      Component: createAnalyticsDashboardWidget(api),
    },
  ],
  commands: (api) => [
    {
      id: 'reset-analytics',
      label: 'Reset Frontend Page View Analytics',
      group: 'Extensions',
      action: async () => {
        await api.storage.set('traffic', DEFAULT_ANALYTICS, 1);
        api.ui.notify({ title: 'Analytics counters cleared' });
      },
    },
  ],
});

export default valdevraAnalyticsWidgetPlugin;
