import {
  clampReviewScore,
  computeReviewAverage,
  getReviewNichePreset,
  getScoreVerdictLabel,
  type ResolvedReviewData,
  type ValdevraReviewAspect,
  type ValdevraReviewNicheId,
} from '@cmsvaldevra/sdk';
import type { ReviewScoreSettings } from '../settings';

const NATIVE_REVIEW_THEME_IDS = new Set<string>(['valdevra-cine-review']);
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function shouldYieldReviewScoreSlot(
  themeId: string | undefined,
  avoidThemeDuplication: boolean
): boolean {
  if (!avoidThemeDuplication || !themeId) return false;
  return NATIVE_REVIEW_THEME_IDS.has(themeId);
}

export function resolveScoreGradient(
  niche: ValdevraReviewNicheId,
  settings: Pick<ReviewScoreSettings, 'useCustomGradient' | 'gradientStartColor' | 'gradientEndColor'>
): readonly [string, string] {
  if (
    settings.useCustomGradient &&
    HEX_RE.test(settings.gradientStartColor) &&
    HEX_RE.test(settings.gradientEndColor)
  ) {
    return [settings.gradientStartColor, settings.gradientEndColor];
  }
  return getReviewNichePreset(niche).defaultGradient;
}

export function resolveReviewScorePayload(
  review: ResolvedReviewData
): { hasData: boolean; score: number; verdictLabel: string } {
  const computed = review.score ?? computeReviewAverage(review.aspects);
  if (!review.enabled || (computed === null && review.aspects.length === 0)) {
    return { hasData: false, score: 0, verdictLabel: '' };
  }
  const score = clampReviewScore(computed ?? 8.0, 8.0);
  const verdictLabel = review.verdictTitle || getScoreVerdictLabel(score);
  return { hasData: true, score, verdictLabel };
}

export function normalizeBlockAspects(raw: unknown): ValdevraReviewAspect[] {
  if (!Array.isArray(raw)) return [];
  const out: ValdevraReviewAspect[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    if (!label) continue;
    const note = typeof rec.note === 'string' && rec.note.trim() ? rec.note.trim() : undefined;
    out.push({
      label,
      score: clampReviewScore(rec.score, 8.0),
      note,
    });
  }
  return out;
}

export function computeRingMetrics(score: number, size: number, strokeWidth: number) {
  const clamped = clampReviewScore(score, 0);
  const radius = Math.max(4, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(1, Math.max(0, clamped / 10));
  const dashOffset = circumference * (1 - pct);
  return { radius, circumference, dashOffset, percent: Math.round(pct * 100) };
}
