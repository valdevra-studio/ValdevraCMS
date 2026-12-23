import React, { useEffect, useId, useState } from 'react';
import { Award, Plus, Sparkles, Star, Trash2 } from '@/src/valdevra/iconsReact';
import {
  REVIEW_NICHE_PRESETS,
  clampReviewScore,
  computeReviewAverage,
  formatScoreForScale,
  getLocalizedContent,
  getReviewNichePreset,
  getScoreVerdictLabel,
  resolveEntryReviewData,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraReviewAspect,
  type ValdevraReviewNicheId,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { ReviewScoreSettings } from '../settings';
import {
  computeRingMetrics,
  normalizeBlockAspects,
  resolveReviewScorePayload,
  resolveScoreGradient,
  shouldYieldReviewScoreSlot,
} from './helpers';

interface ScoreRingProps {
  score: number;
  scale: '10' | '100';
  startColor: string;
  endColor: string;
  size?: number;
  strokeWidth?: number;
  animated?: boolean;
  caption?: string;
}

function GradientScoreRing({
  score,
  scale,
  startColor,
  endColor,
  size = 96,
  strokeWidth = 7,
  animated = true,
  caption,
}: ScoreRingProps) {
  const gradId = useId().replace(/:/g, '');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!animated) return;
    const raf = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(raf);
  }, [animated]);

  const metrics = computeRingMetrics(score, size, strokeWidth);
  const offset = !animated || mounted ? metrics.dashOffset : metrics.circumference;
  const formatted = formatScoreForScale(score, scale);

  return (
    <div className="inline-flex flex-col items-center shrink-0">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
        role="img"
        aria-label={`Review score ${formatted} out of ${scale}`}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <defs>
            <linearGradient id={`vrs-grad-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={startColor} />
              <stop offset="100%" stopColor={endColor} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={metrics.radius}
            fill="none"
            stroke="var(--valdevra-border)"
            strokeWidth={strokeWidth}
            opacity={0.55}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={metrics.radius}
            fill="none"
            stroke={`url(#vrs-grad-${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={metrics.circumference}
            strokeDashoffset={offset}
            style={{
              transition: animated ? 'stroke-dashoffset 750ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span
            className={
              size >= 88
                ? 'text-2xl font-bold tracking-tight tabular-nums'
                : size >= 64
                  ? 'text-lg font-bold tracking-tight tabular-nums'
                  : 'text-xs font-bold tabular-nums'
            }
            style={{ color: 'var(--valdevra-text)' }}
          >
            {formatted}
          </span>
          {size >= 60 ? (
            <span
              className="mt-0.5 text-[10px] font-medium tabular-nums"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              /{scale}
            </span>
          ) : null}
        </div>
      </div>
      {caption ? (
        <span
          className="mt-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: startColor }}
        >
          {caption}
        </span>
      ) : null}
    </div>
  );
}

interface CriteriaBarProps {
  aspect: ValdevraReviewAspect;
  scale: '10' | '100';
  barStyle: ReviewScoreSettings['barStyle'];
  startColor: string;
  endColor: string;
  showNote: boolean;
  animated: boolean;
  index: number;
}

function CriterionProgressBar({
  aspect,
  scale,
  barStyle,
  startColor,
  endColor,
  showNote,
  animated,
  index,
}: CriteriaBarProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!animated) return;
    const timer = window.setTimeout(() => setMounted(true), Math.min(index * 55, 280));
    return () => window.clearTimeout(timer);
  }, [animated, index]);

  const isRevealed = !animated || mounted;
  const pct = Math.min(100, Math.max(0, (clampReviewScore(aspect.score, 0) / 10) * 100));
  const filledSegments = Math.round(clampReviewScore(aspect.score, 0));

  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span
          className="text-xs font-semibold truncate"
          style={{ color: 'var(--valdevra-text)' }}
        >
          {aspect.label}
        </span>
        <span
          className="text-xs font-bold tabular-nums shrink-0"
          style={{ color: 'var(--valdevra-text)' }}
        >
          {formatScoreForScale(aspect.score, scale)}
          <span className="font-normal opacity-60">/{scale}</span>
        </span>
      </div>

      {barStyle === 'segmented' ? (
        <div className="grid grid-cols-10 gap-1" aria-hidden="true">
          {Array.from({ length: 10 }, (_, segIdx) => {
            const active = isRevealed && segIdx < filledSegments;
            return (
              <div
                key={segIdx}
                className="h-2 rounded-xs transition-opacity duration-300"
                style={{
                  backgroundImage: active
                    ? `linear-gradient(90deg, ${startColor} 0%, ${endColor} 100%)`
                    : undefined,
                  backgroundColor: active ? undefined : 'var(--valdevra-border)',
                  opacity: active ? 1 : 0.4,
                }}
              />
            );
          })}
        </div>
      ) : (
        <div
          className={
            barStyle === 'minimal'
              ? 'h-1 w-full overflow-hidden rounded-full'
              : 'h-2 w-full overflow-hidden rounded-full'
          }
          style={{ backgroundColor: 'color-mix(in srgb, var(--valdevra-border) 60%, transparent)' }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: isRevealed ? `${pct}%` : '0%',
              backgroundImage:
                barStyle === 'gradient'
                  ? `linear-gradient(90deg, ${startColor} 0%, ${endColor} 100%)`
                  : undefined,
              backgroundColor: barStyle === 'minimal' ? startColor : undefined,
              transition: animated ? 'width 650ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            }}
          />
        </div>
      )}

      {showNote && aspect.note ? (
        <p className="text-[11px] leading-snug" style={{ color: 'var(--valdevra-text-muted)' }}>
          {aspect.note}
        </p>
      ) : null}
    </div>
  );
}

