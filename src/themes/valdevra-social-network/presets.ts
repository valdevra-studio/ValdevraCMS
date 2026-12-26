import type { SocialColorMode } from './contracts';
import { getScopedStorageId } from '@/src/valdevra/navigationScope';

export const SOCIAL_PRESET_STORAGE_KEY = 'valdevra-social-network:appearance-v1';

export function getSocialPresetStorageKey(projectId?: string | null): string {
  return `${SOCIAL_PRESET_STORAGE_KEY}:${getScopedStorageId(projectId)}`;
}

export interface SocialThemePreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  colorMode: SocialColorMode;
  accentColor: string;
  isDark: boolean;
  previewColors: [string, string, string];
  compactCards: boolean;
  showRightRail: boolean;
}

export const SOCIAL_THEME_PRESETS: SocialThemePreset[] = [
  {
    id: 'commons-snow',
    name: 'Commons Snow',
    tagline: 'Clean daytime social stream',
    description: 'Balanced 3-column layout with crisp Snow surface and cobalt interactive accent.',
    colorMode: 'snow',
    accentColor: '#0F52BA',
    isDark: false,
    previewColors: ['#F6F7F9', '#FFFFFF', '#0F52BA'],
    compactCards: false,
    showRightRail: true,
  },
  {
    id: 'warm-paper',
    name: 'Warm Paper',
    tagline: 'Sunlit editorial reading room',
    description: 'Warm archival paper tone paired with deep terracotta ink for long-form discussions.',
    colorMode: 'paper',
    accentColor: '#9A3412',
    isDark: false,
    previewColors: ['#FBF8F3', '#FFFDF9', '#9A3412'],
    compactCards: false,
    showRightRail: true,
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Commons',
    tagline: 'Calm civic and nature palette',
    description: 'Soft mineral sage background with forest emerald highlights and generous breathing room.',
    colorMode: 'sage',
    accentColor: '#047857',
    isDark: false,
    previewColors: ['#F4F7F5', '#FFFFFF', '#047857'],
    compactCards: false,
    showRightRail: true,
  },
  {
    id: 'atelier-plum',
    name: 'Atelier Plum',
    tagline: 'Studio culture and creator salon',
    description: 'Mist-lilac backdrop accented with rich royal violet for design, art, and audio communities.',
    colorMode: 'plum',
    accentColor: '#6D28D9',
    isDark: false,
    previewColors: ['#F7F5FA', '#FFFFFF', '#6D28D9'],
    compactCards: false,
    showRightRail: true,
  },
  {
    id: 'minimal-ink',
    name: 'Minimal Ink',
    tagline: 'Swiss monochrome broadsheet',
    description: 'Ultra-crisp carbon ink on white with zero visual noise and tighter card density.',
    colorMode: 'snow',
    accentColor: '#18181B',
    isDark: false,
    previewColors: ['#F6F7F9', '#FFFFFF', '#18181B'],
    compactCards: true,
    showRightRail: true,
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    tagline: 'Cool dusk engineering stream',
    description: 'Balanced slate-blue dark mode with high-legibility sky accents for extended focus.',
    colorMode: 'slate',
    accentColor: '#38BDF8',
    isDark: true,
    previewColors: ['#11161F', '#18202C', '#38BDF8'],
    compactCards: false,
    showRightRail: true,
  },
  {
    id: 'creator-midnight',
    name: 'Creator Midnight',
    tagline: 'High-contrast dark showcase',
    description: 'Deep obsidian surface built for photography, film stills, and late-night reading.',
    colorMode: 'midnight',
    accentColor: '#60A5FA',
    isDark: true,
    previewColors: ['#0A0D12', '#11161D', '#60A5FA'],
    compactCards: false,
    showRightRail: true,
  },
  {
    id: 'journal-graphite',
    name: 'Journal Graphite',
    tagline: 'Warm charcoal amber edition',
    description: 'Neutral matte graphite surface paired with warm amber signals for cinema and journalism.',
    colorMode: 'graphite',
    accentColor: '#F59E0B',
    isDark: true,
    previewColors: ['#141416', '#1C1C20', '#F59E0B'],
    compactCards: false,
    showRightRail: true,
  },
];

export const ALL_SOCIAL_COLOR_MODES: readonly SocialColorMode[] = [
  'snow',
  'paper',
  'sage',
  'plum',
  'slate',
  'midnight',
  'graphite',
] as const;

export function isSocialColorMode(value: unknown): value is SocialColorMode {
  return typeof value === 'string' && (ALL_SOCIAL_COLOR_MODES as readonly string[]).includes(value);
}

export function isDarkSocialMode(mode: SocialColorMode): boolean {
  return mode === 'slate' || mode === 'midnight' || mode === 'graphite';
}

export function getSocialThemePresetById(id?: string | null): SocialThemePreset | undefined {
  if (!id) return undefined;
  return SOCIAL_THEME_PRESETS.find((preset) => preset.id === id);
}

export function getSocialPresetForAppearance(
  colorMode: SocialColorMode,
  accentColor: string
): SocialThemePreset | undefined {
  const normalized = accentColor.trim().toLowerCase();
  return SOCIAL_THEME_PRESETS.find(
    (p) => p.colorMode === colorMode && p.accentColor.toLowerCase() === normalized
  );
}

