import React from 'react';
import {
  Activity,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileEdit,
  Image as ImageIcon,
  Layers,
  Puzzle,
  SearchCheck,
  TrendingUp,
} from '@/src/valdevra/iconsReact';
import type { ValdevraDashboardTheme, ValdevraDashboardThemeConfig } from '@cmsvaldevra/sdk';
import type { KernelSnapshot } from '@/src/core/kernel';
import { cmsRoutes } from '@/src/core/routes';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface AdaptiveDashboardWidgetProps {
  widgetId: string;
  snapshot: KernelSnapshot;
  activeDashTheme: ValdevraDashboardTheme;
  dashConfig: ValdevraDashboardThemeConfig;
  activePluginCount: number;
  onNavigate: (href: string) => void;
}

export function AdaptiveDashboardWidget({
  widgetId,
  snapshot,
  activeDashTheme,
  dashConfig,
  activePluginCount,
  onNavigate,
}: AdaptiveDashboardWidgetProps) {
  const accent = dashConfig.accentColor || activeDashTheme.tokens.colors.accent || '#0f172a';

  switch (widgetId) {
    case 'dash-publishing-pulse': {
      const published = snapshot.entries.filter((e) => e.status === 'published').length;
      const draft = snapshot.entries.filter((e) => e.status === 'draft').length;
      const scheduled = snapshot.entries.filter((e) => e.status === 'scheduled').length;
      const archived = snapshot.entries.filter((e) => e.status === 'archived').length;
      const total = Math.max(snapshot.entries.length, 1);

      const bars = [
        { label: 'Published', count: published, color: accent, status: 'published' },
        { label: 'Drafts', count: draft, color: '#64748b', status: 'draft' },
        { label: 'Scheduled', count: scheduled, color: '#2563eb', status: 'scheduled' },
        { label: 'Archived', count: archived, color: '#94a3b8', status: 'archived' },
      ];

      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Publishing Velocity Pulse
              </h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {snapshot.entries.length} total
            </span>
          </div>

          <div className="grid grid-cols-4 gap-3 items-end h-28 pt-2">
            {bars.map((bar) => {
              const pct = Math.max(8, Math.round((bar.count / total) * 100));
              return (
                <button
                  key={bar.label}
                  type="button"
                  onClick={() => onNavigate(cmsRoutes.content({ status: bar.status }))}
                  className="flex flex-col items-center gap-1.5 h-full justify-end group"
                >
                  <span className="font-mono text-xs font-bold tabular-nums text-slate-900">
                    {bar.count}
                  </span>
                  <div className="w-full h-16 rounded-t bg-slate-100 flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-t transition-all group-hover:opacity-85"
                      style={{ height: `${pct}%`, backgroundColor: bar.color }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 truncate max-w-full">
                    {bar.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    case 'dash-editorial-queue': {
      const queue = snapshot.entries
        .filter((e) => e.status === 'draft' || e.status === 'scheduled')
        .slice(0, 5);

      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileEdit className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Editorial Review Queue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.content({ status: 'draft' }))}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              Open queue
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {queue.length === 0 ? (
            <div className="flex items-center gap-2 rounded-md border border-slate-100 bg-slate-50 px-3 py-5 text-xs text-slate-600">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>All entries are published. Your editorial queue is clear.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {queue.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{entry.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      <span className="capitalize font-medium">{entry.status}</span> · {entry.typeId}
                      {entry.scheduledAt
                        ? ` · ${new Date(entry.scheduledAt).toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(cmsRoutes.contentEntry(entry.id, { from: 'dashboard' }))
                    }
                    className="shrink-0 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    case 'dash-media-spotlight': {
      const totalBytes = snapshot.media.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
      const imageAssets = snapshot.media
        .filter((m) => m.mimeType.startsWith('image/'))
        .slice(0, 4);
      const formats = new Map<string, number>();
      for (const m of snapshot.media) {
        const ext = (m.mimeType.split('/')[1] || 'file').toUpperCase();
        formats.set(ext, (formats.get(ext) ?? 0) + 1);
      }

      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ImageIcon className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Media Asset Spotlight
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.media())}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              Library
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {imageAssets.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">
              No image assets uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {imageAssets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(cmsRoutes.media())}
                  className="aspect-[4/3] overflow-hidden rounded-md border border-slate-200 bg-slate-100 hover:opacity-90 transition-opacity"
                  title={item.filename}
                >
                  <img
                    src={item.url}
                    alt={item.alt || item.filename}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
            <span>
              <strong className="tabular-nums text-slate-900">{snapshot.media.length}</strong> assets ·{' '}
              <span className="font-mono tabular-nums">{formatBytes(totalBytes)}</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {Array.from(formats.entries())
                .slice(0, 3)
                .map(([ext, count]) => `${ext} ${count}`)
                .join(' · ') || 'No formats'}
            </span>
          </div>
        </div>
      );
    }

    case 'dash-seo-readiness': {
      const entries = snapshot.entries;
      const total = Math.max(entries.length, 1);
      const withFeaturedImg = entries.filter((e) => {
        const img = e.fields.featuredImage;
        return typeof img === 'string' && img.trim().length > 0;
      }).length;
      const withExcerpt = entries.filter((e) => {
        const ex = e.fields.excerpt ?? e.fields.metaDescription ?? e.fields.summary;
        return typeof ex === 'string' && ex.trim().length > 0;
      }).length;
      const withGoodTitle = entries.filter(
        (e) => e.title.trim().length >= 10 && e.title.trim().length <= 70
      ).length;
      const slugCounts = new Map<string, number>();
      for (const e of entries) {
        const k = e.slug.trim().toLowerCase();
        slugCounts.set(k, (slugCounts.get(k) ?? 0) + 1);
      }
      const uniqueSlugs = entries.filter(
        (e) => (slugCounts.get(e.slug.trim().toLowerCase()) ?? 0) === 1
      ).length;

      const checks = [
        { label: 'Unique URL slugs', done: uniqueSlugs, total: entries.length },
        { label: 'Optimal title length (10–70 chars)', done: withGoodTitle, total: entries.length },
        { label: 'Featured image set', done: withFeaturedImg, total: entries.length },
        { label: 'Excerpt / meta summary', done: withExcerpt, total: entries.length },
      ];
      const overallScore =
        entries.length === 0
          ? 100
          : Math.round(
              ((uniqueSlugs + withGoodTitle + withFeaturedImg + withExcerpt) / (total * 4)) * 100
            );

      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SearchCheck className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                SEO &amp; Slug Readiness
              </h2>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
              {overallScore}%
            </span>
          </div>

          <div className="space-y-2.5">
            {checks.map((c) => {
              const pct = c.total === 0 ? 100 : Math.round((c.done / c.total) * 100);
              return (
                <div key={c.label} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-700 truncate">{c.label}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {c.done}/{c.total}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: accent }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'dash-plugin-matrix': {
      const coreCount = snapshot.enabledCorePlugins?.length ?? 0;
      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Puzzle className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Extension &amp; Theme Matrix
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.catalog('plugins'))}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              Catalog
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.themes())}
              className="rounded-md border border-slate-100 bg-slate-50 p-2.5 text-left hover:bg-slate-100"
            >
              <p className="text-slate-500">Website Theme</p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-slate-900 truncate">
                {snapshot.activeThemeId}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.dashboardThemes())}
              className="rounded-md border border-slate-100 bg-slate-50 p-2.5 text-left hover:bg-slate-100"
            >
              <p className="text-slate-500">Dashboard Theme</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-900 truncate">
                {activeDashTheme.manifest.name}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.plugins())}
              className="rounded-md border border-slate-100 bg-slate-50 p-2.5 text-left hover:bg-slate-100"
            >
              <p className="text-slate-500">Active Plugins</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
                {activePluginCount}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.catalog('core'))}
              className="rounded-md border border-slate-100 bg-slate-50 p-2.5 text-left hover:bg-slate-100"
            >
              <p className="text-slate-500">Core Modules</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
                {coreCount}
              </p>
            </button>
          </div>
          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {snapshot.registeredThemeIds.length} site themes ·{' '}
              {snapshot.dashboardThemeCatalogIds.length} dashboard themes available
            </span>
          </p>
        </div>
      );
    }

    case 'dash-activity-timeline': {
      const events: { id: string; label: string; meta: string; timestamp: string }[] = [];

      for (const entry of snapshot.entries) {
        const latestRev = entry.revisions[0];
        if (latestRev) {
          events.push({
            id: `rev-${latestRev.id}`,
            label: `${entry.title} — ${latestRev.note ?? `v${latestRev.version}`}`,
            meta: `revision · ${entry.status}`,
            timestamp: latestRev.createdAt,
          });
        }
      }
      for (const log of snapshot.diagnostics.slice(0, 6)) {
        events.push({
          id: `log-${log.id}`,
          label: log.message,
          meta: `${log.level} · ${log.source}`,
          timestamp: log.timestamp,
        });
      }

      events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      const recent = events.slice(0, 5);

      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Live Activity &amp; Audit Feed
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.health())}
              className="text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              Logs
            </button>
          </div>

          {recent.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500">
              No revisions or diagnostic events recorded yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recent.map((evt) => (
                <div key={evt.id} className="flex items-start gap-2.5 text-xs">
                  <span
                    className="mt-1.5 h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: accent }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-800 truncate">{evt.label}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {evt.meta} · {new Date(evt.timestamp).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    case 'dash-content-calendar': {
      const scheduled = snapshot.entries
        .filter((e) => e.status === 'scheduled' && e.scheduledAt)
        .sort(
          (a, b) =>
            new Date(a.scheduledAt || 0).getTime() - new Date(b.scheduledAt || 0).getTime()
        )
        .slice(0, 6);

      return (
        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Upcoming Schedule Strip
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(cmsRoutes.content({ status: 'scheduled' }))}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              Scheduled ({scheduled.length})
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {scheduled.length === 0 ? (
            <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-4 text-xs text-slate-600">
              No entries currently scheduled. Set an entry&apos;s lifecycle status to Scheduled in the Block Editor to populate this timeline.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {scheduled.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() =>
                    onNavigate(cmsRoutes.contentEntry(entry.id, { from: 'dashboard' }))
                  }
                  className="flex flex-col items-start gap-1 rounded-md border border-slate-200 bg-slate-50 p-3 text-left hover:bg-slate-100 transition-colors"
                >
                  <span
                    className="font-mono text-[11px] font-semibold"
                    style={{ color: accent }}
                  >
                    {new Date(entry.scheduledAt!).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 line-clamp-1 w-full">
                    {entry.title}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 truncate w-full">
                    {entry.slug}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    default:
      return null;
  }
}