interface ScorecardSurfaceProps {
  title: string;
  eyebrow: string;
  badgeLabel?: string;
  score: number;
  verdictLabel: string;
  verdictSummary?: string;
  aspects: readonly ValdevraReviewAspect[];
  niche: ValdevraReviewNicheId;
  cfg: ReviewScoreSettings;
}

function FullScorecardSurface({
  title,
  eyebrow,
  badgeLabel,
  score,
  verdictLabel,
  verdictSummary,
  aspects,
  niche,
  cfg,
}: ScorecardSurfaceProps) {
  const [startColor, endColor] = resolveScoreGradient(niche, cfg);
  const headingText = cfg.headingOverride.trim() || eyebrow;
  const effectiveAnimated = cfg.enableAnimations && cfg.animationStyle !== 'none';

  return (
    <section
      data-plugin-widget="valdevra-review-scorecard"
      data-score-position={cfg.scoreCirclePosition}
      data-animation-style={effectiveAnimated ? cfg.animationStyle : 'none'}
      aria-label="Review Scorecard"
      className="border overflow-hidden"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div
        className="h-1 w-full"
        style={{ backgroundImage: `linear-gradient(90deg, ${startColor} 0%, ${endColor} 100%)` }}
      />
      <div className="p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
              <span
                className="uppercase tracking-wider"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {headingText}
              </span>
              {badgeLabel ? (
                <span
                  className="inline-flex items-center gap-1 font-semibold"
                  style={{ color: startColor }}
                >
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  {badgeLabel}
                </span>
              ) : null}
            </div>
            <h3
              className="text-lg sm:text-xl font-bold tracking-tight"
              style={{ color: 'var(--valdevra-text)', fontFamily: 'var(--valdevra-font-heading)' }}
            >
              {title}
            </h3>
            {cfg.showVerdictSummary && verdictSummary ? (
              <p
                className="text-sm leading-relaxed max-w-2xl"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {verdictSummary}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-left sm:text-right">
              <p className="text-sm font-bold" style={{ color: 'var(--valdevra-text)' }}>
                {verdictLabel}
              </p>
              {aspects.length > 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--valdevra-text-muted)' }}>
                  Avg of {aspects.length} {aspects.length === 1 ? 'criterion' : 'criteria'}
                </p>
              ) : null}
            </div>
            <GradientScoreRing
              score={score}
              scale={cfg.scoreScale}
              startColor={startColor}
              endColor={endColor}
              size={92}
              strokeWidth={7}
              animated={effectiveAnimated}
            />
          </div>
        </div>

        {aspects.length > 0 ? (
          <div
            className="pt-5 border-t space-y-3"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider">
              <span className="font-semibold" style={{ color: 'var(--valdevra-text)' }}>
                Score Breakdown
              </span>
              <span style={{ color: 'var(--valdevra-text-muted)' }}>
                Scale 0–{cfg.scoreScale}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              {aspects.map((aspect, idx) => (
                <CriterionProgressBar
                  key={`${aspect.label}-${idx}`}
                  aspect={aspect}
                  scale={cfg.scoreScale}
                  barStyle={cfg.barStyle}
                  startColor={startColor}
                  endColor={endColor}
                  showNote={cfg.showCriteriaNotes}
                  animated={effectiveAnimated}
                  index={idx}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function resolveEntryScoreSlot(
  context: ValdevraSlotComponentProps['context'],
  cfg: ReviewScoreSettings
) {
  if (!context.entry) return null;
  if (context.entry.typeId === 'page' && !cfg.showOnPages) return null;
  if (shouldYieldReviewScoreSlot(context.themeId, cfg.avoidThemeDuplication)) return null;

  const localized = getLocalizedContent(context.entry, context.locale ?? 'en');
  const review = resolveEntryReviewData(localized.fields, { niche: cfg.defaultNiche });
  const payload = resolveReviewScorePayload(review);
  if (!payload.hasData) return null;
  const preset = getReviewNichePreset(review.niche);
  return { localized, review, payload, preset };
}

export function createReviewScoreBeforeSlot(getSettings: () => ReviewScoreSettings) {
  return function ReviewScoreBeforeSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const resolved = resolveEntryScoreSlot(context, cfg);
    if (!resolved) return null;

    const { localized, review, payload, preset } = resolved;
    const [startColor, endColor] = resolveScoreGradient(review.niche, cfg);

    if (cfg.placement === 'top' || cfg.placement === 'split-top-bottom') {
      return (
        <FullScorecardSurface
          title={localized.title}
          eyebrow={`${preset.label} · ${preset.verdictHeading}`}
          badgeLabel={review.badgeLabel}
          score={payload.score}
          verdictLabel={payload.verdictLabel}
          verdictSummary={review.verdictSummary}
          aspects={review.aspects}
          niche={review.niche}
          cfg={cfg}
        />
      );
    }

    if (cfg.placement === 'bottom' && cfg.showTopSummaryStrip) {
      const headingText = cfg.headingOverride.trim() || `${preset.shortLabel} Rating`;
      return (
        <div
          data-plugin-widget="valdevra-review-score-strip"
          className="border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <GradientScoreRing
              score={payload.score}
              scale={cfg.scoreScale}
              startColor={startColor}
              endColor={endColor}
              size={48}
              strokeWidth={4.5}
              animated={cfg.enableAnimations}
            />
            <div className="min-w-0">
              <p
                className="text-[11px] font-semibold uppercase tracking-wider truncate"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {headingText}
                {review.badgeLabel ? ` · ${review.badgeLabel}` : ''}
              </p>
              <p className="text-sm font-bold truncate" style={{ color: 'var(--valdevra-text)' }}>
                {payload.verdictLabel}
                {review.aspects.length > 0 ? (
                  <span
                    className="ml-2 text-xs font-normal"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    ({review.aspects.length} rated criteria)
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <a
            href="#valdevra-review-scorecard-full"
            onClick={(e) => {
              const target = document.getElementById('valdevra-review-scorecard-full');
              if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
            className="text-xs font-semibold underline underline-offset-4 cursor-pointer shrink-0"
            style={{ color: startColor }}
          >
            Jump to breakdown
          </a>
        </div>
      );
    }

    return null;
  };
}

export function createReviewScoreAfterSlot(getSettings: () => ReviewScoreSettings) {
  return function ReviewScoreAfterSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (cfg.placement !== 'bottom' && cfg.placement !== 'split-top-bottom') return null;
    const resolved = resolveEntryScoreSlot(context, cfg);
    if (!resolved) return null;

    const { localized, review, payload, preset } = resolved;
    return (
      <div id="valdevra-review-scorecard-full" className="scroll-mt-24">
        <FullScorecardSurface
          title={localized.title}
          eyebrow={`${preset.label} · ${preset.verdictHeading}`}
          badgeLabel={review.badgeLabel}
          score={payload.score}
          verdictLabel={payload.verdictLabel}
          verdictSummary={review.verdictSummary}
          aspects={review.aspects}
          niche={review.niche}
          cfg={cfg}
        />
      </div>
    );
  };
}

export function createReviewScoreSidebarSlot(getSettings: () => ReviewScoreSettings) {
  return function ReviewScoreSidebarSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (cfg.placement !== 'sidebar' && !cfg.showSidebarGauge) return null;
    const resolved = resolveEntryScoreSlot(context, cfg);
    if (!resolved) return null;

    const { review, payload, preset } = resolved;
    const [startColor, endColor] = resolveScoreGradient(review.niche, cfg);
    const headingText = cfg.headingOverride.trim() || `${preset.shortLabel} Verdict`;

    return (
      <aside
        data-plugin-widget="valdevra-review-score-sidebar"
        aria-label="Review Score Summary"
        className="border p-4 space-y-4"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p
              className="text-[10px] font-semibold uppercase tracking-wider truncate"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              {headingText}
            </p>
            <p className="text-sm font-bold mt-0.5 truncate">{payload.verdictLabel}</p>
            {review.badgeLabel ? (
              <p className="text-[11px] font-medium mt-0.5 truncate" style={{ color: startColor }}>
                {review.badgeLabel}
              </p>
            ) : null}
          </div>
          <GradientScoreRing
            score={payload.score}
            scale={cfg.scoreScale}
            startColor={startColor}
            endColor={endColor}
            size={66}
            strokeWidth={5.5}
            animated={cfg.enableAnimations}
          />
        </div>

        {review.aspects.length > 0 ? (
          <div
            className="space-y-2.5 pt-3 border-t"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            {review.aspects.slice(0, 6).map((aspect, idx) => (
              <CriterionProgressBar
                key={`${aspect.label}-${idx}`}
                aspect={aspect}
                scale={cfg.scoreScale}
                barStyle={cfg.barStyle}
                startColor={startColor}
                endColor={endColor}
                showNote={false}
                animated={cfg.enableAnimations}
                index={idx}
              />
            ))}
          </div>
        ) : null}
      </aside>
    );
  };
}

/* -------------------------------------------------------------------------- */
/* Standalone Inline Block: review-scorecard                                  */
/* -------------------------------------------------------------------------- */

export function ReviewScorecardBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data;
  const title = typeof data.title === 'string' ? data.title : 'Product Verdict';
  const niche = (typeof data.niche === 'string' ? data.niche : 'games') as ValdevraReviewNicheId;
  const badgeLabel = typeof data.badgeLabel === 'string' ? data.badgeLabel : '';
  const verdictSummary = typeof data.verdictSummary === 'string' ? data.verdictSummary : '';
  const autoScore = data.autoScore !== false;
  const aspects = normalizeBlockAspects(data.aspects);
  const manualScore = clampReviewScore(data.score, 8.8);
  const computedAvg = computeReviewAverage(aspects);
  const displayScore = autoScore && computedAvg !== null ? computedAvg : manualScore;

  const updateAspects = (next: ValdevraReviewAspect[]) => {
    const avg = computeReviewAverage(next);
    onChange({
      ...data,
      aspects: next,
      ...(autoScore && avg !== null ? { score: avg } : {}),
    });
  };

  const applyNichePreset = (nextNiche: ValdevraReviewNicheId) => {
    const preset = getReviewNichePreset(nextNiche);
    const seeded = preset.defaultAspects.map((label) => ({ label, score: 8.5 }));
    onChange({
      ...data,
      niche: nextNiche,
      aspects: seeded,
      score: 8.5,
      autoScore: true,
    });
  };

  return (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
          <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          Review Scorecard Block · {displayScore.toFixed(1)}/10 ({getScoreVerdictLabel(displayScore)})
        </span>
        <button
          type="button"
          onClick={() => applyNichePreset(niche)}
          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Load Niche Criteria
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => onChange({ ...data, title: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Review Niche</span>
          <select
            value={niche}
            onChange={(e) => onChange({ ...data, niche: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            {REVIEW_NICHE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Badge Label (optional)</span>
          <input
            type="text"
            value={badgeLabel}
            placeholder="Editor's Choice"
            onChange={(e) => onChange({ ...data, badgeLabel: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium text-slate-600">Verdict Summary</span>
          <input
            type="text"
            value={verdictSummary}
            placeholder="Concise bottom-line verdict..."
            onChange={(e) => onChange({ ...data, verdictSummary: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <div className="flex items-center gap-2">
          <label className="flex-1 space-y-1">
            <span className="font-medium text-slate-600">Score (0–10)</span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              disabled={autoScore && aspects.length > 0}
              value={displayScore}
              onChange={(e) =>
                onChange({ ...data, autoScore: false, score: clampReviewScore(e.target.value, 8.5) })
              }
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100"
            />
          </label>
          <label className="flex items-center gap-1.5 pt-4 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoScore}
              onChange={(e) => onChange({ ...data, autoScore: e.target.checked })}
            />
            Auto
          </label>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-600">Criteria Rows ({aspects.length})</span>
          <button
            type="button"
            onClick={() => updateAspects([...aspects, { label: 'New Criterion', score: 8.5 }])}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add Criterion
          </button>
        </div>
        {aspects.map((aspect, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
            <input
              type="text"
              value={aspect.label}
              onChange={(e) => {
                const next = [...aspects];
                next[idx] = { ...aspect, label: e.target.value };
                updateAspects(next);
              }}
              placeholder="Criterion name"
              className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={aspect.score}
              onChange={(e) => {
                const next = [...aspects];
                next[idx] = { ...aspect, score: clampReviewScore(e.target.value, 8.0) };
                updateAspects(next);
              }}
              className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 tabular-nums"
            />
            <input
              type="text"
              value={aspect.note ?? ''}
              onChange={(e) => {
                const next = [...aspects];
                next[idx] = { ...aspect, note: e.target.value || undefined };
                updateAspects(next);
              }}
              placeholder="Optional note"
              className="col-span-5 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
            <button
              type="button"
              aria-label={`Remove ${aspect.label}`}
              onClick={() => updateAspects(aspects.filter((_, i) => i !== idx))}
              className="col-span-1 inline-flex items-center justify-center rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function createReviewScorecardBlockRender(getSettings: () => ReviewScoreSettings) {
  return function ReviewScorecardBlockRender({ block }: ValdevraBlockRenderProps) {
    const data = block.data;
    const cfg = getSettings();
    const niche = (typeof data.niche === 'string' ? data.niche : cfg.defaultNiche) as ValdevraReviewNicheId;
    const preset = getReviewNichePreset(niche);
    const aspects = normalizeBlockAspects(data.aspects);
    const autoScore = data.autoScore !== false;
    const avg = computeReviewAverage(aspects);
    const score = autoScore && avg !== null ? avg : clampReviewScore(data.score, 8.8);
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : preset.verdictHeading;
    const badgeLabel = typeof data.badgeLabel === 'string' ? data.badgeLabel.trim() : '';
    const verdictSummary = typeof data.verdictSummary === 'string' ? data.verdictSummary.trim() : '';

    return (
      <FullScorecardSurface
        title={title}
        eyebrow={`${preset.label} · ${preset.verdictHeading}`}
        badgeLabel={badgeLabel || undefined}
        score={score}
        verdictLabel={getScoreVerdictLabel(score)}
        verdictSummary={verdictSummary || undefined}
        aspects={aspects}
        niche={niche}
        cfg={cfg}
      />
    );
  };
}
