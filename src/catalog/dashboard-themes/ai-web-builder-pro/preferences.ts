import type React from 'react';
import { getScopedStorageId } from '@/src/valdevra/navigationScope';

export type AwbpSurfaceTone = 'obsidian-navy' | 'midnight-slate' | 'deep-indigo';
export type AwbpSidebarWidth = 'compact' | 'standard' | 'wide';
export type AwbpCardDensity = 'compact' | 'comfortable' | 'spacious';
export type AwbpTypographyPreset = 'modern-grotesk' | 'technical-mono' | 'editorial-clean';

export interface AiWebBuilderProPreferences {
  secondaryAccent: string;
  surfaceTone: AwbpSurfaceTone;
  sidebarWidth: AwbpSidebarWidth;
  compactNav: boolean;
  cardDensity: AwbpCardDensity;
  typographyPreset: AwbpTypographyPreset;
  sidebarCollapsed: boolean;
}

export const AWBP_PREFS_STORAGE_KEY = 'ai-web-builder-pro:prefs:v1';

export function getPrefsStorageKey(projectId?: string | null): string {
  return `${AWBP_PREFS_STORAGE_KEY}:${getScopedStorageId(projectId)}`;
}

export const AWBP_SECONDARY_ACCENT_PRESETS: readonly { label: string; value: string }[] = Object.freeze([
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Cyan', value: '#06b6d4' },
  { label: 'Emerald', value: '#10b981' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Indigo', value: '#6366f1' },
]);

export const AWBP_SURFACE_TONES: Record<
  AwbpSurfaceTone,
  {
    label: string;
    bg: string;
    surface: string;
    surfaceMuted: string;
    surfaceHover: string;
    border: string;
    borderStrong: string;
    navBg: string;
    headerBg: string;
  }
> = {
  'obsidian-navy': {
    label: 'Obsidian Navy',
    bg: '#070b14',
    surface: '#0d1526',
    surfaceMuted: '#131d33',
    surfaceHover: '#1a2744',
    border: '#1e2d4a',
    borderStrong: '#2c4166',
    navBg: '#090e1a',
    headerBg: '#0b1221',
  },
  'midnight-slate': {
    label: 'Midnight Slate',
    bg: '#080e16',
    surface: '#101827',
    surfaceMuted: '#172235',
    surfaceHover: '#1f2d45',
    border: '#243248',
    borderStrong: '#344763',
    navBg: '#0a111b',
    headerBg: '#0e1624',
  },
  'deep-indigo': {
    label: 'Deep Indigo',
    bg: '#090a19',
    surface: '#10132a',
    surfaceMuted: '#171c3a',
    surfaceHover: '#1f254b',
    border: '#262d57',
    borderStrong: '#364073',
    navBg: '#0b0c1f',
    headerBg: '#0e1026',
  },
};

export const AWBP_SIDEBAR_WIDTH_PX: Record<AwbpSidebarWidth, number> = {
  compact: 224,
  standard: 256,
  wide: 288,
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value.trim());
}

export function getDefaultAiBuilderProPrefs(): AiWebBuilderProPreferences {
  return {
    secondaryAccent: '#8b5cf6',
    surfaceTone: 'obsidian-navy',
    sidebarWidth: 'standard',
    compactNav: false,
    cardDensity: 'comfortable',
    typographyPreset: 'modern-grotesk',
    sidebarCollapsed: false,
  };
}

