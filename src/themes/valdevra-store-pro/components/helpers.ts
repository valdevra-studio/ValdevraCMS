import {
  computeDiscountPercentLabel,
  getLocalizedContent,
  getReviewNichePreset,
  getScoreVerdictLabel,
  resolveEntryReviewData,
  resolveReviewCoverImage,
  type ValdevraContentEntry,
  type ValdevraLocale,
} from '@cmsvaldevra/sdk';
import {
  storeProCustomizerDefaults,
  type StoreProCustomizer,
} from '../customizer';

export interface StorePalette {
  mode: StoreProCustomizer['colorMode'];
  isDark: boolean;
  bg: string;
  bgSubtle: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  border: string;
  borderStrong: string;
  headerBg: string;
  accent: string;
  accentText: string;
  gradStart: string;
  gradEnd: string;
  gradientCss: string;
  gradButtonText: string;
  savingsText: string;
  scrimTop: string;
  scrimBottom: string;
}

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function pickReadableOnHex(hex: string, fallback = '#FFFFFF'): string {
  if (!HEX_RE.test(hex)) return fallback;
  const raw = hex.slice(1);
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.3 ? '#09090B' : '#FFFFFF';
}

export function resolveStoreCustomizer(
  raw?: Record<string, unknown>
): StoreProCustomizer {
  const merged = {
    ...storeProCustomizerDefaults,
    ...(raw ?? {}),
  };
  return {
    ...storeProCustomizerDefaults,
    colorMode:
      merged.colorMode === 'porcelain-light' ||
      merged.colorMode === 'midnight-cobalt' ||
      merged.colorMode === 'obsidian-noir'
        ? merged.colorMode
        : storeProCustomizerDefaults.colorMode,
    storeLayout:
      merged.storeLayout === 'cinema-posters' ||
      merged.storeLayout === 'boutique-grid' ||
      merged.storeLayout === 'editorial-bento' ||
      merged.storeLayout === 'catalog-list' ||
      merged.storeLayout === 'streaming-shelf'
        ? merged.storeLayout
        : storeProCustomizerDefaults.storeLayout,
    gridColumns:
      merged.gridColumns === '2' || merged.gridColumns === '3' || merged.gridColumns === '4'
        ? merged.gridColumns
        : storeProCustomizerDefaults.gridColumns,
    containerWidth:
      merged.containerWidth === '1120px' ||
      merged.containerWidth === '1280px' ||
      merged.containerWidth === '1400px'
        ? merged.containerWidth
        : storeProCustomizerDefaults.containerWidth,
    accentColor:
      typeof merged.accentColor === 'string' && HEX_RE.test(merged.accentColor)
        ? merged.accentColor
        : storeProCustomizerDefaults.accentColor,
    gradientStartColor:
      typeof merged.gradientStartColor === 'string' && HEX_RE.test(merged.gradientStartColor)
        ? merged.gradientStartColor
        : storeProCustomizerDefaults.gradientStartColor,
    gradientEndColor:
      typeof merged.gradientEndColor === 'string' && HEX_RE.test(merged.gradientEndColor)
        ? merged.gradientEndColor
        : storeProCustomizerDefaults.gradientEndColor,
    showHeroShowcase: Boolean(merged.showHeroShowcase),
    heroStyle:
      merged.heroStyle === 'cinematic-split' ||
      merged.heroStyle === 'poster-spotlight' ||
      merged.heroStyle === 'minimal-banner'
        ? merged.heroStyle
        : storeProCustomizerDefaults.heroStyle,
    heroEyebrow:
      typeof merged.heroEyebrow === 'string'
        ? merged.heroEyebrow
        : storeProCustomizerDefaults.heroEyebrow,
    heroHeadline:
      typeof merged.heroHeadline === 'string' && merged.heroHeadline.trim()
        ? merged.heroHeadline
        : storeProCustomizerDefaults.heroHeadline,
    heroSubheadline:
      typeof merged.heroSubheadline === 'string'
        ? merged.heroSubheadline
        : storeProCustomizerDefaults.heroSubheadline,
    heroCtaLabel:
      typeof merged.heroCtaLabel === 'string' && merged.heroCtaLabel.trim()
        ? merged.heroCtaLabel
        : storeProCustomizerDefaults.heroCtaLabel,
    showCategoryBar: Boolean(merged.showCategoryBar),
    showLayoutSwitcher: Boolean(merged.showLayoutSwitcher),
    showScoreRingOnCards: Boolean(merged.showScoreRingOnCards),
    cardScoreScale: merged.cardScoreScale === '100' ? '100' : '10',
    showPriceOnCards: Boolean(merged.showPriceOnCards),
    showQuickAddOnCards: Boolean(merged.showQuickAddOnCards),
    showAffiliateBadge: Boolean(merged.showAffiliateBadge),
    showSidebar: Boolean(merged.showSidebar),
    singleShowGalleryScore: Boolean(merged.singleShowGalleryScore),
    singleShowBuySummary: Boolean(merged.singleShowBuySummary),
    singleShowRelatedShelf: Boolean(merged.singleShowRelatedShelf),
    relatedHeading:
      typeof merged.relatedHeading === 'string' && merged.relatedHeading.trim()
        ? merged.relatedHeading
        : storeProCustomizerDefaults.relatedHeading,
    storeHeadingText:
      typeof merged.storeHeadingText === 'string' && merged.storeHeadingText.trim()
        ? merged.storeHeadingText
        : storeProCustomizerDefaults.storeHeadingText,
    defaultCurrencySymbol:
      typeof merged.defaultCurrencySymbol === 'string' && merged.defaultCurrencySymbol.trim()
        ? merged.defaultCurrencySymbol.trim().slice(0, 4)
        : storeProCustomizerDefaults.defaultCurrencySymbol,
    footerTagline:
      typeof merged.footerTagline === 'string'
        ? merged.footerTagline
        : storeProCustomizerDefaults.footerTagline,
    compactHeader: Boolean(merged.compactHeader),
  };
}

