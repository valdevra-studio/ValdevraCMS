import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  PluginManifestSchema,
  ResponsiveContractSchema,
  ThemeManifestSchema,
  type ValdevraPlugin,
  type ValdevraTheme,
} from '@cmsvaldevra/sdk';
import { checkPluginCompliance, checkThemeCompliance } from '../compliance';
import { valdevraAtelierSerifManifest } from '@/src/themes/valdevra-atelier-serif/manifest';
import { valdevraCineReviewManifest } from '@/src/themes/valdevra-cine-review/manifest';
import { valdevraCoreThemeManifest } from '@/src/themes/valdevra-core-theme/manifest';
import { valdevraEditorialProManifest } from '@/src/themes/valdevra-editorial-pro/manifest';
import { valdevraMidnightInkManifest } from '@/src/themes/valdevra-midnight-ink/manifest';
import { valdevraMinimalManifest } from '@/src/themes/valdevra-minimal/manifest';
import { valdevraNordicSlateManifest } from '@/src/themes/valdevra-nordic-slate/manifest';
import { valdevraObsidianManifest } from '@/src/themes/valdevra-obsidian/manifest';
import { valdevraStoreProManifest } from '@/src/themes/valdevra-store-pro/manifest';
import { valdevraSwissGridManifest } from '@/src/themes/valdevra-swiss-grid/manifest';
import { valdevraVermilionPressManifest } from '@/src/themes/valdevra-vermilion-press/manifest';

const DummyComp = () => null;

function buildTestTheme(overrides: Partial<ValdevraTheme['manifest']>): ValdevraTheme {
  return {
    manifest: {
      id: 'responsive-test-theme',
      name: 'Responsive Test Theme',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test Suite',
      description: 'Validates responsive theme contract compliance.',
      supports: {
        darkMode: false,
        menus: ['primary', 'footer'],
        widgetAreas: [...MANDATORY_THEME_SLOTS],
      },
      ...overrides,
    },
    tokens: {
      colors: {
        background: '#ffffff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#475569',
        border: '#e2e8f0',
        accent: '#0f172a',
        accentText: '#ffffff',
      },
      typography: {
        displayFont: 'Inter, sans-serif',
        bodyFont: 'Inter, sans-serif',
        monoFont: 'JetBrains Mono, monospace',
      },
      spacing: {
        containerMax: '1280px',
        sectionGap: '3rem',
      },
      radii: {
        card: '0.5rem',
        button: '0.375rem',
      },
    },
    customizerSchema: z.object({}),
    customizerDefaults: {},
    templates: {
      Shell: DummyComp,
      Home: DummyComp,
      Single: DummyComp,
      Page: DummyComp,
      Archive: DummyComp,
      Search: DummyComp,
      NotFound: DummyComp,
    },
  };
}

