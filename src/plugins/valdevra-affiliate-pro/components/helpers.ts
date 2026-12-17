import {
  computeDiscountPercentLabel,
  type ValdevraAffiliateOffer,
} from '@cmsvaldevra/sdk';

const NATIVE_AFFILIATE_THEME_IDS = new Set<string>(['valdevra-cine-review']);
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function shouldYieldAffiliateSlot(
  themeId: string | undefined,
  avoidThemeDuplication: boolean
): boolean {
  if (!avoidThemeDuplication || !themeId) return false;
  return NATIVE_AFFILIATE_THEME_IDS.has(themeId);
}

/**
 * Strictly allows only http: or https: external partner URLs.
 * Rejects javascript:, data:, vbscript:, relative exploits, and malformed strings.
 */
export function sanitizeAffiliateUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function buildAffiliateRelAttr(addSponsoredRel: boolean): string {
  return addSponsoredRel ? 'sponsored noopener noreferrer' : 'noopener noreferrer';
}

export function pickContrastTextColor(hex: string, fallback = '#FFFFFF'): string {
  if (!HEX_RE.test(hex)) return fallback;
  const clean = hex.slice(1);
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return lum > 0.28 ? '#0F172A' : '#FFFFFF';
}

function parseNumericPrice(raw?: string): number {
  if (!raw) return Number.POSITIVE_INFINITY;
  const cleaned = raw.replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '');
  const normalized = cleaned.includes('.') ? cleaned : cleaned.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : Number.POSITIVE_INFINITY;
}

export function sortAffiliateOffers(
  offers: readonly ValdevraAffiliateOffer[],
  highlightBestPrice: boolean
): (ValdevraAffiliateOffer & { safeUrl: string; isBest: boolean })[] {
  const safe: (ValdevraAffiliateOffer & { safeUrl: string })[] = [];
  for (const o of offers) {
    const safeUrl = sanitizeAffiliateUrl(o.url);
    if (!safeUrl || !o.store.trim()) continue;
    const discountLabel =
      o.discountLabel || computeDiscountPercentLabel(o.price, o.originalPrice) || undefined;
    safe.push({ ...o, ...(discountLabel ? { discountLabel } : {}), safeUrl });
  }

  if (safe.length === 0) return [];

  const minPrice = Math.min(...safe.map((o) => parseNumericPrice(o.price)));
  const tagged = safe.map((o, idx) => {
    const p = parseNumericPrice(o.price);
    const isLowest = Number.isFinite(minPrice) && p === minPrice;
    const isBest =
      highlightBestPrice &&
      (o.highlight === true || (safe.every((s) => !s.highlight) && isLowest && idx === safe.findIndex((s) => parseNumericPrice(s.price) === minPrice)));
    return { ...o, isBest };
  });

  if (!highlightBestPrice) return tagged;
  return [...tagged].sort((a, b) => {
    if (a.isBest && !b.isBest) return -1;
    if (!a.isBest && b.isBest) return 1;
    return parseNumericPrice(a.price) - parseNumericPrice(b.price);
  });
}

export function normalizeBlockOffers(raw: unknown): ValdevraAffiliateOffer[] {
  if (!Array.isArray(raw)) return [];
  const out: ValdevraAffiliateOffer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const store = typeof rec.store === 'string' ? rec.store : '';
    const price = typeof rec.price === 'string' ? rec.price : '';
    const url = typeof rec.url === 'string' ? rec.url : '';
    const originalPrice = typeof rec.originalPrice === 'string' ? rec.originalPrice : undefined;
    const label = typeof rec.label === 'string' ? rec.label : undefined;
    out.push({
      store,
      price,
      originalPrice,
      discountLabel: computeDiscountPercentLabel(price, originalPrice) || undefined,
      url,
      label,
      highlight: rec.highlight === true,
    });
  }
  return out;
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for sandboxed iframes
  }
  try {
    if (typeof document !== 'undefined') {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    }
  } catch {
    return false;
  }
  return false;
}
