import React, { useId, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Film,
  ListChecks,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
} from '@/src/valdevra/iconsReact';
import {
  REVIEW_NICHE_PRESETS,
  clampReviewScore,
  computeDiscountPercentLabel,
  computeReviewAverage,
  getReviewNichePreset,
  getScoreVerdictLabel,
  parseSocialVideoUrl,
  resolveEntryReviewData,
  type ValdevraAffiliateOffer,
  type ValdevraMediaItem,
  type ValdevraReviewAspect,
  type ValdevraReviewSpec,
} from '@cmsvaldevra/sdk';

interface ReviewArticleStudioProps {
  activeFields: Record<string, unknown>;
  entryTypeId: string;
  media: readonly ValdevraMediaItem[];
  onUpdateField: (key: string, value: unknown) => void;
  onBatchUpdateFields: (patch: Record<string, unknown>) => void;
  onInsertVideoBlock?: (videoUrl: string, title: string, role: string, duration: string) => void;
}

type StudioTab = 'score' | 'video' | 'affiliate' | 'details';

const FORMAT_OPTIONS = [
  { value: 'inherit', label: 'Inherit Theme Default' },
  { value: 'review', label: 'Critic Review' },
  { value: 'movie', label: 'Movie & Cinema Sheet' },
  { value: 'product', label: 'Product & Affiliate Guide' },
  { value: 'tutorial', label: 'Video Tutorial & Walkthrough' },
  { value: 'comparison', label: 'Head-to-Head Comparison' },
] as const;

const VIDEO_POS_OPTIONS = [
  { value: 'inherit', label: 'Inherit Theme Default' },
  { value: 'after-image', label: 'First After Cover Image' },
  { value: 'replace-image', label: 'In Place of Cover Image' },
  { value: 'center', label: 'Center of Article' },
  { value: 'before-review', label: 'Just Before Review Box' },
  { value: 'bottom', label: 'Bottom of Article' },
  { value: 'manual', label: 'Manual Embed (Video Block)' },
  { value: 'none', label: 'Hide Video Section' },
] as const;

const REVIEW_POS_OPTIONS = [
  { value: 'inherit', label: 'Inherit Theme Default' },
  { value: 'bottom', label: 'Bottom of Article' },
  { value: 'top', label: 'Top of Article' },
  { value: 'after-video', label: 'Right After Video' },
  { value: 'center', label: 'Center of Article' },
  { value: 'sidebar', label: 'Sticky Sidebar Only' },
  { value: 'split-top-bottom', label: 'Split (Compact Top + Full Bottom)' },
] as const;

const ANIMATION_OPTIONS = [
  { value: 'inherit', label: 'Inherit Theme Setting' },
  { value: 'cinematic', label: 'Cinematic (Smooth)' },
  { value: 'energetic', label: 'Energetic (Fast)' },
  { value: 'subtle', label: 'Subtle' },
  { value: 'none', label: 'Disabled (Static)' },
] as const;

const BUTTON_STYLE_OPTIONS = [
  { value: 'inherit', label: 'Inherit Theme' },
  { value: 'gradient', label: 'Gradient Sheen' },
  { value: 'solid', label: 'Solid Accent' },
  { value: 'outline-glow', label: 'Outline Glow' },
] as const;

function toColorInputHex(candidate: string, fallback: string): string {
  const trimmed = candidate.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortMatch && shortMatch[1]) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback.toLowerCase();
}

function readRawString(fields: Record<string, unknown>, key: string): string {
  return typeof fields[key] === 'string' ? (fields[key] as string) : '';
}

function parseLineList(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function normalizeExternalLines(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((line) => line.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return parseLineList(value);
  }
  return [];
}

function readRawAspects(fields: Record<string, unknown>): ValdevraReviewAspect[] {
  if (!Array.isArray(fields.reviewAspects)) return [];
  const rows: ValdevraReviewAspect[] = [];
  for (const item of fields.reviewAspects) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    rows.push({
      label: typeof obj.label === 'string' ? obj.label : '',
      score:
        typeof obj.score === 'number' && Number.isFinite(obj.score)
          ? clampReviewScore(obj.score)
          : 8.5,
      note: typeof obj.note === 'string' ? obj.note : undefined,
    });
  }
  return rows;
}

