import type React from 'react';
import {
  getLocalizedContent,
  type ResolvedReviewData,
  type ValdevraContentEntry,
  type ValdevraLocale,
} from '@cmsvaldevra/sdk';
import {
  cineReviewCustomizerDefaults,
  cineReviewCustomizerSchema,
  type CineReviewCustomizer,
} from './customizer';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function safeHex(candidate: unknown, fallback: string): string {
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  }
  return fallback;
}

/**
 * Expands 3-digit hex colors (#f0a -> #ff00aa) so native `<input type="color">`
 * always receives a strict 6-digit hex value.
 */
export function toSixDigitHex(candidate: unknown, fallback = '#E11D48'): string {
  const valid = safeHex(candidate, fallback);
  if (valid.length === 4) {
    const r = valid[1]!;
    const g = valid[2]!;
    const b = valid[3]!;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return valid;
}

function relativeLuminance(hex: string): number {
  const full = toSixDigitHex(hex, '#111827').slice(1);
  const channels = [0, 2, 4].map((offset) => {
    const srgb = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

export function isDarkHexColor(hex: string): boolean {
  return relativeLuminance(hex) < 0.28;
}

/**
 * Picks a WCAG-AA readable accent text color on white (#FFFFFF) surfaces for
 * Studio Light mode when bright warm gradients (like amber) are active.
 */
function pickLightSurfaceHighlight(startHex: string, endHex: string): string {
  const s = toSixDigitHex(startHex, '#BE123C');
  const e = toSixDigitHex(endHex, '#B45309');
  // Contrast against #FFFFFF is 1.05 / (L + 0.05); >= 4.5 requires L <= 0.183
  if (relativeLuminance(s) <= 0.19) return s;
  if (relativeLuminance(e) <= 0.19) return e;
  // Darken primary start color slightly for guaranteed readability on white
  const full = s.slice(1);
  const darken = (offset: number) =>
    Math.round(parseInt(full.slice(offset, offset + 2), 16) * 0.62)
      .toString(16)
      .padStart(2, '0');
  return `#${darken(0)}${darken(2)}${darken(4)}`;
}

export const GRADIENT_PRESET_MAP: Record<
  CineReviewCustomizer['gradientPreset'],
  readonly [string, string]
> = {
  'crimson-amber': ['#E11D48', '#F59E0B'],
  'emerald-teal': ['#059669', '#06B6D4'],
  'cobalt-indigo': ['#2563EB', '#4F46E5'],
  'sunset-coral': ['#F97316', '#EC4899'],
  'gold-bronze': ['#D97706', '#F59E0B'],
  'violet-rose': ['#7C3AED', '#E11D48'],
  custom: ['#E11D48', '#F59E0B'],
};

/**
 * Validates each customizer field independently so one invalid or cleared entry
 * falls back to its own default instead of resetting the entire theme config.
 */
export function resolveCineCustomizer(raw?: Record<string, unknown>): CineReviewCustomizer {
  const input = raw ?? {};
  const merged = { ...cineReviewCustomizerDefaults, ...input };
  const full = cineReviewCustomizerSchema.safeParse(merged);
  if (full.success) return full.data;

  const shape = cineReviewCustomizerSchema.shape;
  const recovered: Record<string, unknown> = { ...cineReviewCustomizerDefaults };
  for (const key of Object.keys(shape) as Array<keyof CineReviewCustomizer>) {
    if (key in input) {
      const res = shape[key].safeParse(input[key]);
      if (res.success) {
        recovered[key] = res.data;
      }
    }
  }
  return recovered as CineReviewCustomizer;
}

export function resolveThemeGradient(cfg: CineReviewCustomizer): {
  start: string;
  end: string;
  css: string;
} {
  const customStartChanged =
    cfg.gradientStartColor.trim().toLowerCase() !==
    cineReviewCustomizerDefaults.gradientStartColor.toLowerCase();
  const customEndChanged =
    cfg.gradientEndColor.trim().toLowerCase() !==
    cineReviewCustomizerDefaults.gradientEndColor.toLowerCase();

  if (
    cfg.gradientPreset === 'custom' ||
    (cfg.gradientPreset === 'crimson-amber' && (customStartChanged || customEndChanged))
  ) {
    const start = safeHex(cfg.gradientStartColor, '#E11D48');
    const end = safeHex(cfg.gradientEndColor, '#F59E0B');
    return {
      start,
      end,
      css: `linear-gradient(135deg, ${start} 0%, ${end} 100%)`,
    };
  }
  const pair = GRADIENT_PRESET_MAP[cfg.gradientPreset] ?? GRADIENT_PRESET_MAP['crimson-amber'];
  return {
    start: pair[0],
    end: pair[1],
    css: `linear-gradient(135deg, ${pair[0]} 0%, ${pair[1]} 100%)`,
  };
}

/**
 * Resolves the store/partner label shown near affiliate CTAs.
 * When `affiliateBrandLabel` is customized away from its factory default, it is
 * always reflected visibly even on articles that also specify a merchant name.
 */
export function resolveAffiliateStoreLabel(
  review: Pick<ResolvedReviewData, 'affiliateStoreName'>,
  cfg: Pick<CineReviewCustomizer, 'affiliateBrandLabel'>
): string {
  const postStore = review.affiliateStoreName?.trim() ?? '';
  const globalBrand = cfg.affiliateBrandLabel?.trim() ?? '';
  const isDefaultGlobal =
    !globalBrand || globalBrand === cineReviewCustomizerDefaults.affiliateBrandLabel;

  if (!isDefaultGlobal) {
    if (!postStore || postStore.toLowerCase() === globalBrand.toLowerCase()) {
      return globalBrand;
    }
    return `${globalBrand} · ${postStore}`;
  }
  return postStore || globalBrand || 'Verified Partner Store';
}

/**
 * Resolves affiliate CTA button label with intuitive precedence:
 * 1. Per-article custom label (`review.affiliateLabel`)
 * 2. Explicitly customized global customizer label (`cfg.affiliateButtonText` when != default)
 * 3. Active niche preset CTA (`fallbackLabel`)
 * 4. Default global label (`cfg.affiliateButtonText` / 'Check Best Deal')
 */
export function resolveAffiliateButtonLabel(
  review: Pick<ResolvedReviewData, 'affiliateLabel'>,
  cfg: Pick<CineReviewCustomizer, 'affiliateButtonText'>,
  fallbackLabel?: string
): string {
  const postLabel = review.affiliateLabel?.trim();
  if (postLabel) return postLabel;

  const globalLabel = cfg.affiliateButtonText?.trim();
  const isDefaultGlobal =
    !globalLabel || globalLabel === cineReviewCustomizerDefaults.affiliateButtonText;
  if (!isDefaultGlobal) return globalLabel;

  const presetLabel = fallbackLabel?.trim();
  if (presetLabel) return presetLabel;

  return globalLabel || 'Check Best Deal';
}

/**
 * Resolves affiliate CTA button colors so switching `gradientPreset` (or custom
 * theme gradient colors) updates button gradients automatically unless the user
 * explicitly overrode button colors.
 */
export function resolveAffiliateButtonColors(
  review: Pick<
    ResolvedReviewData,
    'affiliateButtonStartColor' | 'affiliateButtonEndColor' | 'affiliateButtonTextColor'
  >,
  cfg: CineReviewCustomizer
): { start: string; end: string; text: string; hasCustomTextColor: boolean } {
  const themeGrad = resolveThemeGradient(cfg);
  const usingDefaultBtnColors =
    cfg.affiliateButtonStartColor.trim().toLowerCase() ===
      cineReviewCustomizerDefaults.affiliateButtonStartColor.toLowerCase() &&
    cfg.affiliateButtonEndColor.trim().toLowerCase() ===
      cineReviewCustomizerDefaults.affiliateButtonEndColor.toLowerCase();

  const themeGradChanged =
    themeGrad.start.toLowerCase() !==
      cineReviewCustomizerDefaults.gradientStartColor.toLowerCase() ||
    themeGrad.end.toLowerCase() !==
      cineReviewCustomizerDefaults.gradientEndColor.toLowerCase();

  const baseStart =
    usingDefaultBtnColors && (cfg.gradientPreset !== 'crimson-amber' || themeGradChanged)
      ? themeGrad.start
      : safeHex(cfg.affiliateButtonStartColor, themeGrad.start);
  const baseEnd =
    usingDefaultBtnColors && (cfg.gradientPreset !== 'crimson-amber' || themeGradChanged)
      ? themeGrad.end
      : safeHex(cfg.affiliateButtonEndColor, themeGrad.end);

  const postText = review.affiliateButtonTextColor?.trim() ?? '';
  const globalText = cfg.affiliateButtonTextColor?.trim() ?? '';
  const hasCustomTextColor =
    Boolean(postText) ||
    (Boolean(globalText) &&
      globalText.toLowerCase() !==
        cineReviewCustomizerDefaults.affiliateButtonTextColor.toLowerCase());

  return {
    start: safeHex(review.affiliateButtonStartColor, baseStart),
    end: safeHex(review.affiliateButtonEndColor, baseEnd),
    text: safeHex(postText || globalText, '#FFFFFF'),
    hasCustomTextColor,
  };
}

export function getCinePaletteVars(cfg: CineReviewCustomizer): React.CSSProperties {
  const accent = safeHex(cfg.accentColor, '#D61F4B');
  const accentCustomized =
    accent.toLowerCase() !== cineReviewCustomizerDefaults.accentColor.toLowerCase();
  const grad = resolveThemeGradient(cfg);
  const darkHighlight = accentCustomized ? accent : grad.end;
  const lightHighlight = accentCustomized
    ? pickLightSurfaceHighlight(accent, grad.start)
    : pickLightSurfaceHighlight(grad.start, grad.end);

  const modes: Record<
    CineReviewCustomizer['colorMode'],
    {
      bg: string;
      surface: string;
      surfaceMuted: string;
      surfaceElevated: string;
      text: string;
      textMuted: string;
      border: string;
      positive: string;
      negative: string;
      highlightText: string;
      isLight: string;
    }
  > = {
    cinema: {
      bg: '#090B11',
      surface: '#121621',
      surfaceMuted: '#1A2030',
      surfaceElevated: '#1F2638',
      text: '#F5F7FB',
      textMuted: '#A6B1C6',
      border: '#262E42',
      positive: '#34D399',
      negative: '#FB7185',
      highlightText: darkHighlight,
      isLight: '0',
    },
    slate: {
      bg: '#0B1120',
      surface: '#131C31',
      surfaceMuted: '#1B2742',
      surfaceElevated: '#223152',
      text: '#F1F5F9',
      textMuted: '#94A3B8',
      border: '#273554',
      positive: '#34D399',
      negative: '#FB7185',
      highlightText: darkHighlight,
      isLight: '0',
    },
    obsidian: {
      bg: '#050507',
      surface: '#0E0F13',
      surfaceMuted: '#171920',
      surfaceElevated: '#1E212B',
      text: '#FAFAFA',
      textMuted: '#A1A1AA',
      border: '#27272A',
      positive: '#34D399',
      negative: '#FB7185',
      highlightText: darkHighlight,
      isLight: '0',
    },
    'studio-light': {
      bg: '#F4F5F7',
      surface: '#FFFFFF',
      surfaceMuted: '#EAECF0',
      surfaceElevated: '#FFFFFF',
      text: '#0F172A',
      textMuted: '#475569',
      border: '#D5DAE3',
      positive: '#047857',
      negative: '#BE123C',
      highlightText: lightHighlight,
      isLight: '1',
    },
  };

  const m = modes[cfg.colorMode] ?? modes.cinema;

  return {
    '--valdevra-bg': m.bg,
    '--valdevra-surface': m.surface,
    '--valdevra-surface-muted': m.surfaceMuted,
    '--valdevra-surface-elevated': m.surfaceElevated,
    '--valdevra-text': m.text,
    '--valdevra-text-muted': m.textMuted,
    '--valdevra-border': m.border,
    '--valdevra-positive': m.positive,
    '--valdevra-negative': m.negative,
    '--valdevra-highlight-text': m.highlightText,
    '--valdevra-accent': accent,
    '--valdevra-accent-text': '#FFFFFF',
    '--valdevra-grad-start': grad.start,
    '--valdevra-grad-end': grad.end,
    '--valdevra-grad': grad.css,
    '--valdevra-container-max': cfg.containerWidth,
    '--valdevra-font-display': 'var(--font-outfit), var(--font-plus-jakarta), sans-serif',
    '--valdevra-font-body': 'var(--font-manrope), var(--font-plus-jakarta), sans-serif',
    '--valdevra-font-mono': 'var(--font-jetbrains-mono), monospace',
    '--valdevra-radius-card': '0.75rem',
    '--valdevra-radius-button': '0.5rem',
  } as React.CSSProperties;
}

export function getAspectRatioClass(ratio: CineReviewCustomizer['cardAspectRatio']): string {
  switch (ratio) {
    case '4:3':
      return 'aspect-[4/3]';
    case '3:4-poster':
      return 'aspect-[3/4]';
    case '1:1':
      return 'aspect-square';
    case '16:9':
    default:
      return 'aspect-video';
  }
}

export function getGridColumnsClass(cols: CineReviewCustomizer['gridColumns']): string {
  switch (cols) {
    case '2':
      return 'grid-cols-1 md:grid-cols-2';
    case '4':
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
    case '3':
    default:
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
  }
}

export function getPosterGridColumnsClass(cols: CineReviewCustomizer['gridColumns']): string {
  switch (cols) {
    case '2':
      return 'grid-cols-2';
    case '4':
      return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';
    case '3':
    default:
      return 'grid-cols-2 sm:grid-cols-3';
  }
}

export function getHeaderScrimBackground(
  style: CineReviewCustomizer['headerImageOverlayStyle'],
  variant: 'hero-wide' | 'card-image' = 'card-image'
): string {
  if (variant === 'hero-wide') {
    if (style === 'minimal') {
      return 'linear-gradient(180deg, rgba(9,11,17,0.16) 0%, rgba(9,11,17,0.82) 100%)';
    }
    if (style === 'bottom-bar') {
      return 'linear-gradient(180deg, rgba(9,11,17,0.06) 0%, rgba(9,11,17,0.12) 42%, rgba(9,11,17,0.96) 76%, rgba(9,11,17,0.99) 100%)';
    }
    return 'linear-gradient(90deg, rgba(9,11,17,0.92) 0%, rgba(9,11,17,0.62) 48%, rgba(9,11,17,0.28) 100%), linear-gradient(180deg, rgba(9,11,17,0.18) 0%, rgba(9,11,17,0.94) 100%)';
  }
  if (style === 'minimal') {
    return 'linear-gradient(180deg, rgba(9,11,17,0.08) 45%, rgba(9,11,17,0.72) 100%)';
  }
  if (style === 'bottom-bar') {
    return 'linear-gradient(180deg, rgba(9,11,17,0.04) 0%, rgba(9,11,17,0.08) 62%, rgba(9,11,17,0.94) 82%, rgba(9,11,17,0.98) 100%)';
  }
  return 'linear-gradient(180deg, rgba(9,11,17,0.18) 0%, rgba(9,11,17,0.12) 45%, rgba(9,11,17,0.88) 100%)';
}

export function formatPublishedDate(iso?: string): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function extractReviewCategories(
  posts: readonly ValdevraContentEntry[],
  locale?: ValdevraLocale
): { name: string; count: number }[] {
  const map = new Map<string, number>();
  for (const post of posts) {
    const fields = locale ? getLocalizedContent(post, locale).fields : post.fields;
    const raw = typeof fields.category === 'string' ? fields.category.trim() : '';
    const key = raw || 'Reviews';
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function getMotionTimings(style: 'cinematic' | 'energetic' | 'subtle' | 'none'): {
  enabled: boolean;
  duration: number;
  stagger: number;
  offsetY: number;
  ease: readonly [number, number, number, number];
} {
  switch (style) {
    case 'none':
      return { enabled: false, duration: 0, stagger: 0, offsetY: 0, ease: [0.16, 1, 0.3, 1] };
    case 'subtle':
      return { enabled: true, duration: 0.32, stagger: 0.04, offsetY: 8, ease: [0.16, 1, 0.3, 1] };
    case 'energetic':
      return { enabled: true, duration: 0.45, stagger: 0.07, offsetY: 18, ease: [0.22, 1, 0.36, 1] };
    case 'cinematic':
    default:
      return { enabled: true, duration: 0.58, stagger: 0.06, offsetY: 14, ease: [0.16, 1, 0.3, 1] };
  }
}
