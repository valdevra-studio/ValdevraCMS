import type { CSSProperties } from 'react';
import type { ValdevraContentEntry, ValdevraUser } from '@cmsvaldevra/sdk';

export type EditorialColorMode = 'paper' | 'gallery' | 'ink';
export type EditorialFrontPageLayout = 'broadsheet' | 'curatorial' | 'minimal';
export type ArchiveSortOrder = 'newest' | 'oldest' | 'title';

export interface EditorialThemeCustomizer {
  accentColor: string;
  colorMode: EditorialColorMode;
  containerWidth: '1040px' | '1200px' | '1280px';
  frontPageLayout: EditorialFrontPageLayout;
  showSidebar: boolean;
  showEditionRibbon: boolean;
  showDropCaps: boolean;
  showReadingProgress: boolean;
  heroActionLabel: string;
}

export function resolveCustomizer(raw: Record<string, unknown> | undefined): EditorialThemeCustomizer {
  const mode = raw?.colorMode;
  const width = raw?.containerWidth;
  const layout = raw?.frontPageLayout;

  return {
    accentColor:
      typeof raw?.accentColor === 'string' && raw.accentColor.trim() ? raw.accentColor.trim() : '#1E3A8A',
    colorMode: mode === 'gallery' || mode === 'ink' ? mode : 'paper',
    containerWidth: width === '1040px' || width === '1280px' ? width : '1200px',
    frontPageLayout: layout === 'curatorial' || layout === 'minimal' ? layout : 'broadsheet',
    showSidebar: raw?.showSidebar !== false,
    showEditionRibbon: raw?.showEditionRibbon !== false,
    showDropCaps: raw?.showDropCaps !== false,
    showReadingProgress: raw?.showReadingProgress !== false,
    heroActionLabel:
      typeof raw?.heroActionLabel === 'string' && raw.heroActionLabel.trim()
        ? raw.heroActionLabel.trim()
        : 'Browse Dispatches',
  };
}

function pickEditorialAccentText(hex: string, fallback: string): string {
  const clean = hex.trim().replace(/^#/, '');
  let r: number;
  let g: number;
  let b: number;
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    r = parseInt(clean[0]! + clean[0]!, 16);
    g = parseInt(clean[1]! + clean[1]!, 16);
    b = parseInt(clean[2]! + clean[2]!, 16);
  } else {
    return fallback;
  }
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.2 ? '#0F172A' : '#FFFFFF';
}

export function getPaletteOverrides(cfg: EditorialThemeCustomizer): CSSProperties {
  const baseAccent = cfg.accentColor || '#1E3A8A';

  if (cfg.colorMode === 'ink') {
    const inkAccent = baseAccent === '#1E3A8A' ? '#93C5FD' : baseAccent;
    return {
      '--valdevra-bg': '#111316',
      '--valdevra-surface': '#191C21',
      '--valdevra-surface-muted': '#22262D',
      '--valdevra-text': '#F4F1EA',
      '--valdevra-text-muted': '#A8A29E',
      '--valdevra-border': '#2D3139',
      '--valdevra-accent': inkAccent,
      '--valdevra-accent-text': pickEditorialAccentText(inkAccent, '#0F172A'),
      '--valdevra-container-max': cfg.containerWidth,
    } as CSSProperties;
  }

  if (cfg.colorMode === 'gallery') {
    return {
      '--valdevra-bg': '#FFFFFF',
      '--valdevra-surface': '#FFFFFF',
      '--valdevra-surface-muted': '#F5F5F5',
      '--valdevra-text': '#0A0A0A',
      '--valdevra-text-muted': '#525252',
      '--valdevra-border': '#E5E5E5',
      '--valdevra-accent': baseAccent,
      '--valdevra-accent-text': pickEditorialAccentText(baseAccent, '#FFFFFF'),
      '--valdevra-container-max': cfg.containerWidth,
    } as CSSProperties;
  }

  // Default: Archival Warm Paper
  return {
    '--valdevra-bg': '#FBF9F5',
    '--valdevra-surface': '#FFFFFF',
    '--valdevra-surface-muted': '#F3EFE7',
    '--valdevra-text': '#1C1917',
    '--valdevra-text-muted': '#57534E',
    '--valdevra-border': '#E5DFD3',
    '--valdevra-accent': baseAccent,
    '--valdevra-accent-text': pickEditorialAccentText(baseAccent, '#FFFFFF'),
    '--valdevra-container-max': cfg.containerWidth,
  } as CSSProperties;
}