export function buildStorePalette(cfg: StoreProCustomizer): StorePalette {
  const gradStart = cfg.gradientStartColor;
  const gradEnd = cfg.gradientEndColor;
  const gradientCss = `linear-gradient(135deg, ${gradStart}, ${gradEnd})`;
  const gradButtonText = pickReadableOnHex(gradStart);
  const accentText = pickReadableOnHex(cfg.accentColor);

  if (cfg.colorMode === 'porcelain-light') {
    return {
      mode: 'porcelain-light',
      isDark: false,
      bg: '#F7F6F2',
      bgSubtle: '#EFECE6',
      surface: '#FFFFFF',
      surfaceElevated: '#FFFFFF',
      surfaceMuted: '#F1EFEA',
      text: '#111318',
      textMuted: '#4B5563',
      textSubtle: '#6B7280',
      border: '#E2DFD7',
      borderStrong: '#CBC6BB',
      headerBg: 'rgba(247, 246, 242, 0.92)',
      accent: cfg.accentColor,
      accentText,
      gradStart,
      gradEnd,
      gradientCss,
      gradButtonText,
      savingsText: '#047857',
      scrimTop: 'rgba(17, 19, 24, 0.14)',
      scrimBottom: 'rgba(12, 14, 19, 0.88)',
    };
  }

  if (cfg.colorMode === 'midnight-cobalt') {
    return {
      mode: 'midnight-cobalt',
      isDark: true,
      bg: '#070C1A',
      bgSubtle: '#0B1226',
      surface: '#0F1830',
      surfaceElevated: '#152242',
      surfaceMuted: '#172547',
      text: '#F1F5F9',
      textMuted: '#94A3B8',
      textSubtle: '#CBD5E1',
      border: '#1E2F54',
      borderStrong: '#2D4473',
      headerBg: 'rgba(7, 12, 26, 0.92)',
      accent: cfg.accentColor,
      accentText,
      gradStart,
      gradEnd,
      gradientCss,
      gradButtonText,
      savingsText: '#34D399',
      scrimTop: 'rgba(7, 12, 26, 0.25)',
      scrimBottom: 'rgba(5, 9, 20, 0.94)',
    };
  }

  return {
    mode: 'obsidian-noir',
    isDark: true,
    bg: '#09090B',
    bgSubtle: '#0E0F14',
    surface: '#12131A',
    surfaceElevated: '#181A24',
    surfaceMuted: '#1E202C',
    text: '#F4F4F5',
    textMuted: '#A1A1AA',
    textSubtle: '#D4D4D8',
    border: '#262835',
    borderStrong: '#383B4E',
    headerBg: 'rgba(9, 9, 11, 0.92)',
    accent: cfg.accentColor,
    accentText,
    gradStart,
    gradEnd,
    gradientCss,
    gradButtonText,
    savingsText: '#34D399',
    scrimTop: 'rgba(9, 9, 11, 0.25)',
    scrimBottom: 'rgba(7, 7, 10, 0.94)',
  };
}

