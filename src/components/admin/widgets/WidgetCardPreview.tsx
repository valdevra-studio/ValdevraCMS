import React from 'react';
import type {
  DashboardWidgetCatalogItem,
  WebsiteWidgetCatalogItem,
} from '@/src/catalog/widgetsCatalog';
import { getAccessibleForeground } from '@/src/core/colorContrast';

export interface PreviewPalette {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  accentText: string;
  cardRadius: string;
  displayFont?: string;
}

export function DashboardWidgetPreview({
  kind,
  palette,
}: {
  kind: DashboardWidgetCatalogItem['previewKind'];
  palette: PreviewPalette;
}) {
  const accentFg = getAccessibleForeground(palette.accent, palette.accentText);
  const frameStyle: React.CSSProperties = {
    backgroundColor: palette.background,
    borderColor: palette.border,
    color: palette.text,
  };
  const cardStyle: React.CSSProperties = {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: palette.cardRadius,
  };

  return (
    <div
      className="h-32 w-full overflow-hidden rounded-md border p-3 flex flex-col justify-center"
      style={frameStyle}
      aria-hidden="true"
    >
      {kind === 'kpis' ? (
        <div className="grid grid-cols-4 gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border p-2 space-y-1.5" style={cardStyle}>
              <div className="h-1.5 w-2/3 rounded-sm opacity-40" style={{ backgroundColor: palette.textMuted }} />
              <div className="h-3 w-1/2 rounded-sm" style={{ backgroundColor: i === 0 ? palette.accent : palette.text }} />
            </div>
          ))}
        </div>
      ) : kind === 'publishing-pulse' ? (
        <div className="border p-2.5 h-full flex flex-col justify-between" style={cardStyle}>
          <div className="h-1.5 w-1/3 rounded-sm opacity-50" style={{ backgroundColor: palette.textMuted }} />
          <div className="grid grid-cols-4 gap-2 items-end h-14">
            {[86, 48, 30, 18].map((h, i) => (
              <div key={i} className="w-full rounded-t" style={{ height: `${h}%`, backgroundColor: i === 0 ? palette.accent : palette.border }} />
            ))}
          </div>
        </div>
      ) : kind === 'recent-entries' || kind === 'editorial-queue' ? (
        <div className="border p-2.5 space-y-2" style={cardStyle}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center justify-between gap-2">
              <div className="space-y-1 flex-1">
                <div className="h-1.5 rounded-sm" style={{ width: `${72 - i * 12}%`, backgroundColor: palette.text }} />
                <div className="h-1 rounded-sm opacity-40" style={{ width: '42%', backgroundColor: palette.textMuted }} />
              </div>
              <div
                className="h-4 w-10 rounded-sm border text-[8px] flex items-center justify-center font-mono"
                style={{
                  borderColor: i === 0 ? palette.accent : palette.border,
                  backgroundColor: i === 0 ? palette.accent : 'transparent',
                  color: i === 0 ? accentFg : palette.textMuted,
                }}
              >
                {kind === 'editorial-queue' ? 'Rev' : 'Edit'}
              </div>
            </div>
          ))}
        </div>
      ) : kind === 'content-breakdown' || kind === 'seo-readiness' ? (
        <div className="border p-2.5 space-y-2" style={cardStyle}>
          {[88, 64, 42].map((pct, i) => (
            <div key={i} className="space-y-1">
              <div className="flex justify-between">
                <div className="h-1.5 w-1/3 rounded-sm opacity-60" style={{ backgroundColor: palette.textMuted }} />
                <div className="h-1.5 w-6 rounded-sm" style={{ backgroundColor: palette.text }} />
              </div>
              <div className="h-1.5 w-full rounded-full" style={{ backgroundColor: palette.surfaceMuted }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: palette.accent }} />
              </div>
            </div>
          ))}
        </div>
      ) : kind === 'media-spotlight' ? (
        <div className="border p-2 space-y-2" style={cardStyle}>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 rounded-sm border"
                style={{
                  backgroundColor: i % 2 === 0 ? palette.surfaceMuted : palette.border,
                  borderColor: palette.border,
                }}
              />
            ))}
          </div>
          <div className="flex justify-between items-center">
            <div className="h-1.5 w-1/3 rounded-sm opacity-50" style={{ backgroundColor: palette.textMuted }} />
            <div className="h-1.5 w-1/4 rounded-sm" style={{ backgroundColor: palette.accent }} />
          </div>
        </div>
      ) : kind === 'content-calendar' ? (
        <div className="grid grid-cols-3 gap-1.5">
          {['Mon', 'Wed', 'Fri'].map((day, i) => (
            <div key={day} className="border p-2 space-y-1.5" style={cardStyle}>
              <div className="text-[9px] font-mono font-semibold" style={{ color: i === 0 ? palette.accent : palette.textMuted }}>
                {day}
              </div>
              <div className="h-1.5 w-5/6 rounded-sm" style={{ backgroundColor: palette.text }} />
              <div className="h-1 w-2/3 rounded-sm opacity-45" style={{ backgroundColor: palette.textMuted }} />
            </div>
          ))}
        </div>
      ) : kind === 'governance' || kind === 'plugin-matrix' ? (
        <div className="grid grid-cols-2 gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border p-2 space-y-1" style={cardStyle}>
              <div className="h-1.5 w-1/2 rounded-sm opacity-50" style={{ backgroundColor: palette.textMuted }} />
              <div className="h-2.5 w-2/3 rounded-sm" style={{ backgroundColor: i === 1 ? palette.accent : palette.text }} />
            </div>
          ))}
        </div>
      ) : kind === 'activity-timeline' ? (
        <div className="border p-2.5 space-y-2" style={cardStyle}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: i === 0 ? palette.accent : palette.border }} />
              <div className="h-1.5 flex-1 rounded-sm" style={{ backgroundColor: palette.text, opacity: 1 - i * 0.25 }} />
            </div>
          ))}
        </div>
      ) : kind === 'runtime-health' ? (
        <div className="border p-2.5 space-y-2" style={cardStyle}>
          <div className="grid grid-cols-5 gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-8 rounded-sm border p-1 flex flex-col justify-between" style={{ backgroundColor: palette.surfaceMuted, borderColor: palette.border }}>
                <div className="h-1 w-2/3 rounded-sm opacity-45" style={{ backgroundColor: palette.textMuted }} />
                <div className="h-1.5 w-1/2 rounded-sm" style={{ backgroundColor: i === 0 ? palette.accent : palette.text }} />
              </div>
            ))}
          </div>
          <div className="h-1.5 w-3/4 rounded-sm opacity-40" style={{ backgroundColor: palette.textMuted }} />
        </div>
      ) : kind === 'quick-actions' ? (
        <div className="grid grid-cols-3 gap-1.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="border p-2 flex items-center gap-1.5" style={cardStyle}>
              <div className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: i === 0 ? palette.accent : palette.surfaceMuted }} />
              <div className="h-1.5 flex-1 rounded-sm opacity-60" style={{ backgroundColor: palette.text }} />
            </div>
          ))}
        </div>
      ) : (
        <div className="border border-dashed p-3 flex items-center justify-center gap-2" style={{ borderColor: palette.accent, borderRadius: palette.cardRadius }}>
          <div className="h-5 w-5 rounded-sm" style={{ backgroundColor: palette.accent, opacity: 0.2 }} />
          <div className="space-y-1 flex-1">
            <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: palette.text }} />
            <div className="h-1.5 w-3/4 rounded-sm opacity-45" style={{ backgroundColor: palette.textMuted }} />
          </div>
        </div>
      )}
    </div>
  );
}

