import { validateExternalTheme, type ValdevraCatalogThemeEntry, type ValdevraTheme } from '@cmsvaldevra/sdk';
import { valdevraCoreTheme } from '@/src/themes/valdevra-core-theme';
import { valdevraStoreProTheme } from '@/src/themes/valdevra-store-pro';
import { valdevraCineReviewTheme } from '@/src/themes/valdevra-cine-review';
import { valdevraEditorialProTheme } from '@/src/themes/valdevra-editorial-pro';
import { valdevraMinimalTheme } from '@/src/themes/valdevra-minimal';
import { valdevraObsidianTheme } from '@/src/themes/valdevra-obsidian';
import { valdevraSwissGridTheme } from '@/src/themes/valdevra-swiss-grid';
import { valdevraNordicSlateTheme } from '@/src/themes/valdevra-nordic-slate';
import { valdevraAtelierSerifTheme } from '@/src/themes/valdevra-atelier-serif';
import { valdevraMidnightInkTheme } from '@/src/themes/valdevra-midnight-ink';
import { valdevraVermilionPressTheme } from '@/src/themes/valdevra-vermilion-press';
import { valdevraSocialNetworkTheme } from '@/src/themes/valdevra-social-network';
import { valdevraAiEngTheme } from '@/src/themes/valdevra-ai-software-engineering-theme';

export {
  valdevraCoreTheme,
  valdevraStoreProTheme,
  valdevraCineReviewTheme,
  valdevraEditorialProTheme,
  valdevraMinimalTheme,
  valdevraObsidianTheme,
  valdevraSwissGridTheme,
  valdevraNordicSlateTheme,
  valdevraAtelierSerifTheme,
  valdevraMidnightInkTheme,
  valdevraVermilionPressTheme,
  valdevraSocialNetworkTheme,
  valdevraAiEngTheme,
};

const CURATED_THEME_CATALOG: ValdevraCatalogThemeEntry[] = [
  {
    id: valdevraCoreTheme.manifest.id,
    category: 'Core',
    tags: ['fallback', 'safe-mode', 'light'],
    isCore: true,
    theme: valdevraCoreTheme,
  },
  {
    id: valdevraStoreProTheme.manifest.id,
    category: 'E-Commerce & Store Pro',
    tags: ['flagship', 'store', 'ecommerce', 'cart', 'posters', 'review', 'gradient', '6-slots'],
    theme: valdevraStoreProTheme,
  },
  {
    id: valdevraCineReviewTheme.manifest.id,
    category: 'Review & Affiliate Pro',
    tags: ['flagship', 'review', 'affiliate', 'gradient', 'cinema', 'games', 'video', '6-slots'],
    theme: valdevraCineReviewTheme,
  },
  {
    id: valdevraEditorialProTheme.manifest.id,
    category: 'Editorial Pro',
    tags: ['flagship', 'editorial', 'paper', 'dark-mode', '6-slots'],
    theme: valdevraEditorialProTheme,
  },
  {
    id: valdevraSocialNetworkTheme.manifest.id,
    category: 'Social Network',
    tags: ['flagship', 'social', 'community', 'feed', 'messaging', 'stories', 'dark-mode', '6-slots'],
    theme: valdevraSocialNetworkTheme,
  },
  {
    id: valdevraAiEngTheme.manifest.id,
    category: 'AI Engineering Studio',
    tags: ['flagship', 'ai-engineering', 'ide', 'project-studio', 'agents', 'codegen', 'dark-mode', '6-slots'],
    theme: valdevraAiEngTheme,
  },
  {
    id: valdevraMinimalTheme.manifest.id,
    category: 'Editorial',
    tags: ['swiss', 'serif', 'minimal'],
    theme: valdevraMinimalTheme,
  },
  {
    id: valdevraObsidianTheme.manifest.id,
    category: 'Dark Studio',
    tags: ['dark-mode', 'studio', 'contrast'],
    theme: valdevraObsidianTheme,
  },
  {
    id: valdevraSwissGridTheme.manifest.id,
    category: 'Editorial',
    tags: ['monochrome', 'grid', 'sharp'],
    theme: valdevraSwissGridTheme,
  },
  {
    id: valdevraNordicSlateTheme.manifest.id,
    category: 'SaaS & Docs',
    tags: ['documentation', 'slate', 'clean'],
    theme: valdevraNordicSlateTheme,
  },
  {
    id: valdevraAtelierSerifTheme.manifest.id,
    category: 'Magazine',
    tags: ['literary', 'serif', 'warm'],
    theme: valdevraAtelierSerifTheme,
  },
  {
    id: valdevraMidnightInkTheme.manifest.id,
    category: 'Dark Studio',
    tags: ['dark-mode', 'indigo', 'technical'],
    theme: valdevraMidnightInkTheme,
  },
  {
    id: valdevraVermilionPressTheme.manifest.id,
    category: 'Broadsheet',
    tags: ['press', 'crimson', 'editorial'],
    theme: valdevraVermilionPressTheme,
  },
];

function discoverDropInThemes(existingIds: Set<string>): ValdevraCatalogThemeEntry[] {
  const discovered: ValdevraCatalogThemeEntry[] = [];

  try {
    const modules = import.meta.glob('../themes/*/index.tsx', { eager: true }) as Record<
      string,
      {
        default?: ValdevraTheme;
        catalogMeta?: { category?: string; tags?: string[] };
      }
    >;
    for (const [key, mod] of Object.entries(modules)) {
      if (key.includes('/shared/')) continue;
      const candidate = mod?.default;
      if (!candidate || !candidate.manifest?.id || existingIds.has(candidate.manifest.id)) {
        continue;
      }
      const report = validateExternalTheme(candidate);
      if (!report.valid) {
        continue;
      }
      existingIds.add(candidate.manifest.id);
      discovered.push({
        id: candidate.manifest.id,
        category: mod.catalogMeta?.category ?? 'Auto-Discovered',
        tags: mod.catalogMeta?.tags ?? ['auto-discovered', 'sdk'],
        theme: candidate,
      });
    }
  } catch {
    // Non-Vite Node runners rely on curated exports + FS discovery API
  }

  return discovered;
}

const seenThemeIds = new Set(CURATED_THEME_CATALOG.map((t) => t.id));

export const THEME_CATALOG_DATABASE: readonly ValdevraCatalogThemeEntry[] = Object.freeze([
  ...CURATED_THEME_CATALOG,
  ...discoverDropInThemes(seenThemeIds),
]);