export interface StoreProductModel {
  entry: ValdevraContentEntry;
  id: string;
  slug: string;
  href: string;
  title: string;
  excerpt: string;
  category: string;
  year: string;
  sku: string;
  coverUrl: string;
  coverAlt: string;
  hasVideo: boolean;
  videoDuration?: string;
  score: number | null;
  verdictLabel: string;
  priceNum: number;
  originalPriceNum?: number;
  formattedPrice: string;
  formattedOriginalPrice?: string;
  discountLabel?: string;
  partnerUrl?: string;
  partnerLabel?: string;
  partnerStore?: string;
  couponCode?: string;
  headerLinkUrl?: string;
  headerLinkLabel?: string;
}

function parsePriceNumber(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '');
    if (!cleaned) return fallback;
    const normalized = cleaned.includes('.') ? cleaned : cleaned.replace(',', '.');
    const num = Number(normalized);
    if (Number.isFinite(num) && num > 0) return Math.round(num * 100) / 100;
  }
  return fallback;
}

function formatPriceString(val: number, symbol: string): string {
  return `${symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizeExternalHref(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

export function resolveProductHref(rawSlug: string): string {
  const trimmed = rawSlug.trim();
  if (!trimmed) return '/';
  if (trimmed.startsWith('/')) {
    return trimmed.replace(/^\/posts\/posts\//, '/posts/');
  }
  if (trimmed.startsWith('posts/')) {
    return `/${trimmed.replace(/^posts\/posts\//, 'posts/')}`;
  }
  return `/posts/${trimmed}`;
}

export function extractStoreProduct(
  entry: ValdevraContentEntry,
  locale: ValdevraLocale | undefined,
  currencySymbol: string
): StoreProductModel {
  const loc = getLocalizedContent(entry, locale ?? 'en');
  const review = resolveEntryReviewData(loc.fields);
  const nichePreset = getReviewNichePreset(review.niche);
  const cover = resolveReviewCoverImage(loc.fields, review);

  const excerpt =
    typeof loc.fields.excerpt === 'string' && loc.fields.excerpt.trim()
      ? loc.fields.excerpt.trim()
      : review.verdictSummary || 'Independently reviewed edition available for direct checkout.';
  const category =
    typeof loc.fields.category === 'string' && loc.fields.category.trim()
      ? loc.fields.category.trim()
      : nichePreset.shortLabel;
  const published = entry.publishedAt || entry.createdAt;
  const year =
    review.releaseYear || (published ? String(new Date(published).getUTCFullYear()) : '2026');
  const cleanSlug = entry.slug.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const sku =
    typeof loc.fields.productSku === 'string' && loc.fields.productSku.trim()
      ? loc.fields.productSku.trim()
      : `VDV-${(cleanSlug.slice(0, 6) || 'ITEM').padEnd(4, 'X')}`;

  // Derive deterministic sensible fallback price if entry has no price field
  const fallbackHash = entry.slug.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const fallbackPrice = 39 + (fallbackHash % 5) * 20 + 0.99;

  const priceNum = parsePriceNumber(
    loc.fields.storePrice ??
      loc.fields.productPrice ??
      review.affiliatePrice ??
      review.affiliateOffers[0]?.price,
    fallbackPrice
  );
  const parsedOrig = parsePriceNumber(
    loc.fields.storeOriginalPrice ??
      loc.fields.originalPrice ??
      review.affiliateOriginalPrice ??
      review.affiliateOffers[0]?.originalPrice,
    0
  );
  const originalPriceNum = parsedOrig > priceNum ? parsedOrig : undefined;
  const discountLabel = originalPriceNum
    ? computeDiscountPercentLabel(String(priceNum), String(originalPriceNum)) || undefined
    : undefined;

  const partnerUrl = sanitizeExternalHref(
    review.affiliateUrl || review.affiliateOffers[0]?.url
  );
  const headerLinkUrl = sanitizeExternalHref(review.headerImageLink || partnerUrl);
  const score = typeof review.score === 'number' && review.score > 0 ? review.score : null;

  return {
    entry,
    id: entry.id,
    slug: entry.slug,
    href: resolveProductHref(entry.slug),
    title: loc.title || entry.title,
    excerpt,
    category,
    year,
    sku,
    coverUrl: cover.primaryUrl || cover.fallbackUrl || '/assets/images/review_game_cyber_odyssey.jpg',
    coverAlt: loc.title || entry.title,
    hasVideo: Boolean(review.videoUrl),
    videoDuration: review.videoDuration || undefined,
    score,
    verdictLabel: score !== null ? getScoreVerdictLabel(score) : 'Store Release',
    priceNum,
    originalPriceNum,
    formattedPrice: formatPriceString(priceNum, currencySymbol),
    formattedOriginalPrice: originalPriceNum
      ? formatPriceString(originalPriceNum, currencySymbol)
      : undefined,
    discountLabel,
    partnerUrl: partnerUrl || undefined,
    partnerLabel: review.affiliateLabel || 'Partner Store',
    partnerStore: review.affiliateStoreName || review.affiliateOffers[0]?.store || undefined,
    couponCode: review.affiliateCouponCode || undefined,
    headerLinkUrl: headerLinkUrl || undefined,
    headerLinkLabel: review.affiliateStoreName || undefined,
  };
}

export function dispatchAddToCart(
  product: StoreProductModel,
  options?: { variant?: string; quantity?: number; openDrawer?: boolean; startCheckout?: boolean }
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('valdevra:add-to-cart', {
      detail: {
        id: product.id,
        title: product.title,
        slug: product.slug,
        price: product.priceNum,
        originalPrice: product.originalPriceNum,
        quantity: options?.quantity ?? 1,
        variant: options?.variant ?? 'Standard Edition',
        image: product.coverUrl,
        sku: product.sku,
        couponHint: product.couponCode,
        openDrawer: options?.openDrawer ?? true,
        startCheckout: options?.startCheckout ?? false,
      },
    })
  );
}

export function dispatchOpenCart(tab?: 'bag' | 'checkout' | 'wishlist' | 'orders'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('valdevra:open-cart', { detail: { tab } }));
}

export const STORE_LAYOUT_OPTIONS: ReadonlyArray<{
  id: StoreProCustomizer['storeLayout'];
  label: string;
}> = [
  { id: 'cinema-posters', label: 'Movie Posters' },
  { id: 'boutique-grid', label: 'Boutique Grid' },
  { id: 'editorial-bento', label: 'Bento' },
  { id: 'catalog-list', label: 'List' },
  { id: 'streaming-shelf', label: 'Shelves' },
];
