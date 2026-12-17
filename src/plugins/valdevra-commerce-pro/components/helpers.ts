import {
  computeDiscountPercentLabel,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  resolveReviewCoverImage,
  type ValdevraContentEntry,
  type ValdevraLocale,
} from '@cmsvaldevra/sdk';
import type { CommerceProSettings } from '../settings';

export interface CommerceCartItem {
  id: string;
  title: string;
  slug: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  variant: string;
  image?: string;
  sku: string;
  couponHint?: string;
}

export interface CommerceWishlistItem {
  id: string;
  title: string;
  slug: string;
  price: number;
  image?: string;
  sku: string;
}

export interface CommerceOrderCustomer {
  name: string;
  email: string;
  address: string;
  city: string;
  postalCode: string;
  paymentMethod: 'card' | 'apple-pay' | 'invoice';
}

export interface CommerceOrderRecord {
  orderId: string;
  createdAt: string;
  status: 'pending' | 'paid' | 'shipped';
  currencyCode: string;
  currencySymbol: string;
  items: CommerceCartItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shipping: number;
  tax: number;
  total: number;
  customer: CommerceOrderCustomer;
}

export interface CommerceCartTotals {
  itemCount: number;
  subtotal: number;
  discountPercent: number;
  discount: number;
  appliedCoupon: string;
  shipping: number;
  freeShippingRemaining: number;
  tax: number;
  total: number;
}

export interface CommerceAddToCartPayload {
  id: string;
  title: string;
  slug: string;
  price: number | string;
  originalPrice?: number | string;
  quantity?: number;
  variant?: string;
  image?: string;
  sku?: string;
  couponHint?: string;
  openDrawer?: boolean;
  startCheckout?: boolean;
}

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function parseMoneyAmount(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return roundMoney(raw);
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '');
    if (!cleaned) return fallback;
    const normalized = cleaned.includes('.') ? cleaned : cleaned.replace(',', '.');
    const parsed = Number(normalized);
    if (Number.isFinite(parsed) && parsed > 0) {
      return roundMoney(parsed);
    }
  }
  return fallback;
}

export function formatMoney(amount: number, symbol = '$'): string {
  const safe = roundMoney(Math.max(0, amount));
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function resolveCouponDiscountPercent(
  codeInput: string,
  settings: Pick<CommerceProSettings, 'enableCoupons' | 'storeCouponCode' | 'storeCouponPercent'>,
  items: readonly CommerceCartItem[]
): { valid: boolean; normalizedCode: string; percent: number } {
  if (!settings.enableCoupons) {
    return { valid: false, normalizedCode: '', percent: 0 };
  }
  const normalized = codeInput.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, normalizedCode: '', percent: 0 };
  }
  const configuredCode = (settings.storeCouponCode || '').trim().toUpperCase();
  if (configuredCode && normalized === configuredCode && settings.storeCouponPercent > 0) {
    return {
      valid: true,
      normalizedCode: configuredCode,
      percent: Math.min(80, Math.max(0, settings.storeCouponPercent)),
    };
  }
  if (normalized === 'VALDEVRA15') {
    return { valid: true, normalizedCode: 'VALDEVRA15', percent: 15 };
  }
  const matchedItemCoupon = items.find(
    (item) => item.couponHint && item.couponHint.trim().toUpperCase() === normalized
  );
  if (matchedItemCoupon) {
    return { valid: true, normalizedCode: normalized, percent: 12 };
  }
  return { valid: false, normalizedCode: normalized, percent: 0 };
}