function readRawSpecs(fields: Record<string, unknown>): ValdevraReviewSpec[] {
  if (!Array.isArray(fields.reviewSpecs)) return [];
  const rows: ValdevraReviewSpec[] = [];
  for (const item of fields.reviewSpecs) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    rows.push({
      label: typeof obj.label === 'string' ? obj.label : '',
      value: typeof obj.value === 'string' ? obj.value : '',
    });
  }
  return rows;
}

function readRawOffers(fields: Record<string, unknown>): ValdevraAffiliateOffer[] {
  if (!Array.isArray(fields.affiliateOffers)) return [];
  const rows: ValdevraAffiliateOffer[] = [];
  for (const item of fields.affiliateOffers) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    rows.push({
      store: typeof obj.store === 'string' ? obj.store : '',
      price: typeof obj.price === 'string' ? obj.price : '',
      originalPrice: typeof obj.originalPrice === 'string' ? obj.originalPrice : undefined,
      url: typeof obj.url === 'string' ? obj.url : '',
      label: typeof obj.label === 'string' ? obj.label : undefined,
      highlight: Boolean(obj.highlight),
    });
  }
  return rows;
}

function MiniScoreRing({
  score,
  startColor,
  endColor,
}: {
  score: number;
  startColor: string;
  endColor: string;
}) {
  const gradId = useId();
  const r = 20;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.min(1, Math.max(0, score / 10)));
  return (
    <div className="relative h-12 w-12 shrink-0 flex items-center justify-center rounded-full bg-slate-950">
      <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-xs font-extrabold tabular-nums text-white">
        {score.toFixed(1)}
      </span>
    </div>
  );
}