export type SocialLayoutTemplateId =
  | 'classic-commons'
  | 'bento-magazine'
  | 'micro-timeline'
  | 'forum-workspace'
  | 'media-showcase';

export interface SocialLayoutTemplate {
  id: SocialLayoutTemplateId;
  name: string;
  tagline: string;
  description: string;
  structureLabel: string;
  bestFor: string;
  defaultContainerWidth: '1160px' | '1240px' | '1360px';
  defaultShowRightRail: boolean;
  defaultCompactCards: boolean;
  defaultShowStories: boolean;
  recommendedAccent?: string;
}

export const SOCIAL_LAYOUT_TEMPLATES: readonly SocialLayoutTemplate[] = [
  {
    id: 'classic-commons',
    name: 'Classic Commons',
    tagline: 'Balanced 3-column social stream',
    description:
      'Persistent left navigation rail, central stories and composer stream, and a right context sidebar for trends, people, and events.',
    structureLabel: '3 Columns · Left Rail + Feed + Right Rail',
    bestFor: 'General communities & member hubs',
    defaultContainerWidth: '1240px',
    defaultShowRightRail: true,
    defaultCompactCards: false,
    defaultShowStories: true,
  },
  {
    id: 'bento-magazine',
    name: 'Visual Grid Magazine',
    tagline: 'Full-width 2-column editorial grid',
    description:
      'Drops both sidebars for an expansive visual canvas with centered top navigation, inline member bar, and posts arranged in a crisp two-column grid.',
    structureLabel: 'Full Width · 2-Column Magazine Grid',
    bestFor: 'Photography, design & visual clubs',
    defaultContainerWidth: '1360px',
    defaultShowRightRail: false,
    defaultCompactCards: false,
    defaultShowStories: true,
  },
  {
    id: 'micro-timeline',
    name: 'Focused Micro-Stream',
    tagline: 'Single-column hairline timeline',
    description:
      'Centered distraction-free reading column with flat divider-separated posts inspired by modern micro-blogs and independent note networks.',
    structureLabel: '1 Column · Centered Hairline Stream',
    bestFor: 'Writers, newsrooms & live commentary',
    defaultContainerWidth: '1160px',
    defaultShowRightRail: false,
    defaultCompactCards: true,
    defaultShowStories: false,
  },
  {
    id: 'forum-workspace',
    name: 'Structured Forum Hub',
    tagline: 'High-density discussion workspace',
    description:
      'Wide knowledge workspace with a structured left directory, compact horizontal discussion rows, community-first metadata, and live discovery rail.',
    structureLabel: 'Wide Hub · Directory + Compact Forum Rows',
    bestFor: 'Engineering guilds & product forums',
    defaultContainerWidth: '1360px',
    defaultShowRightRail: true,
    defaultCompactCards: true,
    defaultShowStories: false,
  },
  {
    id: 'media-showcase',
    name: 'Split Showcase Studio',
    tagline: 'Icon dock + featured hero story',
    description:
      'Sleek icon-only left dock opens maximum screen width for a dramatic split hero spotlight followed by a two-column showcase feed.',
    structureLabel: 'Icon Dock · Lead Hero + 2-Column Feed',
    bestFor: 'Creative studios, filmmakers & salons',
    defaultContainerWidth: '1360px',
    defaultShowRightRail: false,
    defaultCompactCards: false,
    defaultShowStories: true,
  },
] as const;

export const ALL_SOCIAL_LAYOUT_TEMPLATES: readonly SocialLayoutTemplateId[] =
  SOCIAL_LAYOUT_TEMPLATES.map((t) => t.id);

export function isSocialLayoutTemplateId(value: unknown): value is SocialLayoutTemplateId {
  return (
    typeof value === 'string' &&
    (ALL_SOCIAL_LAYOUT_TEMPLATES as readonly string[]).includes(value)
  );
}

export function getSocialLayoutTemplateById(
  id?: string | null
): SocialLayoutTemplate | undefined {
  if (!id) return undefined;
  return SOCIAL_LAYOUT_TEMPLATES.find((t) => t.id === id);
}

export interface StoredSocialAppearance {
  presetId?: string;
  layoutTemplate?: SocialLayoutTemplateId;
  colorMode: SocialColorMode;
  accentColor: string;
  compactCards: boolean;
  showRightRail: boolean;
  overrides?: Record<string, string | boolean>;
}

export function readStoredSocialAppearance(
  projectId?: string | null
): StoredSocialAppearance | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getSocialPresetStorageKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSocialAppearance>;
    if (!isSocialColorMode(parsed.colorMode)) return null;
    if (typeof parsed.accentColor !== 'string' || parsed.accentColor.trim().length < 4) return null;
    return {
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : undefined,
      layoutTemplate: isSocialLayoutTemplateId(parsed.layoutTemplate)
        ? parsed.layoutTemplate
        : undefined,
      colorMode: parsed.colorMode,
      accentColor: parsed.accentColor.trim(),
      compactCards: Boolean(parsed.compactCards),
      showRightRail: typeof parsed.showRightRail === 'boolean' ? parsed.showRightRail : true,
      overrides:
        parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : undefined,
    };
  } catch {
    return null;
  }
}

export function writeStoredSocialAppearance(
  state: StoredSocialAppearance,
  projectId?: string | null
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getSocialPresetStorageKey(projectId), JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
