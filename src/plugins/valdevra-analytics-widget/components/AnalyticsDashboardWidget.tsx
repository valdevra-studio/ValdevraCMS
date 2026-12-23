import React, { useEffect, useState } from 'react';
import { BarChart3, RotateCcw } from '@/src/valdevra/iconsReact';
import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';

export interface AnalyticsPayload {
  totalViews: number;
  routes: Record<string, number>;
  lastVisitedAt: string | null;
}

export const DEFAULT_ANALYTICS: AnalyticsPayload = {
  totalViews: 0,
  routes: {},
  lastVisitedAt: null,
};

export function createAnalyticsDashboardWidget(api: ValdevraPluginAPI) {
  return function AnalyticsDashboardWidget() {
    const [stats, setStats] = useState<AnalyticsPayload>(DEFAULT_ANALYTICS);
    const [maxTopRoutes, setMaxTopRoutes] = useState(5);

    const loadStats = async () => {
      const [saved, cfg] = await Promise.all([
        api.storage.get<AnalyticsPayload>('traffic'),
        api.settings.get<{ maxTopRoutes?: number }>('valdevra-analytics-widget'),
      ]);
      setStats(saved ?? DEFAULT_ANALYTICS);
      if (typeof cfg?.maxTopRoutes === 'number' && cfg.maxTopRoutes >= 1) {
        setMaxTopRoutes(cfg.maxTopRoutes);
      }
    };

    useEffect(() => {
      void loadStats();
      const timer = setInterval(() => {
        void loadStats();
      }, 2500);
      return () => clearInterval(timer);
    }, []);

    const sortedRoutes = Object.entries(stats.routes)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxTopRoutes);

    const handleReset = async () => {
      await api.storage.set('traffic', DEFAULT_ANALYTICS, 1);
      setStats(DEFAULT_ANALYTICS);
      api.ui.notify({ title: 'Analytics traffic reset', variant: 'default' });
    };

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">Live Frontend Page Views</h3>
          </div>
          <button
            type="button"
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="flex items-baseline gap-3">
          <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
            {stats.totalViews}
          </span>
          <span className="text-xs text-slate-500">recorded route views</span>
        </div>

        {sortedRoutes.length === 0 ? (
          <p className="text-xs text-slate-500">
            Visit public frontend pages to record live route views via{' '}
            <code className="font-mono">frontend:routeChanged</code>.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {sortedRoutes.map(([route, count]) => (
              <div key={route} className="flex items-center justify-between py-2 text-xs">
                <span className="font-mono text-slate-700 truncate">{route}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">{count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
}