export function mergeAiBuilderProPrefs(
  raw: Partial<AiWebBuilderProPreferences> | null | undefined
): AiWebBuilderProPreferences {
  const defaults = getDefaultAiBuilderProPrefs();
  if (!raw || typeof raw !== 'object') return defaults;

  const secondaryAccent =
    typeof raw.secondaryAccent === 'string' && isValidHexColor(raw.secondaryAccent)
      ? raw.secondaryAccent.trim().toLowerCase()
      : defaults.secondaryAccent;

  const surfaceTone: AwbpSurfaceTone =
    raw.surfaceTone && raw.surfaceTone in AWBP_SURFACE_TONES ? raw.surfaceTone : defaults.surfaceTone;

  const sidebarWidth: AwbpSidebarWidth =
    raw.sidebarWidth && raw.sidebarWidth in AWBP_SIDEBAR_WIDTH_PX
      ? raw.sidebarWidth
      : defaults.sidebarWidth;

  const cardDensity: AwbpCardDensity =
    raw.cardDensity === 'compact' || raw.cardDensity === 'comfortable' || raw.cardDensity === 'spacious'
      ? raw.cardDensity
      : defaults.cardDensity;

  const typographyPreset: AwbpTypographyPreset =
    raw.typographyPreset === 'modern-grotesk' ||
    raw.typographyPreset === 'technical-mono' ||
    raw.typographyPreset === 'editorial-clean'
      ? raw.typographyPreset
      : defaults.typographyPreset;

  return {
    secondaryAccent,
    surfaceTone,
    sidebarWidth,
    compactNav: Boolean(raw.compactNav),
    cardDensity,
    typographyPreset,
    sidebarCollapsed: Boolean(raw.sidebarCollapsed),
  };
}

export function loadAiBuilderProPrefs(projectId?: string | null): AiWebBuilderProPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return getDefaultAiBuilderProPrefs();
  }
  try {
    const raw = window.localStorage.getItem(getPrefsStorageKey(projectId));
    if (!raw) return getDefaultAiBuilderProPrefs();
    return mergeAiBuilderProPrefs(JSON.parse(raw) as Partial<AiWebBuilderProPreferences>);
  } catch {
    return getDefaultAiBuilderProPrefs();
  }
}

export function saveAiBuilderProPrefs(
  prefs: AiWebBuilderProPreferences,
  projectId?: string | null
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      getPrefsStorageKey(projectId),
      JSON.stringify(mergeAiBuilderProPrefs(prefs))
    );
    window.dispatchEvent(new CustomEvent('awbp:prefs-updated'));
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

export function resetAiBuilderProPrefs(projectId?: string | null): AiWebBuilderProPreferences {
  const defaults = getDefaultAiBuilderProPrefs();
  saveAiBuilderProPrefs(defaults, projectId);
  return defaults;
}

export function buildScopedThemeStyleVars(
  prefs: AiWebBuilderProPreferences,
  isDarkMode: boolean
): React.CSSProperties {
  const tone = AWBP_SURFACE_TONES[prefs.surfaceTone] ?? AWBP_SURFACE_TONES['obsidian-navy'];
  const cardPad =
    prefs.cardDensity === 'compact' ? '0.875rem' : prefs.cardDensity === 'spacious' ? '1.375rem' : '1.125rem';
  const sidebarW = prefs.sidebarCollapsed ? 68 : AWBP_SIDEBAR_WIDTH_PX[prefs.sidebarWidth];
  const bodyFont =
    prefs.typographyPreset === 'technical-mono'
      ? 'var(--font-jetbrains-mono), ui-monospace, monospace'
      : prefs.typographyPreset === 'editorial-clean'
        ? 'var(--font-manrope), var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif'
        : 'var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif';
  const displayFont =
    prefs.typographyPreset === 'technical-mono'
      ? 'var(--font-jetbrains-mono), ui-monospace, monospace'
      : 'var(--font-manrope), var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif';

  const vars: Record<string, string> = {
    '--awbp-accent-2': prefs.secondaryAccent,
    '--awbp-success': '#10b981',
    '--awbp-warning': '#f59e0b',
    '--awbp-card-pad': cardPad,
    '--awbp-sidebar-w': `${sidebarW}px`,
    '--awbp-nav-item-py': prefs.compactNav ? '0.35rem' : '0.55rem',
    '--dash-font-body': bodyFont,
    '--dash-font-display': displayFont,
    fontFamily: bodyFont,
  };

  if (isDarkMode) {
    vars['--dash-bg'] = tone.bg;
    vars['--dash-surface'] = tone.surface;
    vars['--dash-surface-bg'] = tone.surface;
    vars['--dash-surface-muted'] = tone.surfaceMuted;
    vars['--dash-card-bg'] = tone.surfaceMuted;
    vars['--dash-surface-hover'] = tone.surfaceHover;
    vars['--dash-border'] = tone.border;
    vars['--dash-border-strong'] = tone.borderStrong;
  }

  return vars as React.CSSProperties;
}
