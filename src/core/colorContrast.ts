/**
 * Pure WCAG 2.2 luminance & contrast utilities for dynamic admin accent tokens.
 */

function parseHexColor(input: string): [number, number, number] | null {
  const hex = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const r = parseInt(hex[0] + hex[0], 16);
    const g = parseInt(hex[1] + hex[1], 16);
    const b = parseInt(hex[2] + hex[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(color: string): number | null {
  const rgb = parseHexColor(color);
  if (!rgb) return null;
  const [r, g, b] = rgb;
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function getContrastRatio(foreground: string, background: string): number | null {
  const l1 = getRelativeLuminance(foreground);
  const l2 = getRelativeLuminance(background);
  if (l1 === null || l2 === null) return null;
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Returns the highest-contrast accessible foreground (#ffffff or #0f172a)
 * for any hex background color. Falls back to `fallback` for non-hex values.
 */
export function getAccessibleForeground(background: string, fallback = '#ffffff'): string {
  const ratioWhite = getContrastRatio('#ffffff', background);
  const ratioDark = getContrastRatio('#0f172a', background);
  if (ratioWhite === null || ratioDark === null) return fallback;
  return ratioWhite >= ratioDark ? '#ffffff' : '#0f172a';
}
