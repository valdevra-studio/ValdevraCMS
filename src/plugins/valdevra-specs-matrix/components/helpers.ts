import type { ValdevraReviewSpec } from '@cmsvaldevra/sdk';

const NATIVE_SPECS_THEME_IDS = new Set<string>(['valdevra-cine-review']);

export function shouldYieldSpecsSlot(
  themeId: string | undefined,
  avoidThemeDuplication: boolean
): boolean {
  if (!avoidThemeDuplication || !themeId) return false;
  return NATIVE_SPECS_THEME_IDS.has(themeId);
}

export function computeProsConsBalance(prosCount: number, consCount: number): {
  total: number;
  prosPercent: number;
  consPercent: number;
  label: string;
} {
  const safePros = Math.max(0, Math.floor(prosCount));
  const safeCons = Math.max(0, Math.floor(consCount));
  const total = safePros + safeCons;
  if (total === 0) {
    return { total: 0, prosPercent: 50, consPercent: 50, label: 'Balanced' };
  }
  const prosPercent = Math.round((safePros / total) * 100);
  const consPercent = 100 - prosPercent;
  const label =
    prosPercent >= 75
      ? 'Strongly Positive'
      : prosPercent >= 60
        ? 'Mostly Positive'
        : prosPercent >= 45
          ? 'Balanced Trade-Offs'
          : 'Notable Caveats';
  return { total, prosPercent, consPercent, label };
}

export function filterSpecsByQuery(
  specs: readonly ValdevraReviewSpec[],
  query: string
): ValdevraReviewSpec[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...specs];
  return specs.filter(
    (s) =>
      s.label.toLowerCase().includes(needle) || s.value.toLowerCase().includes(needle)
  );
}

export function normalizeBlockStringList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((v): v is string => typeof v === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function normalizeBlockSpecs(raw: unknown): ValdevraReviewSpec[] {
  if (!Array.isArray(raw)) return [];
  const out: ValdevraReviewSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label : '';
    const value = typeof rec.value === 'string' ? rec.value : '';
    if (label.trim() || value.trim()) {
      out.push({ label, value });
    }
  }
  return out;
}
