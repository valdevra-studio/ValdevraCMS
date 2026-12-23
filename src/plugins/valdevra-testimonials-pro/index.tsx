import React, { useState } from 'react';
import { BadgeCheck, ChevronLeft, ChevronRight, Quote, Star } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
} from '@cmsvaldevra/sdk';
import { valdevraTestimonialsProManifest } from './manifest';
import { testimonialsProSettingsConfig, type TestimonialsProSettings } from './settings';

export { valdevraTestimonialsProManifest, testimonialsProSettingsConfig };

export interface TestimonialItem {
  name: string;
  role: string;
  rating: number;
  quote: string;
}

export function parseTestimonials(raw: string): TestimonialItem[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', role = '', ratingStr = '5', ...rest] = line.split('|');
      const r = Math.min(5, Math.max(1, Math.round(Number(ratingStr) || 5)));
      return {
        name: name.trim(),
        role: role.trim(),
        rating: r,
        quote: rest.join('|').trim(),
      };
    })
    .filter((t) => t.name.length > 0 && t.quote.length > 0);
}

function TestimonialCard({
  item,
  showStars,
  showVerifiedNote,
}: {
  item: TestimonialItem;
  showStars: boolean;
  showVerifiedNote: boolean;
}) {
  return (
    <figure
      className="flex flex-col justify-between border p-4 space-y-3"
      style={{
        backgroundColor: 'var(--valdevra-bg)',
        borderColor: 'var(--valdevra-border)',
        borderRadius: 'var(--valdevra-radius-button)',
      }}
    >
      <div className="space-y-2.5">
        {showStars ? (
          <div className="flex items-center gap-0.5" aria-label={`${item.rating} out of 5 stars`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className="h-3.5 w-3.5"
                style={{
                  color: i < item.rating ? '#F59E0B' : 'var(--valdevra-border)',
                  fill: i < item.rating ? '#F59E0B' : 'transparent',
                }}
                aria-hidden="true"
              />
            ))}
          </div>
        ) : null}
        <blockquote className="text-xs sm:text-sm leading-relaxed">
          &ldquo;{item.quote}&rdquo;
        </blockquote>
      </div>
      <figcaption className="flex items-center justify-between gap-2 border-t pt-2.5 text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="min-w-0">
          <p className="font-semibold truncate">{item.name}</p>
          {item.role ? (
            <p className="text-[11px] truncate" style={{ color: 'var(--valdevra-text-muted)' }}>
              {item.role}
            </p>
          ) : null}
        </div>
        {showVerifiedNote ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 shrink-0">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verified
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

function TestimonialsView({
  cfg,
  headingOverride,
}: {
  cfg: TestimonialsProSettings;
  headingOverride?: string;
}) {
  const items = parseTestimonials(cfg.entriesText);
  const [slide, setSlide] = useState(0);
  if (items.length === 0) return null;
  const safeSlide = slide % items.length;

  return (
    <section
      aria-label={headingOverride || cfg.heading}
      className="border p-5 sm:p-6 space-y-4"
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Quote className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
            <h3 className="text-lg font-bold tracking-tight">{headingOverride || cfg.heading}</h3>
          </div>
          {cfg.subheading ? (
            <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
              {cfg.subheading}
            </p>
          ) : null}
        </div>
        {cfg.verifiedSummary.trim() ? (
          <p className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.verifiedSummary}
          </p>
        ) : null}
      </div>

      {cfg.layoutStyle === 'carousel' ? (
        <div className="space-y-3">
          <TestimonialCard
            item={items[safeSlide]!}
            showStars={cfg.showStars}
            showVerifiedNote={cfg.showVerifiedNote}
          />
          {items.length > 1 ? (
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
                {safeSlide + 1} / {items.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous testimonial"
                  onClick={() => setSlide((s) => (s - 1 + items.length) % items.length)}
                  className="border p-1.5 cursor-pointer hover:opacity-80"
                  style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next testimonial"
                  onClick={() => setSlide((s) => (s + 1) % items.length)}
                  className="border p-1.5 cursor-pointer hover:opacity-80"
                  style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className={cfg.layoutStyle === 'stack' ? 'space-y-3' : 'grid gap-3 md:grid-cols-3'}>
          {items.map((item) => (
            <TestimonialCard
              key={`${item.name}-${item.role}`}
              item={item}
              showStars={cfg.showStars}
              showVerifiedNote={cfg.showVerifiedNote}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function TestimonialsEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Testimonials & Social Proof Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom heading override (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraTestimonialsProPlugin = defineValdevraPlugin<TestimonialsProSettings>({
  manifest: valdevraTestimonialsProManifest,
  settings: testimonialsProSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'testimonials-showcase',
      label: 'Testimonials Showcase',
      category: 'plugin',
      description: 'Verified customer quotes in grid, carousel, or stack layout.',
      defaultData: { heading: '' },
      EditorComponent: TestimonialsEditor,
      RenderComponent: function TestimonialsBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <TestimonialsView cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 50,
      Component: function TestimonialsAfterSlot() {
        const cfg = ctx.getSettings();
        if (!cfg.autoShowAfterContent) return null;
        return <TestimonialsView cfg={cfg} />;
      },
    },
  ],
});

export default valdevraTestimonialsProPlugin;