export function getLocalizedEntry(entry: ValdevraContentEntry, locale: string) {
  const loc = entry.i18n?.[locale];
  return {
    title: loc?.title?.trim() || entry.title,
    fields: { ...entry.fields, ...(loc?.fields ?? {}) },
    blocks: loc?.blocks && loc.blocks.length > 0 ? loc.blocks : entry.blocks,
  };
}

export function estimateReadTime(entry: ValdevraContentEntry, locale = 'en'): string {
  const localized = getLocalizedEntry(entry, locale);
  if (typeof localized.fields.readTime === 'string' && localized.fields.readTime.trim()) {
    return localized.fields.readTime.trim();
  }
  const textParts: string[] = [localized.title];
  if (typeof localized.fields.excerpt === 'string') {
    textParts.push(localized.fields.excerpt);
  }
  for (const blk of localized.blocks) {
    if (typeof blk.data.text === 'string') textParts.push(blk.data.text);
    if (Array.isArray(blk.data.items)) {
      textParts.push(blk.data.items.filter((i): i is string => typeof i === 'string').join(' '));
    }
  }
  const words = textParts
    .join(' ')
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 200));
  return `${mins} min read`;
}

export function formatEditorialDate(isoString: string | undefined): string {
  if (!isoString) return 'Unscheduled';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Recent';
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function extractCategoriesWithCounts(
  entries: ValdevraContentEntry[]
): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.status !== 'published') continue;
    const raw = entry.fields.category;
    const cat = typeof raw === 'string' && raw.trim() ? raw.trim() : 'General';
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

export function filterAndSortEntries(
  entries: ValdevraContentEntry[],
  options: {
    typeId?: string;
    category?: string;
    sortBy?: ArchiveSortOrder;
    query?: string;
    locale?: string;
  }
): ValdevraContentEntry[] {
  const { typeId, category = 'All', sortBy = 'newest', query = '', locale = 'en' } = options;
  const q = query.trim().toLowerCase();

  const filtered = entries.filter((entry) => {
    if (entry.status !== 'published') return false;
    if (typeId && typeId !== 'all' && entry.typeId !== typeId) return false;

    const localized = getLocalizedEntry(entry, locale);
    const entryCat =
      typeof localized.fields.category === 'string' && localized.fields.category.trim()
        ? localized.fields.category.trim()
        : 'General';
    if (category && category !== 'All' && entryCat.toLowerCase() !== category.toLowerCase()) {
      return false;
    }

    if (q) {
      const haystack = `${localized.title} ${entry.slug} ${JSON.stringify(localized.fields)} ${JSON.stringify(localized.blocks)}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    const ta = new Date(a.publishedAt ?? a.updatedAt).getTime();
    const tb = new Date(b.publishedAt ?? b.updatedAt).getTime();
    return sortBy === 'oldest' ? ta - tb : tb - ta;
  });
}

export function resolveAuthorLabel(authorId: string, users?: ValdevraUser[]): string {
  const found = users?.find((u) => u.id === authorId);
  if (found) return found.name;
  if (authorId === 'user-superadmin') return 'Elena Vance';
  if (authorId === 'user-editor') return 'Marcus Thorne';
  if (authorId === 'user-viewer') return 'Sora Lindqvist';
  return 'Editorial Desk';
}