function buildTestPlugin(overrides: Partial<ValdevraPlugin['manifest']>): ValdevraPlugin {
  return {
    manifest: {
      id: 'responsive-test-plugin',
      name: 'Responsive Test Plugin',
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test Suite',
      description: 'Validates responsive plugin contract compliance.',
      permissions: ['ui:slots'],
      ...overrides,
    },
    onActivate: () => undefined,
  };
}

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('Responsive Theme & Plugin Contract', () => {
  it('validates compliant responsive contracts via ResponsiveContractSchema', () => {
    const valid = ResponsiveContractSchema.safeParse({
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'drawer',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    });
    expect(valid.success).toBe(true);

    const badMinWidth = ResponsiveContractSchema.safeParse({
      supportedViewports: ['mobile', 'tablet', 'desktop'],
      fluidLayout: true,
      minViewportPx: 120,
    });
    expect(badMinWidth.success).toBe(false);

    const emptyViewports = ResponsiveContractSchema.safeParse({
      supportedViewports: [],
      fluidLayout: true,
    });
    expect(emptyViewports.success).toBe(false);
  });

  it('passes compliance check for a theme declaring full fluid multi-viewport support', () => {
    const theme = buildTestTheme({
      responsive: {
        supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
        fluidLayout: true,
        mobileNavigation: 'drawer',
        touchFriendly: true,
        containerQueries: true,
        minViewportPx: 320,
      },
    });
    const report = checkThemeCompliance(theme);
    expect(report.valid).toBe(true);
    const item = report.items.find((i) => i.id === 'responsive-contract');
    expect(item?.status).toBe('pass');
  });

  it('warns on legacy themes omitting responsive metadata and fails non-fluid or non-mobile themes', () => {
    const legacyReport = checkThemeCompliance(buildTestTheme({}));
    expect(legacyReport.valid).toBe(true);
    expect(legacyReport.items.find((i) => i.id === 'responsive-contract')?.status).toBe('warn');

    const nonFluidReport = checkThemeCompliance(
      buildTestTheme({
        responsive: {
          supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
          fluidLayout: false,
        },
      })
    );
    expect(nonFluidReport.valid).toBe(false);
    expect(nonFluidReport.items.find((i) => i.id === 'responsive-contract')?.status).toBe('fail');

    const desktopOnlyReport = checkThemeCompliance(
      buildTestTheme({
        responsive: {
          supportedViewports: ['desktop'],
          fluidLayout: true,
        },
      })
    );
    expect(desktopOnlyReport.valid).toBe(false);
    expect(desktopOnlyReport.items.find((i) => i.id === 'responsive-contract')?.status).toBe('fail');
  });

  it('passes compliance check for responsive plugins and warns on omitted metadata', () => {
    const pluginWithContract = buildTestPlugin({
      responsive: {
        supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
        fluidLayout: true,
        mobileNavigation: 'scrollable-tabs',
        touchFriendly: true,
        containerQueries: true,
        minViewportPx: 320,
      },
    });
    expect(PluginManifestSchema.safeParse(pluginWithContract.manifest).success).toBe(true);
    const passReport = checkPluginCompliance(pluginWithContract);
    expect(passReport.valid).toBe(true);
    expect(passReport.items.find((i) => i.id === 'responsive-contract')?.status).toBe('pass');

    const legacyPluginReport = checkPluginCompliance(buildTestPlugin({}));
    expect(legacyPluginReport.valid).toBe(true);
    expect(legacyPluginReport.items.find((i) => i.id === 'responsive-contract')?.status).toBe('warn');

    const nonFluidPluginReport = checkPluginCompliance(
      buildTestPlugin({
        responsive: {
          supportedViewports: ['mobile', 'tablet', 'desktop'],
          fluidLayout: false,
        },
      })
    );
    expect(nonFluidPluginReport.valid).toBe(false);
    expect(nonFluidPluginReport.items.find((i) => i.id === 'responsive-contract')?.status).toBe('fail');
  });

  it('ensures all 11 built-in theme manifests declare valid responsive contracts', () => {
    const manifests = [
      valdevraCoreThemeManifest,
      valdevraEditorialProManifest,
      valdevraCineReviewManifest,
      valdevraSwissGridManifest,
      valdevraMinimalManifest,
      valdevraStoreProManifest,
      valdevraVermilionPressManifest,
      valdevraMidnightInkManifest,
      valdevraObsidianManifest,
      valdevraAtelierSerifManifest,
      valdevraNordicSlateManifest,
    ];

    for (const manifest of manifests) {
      expect(ThemeManifestSchema.safeParse(manifest).success, manifest.id).toBe(true);
      expect(manifest.responsive?.fluidLayout, manifest.id).toBe(true);
      expect(manifest.responsive?.supportedViewports, manifest.id).toEqual(
        expect.arrayContaining(['mobile', 'tablet', 'desktop', 'ultrawide'])
      );
      expect((manifest.responsive?.minViewportPx ?? 999) <= 320, manifest.id).toBe(true);
    }
  });

  it('prevents rigid fixed desktop widths inside src/components/admin TSX files', () => {
    const adminDir = join(process.cwd(), 'src/components/admin');
    const files = collectTsxFiles(adminDir);
    expect(files.length).toBeGreaterThan(10);

    const rigidWidthRe = /(?<![a-z0-9-])w-\[(?:[4-9]\d{2}|1\d{3})px\]/g;
    const violations: string[] = [];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      const matches = content.match(rigidWidthRe);
      if (matches) {
        violations.push(`${file}: ${matches.join(', ')}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('defines fluid admin CSS tokens and overflow protection in src/index.css', () => {
    const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('overflow-x: clip');
    expect(css).toContain('[data-valdevra-surface="admin"]');
    expect(css).toContain('clamp(');
    expect(css).toContain('.valdevra-scroll-strip');
    expect(css).toContain('.valdevra-table-scroll');
    expect(css).toContain('.valdevra-slot-region');
  });
});