export function WebsiteWidgetPreview({
  kind,
  palette,
}: {
  kind: WebsiteWidgetCatalogItem['previewKind'];
  palette: PreviewPalette;
}) {
  const accentFg = getAccessibleForeground(palette.accent, palette.accentText);
  const frameStyle: React.CSSProperties = {
    backgroundColor: palette.background,
    borderColor: palette.border,
    color: palette.text,
    fontFamily: palette.displayFont,
  };
  const cardStyle: React.CSSProperties = {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: palette.cardRadius,
  };

  return (
    <div
      className="h-36 w-full overflow-hidden rounded-md border p-3 flex flex-col justify-center"
      style={frameStyle}
      aria-hidden="true"
    >
      {kind === 'hero-spotlight' ? (
        <div className="grid grid-cols-5 gap-2.5 items-center h-full">
          <div className="col-span-3 space-y-2">
            <div className="h-1.5 w-12 rounded-sm" style={{ backgroundColor: palette.accent }} />
            <div className="h-3 w-full rounded-sm" style={{ backgroundColor: palette.text }} />
            <div className="h-2.5 w-4/5 rounded-sm" style={{ backgroundColor: palette.text, opacity: 0.8 }} />
            <div className="h-1.5 w-5/6 rounded-sm opacity-40" style={{ backgroundColor: palette.textMuted }} />
            <div className="h-4 w-16 rounded-sm flex items-center justify-center text-[8px] font-semibold" style={{ backgroundColor: palette.accent, color: accentFg }}>
              Read More
            </div>
          </div>
          <div className="col-span-2 h-24 rounded-sm border" style={{ backgroundColor: palette.surfaceMuted, borderColor: palette.border }} />
        </div>
      ) : kind === 'featured-grid' ? (
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="border overflow-hidden" style={cardStyle}>
              <div className="h-12" style={{ backgroundColor: i === 1 ? palette.accent : palette.surfaceMuted, opacity: i === 1 ? 0.25 : 1 }} />
              <div className="p-1.5 space-y-1">
                <div className="h-1.5 w-5/6 rounded-sm" style={{ backgroundColor: palette.text }} />
                <div className="h-1 w-2/3 rounded-sm opacity-45" style={{ backgroundColor: palette.textMuted }} />
              </div>
            </div>
          ))}
        </div>
      ) : kind === 'trust-strip' ? (
        <div className="grid grid-cols-4 gap-2 border p-3 text-center" style={cardStyle}>
          {['24K', '99.9%', '180+', '4.9★'].map((v, i) => (
            <div key={v} className="space-y-1">
              <div className="text-[11px] font-bold font-mono" style={{ color: i === 0 ? palette.accent : palette.text }}>
                {v}
              </div>
              <div className="h-1 w-3/4 mx-auto rounded-sm opacity-40" style={{ backgroundColor: palette.textMuted }} />
            </div>
          ))}
        </div>
      ) : kind === 'newsletter-banner' ? (
        <div className="border p-3 space-y-2.5" style={{ backgroundColor: palette.surface, borderColor: palette.border, borderRadius: palette.cardRadius }}>
          <div className="space-y-1">
            <div className="h-2.5 w-1/2 rounded-sm" style={{ backgroundColor: palette.text }} />
            <div className="h-1.5 w-3/4 rounded-sm opacity-45" style={{ backgroundColor: palette.textMuted }} />
          </div>
          <div className="flex gap-1.5">
            <div className="h-6 flex-1 rounded-sm border" style={{ backgroundColor: palette.background, borderColor: palette.border }} />
            <div className="h-6 px-2.5 rounded-sm flex items-center text-[8px] font-semibold" style={{ backgroundColor: palette.accent, color: accentFg }}>
              Subscribe
            </div>
          </div>
        </div>
      ) : kind === 'review-scorecard' ? (
        <div className="border p-2.5 flex items-center gap-3" style={cardStyle}>
          <div
            className="h-14 w-14 rounded-md shrink-0 flex flex-col items-center justify-center font-mono"
            style={{ backgroundColor: palette.accent, color: accentFg }}
          >
            <span className="text-sm font-bold leading-none">9.2</span>
            <span className="text-[7px] opacity-80">/ 10</span>
          </div>
          <div className="flex-1 space-y-1.5">
            <div className="h-2 w-2/3 rounded-sm" style={{ backgroundColor: palette.text }} />
            <div className="h-1.5 w-full rounded-sm opacity-50" style={{ backgroundColor: palette.textMuted }} />
            <div className="h-1.5 w-5/6 rounded-sm opacity-40" style={{ backgroundColor: palette.textMuted }} />
          </div>
        </div>
      ) : kind === 'pricing-tiers' ? (
        <div className="grid grid-cols-3 gap-1.5">
          {['Basic', 'Pro', 'Team'].map((tier, i) => (
            <div
              key={tier}
              className="border p-2 space-y-1.5"
              style={{
                ...cardStyle,
                borderColor: i === 1 ? palette.accent : palette.border,
              }}
            >
              <div className="text-[8px] font-semibold" style={{ color: i === 1 ? palette.accent : palette.textMuted }}>
                {tier}
              </div>
              <div className="h-2.5 w-2/3 rounded-sm" style={{ backgroundColor: palette.text }} />
              <div className="h-1 w-full rounded-sm opacity-35" style={{ backgroundColor: palette.textMuted }} />
              <div
                className="h-3.5 w-full rounded-sm"
                style={{ backgroundColor: i === 1 ? palette.accent : palette.surfaceMuted }}
              />
            </div>
          ))}
        </div>
      ) : kind === 'media-masonry' ? (
        <div className="grid grid-cols-3 gap-1.5 h-24">
          <div className="rounded-sm border h-full" style={{ backgroundColor: palette.surfaceMuted, borderColor: palette.border }} />
          <div className="grid grid-rows-2 gap-1.5">
            <div className="rounded-sm border" style={{ backgroundColor: palette.accent, opacity: 0.22, borderColor: palette.border }} />
            <div className="rounded-sm border" style={{ backgroundColor: palette.surfaceMuted, borderColor: palette.border }} />
          </div>
          <div className="rounded-sm border h-full" style={{ backgroundColor: palette.border, borderColor: palette.border }} />
        </div>
      ) : kind === 'testimonial-quote' ? (
        <div className="border-l-2 pl-3 py-1 space-y-2" style={{ borderColor: palette.accent }}>
          <div className="text-lg leading-none font-serif" style={{ color: palette.accent }}>&ldquo;</div>
          <div className="h-2 w-11/12 rounded-sm" style={{ backgroundColor: palette.text }} />
          <div className="h-2 w-3/4 rounded-sm" style={{ backgroundColor: palette.text, opacity: 0.7 }} />
          <div className="h-1.5 w-1/3 rounded-sm opacity-50" style={{ backgroundColor: palette.textMuted }} />
        </div>
      ) : kind === 'faq-accordion' ? (
        <div className="border divide-y" style={cardStyle}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="p-2 flex items-center justify-between gap-2" style={{ borderColor: palette.border }}>
              <div className="h-1.5 rounded-sm" style={{ width: `${68 - i * 10}%`, backgroundColor: palette.text }} />
              <div className="h-2 w-2 rounded-sm" style={{ backgroundColor: i === 0 ? palette.accent : palette.border }} />
            </div>
          ))}
        </div>
      ) : kind === 'category-rail' ? (
        <div className="flex flex-wrap gap-1.5 items-center justify-center">
          {['All', 'Design', 'Guides', 'Reviews', 'News'].map((cat, i) => (
            <span
              key={cat}
              className="rounded-md border px-2 py-1 text-[9px] font-semibold"
              style={{
                backgroundColor: i === 0 ? palette.accent : palette.surface,
                borderColor: i === 0 ? palette.accent : palette.border,
                color: i === 0 ? accentFg : palette.text,
              }}
            >
              {cat}
            </span>
          ))}
        </div>
      ) : kind === 'author-card' ? (
        <div className="border p-3 flex items-center gap-3" style={cardStyle}>
          <div className="h-10 w-10 rounded-full shrink-0 border" style={{ backgroundColor: palette.surfaceMuted, borderColor: palette.accent }} />
          <div className="flex-1 space-y-1.5">
            <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: palette.text }} />
            <div className="h-1.5 w-2/3 rounded-sm opacity-50" style={{ backgroundColor: palette.textMuted }} />
            <div className="h-1 w-1/3 rounded-sm" style={{ backgroundColor: palette.accent }} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 items-center">
          <div className="h-20 rounded-sm border" style={{ backgroundColor: palette.surfaceMuted, borderColor: palette.border }} />
          <div className="space-y-2">
            <div className="h-2.5 w-5/6 rounded-sm" style={{ backgroundColor: palette.text }} />
            <div className="h-1.5 w-full rounded-sm opacity-45" style={{ backgroundColor: palette.textMuted }} />
            <div className="flex gap-1.5">
              <div className="h-4 w-12 rounded-sm" style={{ backgroundColor: palette.accent }} />
              <div className="h-4 w-12 rounded-sm border" style={{ borderColor: palette.border }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
