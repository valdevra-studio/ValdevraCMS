/**
 * Theme Design-Token CSS Custom Property Mapper & WCAG 2.1 Contrast Auditor.
 *
 * Pure, zero-core utilities allowing external theme authors and CI pipelines
 * to convert ValdevraThemeTokens into exact `--valdevra-*` variables and verify
 * accessibility (WCAG AA / AAA), CSS injection safety, and typography fallbacks.
 */

import { isSafeCssValue } from './schemas';
import type { ValdevraThemeTokens } from './types';

export interface ThemeContrastCheck {
  readonly id: string;
  readonly label: string;
  readonly foregroundToken: string;
  readonly backgroundToken: string;
  readonly foreground: string;
  readonly background: string;
  readonly ratio: number | null;
  readonly requiredRatio: number;
  readonly level: 'AAA' | 'AA' | 'AA-Large' | 'FAIL' | 'UNKNOWN';
  readonly pass: boolean;
}

export interface ThemeAuditFinding {
  readonly id: string;
  readonly severity: 'error' | 'warning' | 'info';
  readonly category: 'contrast' | 'security' | 'typography' | 'consistency';
  readonly message: string;
  readonly recommendation: string;
}

export interface ThemeTokenAuditReport {
  readonly valid: boolean;
  readonly score: number;
  readonly grade: 'A' | 'B' | 'C' | 'D' | 'F';
  readonly paletteMode: 'light' | 'dark' | 'unknown';
  readonly checks: readonly ThemeContrastCheck[];
  readonly findings: readonly ThemeAuditFinding[];
  readonly cssVars: Readonly<Record<string, string>>;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseColorToRgb(raw: string): RgbColor | null {
  const input = String(raw ?? '').trim().toLowerCase();
  if (!input) return null;

  // #RGB
  const shortHex = input.match(/^#([0-9a-f]{3})$/);
  if (shortHex) {
    const h = shortHex[1]!;
    return {
      r: parseInt(h[0]! + h[0]!, 16),
      g: parseInt(h[1]! + h[1]!, 16),
      b: parseInt(h[2]! + h[2]!, 16),
    };
  }

  // #RRGGBB or #RRGGBBAA (uses opaque RGB channels)
  const longHex = input.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/);
  if (longHex) {
    const h = longHex[1]!;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  // rgb(r, g, b) or rgba(r, g, b, a)
  const rgbMatch = input.match(
    /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/
  );
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (r <= 255 && g <= 255 && b <= 255) {
      return { r, g, b };
    }
  }

  return null;
}

function relativeLuminance(rgb: RgbColor): number {
  const linearize = (channel: number): number => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const r = linearize(rgb.r);
  const g = linearize(rgb.g);
  const b = linearize(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.1 contrast ratio (1.00–21.00) between two hex or rgb() color values.
 * Returns null if either color string cannot be parsed deterministically.
 */
export function getContrastRatio(foreground: string, background: string): number | null {
  const fg = parseColorToRgb(foreground);
  const bg = parseColorToRgb(background);
  if (!fg || !bg) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Maps a `ValdevraThemeTokens` object onto the exact 15 official `--valdevra-*` CSS custom properties.
 */
export function themeTokensToCssVars(tokens: ValdevraThemeTokens): Readonly<Record<string, string>> {
  return Object.freeze({
    '--valdevra-bg': tokens.colors.background,
    '--valdevra-surface': tokens.colors.surface,
    '--valdevra-surface-muted': tokens.colors.surfaceMuted,
    '--valdevra-text': tokens.colors.text,
    '--valdevra-text-muted': tokens.colors.textMuted,
    '--valdevra-border': tokens.colors.border,
    '--valdevra-accent': tokens.colors.accent,
    '--valdevra-accent-text': tokens.colors.accentText,
    '--valdevra-font-display': tokens.typography.displayFont,
    '--valdevra-font-body': tokens.typography.bodyFont,
    '--valdevra-font-mono': tokens.typography.monoFont,
    '--valdevra-container-max': tokens.spacing.containerMax,
    '--valdevra-section-gap': tokens.spacing.sectionGap,
    '--valdevra-radius-card': tokens.radii.card,
    '--valdevra-radius-button': tokens.radii.button,
  });
}

/**
 * Formats a scoped CSS custom-property block targeting `[data-valdevra-surface="frontend"]`.
 */
export function formatThemeTokensCssBlock(
  tokens: ValdevraThemeTokens,
  selector = '[data-valdevra-surface="frontend"]'
): string {
  const vars = themeTokensToCssVars(tokens);
  const lines = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`);
  return `${selector} {\n${lines.join('\n')}\n}`;
}

function classifyContrast(ratio: number | null): ThemeContrastCheck['level'] {
  if (ratio === null) return 'UNKNOWN';
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA-Large';
  return 'FAIL';
}

function gradeFromScore(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

const GENERIC_FONT_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
]);

function hasGenericFontFallback(stack: string): boolean {
  const parts = String(stack ?? '')
    .split(',')
    .map((p) => p.trim().replace(/^['"]|['"]$/g, '').toLowerCase());
  return parts.some((p) => GENERIC_FONT_FAMILIES.has(p));
}

/**
 * Audits a `ValdevraThemeTokens` definition for WCAG 2.1 contrast compliance,
 * CSS injection safety, typography fallbacks, and dark/light palette coherence.
 */
export function auditThemeTokens(
  tokens: ValdevraThemeTokens,
  options?: { expectDarkMode?: boolean }
): ThemeTokenAuditReport {
  const cssVars = themeTokensToCssVars(tokens);
  const findings: ThemeAuditFinding[] = [];
  let score = 100;

  // 1. Validate CSS injection safety across all 15 variables
  for (const [cssVar, value] of Object.entries(cssVars)) {
    if (!isSafeCssValue(value)) {
      score -= 25;
      findings.push({
        id: `unsafe-css-${cssVar}`,
        severity: 'error',
        category: 'security',
        message: `Unsafe CSS value detected for ${cssVar}: "${value}".`,
        recommendation: 'Remove semicolons, url(), expression(), or javascript: tokens from theme values.',
      });
    }
  }

  // 2. WCAG 2.1 contrast matrix
  const pairSpecs = [
    {
      id: 'text-on-bg',
      label: 'Primary text on page background',
      fgToken: 'colors.text',
      bgToken: 'colors.background',
      fg: tokens.colors.text,
      bg: tokens.colors.background,
      required: 4.5,
      penalty: 24,
    },
    {
      id: 'text-on-surface',
      label: 'Primary text on elevated surface',
      fgToken: 'colors.text',
      bgToken: 'colors.surface',
      fg: tokens.colors.text,
      bg: tokens.colors.surface,
      required: 4.5,
      penalty: 20,
    },
    {
      id: 'muted-on-bg',
      label: 'Muted text on page background',
      fgToken: 'colors.textMuted',
      bgToken: 'colors.background',
      fg: tokens.colors.textMuted,
      bg: tokens.colors.background,
      required: 4.5,
      penalty: 12,
    },
    {
      id: 'muted-on-surface',
      label: 'Muted text on elevated surface',
      fgToken: 'colors.textMuted',
      bgToken: 'colors.surface',
      fg: tokens.colors.textMuted,
      bg: tokens.colors.surface,
      required: 4.5,
      penalty: 10,
    },
    {
      id: 'accent-text-on-accent',
      label: 'Accent button text on accent fill',
      fgToken: 'colors.accentText',
      bgToken: 'colors.accent',
      fg: tokens.colors.accentText,
      bg: tokens.colors.accent,
      required: 4.5,
      penalty: 20,
    },
  ] as const;

  const checks: ThemeContrastCheck[] = pairSpecs.map((spec) => {
    const ratio = getContrastRatio(spec.fg, spec.bg);
    const level = classifyContrast(ratio);
    const pass = ratio !== null && ratio >= spec.required;

    if (ratio === null) {
      score -= 6;
      findings.push({
        id: `unparseable-color-${spec.id}`,
        severity: 'warning',
        category: 'contrast',
        message: `Could not compute contrast for ${spec.label} (${spec.fg} / ${spec.bg}).`,
        recommendation: 'Use hex (#RRGGBB) or rgb() colors so automated WCAG checks can verify readability.',
      });
    } else if (!pass) {
      const isSevere = ratio < 3.0;
      score -= isSevere ? spec.penalty : Math.ceil(spec.penalty * 0.65);
      findings.push({
        id: `low-contrast-${spec.id}`,
        severity: isSevere || spec.id === 'text-on-bg' || spec.id === 'accent-text-on-accent' ? 'error' : 'warning',
        category: 'contrast',
        message: `${spec.label} ratio is ${ratio.toFixed(2)}:1 (requires >= ${spec.required}:1 for WCAG AA).`,
        recommendation: `Increase luminance separation between ${spec.fgToken} and ${spec.bgToken}.`,
      });
    }

    return Object.freeze({
      id: spec.id,
      label: spec.label,
      foregroundToken: spec.fgToken,
      backgroundToken: spec.bgToken,
      foreground: spec.fg,
      background: spec.bg,
      ratio,
      requiredRatio: spec.required,
      level,
      pass,
    });
  });

  // 3. Border visibility hint (soft check)
  const borderRatio = getContrastRatio(tokens.colors.border, tokens.colors.surface);
  if (borderRatio !== null && borderRatio < 1.12) {
    score -= 4;
    findings.push({
      id: 'subtle-border',
      severity: 'info',
      category: 'consistency',
      message: `Hairline border contrast against surface is very low (${borderRatio.toFixed(2)}:1).`,
      recommendation: 'Adjust colors.border slightly if card boundaries look invisible on low-gamut displays.',
    });
  }

  // 4. Typography generic fallback checks
  const fontPairs = [
    { key: 'typography.displayFont', value: tokens.typography.displayFont, fallback: 'sans-serif or serif' },
    { key: 'typography.bodyFont', value: tokens.typography.bodyFont, fallback: 'sans-serif or serif' },
    { key: 'typography.monoFont', value: tokens.typography.monoFont, fallback: 'monospace' },
  ] as const;

  for (const fp of fontPairs) {
    if (!hasGenericFontFallback(fp.value)) {
      score -= 4;
      findings.push({
        id: `missing-font-fallback-${fp.key}`,
        severity: 'warning',
        category: 'typography',
        message: `${fp.key} ("${fp.value}") is missing a generic CSS fallback family.`,
        recommendation: `Append a fallback such as ${fp.fallback} so offline or slow renders stay legible.`,
      });
    }
  }

  // 5. Light / dark palette mode inference
  const bgRgb = parseColorToRgb(tokens.colors.background);
  const paletteMode: ThemeTokenAuditReport['paletteMode'] = bgRgb
    ? relativeLuminance(bgRgb) < 0.25
      ? 'dark'
      : 'light'
    : 'unknown';

  if (options?.expectDarkMode !== undefined && paletteMode !== 'unknown') {
    const expected = options.expectDarkMode ? 'dark' : 'light';
    if (paletteMode !== expected) {
      score -= 8;
      findings.push({
        id: 'palette-mode-mismatch',
        severity: 'warning',
        category: 'consistency',
        message: `Background luminance detects a "${paletteMode}" theme, but expectDarkMode requested "${expected}".`,
        recommendation: 'Align manifest.supports.darkMode with tokens.colors.background luminance.',
      });
    }
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const hasErrors = findings.some((f) => f.severity === 'error');

  return Object.freeze({
    valid: !hasErrors,
    score: clampedScore,
    grade: gradeFromScore(clampedScore),
    paletteMode,
    checks: Object.freeze(checks),
    findings: Object.freeze(findings),
    cssVars,
  });
}