export function ReviewArticleStudio({
  activeFields,
  entryTypeId,
  media,
  onUpdateField,
  onBatchUpdateFields,
  onInsertVideoBlock,
}: ReviewArticleStudioProps) {
  const review = useMemo(() => resolveEntryReviewData(activeFields), [activeFields]);
  const preset = getReviewNichePreset(review.niche);
  const [expanded, setExpanded] = useState<boolean>(entryTypeId === 'post' || review.enabled);
  const [tab, setTab] = useState<StudioTab>('score');

  // Read raw arrays directly so adding empty rows or clearing inputs never drops a row mid-keystroke.
  const aspects: ValdevraReviewAspect[] = useMemo(() => readRawAspects(activeFields), [activeFields]);
  const specs: ValdevraReviewSpec[] = useMemo(() => readRawSpecs(activeFields), [activeFields]);
  const offers: ValdevraAffiliateOffer[] = useMemo(() => readRawOffers(activeFields), [activeFields]);

  const rawArticleFormat = readRawString(activeFields, 'articleFormat').trim() || 'inherit';
  const rawVideoPosition = readRawString(activeFields, 'videoPosition').trim() || 'inherit';
  const rawReviewBoxPosition = readRawString(activeFields, 'reviewBoxPosition').trim() || 'inherit';

  const rawStartColor = readRawString(activeFields, 'affiliateButtonStartColor').trim();
  const rawEndColor = readRawString(activeFields, 'affiliateButtonEndColor').trim();
  const rawTextColor = readRawString(activeFields, 'affiliateButtonTextColor').trim();
  const hasCustomButtonColors = Boolean(rawStartColor || rawEndColor || rawTextColor);

  const liveStart = toColorInputHex(rawStartColor || preset.defaultGradient[0], '#e11d48');
  const liveEnd = toColorInputHex(rawEndColor || preset.defaultGradient[1], '#f59e0b');
  const liveText = toColorInputHex(rawTextColor || '#ffffff', '#ffffff');
  const liveDiscount = computeDiscountPercentLabel(
    review.affiliatePrice,
    review.affiliateOriginalPrice
  );
  const rawVideoUrl = readRawString(activeFields, 'videoUrl');
  const parsedVideo = parseSocialVideoUrl(rawVideoUrl);
  const currentScore = review.score ?? 8.5;

  // Local draft strings for Pros & Cons textareas so Enter newlines and trailing spaces stay intact while typing.
  const externalProsKey = useMemo(
    () => normalizeExternalLines(activeFields.reviewPros).join('\n'),
    [activeFields.reviewPros]
  );
  const externalConsKey = useMemo(
    () => normalizeExternalLines(activeFields.reviewCons).join('\n'),
    [activeFields.reviewCons]
  );
  const [prevProsKey, setPrevProsKey] = useState(externalProsKey);
  const [prevConsKey, setPrevConsKey] = useState(externalConsKey);
  const [prosDraft, setProsDraft] = useState(externalProsKey);
  const [consDraft, setConsDraft] = useState(externalConsKey);

  if (externalProsKey !== prevProsKey) {
    setPrevProsKey(externalProsKey);
    if (parseLineList(prosDraft).join('\n') !== externalProsKey) {
      setProsDraft(externalProsKey);
    }
  }
  if (externalConsKey !== prevConsKey) {
    setPrevConsKey(externalConsKey);
    if (parseLineList(consDraft).join('\n') !== externalConsKey) {
      setConsDraft(externalConsKey);
    }
  }

  const handleLoadNichePreset = (nicheId: string) => {
    const target = getReviewNichePreset(nicheId);
    const defaultAspects = target.defaultAspects.map((label) => ({
      label,
      score: 8.8,
    }));
    const avg = computeReviewAverage(defaultAspects) ?? 8.8;
    onBatchUpdateFields({
      reviewEnabled: true,
      reviewNiche: target.id,
      articleFormat: target.defaultFormat,
      videoRole: target.defaultVideoRole,
      reviewAspects: defaultAspects,
      reviewAutoScore: true,
      reviewScore: avg,
      reviewVerdictTitle: getScoreVerdictLabel(avg),
    });
  };

  const updateAspects = (next: ValdevraReviewAspect[]) => {
    const patch: Record<string, unknown> = { reviewAspects: next, reviewEnabled: true };
    if (review.autoScore && next.length > 0) {
      const avg = computeReviewAverage(next);
      if (avg !== null) {
        patch.reviewScore = avg;
      }
    }
    onBatchUpdateFields(patch);
  };

  const updateSpecs = (next: ValdevraReviewSpec[]) => {
    onUpdateField('reviewSpecs', next);
  };

  const updateOffers = (next: ValdevraAffiliateOffer[]) => {
    onUpdateField('affiliateOffers', next);
  };

  const setHighlightOffer = (targetIdx: number) => {
    updateOffers(
      offers.map((item, idx) => ({
        ...item,
        highlight: idx === targetIdx ? !item.highlight : false,
      }))
    );
  };

  const prefillNicheSpecs = () => {
    const existing = new Set(specs.map((s) => s.label.trim().toLowerCase()).filter(Boolean));
    const additions = preset.sampleSpecLabels
      .filter((label) => !existing.has(label.toLowerCase()))
      .map((label) => ({ label, value: 'TBD' }));
    if (additions.length > 0) {
      updateSpecs([...specs, ...additions]);
    }
  };

  const featuredImageUrl =
    typeof activeFields.featuredImage === 'string' ? activeFields.featuredImage : '';

  return (
    <section
      aria-label="Review, Video & Affiliate Studio"
      className="rounded-lg border border-slate-200 bg-white overflow-hidden"
    >
      {/* Subtle signature top hairline */}
      <div
        className="h-1 w-full"
        style={{ backgroundImage: `linear-gradient(90deg, ${liveStart} 0%, ${liveEnd} 100%)` }}
      />

      {/* Accordion Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-3 text-left min-w-0 cursor-pointer"
        >
          <MiniScoreRing score={currentScore} startColor={liveStart} endColor={liveEnd} />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              Review, Video &amp; Affiliate Studio
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {review.enabled ? `Active · ${preset.shortLabel}` : 'Inactive'}
              {' · '}
              Score {currentScore.toFixed(1)}/10
              {parsedVideo.valid ? ` · ${parsedVideo.platformLabel} Clip` : ' · No Video'}
              {review.affiliatePrice ? ` · ${review.affiliatePrice}` : ''}
              {offers.length > 0 ? ` · ${offers.length} stores` : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={review.enabled}
              onChange={(e) => onUpdateField('reviewEnabled', e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
            <span className="hidden sm:inline">Enable</span>
          </label>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse review studio' : 'Expand review studio'}
            className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="p-5 space-y-5">
          {/* 4-Tab Bar */}
          <div
            role="tablist"
            aria-label="Review studio sections"
            className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
          >
            {(
              [
                { id: 'score', label: 'Score & Criteria', icon: Star },
                { id: 'video', label: 'Video & Cover', icon: Film },
                { id: 'affiliate', label: 'Affiliate & Header Link', icon: ShoppingBag },
                { id: 'details', label: 'Pros, Cons & Specs', icon: ListChecks },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* ============================================================ */}
          {/* TAB 1: SCORE & CRITERIA                                      */}
          {/* ============================================================ */}
          {tab === 'score' ? (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Review Niche Preset (10 Types)</span>
                  <select
                    value={review.niche}
                    onChange={(e) => onUpdateField('reviewNiche', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    {REVIEW_NICHE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Article Format</span>
                  <select
                    value={rawArticleFormat}
                    onChange={(e) =>
                      onUpdateField(
                        'articleFormat',
                        e.target.value === 'inherit' ? '' : e.target.value
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    {FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => handleLoadNichePreset(review.niche)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Load {preset.shortLabel} Criteria</span>
                  </button>
                </div>
              </div>

              {/* Overall Circle Score & Placement */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 rounded-md border border-slate-200 bg-slate-50/60 p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Circle Note (0–10)</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {currentScore.toFixed(1)} · {getScoreVerdictLabel(currentScore)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.1}
                    disabled={review.autoScore && aspects.length > 0}
                    value={currentScore}
                    onChange={(e) =>
                      onBatchUpdateFields({
                        reviewEnabled: true,
                        reviewAutoScore: false,
                        reviewScore: clampReviewScore(Number(e.target.value)),
                      })
                    }
                    className="w-full accent-slate-900 disabled:opacity-50"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={review.autoScore}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const avg = computeReviewAverage(aspects);
                        onBatchUpdateFields({
                          reviewAutoScore: checked,
                          ...(checked && avg !== null ? { reviewScore: avg } : {}),
                        });
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    <span>Auto-average from criteria bars</span>
                  </label>
                </div>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Review Box Position</span>
                  <select
                    value={rawReviewBoxPosition}
                    onChange={(e) =>
                      onUpdateField(
                        'reviewBoxPosition',
                        e.target.value === 'inherit' ? '' : e.target.value
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    {REVIEW_POS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Animation Intensity</span>
                  <select
                    value={review.animationStyle}
                    onChange={(e) => onUpdateField('reviewAnimationStyle', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    {ANIMATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Verdict Title</span>
                  <input
                    type="text"
                    value={
                      typeof activeFields.reviewVerdictTitle === 'string'
                        ? activeFields.reviewVerdictTitle
                        : ''
                    }
                    placeholder={getScoreVerdictLabel(currentScore)}
                    onChange={(e) => onUpdateField('reviewVerdictTitle', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Badge / Award Label</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'reviewBadgeLabel')}
                    placeholder="Editor's Choice"
                    onChange={(e) => onUpdateField('reviewBadgeLabel', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Release Year</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'releaseYear')}
                    placeholder="2026"
                    onChange={(e) => onUpdateField('releaseYear', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700 space-y-1">
                <span>Verdict Summary</span>
                <textarea
                  rows={2}
                  value={
                    typeof activeFields.reviewVerdictSummary === 'string'
                      ? activeFields.reviewVerdictSummary
                      : ''
                  }
                  placeholder="Concise final takeaway displayed inside the animated review scorecard..."
                  onChange={(e) => onUpdateField('reviewVerdictSummary', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>

              {/* Animated Aspect Rating Lines */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Criteria Rating Bars ({aspects.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateAspects([...aspects, { label: `Criterion ${aspects.length + 1}`, score: 8.5 }])
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Add Aspect</span>
                  </button>
                </div>

                {aspects.length === 0 ? (
                  <p className="rounded border border-dashed border-slate-300 py-4 text-center text-xs text-slate-500">
                    No criteria yet. Click &quot;Load {preset.shortLabel} Criteria&quot; or &quot;Add Aspect&quot;.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {aspects.map((asp, idx) => (
                      <div
                        key={`aspect-row-${idx}`}
                        className="rounded-md border border-slate-200 bg-slate-50/40 p-3 space-y-2"
                      >
                        <div className="grid gap-2 sm:grid-cols-12 items-center">
                          <input
                            type="text"
                            aria-label={`Aspect ${idx + 1} label`}
                            value={asp.label}
                            onChange={(e) => {
                              const next = [...aspects];
                              next[idx] = { ...asp, label: e.target.value };
                              updateAspects(next);
                            }}
                            placeholder="Aspect label (e.g. Gameplay)"
                            className="sm:col-span-4 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                          <div className="sm:col-span-4 flex items-center gap-2">
                            <input
                              type="range"
                              aria-label={`Aspect ${idx + 1} score`}
                              min={0}
                              max={10}
                              step={0.1}
                              value={asp.score}
                              onChange={(e) => {
                                const next = [...aspects];
                                next[idx] = { ...asp, score: clampReviewScore(Number(e.target.value)) };
                                updateAspects(next);
                              }}
                              className="flex-1 accent-slate-900"
                            />
                            <span className="w-8 text-right font-mono text-xs font-bold tabular-nums text-slate-900">
                              {asp.score.toFixed(1)}
                            </span>
                          </div>
                          <input
                            type="text"
                            aria-label={`Aspect ${idx + 1} note`}
                            value={asp.note ?? ''}
                            onChange={(e) => {
                              const next = [...aspects];
                              next[idx] = { ...asp, note: e.target.value || undefined };
                              updateAspects(next);
                            }}
                            placeholder="Short note (optional)"
                            className="sm:col-span-3 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              aria-label={`Remove aspect ${asp.label.trim() || idx + 1}`}
                              onClick={() => updateAspects(aspects.filter((_, i) => i !== idx))}
                              className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${(asp.score / 10) * 100}%`,
                              backgroundImage: `linear-gradient(90deg, ${liveStart} 0%, ${liveEnd} 100%)`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* ============================================================ */}
          {/* TAB 2: VIDEO & COVER IMAGE                                   */}
          {/* ============================================================ */}
          {tab === 'video' ? (
            <div className="space-y-4">
              <label className="block text-xs font-medium text-slate-700 space-y-1">
                <span>
                  Official Social Video URL (YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or MP4/WebM)
                </span>
                <input
                  type="url"
                  value={rawVideoUrl}
                  placeholder="https://www.youtube.com/watch?v=..."
                  onChange={(e) => onUpdateField('videoUrl', e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                />
              </label>

              {rawVideoUrl.trim() ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <CheckCircle2
                      className={`h-4 w-4 ${parsedVideo.valid ? 'text-emerald-600' : 'text-amber-600'}`}
                      aria-hidden="true"
                    />
                    {parsedVideo.valid ? (
                      <span>
                        Detected <strong>{parsedVideo.platformLabel}</strong>
                        {parsedVideo.autoThumbnailUrl
                          ? ' · Auto poster thumbnail available'
                          : ' · Uses default cover image poster'}
                      </span>
                    ) : (
                      <span className="text-amber-800">
                        Unrecognized video URL. Paste a valid YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or .mp4 link.
                      </span>
                    )}
                  </div>
                  {parsedVideo.autoThumbnailUrl ? (
                    <button
                      type="button"
                      onClick={() => onUpdateField('featuredImage', parsedVideo.autoThumbnailUrl)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy Thumbnail to Cover Image</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Cover Image Source</span>
                  <select
                    value={review.coverImageSource}
                    onChange={(e) => onUpdateField('coverImageSource', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="default-image">Default Featured Image (Local / Uploaded)</option>
                    <option value="auto-from-video">Auto-Load Thumbnail From Video URL</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Video Placement in Article</span>
                  <select
                    value={rawVideoPosition}
                    onChange={(e) =>
                      onUpdateField(
                        'videoPosition',
                        e.target.value === 'inherit' ? '' : e.target.value
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    {VIDEO_POS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {media.length > 0 ? (
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Quick Pick Default Cover Image from Media Library</span>
                  <select
                    value={featuredImageUrl}
                    onChange={(e) => onUpdateField('featuredImage', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="">Keep current / custom URL</option>
                    {media.map((m) => (
                      <option key={m.id} value={m.url}>
                        {m.filename} ({m.width}×{m.height})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Video Heading Title</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'videoTitle')}
                    placeholder="Official Gameplay & Review"
                    onChange={(e) => onUpdateField('videoTitle', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Video Role / Type</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'videoRole')}
                    placeholder={preset.defaultVideoRole}
                    onChange={(e) => onUpdateField('videoRole', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Duration</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'videoDuration')}
                    placeholder="12:45"
                    onChange={(e) => onUpdateField('videoDuration', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>

              {onInsertVideoBlock ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600">
                    Want to place this clip anywhere manually inside the article body?
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onInsertVideoBlock(
                        review.videoUrl,
                        review.videoTitle || preset.defaultVideoRole,
                        review.videoRole,
                        review.videoDuration
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Insert Social Video Block</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* ============================================================ */}
          {/* TAB 3: AFFILIATE, HEADER IMAGE LINK & MULTI-STORE OFFERS     */}
          {/* ============================================================ */}
          {tab === 'affiliate' ? (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Primary Affiliate Link URL</span>
                  <input
                    type="url"
                    value={readRawString(activeFields, 'affiliateUrl')}
                    placeholder="https://store.example.com/item?ref=valdevra"
                    onChange={(e) => onUpdateField('affiliateUrl', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Store / Partner Name</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'affiliateStoreName')}
                    placeholder="Steam · Official Store"
                    onChange={(e) => onUpdateField('affiliateStoreName', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <label className="sm:col-span-2 block text-xs font-medium text-slate-700 space-y-1">
                  <span>Custom Button Label</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'affiliateLabel')}
                    placeholder={preset.defaultCtaText}
                    onChange={(e) => onUpdateField('affiliateLabel', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Deal Price</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'affiliatePrice')}
                    placeholder="$59.99"
                    onChange={(e) => onUpdateField('affiliatePrice', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>
                    Original Price{liveDiscount ? ` (${liveDiscount})` : ''}
                  </span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'affiliateOriginalPrice')}
                    placeholder="$69.99"
                    onChange={(e) => onUpdateField('affiliateOriginalPrice', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Coupon Code</span>
                  <input
                    type="text"
                    value={readRawString(activeFields, 'affiliateCouponCode')}
                    placeholder="VALDEVRA15"
                    onChange={(e) => onUpdateField('affiliateCouponCode', e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Button Style</span>
                  <select
                    value={review.affiliateButtonStyle}
                    onChange={(e) => onUpdateField('affiliateButtonStyle', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    {BUTTON_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Start Color</span>
                  <input
                    type="color"
                    value={liveStart}
                    onChange={(e) => onUpdateField('affiliateButtonStartColor', e.target.value)}
                    className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>End Color</span>
                  <input
                    type="color"
                    value={liveEnd}
                    onChange={(e) => onUpdateField('affiliateButtonEndColor', e.target.value)}
                    className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Text Color</span>
                  <input
                    type="color"
                    value={liveText}
                    onChange={(e) => onUpdateField('affiliateButtonTextColor', e.target.value)}
                    className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                </label>
              </div>

              {/* Live Button Preview & Color Reset */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-950 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] font-medium text-slate-300">
                    Live Affiliate Button Preview
                    {!hasCustomButtonColors ? ' (Theme Gradient)' : ' (Custom Override)'}
                  </span>
                  <button
                    type="button"
                    disabled={!hasCustomButtonColors}
                    onClick={() =>
                      onBatchUpdateFields({
                        affiliateButtonStartColor: '',
                        affiliateButtonEndColor: '',
                        affiliateButtonTextColor: '',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset Colors to Theme</span>
                  </button>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold"
                  style={
                    review.affiliateButtonStyle === 'solid'
                      ? { backgroundColor: liveStart, color: liveText }
                      : review.affiliateButtonStyle === 'outline-glow'
                        ? {
                            border: `1.5px solid ${liveStart}`,
                            color: rawTextColor ? liveText : '#FFFFFF',
                            boxShadow: `0 0 12px ${liveStart}55`,
                          }
                        : {
                            backgroundImage: `linear-gradient(135deg, ${liveStart} 0%, ${liveEnd} 100%)`,
                            color: liveText,
                          }
                  }
                >
                  <span>{review.affiliateLabel || preset.defaultCtaText}</span>
                  {review.affiliatePrice ? (
                    <span className="font-mono opacity-90">· {review.affiliatePrice}</span>
                  ) : null}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>

              {/* Header Image Link & Overlays */}
              <div className="rounded-md border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  Header Image Link &amp; Overlays
                </h3>
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span>Header Image Click URL (optional — defaults to Affiliate URL)</span>
                  <input
                    type="url"
                    value={
                      typeof activeFields.headerImageLink === 'string'
                        ? activeFields.headerImageLink
                        : ''
                    }
                    placeholder={review.affiliateUrl || 'https://...'}
                    onChange={(e) => onUpdateField('headerImageLink', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                  />
                </label>
                <div className="flex flex-wrap gap-5 pt-1 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={review.headerImageClickable}
                      onChange={(e) => onUpdateField('headerImageClickable', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Make header image clickable</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={review.showHeaderScoreCircle}
                      onChange={(e) => onUpdateField('showHeaderScoreCircle', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Show right circle gradient note</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={review.showHeaderAffiliateButton}
                      onChange={(e) =>
                        onUpdateField('showHeaderAffiliateButton', e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Show affiliate CTA button on image</span>
                  </label>
                </div>
              </div>

              {/* Multi-Merchant Price Comparison Builder (Pro) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Multi-Store Price Comparison ({offers.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Add multiple partner stores to render a price comparison table inside the verdict scorecard.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateOffers([
                        ...offers,
                        {
                          store: 'Partner Store',
                          price: review.affiliatePrice || '$49.99',
                          url: review.affiliateUrl || 'https://example.com',
                          highlight: offers.length === 0,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Add Store</span>
                  </button>
                </div>

                {offers.length > 0 ? (
                  <div className="space-y-2">
                    {offers.map((offer, idx) => {
                      const offerDiscount = computeDiscountPercentLabel(
                        offer.price,
                        offer.originalPrice
                      );
                      return (
                        <div
                          key={`offer-row-${idx}`}
                          className="rounded-md border border-slate-200 bg-slate-50/40 p-2.5 space-y-2"
                        >
                          <div className="grid gap-2 sm:grid-cols-12 items-center">
                            <input
                              type="text"
                              value={offer.store}
                              aria-label={`Offer ${idx + 1} store name`}
                              onChange={(e) => {
                                const next = [...offers];
                                next[idx] = { ...offer, store: e.target.value };
                                updateOffers(next);
                              }}
                              placeholder="Store name"
                              className="sm:col-span-3 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                            />
                            <input
                              type="text"
                              value={offer.price}
                              aria-label={`Offer ${idx + 1} price`}
                              onChange={(e) => {
                                const next = [...offers];
                                next[idx] = { ...offer, price: e.target.value };
                                updateOffers(next);
                              }}
                              placeholder="$59.99"
                              className="sm:col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                            />
                            <input
                              type="url"
                              value={offer.url}
                              aria-label={`Offer ${idx + 1} URL`}
                              onChange={(e) => {
                                const next = [...offers];
                                next[idx] = { ...offer, url: e.target.value };
                                updateOffers(next);
                              }}
                              placeholder="https://..."
                              className="sm:col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                            />
                            <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(offer.highlight)}
                                onChange={() => setHighlightOffer(idx)}
                                className="h-3.5 w-3.5 rounded border-slate-300"
                              />
                              <span>Best</span>
                            </label>
                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                aria-label={`Remove store ${offer.store.trim() || idx + 1}`}
                                onClick={() => updateOffers(offers.filter((_, i) => i !== idx))}
                                className="rounded border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-12 items-center">
                            <input
                              type="text"
                              value={offer.originalPrice ?? ''}
                              aria-label={`Offer ${idx + 1} original price`}
                              onChange={(e) => {
                                const next = [...offers];
                                next[idx] = {
                                  ...offer,
                                  originalPrice: e.target.value || undefined,
                                };
                                updateOffers(next);
                              }}
                              placeholder="Original price (optional, e.g. $69.99)"
                              className="sm:col-span-5 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700"
                            />
                            <input
                              type="text"
                              value={offer.label ?? ''}
                              aria-label={`Offer ${idx + 1} button label`}
                              onChange={(e) => {
                                const next = [...offers];
                                next[idx] = { ...offer, label: e.target.value || undefined };
                                updateOffers(next);
                              }}
                              placeholder="Button text (optional, e.g. Buy at Store)"
                              className="sm:col-span-5 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                            />
                            <div className="sm:col-span-2 text-right font-mono text-[11px] font-semibold text-emerald-700">
                              {offerDiscount || ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* ============================================================ */}
          {/* TAB 4: PROS, CONS & SPECS                                    */}
          {/* ============================================================ */}
          {tab === 'details' ? (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span className="text-emerald-700 font-semibold">Pros (one per line)</span>
                  <textarea
                    rows={5}
                    value={prosDraft}
                    placeholder={'Responsive 120 FPS combat loop\nStunning ray-traced art direction\nGenerous 45-hour campaign'}
                    onChange={(e) => {
                      const nextText = e.target.value;
                      setProsDraft(nextText);
                      onUpdateField('reviewPros', parseLineList(nextText));
                    }}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs leading-relaxed text-slate-900"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700 space-y-1">
                  <span className="text-rose-700 font-semibold">Cons (one per line)</span>
                  <textarea
                    rows={5}
                    value={consDraft}
                    placeholder={'Demanding GPU requirements on Ultra\nSlow pacing during opening chapter'}
                    onChange={(e) => {
                      const nextText = e.target.value;
                      setConsDraft(nextText);
                      onUpdateField('reviewCons', parseLineList(nextText));
                    }}
                    className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs leading-relaxed text-slate-900"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Quick Specs &amp; Facts ({specs.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={prefillNicheSpecs}
                      className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Prefill {preset.shortLabel} Specs
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSpecs([...specs, { label: '', value: '' }])}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Add Spec</span>
                    </button>
                  </div>
                </div>

                {specs.length > 0 ? (
                  <div className="space-y-2">
                    {specs.map((spec, idx) => (
                      <div key={`spec-row-${idx}`} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={spec.label}
                          aria-label={`Spec ${idx + 1} label`}
                          onChange={(e) => {
                            const next = [...specs];
                            next[idx] = { ...spec, label: e.target.value };
                            updateSpecs(next);
                          }}
                          placeholder="Label (e.g. Platforms)"
                          className="col-span-5 rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                        />
                        <input
                          type="text"
                          value={spec.value}
                          aria-label={`Spec ${idx + 1} value`}
                          onChange={(e) => {
                            const next = [...specs];
                            next[idx] = { ...spec, value: e.target.value };
                            updateSpecs(next);
                          }}
                          placeholder="Value (e.g. PC, PS5, Xbox)"
                          className="col-span-6 rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
                        />
                        <div className="col-span-1 flex justify-end">
                          <button
                            type="button"
                            aria-label={`Remove spec ${spec.label.trim() || idx + 1}`}
                            onClick={() => updateSpecs(specs.filter((_, i) => i !== idx))}
                            className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