export function computeCartTotals(
  items: readonly CommerceCartItem[],
  settings: Pick<
    CommerceProSettings,
    | 'enableCoupons'
    | 'storeCouponCode'
    | 'storeCouponPercent'
    | 'shippingFlatRate'
    | 'freeShippingThreshold'
    | 'taxRatePercent'
  >,
  appliedCouponCode = ''
): CommerceCartTotals {
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + Math.max(0, item.price) * Math.max(0, Math.floor(item.quantity)), 0)
  );
  const couponRes = resolveCouponDiscountPercent(appliedCouponCode, settings, items);
  const discountPercent = couponRes.valid ? couponRes.percent : 0;
  const discount = roundMoney((subtotal * discountPercent) / 100);
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discount));
  const qualifiesFreeShipping =
    itemCount === 0 ||
    settings.freeShippingThreshold <= 0 ||
    discountedSubtotal >= settings.freeShippingThreshold;
  const shipping = qualifiesFreeShipping ? 0 : roundMoney(Math.max(0, settings.shippingFlatRate));
  const freeShippingRemaining =
    settings.freeShippingThreshold > 0 && discountedSubtotal < settings.freeShippingThreshold
      ? roundMoney(settings.freeShippingThreshold - discountedSubtotal)
      : 0;
  const tax = roundMoney((discountedSubtotal * Math.max(0, settings.taxRatePercent)) / 100);
  const total = roundMoney(discountedSubtotal + shipping + tax);

  return {
    itemCount,
    subtotal,
    discountPercent,
    discount,
    appliedCoupon: couponRes.valid ? couponRes.normalizedCode : '',
    shipping,
    freeShippingRemaining,
    tax,
    total,
  };
}

export function generateOrderId(now = new Date()): string {
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `ORD-${yyyy}${mm}${dd}-${suffix}`;
}

export function buildDeterministicSku(slug: string): string {
  const clean = slug.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const code = (clean.slice(0, 6) || 'ITEM').padEnd(4, 'X');
  return `VDV-${code}`;
}

export function normalizeProductVariants(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const clean = raw
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    if (clean.length > 0) return clean;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const split = raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (split.length > 0) return split;
  }
  return ['Standard Edition', 'Collector Edition', 'Pro Bundle'];
}

export function pickButtonTextColor(hex: string, fallback = '#FFFFFF'): string {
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
  return lum > 0.3 ? '#0F172A' : '#FFFFFF';
}

export function resolveEntryProductInfo(
  entry: ValdevraContentEntry,
  locale: ValdevraLocale | undefined,
  cfg: Pick<CommerceProSettings, 'defaultProductPrice' | 'currencySymbol'>
) {
  const loc = getLocalizedContent(entry, locale ?? 'en');
  const review = resolveEntryReviewData(loc.fields);
  const nichePreset = getReviewNichePreset(review.niche);
  const cover = resolveReviewCoverImage(loc.fields, review);

  const rawPrice =
    loc.fields.storePrice ??
    loc.fields.productPrice ??
    review.affiliatePrice ??
    review.affiliateOffers[0]?.price;
  const rawOriginal =
    loc.fields.storeOriginalPrice ??
    loc.fields.originalPrice ??
    review.affiliateOriginalPrice ??
    review.affiliateOffers[0]?.originalPrice;

  const price = parseMoneyAmount(rawPrice, cfg.defaultProductPrice);
  const parsedOriginal = parseMoneyAmount(rawOriginal, 0);
  const originalPrice = parsedOriginal > price ? parsedOriginal : undefined;
  const discountLabel = originalPrice
    ? computeDiscountPercentLabel(String(price), String(originalPrice)) || undefined
    : undefined;
  const sku =
    typeof loc.fields.productSku === 'string' && loc.fields.productSku.trim()
      ? loc.fields.productSku.trim()
      : buildDeterministicSku(entry.slug);
  const variants = normalizeProductVariants(loc.fields.productVariants);
  const stockLabel =
    typeof loc.fields.stockStatus === 'string' && loc.fields.stockStatus.trim()
      ? loc.fields.stockStatus.trim()
      : 'In stock · Ships in 24h';
  const category =
    typeof loc.fields.category === 'string' && loc.fields.category.trim()
      ? loc.fields.category.trim()
      : nichePreset.shortLabel;

  return {
    id: entry.id,
    title: loc.title || entry.title,
    slug: entry.slug,
    category,
    price,
    originalPrice,
    formattedPrice: formatMoney(price, cfg.currencySymbol),
    formattedOriginalPrice: originalPrice ? formatMoney(originalPrice, cfg.currencySymbol) : undefined,
    discountLabel,
    image: cover.primaryUrl || cover.fallbackUrl || undefined,
    sku,
    variants,
    stockLabel,
    couponHint: review.affiliateCouponCode || undefined,
    score: review.score,
  };
}
