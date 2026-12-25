import type {
  IValdevraDataAdapter,
  ValdevraPersistedState,
  ValdevraSiteBackup,
  ValdevraSiteSettings,
} from '@cmsvaldevra/sdk';

export const CURRENT_SCHEMA_VERSION = 1;
const DB_NAME = 'cmsvaldevra_pro_db';
const DB_VERSION = 1;
const STORE_NAME = 'valdevra_state';
const STATE_KEY = 'root';
const LS_KEY = 'cmsvaldevra_pro_state_v1';

// Isolated legacy storage coordinates for automatic one-way first-load migration
const LEGACY_DB_NAME = 'cmsvyeron_pro_db';
const LEGACY_STORE_NAME = 'vyeron_state';
const LEGACY_LS_KEY = 'cmsvyeron_pro_state_v1';

const LEGACY_BUILTIN_ID_MAP: Readonly<Record<string, string>> = {
  'vyeron-core-content': 'valdevra-core-pro',
  'vyeron-core-admin': 'valdevra-core-pro',
  'valdevra-core-content': 'valdevra-core-pro',
  'valdevra-core-admin': 'valdevra-core-pro',
  'vyeron-analytics-widget': 'valdevra-analytics-widget',
  'vyeron-announcement-bar': 'valdevra-announcement-bar',
  'vyeron-author-bio': 'valdevra-author-bio',
  'vyeron-content-guard': 'valdevra-content-guard',
  'vyeron-newsletter-cta': 'valdevra-newsletter-cta',
  'vyeron-reading-time': 'valdevra-reading-time',
  'vyeron-schema-jsonld': 'valdevra-schema-jsonld',
  'vyeron-seo-pro': 'valdevra-seo-pro',
  'vyeron-social-share': 'valdevra-social-share',
  'vyeron-table-of-contents': 'valdevra-table-of-contents',
  'vyeron-atelier-serif': 'valdevra-atelier-serif',
  'vyeron-core-theme': 'valdevra-core-theme',
  'vyeron-editorial-pro': 'valdevra-editorial-pro',
  'vyeron-midnight-ink': 'valdevra-midnight-ink',
  'vyeron-minimal': 'valdevra-minimal',
  'vyeron-nordic-slate': 'valdevra-nordic-slate',
  'vyeron-obsidian': 'valdevra-obsidian',
  'vyeron-swiss-grid': 'valdevra-swiss-grid',
  'vyeron-vermilion-press': 'valdevra-vermilion-press',
};

export function remapLegacyExtensionId(id: string): string {
  return LEGACY_BUILTIN_ID_MAP[id] ?? id;
}

function remapLegacyIdArray(list: readonly string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  return Array.from(new Set(list.map((id) => remapLegacyExtensionId(id))));
}

function remapLegacyRecordKeys<T>(rec: Record<string, T> | undefined): Record<string, T> {
  if (!rec || typeof rec !== 'object') return {};
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(rec)) {
    const mapped = remapLegacyExtensionId(key);
    if (mapped === key || !(mapped in next)) {
      next[mapped] = value;
    }
  }
  return next;
}

function mergeMigratedPluginSettings(
  rec: Record<string, Record<string, unknown>> | undefined
): Record<string, Record<string, unknown>> {
  if (!rec || typeof rec !== 'object') return {};
  const legacyCoreMerged: Record<string, unknown> = {
    ...(rec['vyeron-core-content'] ?? {}),
    ...(rec['vyeron-core-admin'] ?? {}),
    ...(rec['valdevra-core-content'] ?? {}),
    ...(rec['valdevra-core-admin'] ?? {}),
    ...(rec['valdevra-core-pro'] ?? {}),
  };
  const next = remapLegacyRecordKeys(rec);
  if (Object.keys(legacyCoreMerged).length > 0) {
    next['valdevra-core-pro'] = legacyCoreMerged;
  }
  return next;
}

function remapLegacyLibraryMap(
  map: Record<string, string[]> | undefined
): Record<string, string[]> {
  if (!map || typeof map !== 'object') return {};
  const next: Record<string, string[]> = {};
  for (const [uid, list] of Object.entries(map)) {
    next[uid] = remapLegacyIdArray(list);
  }
  return next;
}

function normalizeLegacySiteSettings(
  incoming: Partial<ValdevraSiteSettings> | undefined,
  seedSettings: ValdevraSiteSettings
): ValdevraSiteSettings {
  const merged: ValdevraSiteSettings = { ...seedSettings, ...(incoming ?? {}) };
  if (merged.siteTitle === 'Vyeron Editorial') {
    merged.siteTitle = 'Valdevra Editorial';
  }
  return merged;
}

export function migrateLegacyBackupPayload(backup: ValdevraSiteBackup): ValdevraSiteBackup {
  return {
    ...backup,
    activeThemeId: remapLegacyExtensionId(backup.activeThemeId),
    enabledPlugins: remapLegacyIdArray(backup.enabledPlugins),
    enabledCorePlugins: Array.isArray(backup.enabledCorePlugins)
      ? Array.from(new Set(backup.enabledCorePlugins))
      : [],
    coreLinkedModules: Array.isArray(backup.coreLinkedModules)
      ? Array.from(new Set(backup.coreLinkedModules))
      : [],
    siteSettings: {
      ...backup.siteSettings,
      siteTitle:
        backup.siteSettings.siteTitle === 'Vyeron Editorial'
          ? 'Valdevra Editorial'
          : backup.siteSettings.siteTitle,
    },
    pluginSettings: mergeMigratedPluginSettings(backup.pluginSettings),
    themeCustomizers: remapLegacyRecordKeys(backup.themeCustomizers),
    themeLinkedPlugins: backup.themeLinkedPlugins
      ? remapLegacyLibraryMap(backup.themeLinkedPlugins)
      : undefined,
    userPluginLibrary: backup.userPluginLibrary
      ? remapLegacyLibraryMap(backup.userPluginLibrary)
      : undefined,
    userHiddenPlugins: backup.userHiddenPlugins
      ? remapLegacyLibraryMap(backup.userHiddenPlugins)
      : undefined,
    userThemeLibrary: backup.userThemeLibrary
      ? remapLegacyLibraryMap(backup.userThemeLibrary)
      : undefined,
    activeDashboardThemeId: backup.activeDashboardThemeId,
    previousDashboardThemeId: backup.previousDashboardThemeId,
    userDashboardThemeLibrary: backup.userDashboardThemeLibrary,
    dashboardThemeConfigs: backup.dashboardThemeConfigs,
    dashboardThemeLinkedPlugins: backup.dashboardThemeLinkedPlugins,
    dashboardPreferences: backup.dashboardPreferences,
  };
}

export function createSeedState(): ValdevraPersistedState {
  const baseMs = Date.now();
  const now = new Date(baseMs).toISOString();
  const ts = (offsetMinutes: number) => new Date(baseMs + offsetMinutes * 60_000).toISOString();

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    seeded: true,
    activeThemeId: 'valdevra-cine-review',
    activeUserId: 'user-superadmin',
    enabledPlugins: [
      'valdevra-core-pro',
      'valdevra-seo-pro',
      'valdevra-analytics-widget',
      'valdevra-dash-snapshot-studio',
      'valdevra-ai-agent-development-platform',
      'valdevra-social-master',
      'valdevra-loading-page',
      'valdevra-return-to-project',
    ],
    enabledCorePlugins: [],
    coreLinkedModules: [],
    installedPlugins: [
      'valdevra-core-pro',
      'valdevra-seo-pro',
      'valdevra-analytics-widget',
      'valdevra-dash-snapshot-studio',
      'valdevra-ai-agent-development-platform',
      'valdevra-social-master',
      'valdevra-loading-page',
      'valdevra-return-to-project',
    ],
    userPluginLibrary: {
      'user-superadmin': [
        'valdevra-core-pro',
        'valdevra-seo-pro',
        'valdevra-analytics-widget',
        'valdevra-dash-snapshot-studio',
        'valdevra-ai-agent-development-platform',
        'valdevra-social-master',
        'valdevra-loading-page',
        'valdevra-return-to-project',
      ],
      'user-editor': [
        'valdevra-core-pro',
        'valdevra-seo-pro',
        'valdevra-analytics-widget',
        'valdevra-dash-snapshot-studio',
        'valdevra-ai-agent-development-platform',
        'valdevra-social-master',
        'valdevra-loading-page',
        'valdevra-return-to-project',
      ],
      'user-viewer': [
        'valdevra-core-pro',
        'valdevra-seo-pro',
        'valdevra-analytics-widget',
        'valdevra-dash-snapshot-studio',
        'valdevra-ai-agent-development-platform',
        'valdevra-social-master',
        'valdevra-loading-page',
        'valdevra-return-to-project',
      ],
    },
    userHiddenPlugins: {},
    userThemeLibrary: {
      'user-superadmin': [
        'valdevra-core-theme',
        'valdevra-store-pro',
        'valdevra-cine-review',
        'valdevra-editorial-pro',
        'valdevra-social-network',
        'valdevra-minimal',
        'valdevra-obsidian',
      ],
      'user-editor': [
        'valdevra-core-theme',
        'valdevra-store-pro',
        'valdevra-cine-review',
        'valdevra-editorial-pro',
        'valdevra-social-network',
        'valdevra-minimal',
        'valdevra-obsidian',
      ],
      'user-viewer': [
        'valdevra-core-theme',
        'valdevra-store-pro',
        'valdevra-cine-review',
        'valdevra-editorial-pro',
        'valdevra-social-network',
        'valdevra-minimal',
        'valdevra-obsidian',
      ],
    },
    activeDashboardThemeId: 'dashboard-classic-cms',
    previousDashboardThemeId: 'dashboard-classic-cms',
    userDashboardThemeLibrary: {
      'user-superadmin': [
        'dashboard-classic-cms',
        'dashboard-enterprise-admin',
        'dashboard-editorial-studio',
      ],
      'user-editor': [
        'dashboard-classic-cms',
        'dashboard-editorial-studio',
      ],
      'user-viewer': [
        'dashboard-classic-cms',
      ],
    },
    dashboardThemeConfigs: {},
    dashboardThemeLinkedPlugins: {},
    dashboardPreferences: {},
    siteSettings: {
      siteTitle: 'Valdevra Editorial',
      tagline: 'Modular publishing powered by a frozen microkernel architecture.',
      defaultLocale: 'en',
      postsPerPage: 10,
      maintenanceMode: false,
      submenuLayout: 'accordion',
    },
    externalPluginPackages: [],
    externalThemePackages: [],
    externalApis: [],
    pluginVersions: {},
    contentTypes: [],
    entries: [
      {
        id: 'entry-home',
        typeId: 'page',
        title: 'Designing Systems That Endure',
        slug: '/',
        status: 'published',
        publishedAt: now,
        authorId: 'user-superadmin',
        fields: {
          excerpt:
            'An independent studio and editorial platform exploring modular software architecture, Swiss typography, and durable digital publishing.',
          featuredImage: '/assets/images/hero_editorial_studio.jpg',
          seoTitle: 'Valdevra Editorial — Modular Publishing Architecture',
          seoDescription:
            'Explore modern content engineering, plugin isolation, and hot-swappable editorial themes built on ValdevraCMS Pro.',
          focusKeyword: 'modular publishing',
        },
        blocks: [
          {
            id: 'blk-home-1',
            type: 'heading',
            data: { level: 2, text: 'Built on an Immutable SDK Boundary' },
          },
          {
            id: 'blk-home-2',
            type: 'paragraph',
            data: {
              text: 'Every layout, content schema, editor block, and analytics widget on this site runs through a frozen @cmsvaldevra/sdk contract. Themes can be swapped live without touching content, and plugins clean up every registration automatically upon deactivation.',
            },
          },
          {
            id: 'blk-home-3',
            type: 'image',
            data: {
              url: '/assets/images/media_typography_craft.jpg',
              alt: 'Open Swiss grid typography design book on stone table',
              caption: 'Typography & Grid Systems — Modular layout study',
            },
          },
          {
            id: 'blk-home-4',
            type: 'quote',
            data: {
              text: 'Stability comes not from restricting what extensions can build, but from isolating how they register and tear down.',
              citation: 'ValdevraCMS Pro Architecture Notes',
            },
          },
        ],
        i18n: {
          fr: {
            title: 'Concevoir des Systèmes Durables',
            fields: {
              excerpt:
                'Un studio indépendant explorant l’architecture logicielle modulaire et la typographie éditoriale.',
            },
          },
          es: {
            title: 'Diseñar Sistemas Que Perduran',
            fields: {
              excerpt:
                'Un estudio independiente que explora la arquitectura modular y la publicación digital duradera.',
            },
          },
        },
        revisions: [
          {
            id: 'rev-home-1',
            entryId: 'entry-home',
            version: 1,
            title: 'Designing Systems That Endure',
            slug: '/',
            status: 'published',
            fields: {
              excerpt: 'Initial seeded editorial homepage.',
              featuredImage: '/assets/images/hero_editorial_studio.jpg',
            },
            blocks: [
              {
                id: 'blk-home-1',
                type: 'heading',
                data: { level: 2, text: 'Built on an Immutable SDK Boundary' },
              },
            ],
            authorId: 'user-superadmin',
            note: 'Initial seed publication',
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'entry-about',
        typeId: 'page',
        title: 'About the Architecture',
        slug: '/about',
        status: 'published',
        publishedAt: now,
        authorId: 'user-superadmin',
        fields: {
          excerpt:
            'How ValdevraCMS Pro separates its microkernel core from every plugin, theme, and content workflow.',
          featuredImage: '/assets/images/media_architecture_concrete.jpg',
          seoTitle: 'About — ValdevraCMS Pro Microkernel Architecture',
          seoDescription:
            'Learn how DisposalRegistry, capability proxies, and scoped theme tokens keep publishing resilient.',
          focusKeyword: 'microkernel',
        },
        blocks: [
          {
            id: 'blk-about-1',
            type: 'heading',
            data: { level: 2, text: 'Six Safeguards for Zero-Regression Extensions' },
          },
          {
            id: 'blk-about-2',
            type: 'paragraph',
            data: {
              text: 'Traditional content management systems tangle core rendering with extension hooks. ValdevraCMS Pro enforces strict capability permissions via frozen API proxies, tracks every hook and route in a DisposalRegistry, and wraps every UI slot in an error boundary.',
            },
          },
          {
            id: 'blk-about-3',
            type: 'list',
            data: {
              style: 'ordered',
              items: [
                'Frozen @cmsvaldevra/sdk boundary with SemVer validation',
                'Transactional activation rollback on partial failures',
                'Strict CSS surface isolation between Admin and Frontend',
                'Isolated hook execution with recursion depth limits',
              ],
            },
          },
          {
            id: 'blk-about-4',
            type: 'image',
            data: {
              url: '/assets/images/media_architecture_concrete.jpg',
              alt: 'Contemporary architectural gallery hallway with geometric daylight shadows',
              caption: 'Structural clarity — Spatial rhythm and contrast',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'entry-post-1',
        typeId: 'post',
        title: 'Swiss Grid Systems in Modern Web Publishing',
        slug: '/posts/swiss-grid-systems',
        status: 'published',
        publishedAt: now,
        authorId: 'user-superadmin',
        fields: {
          category: 'Typography',
          readTime: '4 min read',
          excerpt:
            'Why mathematical proportion, hairline rules, and deliberate whitespace remain the fastest way to signal authority online.',
          featuredImage: '/assets/images/media_typography_craft.jpg',
          seoTitle: 'Swiss Grid Systems in Modern Web Publishing',
          seoDescription:
            'Applying Josef Müller-Brockmann grid principles to CSS tokens and hot-swappable CMS themes.',
          focusKeyword: 'grid systems',
        },
        blocks: [
          {
            id: 'blk-post1-1',
            type: 'paragraph',
            data: {
              text: 'When a theme switches from a warm editorial canvas to an obsidian studio layout, typography and rhythm carry the identity. By binding theme tokens strictly to [data-valdevra-surface="frontend"], designers gain complete creative freedom without risking administrative workflows.',
            },
          },
          {
            id: 'blk-post1-2',
            type: 'image',
            data: {
              url: '/assets/images/media_typography_craft.jpg',
              alt: 'Open Swiss grid typography design book on a stone table',
              caption: 'Grid discipline translates cleanly into CSS custom properties',
            },
          },
          {
            id: 'blk-post1-3',
            type: 'code',
            data: {
              language: 'typescript',
              code: `import { API_VERSION, type ValdevraPlugin } from '@cmsvaldevra/sdk';\n\nexport const customPlugin: ValdevraPlugin = {\n  manifest: {\n    id: 'editorial-reading-time',\n    name: 'Reading Time Estimator',\n    version: '1.0.0',\n    apiVersion: API_VERSION,\n    author: 'Studio Valdevra',\n    description: 'Computes reading duration on content save.',\n    permissions: ['hooks:read'],\n  },\n  onActivate(api) {\n    api.hooks.addFilter('frontend:renderMeta', (meta) => meta);\n  },\n};`,
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'entry-post-2',
        typeId: 'post',
        title: 'Building Fault-Isolated Plugin Slots',
        slug: '/posts/fault-isolated-plugin-slots',
        status: 'published',
        publishedAt: now,
        authorId: 'user-editor',
        fields: {
          category: 'Engineering',
          readTime: '5 min read',
          excerpt:
            'How Error Boundaries and DisposalRegistries prevent a single buggy extension from taking down your entire editorial site.',
          featuredImage: '/assets/images/media_architecture_concrete.jpg',
          seoTitle: 'Building Fault-Isolated Plugin Slots — ValdevraCMS Pro',
          seoDescription:
            'A deep dive into standardized ValdevraSlot contracts and one-click plugin recovery.',
          focusKeyword: 'plugin slots',
        },
        blocks: [
          {
            id: 'blk-post2-1',
            type: 'paragraph',
            data: {
              text: 'In legacy CMS ecosystems, a throwing widget inside a footer can blank out an entire homepage. ValdevraCMS Pro wraps every slot registration in a dedicated ValdevraErrorBoundary with immediate plugin attribution and recovery.',
            },
          },
          {
            id: 'blk-post2-2',
            type: 'divider',
            data: {},
          },
          {
            id: 'blk-post2-3',
            type: 'quote',
            data: {
              text: 'Every extension is untrusted until proven compliant at boot and isolated at render time.',
              citation: 'Valdevra Kernel Specification',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'entry-review-game-1',
        typeId: 'post',
        title: 'Chrono Meridian: Echoes of Glass',
        slug: '/posts/chrono-meridian-echoes-of-glass',
        status: 'published',
        publishedAt: ts(6),
        authorId: 'user-superadmin',
        fields: {
          category: 'Games',
          readTime: '8 min read',
          excerpt:
            'A razor-sharp sci-fi action RPG blending time-bending melee combat, luminous neon-noir cities, and one of the boldest orchestral synth scores of the decade.',
          featuredImage: '/assets/images/review_game_cyber_odyssey.jpg',
          seoTitle: 'Chrono Meridian: Echoes of Glass Review (9.4/10) — Best Key Deals',
          seoDescription:
            'Full 60-hour playthrough review of Chrono Meridian with aspect ratings, gameplay clip, and verified multi-store affiliate prices.',
          focusKeyword: 'Chrono Meridian review',
          reviewEnabled: true,
          reviewNiche: 'games',
          reviewAutoScore: true,
          reviewScore: 9.4,
          reviewVerdictTitle: 'Essential',
          reviewBadgeLabel: "Editor's Choice",
          reviewVerdictSummary:
            'Chrono Meridian nails every pillar of modern action RPG design—kinetic combat that rewards mastery, breathtaking vertical worldbuilding, and 45+ hours of tightly paced intrigue.',
          releaseYear: '2026',
          coverImageSource: 'default-image',
          videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          videoTitle: 'Official 4K Gameplay Breakdown & Combat Guide',
          videoRole: 'Gameplay Review',
          videoDuration: '14:22',
          affiliateUrl: 'https://store.steampowered.com/',
          affiliateStoreName: 'Steam Official Partner',
          affiliatePrice: '$59.99',
          affiliateOriginalPrice: '$69.99',
          affiliateCouponCode: 'VALDEVRA15',
          headerImageClickable: true,
          showHeaderScoreCircle: true,
          showHeaderAffiliateButton: true,
          reviewAspects: [
            { label: 'Gameplay', score: 9.6, note: 'Fluid parry-and-rewind combat loop at 120 FPS.' },
            { label: 'Graphics & Art', score: 9.5, note: 'Ray-traced rain reflections and crisp HDR lighting.' },
            { label: 'Story & World', score: 9.2, note: 'Branching factions with consequential endings.' },
            { label: 'Audio & Score', score: 9.4, note: 'Adaptive analog synth soundtrack mixed in Atmos.' },
            { label: 'Value & Replay', score: 9.3, note: '45h main campaign plus New Game+ trials.' },
          ],
          reviewPros: [
            'Responsive time-rewind combat feels exhilarating from hour one to endgame',
            'Dense multi-tier cyberpunk architecture with zero loading corridors',
            'Rock-solid 60/120 FPS performance modes on desktop GPUs and consoles',
            'Meaningful side quests that reshape district lighting and dialogue',
          ],
          reviewCons: [
            'Path-traced Ultra preset demands high-VRAM graphics cards',
            'Inventory comparison view takes a few hours to master',
          ],
          reviewSpecs: [
            { label: 'Platforms', value: 'PC, PS5, Xbox X|S' },
            { label: 'Genre', value: 'Sci-Fi Action RPG' },
            { label: 'Release Year', value: '2026' },
            { label: 'Playtime', value: '45–70 Hours' },
          ],
          affiliateOffers: [
            {
              store: 'Steam Official',
              price: '$59.99',
              originalPrice: '$69.99',
              url: 'https://store.steampowered.com/',
              label: 'Buy Key',
              highlight: true,
            },
            {
              store: 'GOG DRM-Free',
              price: '$62.99',
              originalPrice: '$69.99',
              url: 'https://www.gog.com/',
              label: 'Visit GOG',
            },
            {
              store: 'PlayStation Store',
              price: '$69.99',
              url: 'https://store.playstation.com/',
              label: 'PS5 Edition',
            },
          ],
        },
        blocks: [
          {
            id: 'blk-rg1-1',
            type: 'heading',
            data: { level: 2, text: 'Precision Combat Powered by Time Control' },
          },
          {
            id: 'blk-rg1-2',
            type: 'paragraph',
            data: {
              text: 'Few action RPGs balance style with tactical clarity as effortlessly as Chrono Meridian. Every encounter encourages aggressive positioning: parrying fills your resonance gauge, unlocking a three-second localized rewind that lets you dodge lethal barrages while preserving your own combo multiplier.',
            },
          },
          {
            id: 'blk-rg1-3',
            type: 'quote',
            data: {
              text: 'Every skyline leap and deflected plasma arc feels engineered with the precision of a classic arcade masterpiece.',
              citation: 'Valdevra Review Lab · 60-Hour Playthrough',
            },
          },
          {
            id: 'blk-rg1-4',
            type: 'heading',
            data: { level: 2, text: 'Visual Craft & Buying Advice' },
          },
          {
            id: 'blk-rg1-5',
            type: 'paragraph',
            data: {
              text: 'Tested across 4K OLED panels, HDR highlights pop cleanly against deep wet-asphalt shadows. If you are shopping for a PC key, the verified partner offers at the bottom of this review save up to 14% off launch MSRP—and remember to apply code VALDEVRA15 at checkout where supported.',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: ts(6),
        updatedAt: ts(6),
      },
      {
        id: 'entry-review-tech-1',
        typeId: 'post',
        title: 'AetherBook X16 OLED Studio',
        slug: '/posts/aetherbook-x16-oled-studio',
        status: 'published',
        publishedAt: ts(5),
        authorId: 'user-superadmin',
        fields: {
          category: 'Electronics',
          readTime: '7 min read',
          excerpt:
            'A whisper-quiet 16-inch creator workstation pairing a factory-calibrated 240Hz tandem OLED display with 15-hour battery stamina.',
          featuredImage: '/assets/images/review_tech_oled_laptop.jpg',
          seoTitle: 'AetherBook X16 OLED Studio Review (9.2/10) — Lab Benchmarks & Deals',
          seoDescription:
            'Color accuracy, thermal acoustics, video export benchmarks, and verified partner pricing for the AetherBook X16 OLED Studio.',
          focusKeyword: 'AetherBook X16 review',
          reviewEnabled: true,
          reviewNiche: 'electronics',
          articleFormat: 'product',
          reviewAutoScore: true,
          reviewScore: 9.2,
          reviewVerdictTitle: 'Essential',
          reviewBadgeLabel: 'Best Creator Laptop',
          reviewVerdictSummary:
            'Milled from a single billet of anodized aluminum, the AetherBook X16 delivers desktop-class 4K timeline scrubbing alongside one of the sharpest OLED screens we have measured.',
          releaseYear: '2026',
          coverImageSource: 'default-image',
          videoUrl: 'https://www.youtube.com/watch?v=LXb3EKWsInQ',
          videoTitle: 'Hands-On Lab Demo & 4K Export Test',
          videoRole: 'Hands-On Demo',
          videoDuration: '11:08',
          affiliateUrl: 'https://www.amazon.com/',
          affiliateStoreName: 'Direct Hardware Partner',
          affiliatePrice: '$2,199',
          affiliateOriginalPrice: '$2,499',
          affiliateCouponCode: 'STUDIO100',
          headerImageClickable: true,
          showHeaderScoreCircle: true,
          showHeaderAffiliateButton: true,
          reviewAspects: [
            { label: 'Build Quality', score: 9.5, note: 'Zero chassis flex, crisp magnetic hinge.' },
            { label: 'Performance', score: 9.3, note: 'Sustained 95W CPU/GPU load without throttling.' },
            { label: 'Display / I/O', score: 9.7, note: '100% DCI-P3, Delta-E 0.6, dual Thunderbolt 5.' },
            { label: 'Battery & Thermal', score: 8.9, note: '14.5h web endurance; quiet 34 dBA fans.' },
            { label: 'Price Value', score: 8.6, note: 'Premium MSRP offset by frequent $300 discounts.' },
          ],
          reviewPros: [
            'Reference-grade 240Hz tandem OLED with true 1,000-nit HDR peaks',
            'Full-size UHS-II SD card reader plus HDMI 2.1 and two Thunderbolt 5 ports',
            'Vapor-chamber cooling stays remarkably quiet during 3D renders',
          ],
          reviewCons: [
            'Memory is soldered—order 32GB or 64GB up front',
            'Matte display option costs extra on select configurations',
          ],
          reviewSpecs: [
            { label: 'Chipset', value: '16-Core Ultra Pro' },
            { label: 'Display', value: '16" 3.2K 240Hz OLED' },
            { label: 'Battery', value: '99.9 Wh (15h)' },
            { label: 'Warranty', value: '2-Year Studio Care' },
          ],
          affiliateOffers: [
            {
              store: 'Amazon Partner',
              price: '$2,199',
              originalPrice: '$2,499',
              url: 'https://www.amazon.com/',
              label: 'Shop Deal',
              highlight: true,
            },
            {
              store: 'B&H Photo Video',
              price: '$2,249',
              originalPrice: '$2,499',
              url: 'https://www.bhphotovideo.com/',
              label: 'View Bundle',
            },
          ],
        },
        blocks: [
          {
            id: 'blk-rt1-1',
            type: 'heading',
            data: { level: 2, text: 'Tandem OLED Clarity Built for Grading & Code' },
          },
          {
            id: 'blk-rt1-2',
            type: 'paragraph',
            data: {
              text: 'Colorists and software engineers rarely agree on laptop panels, yet the AetherBook X16 satisfies both. Subpixel sharpness eliminates text fringing in code editors, while dual-stack OLED emitters push bright daytime visibility past 650 nits SDR without sacrificing pitch-black contrast.',
            },
          },
          {
            id: 'blk-rt1-3',
            type: 'paragraph',
            data: {
              text: 'In our 20-minute sustained DaVinci Resolve export loop, chassis surface temperatures peaked at a comfortable 41°C near the keyboard deck. Paired with the $300 launch rebate below, it leads our 2026 creator workstation leaderboard.',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: ts(5),
        updatedAt: ts(5),
      },
      {
        id: 'entry-review-movie-1',
        typeId: 'post',
        title: 'Solar Horizon',
        slug: '/posts/solar-horizon-film-review',
        status: 'published',
        publishedAt: ts(4),
        authorId: 'user-editor',
        fields: {
          category: 'Movies',
          readTime: '6 min read',
          excerpt:
            'An awe-inspiring large-format space odyssey anchored by intimate human drama, practical orbital miniatures, and thundering 70mm sound design.',
          featuredImage: '/assets/images/review_movie_solar_horizon.jpg',
          seoTitle: 'Solar Horizon Movie Review (9.1/10) — Trailer & 4K Streaming Guide',
          seoDescription:
            'Spoiler-free critic review of Solar Horizon with official Vimeo trailer, cinematography rating breakdown, and 4K UHD streaming links.',
          focusKeyword: 'Solar Horizon movie review',
          reviewEnabled: true,
          reviewNiche: 'movies',
          articleFormat: 'movie',
          reviewAutoScore: true,
          reviewScore: 9.1,
          reviewVerdictTitle: 'Essential',
          reviewBadgeLabel: 'Must-Watch 4K',
          reviewVerdictSummary:
            'Solar Horizon commands the biggest screen and loudest sound system you can find—a rare science-fiction epic whose emotional heartbeat matches its staggering cosmic scale.',
          releaseYear: '2026',
          coverImageSource: 'default-image',
          videoUrl: 'https://vimeo.com/76979871',
          videoTitle: 'Official IMAX 4K Theatrical Trailer',
          videoRole: 'Official Trailer',
          videoDuration: '02:44',
          affiliateUrl: 'https://tv.apple.com/',
          affiliateStoreName: 'Apple TV 4K Dolby Vision',
          affiliatePrice: '$14.99',
          affiliateOriginalPrice: '$19.99',
          headerImageClickable: true,
          showHeaderScoreCircle: true,
          showHeaderAffiliateButton: true,
          reviewAspects: [
            { label: 'Direction', score: 9.3, note: 'Patient, tactile tension across every act.' },
            { label: 'Acting & Cast', score: 9.0, note: 'Grounded lead performances carry quiet scenes.' },
            { label: 'Screenplay', score: 8.6, note: 'Smart hard sci-fi with a brisk third act.' },
            { label: 'Cinematography', score: 9.6, note: 'Photographed on 65mm with practical lighting.' },
            { label: 'Sound Design', score: 9.2, note: 'Reference-tier Atmos dynamics and silence.' },
          ],
          reviewPros: [
            'Hypnotic 65mm desert and orbital photography that rewards HDR viewing',
            'Restrained, deeply humane lead performance avoids melodrama',
            'Visceral contrast between vacuum silence and roaring engine burns',
          ],
          reviewCons: [
            'Two secondary plotlines wrap slightly too fast in the finale',
            'Best experienced on a calibrated TV rather than a phone screen',
          ],
          reviewSpecs: [
            { label: 'Director', value: 'Soren Halvorsen' },
            { label: 'Runtime', value: '148 Minutes' },
            { label: 'Release Year', value: '2026' },
            { label: 'Format', value: '4K Dolby Vision / Atmos' },
          ],
          affiliateOffers: [
            {
              store: 'Apple TV 4K',
              price: '$14.99',
              originalPrice: '$19.99',
              url: 'https://tv.apple.com/',
              label: 'Stream 4K',
              highlight: true,
            },
            {
              store: 'Prime Video UHD',
              price: '$16.99',
              originalPrice: '$19.99',
              url: 'https://www.primevideo.com/',
              label: 'Watch UHD',
            },
          ],
        },
        blocks: [
          {
            id: 'blk-rm1-1',
            type: 'heading',
            data: { level: 2, text: 'Scale Measured in Human Breath' },
          },
          {
            id: 'blk-rm1-2',
            type: 'paragraph',
            data: {
              text: 'Rather than burying its crew under weightless CGI debris, Solar Horizon shoots real dust, molten lens flares, and hand-built station corridors. That physical authenticity turns even a routine docking maneuver into white-knuckle cinema.',
            },
          },
          {
            id: 'blk-rm1-3',
            type: 'paragraph',
            data: {
              text: 'For home viewers, the Dolby Vision streaming master preserves rich amber highlights across the desert launch sequence and deep inky starfields without macroblocking.',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: ts(4),
        updatedAt: ts(4),
      },
      {
        id: 'entry-review-camera-1',
        typeId: 'post',
        title: 'KinoFrame FX-C Full-Frame',
        slug: '/posts/kinoframe-fx-c-camera-review',
        status: 'published',
        publishedAt: ts(3),
        authorId: 'user-superadmin',
        fields: {
          category: 'Cameras',
          readTime: '6 min read',
          excerpt:
            'A compact cinema-hybrid body packing internal 4K 120p 10-bit RAW, dual-base ISO low-light mastery, and active cooling for solo filmmakers.',
          featuredImage: '/assets/images/review_camera_cinema_rig.jpg',
          seoTitle: 'KinoFrame FX-C Camera Review & Setup Tutorial (9.0/10)',
          seoDescription:
            'Field test, custom LUT tutorial video, autofocus review, and verified kit deals for the KinoFrame FX-C Full-Frame camera.',
          focusKeyword: 'KinoFrame FX-C review',
          reviewEnabled: true,
          reviewNiche: 'cameras',
          articleFormat: 'tutorial',
          reviewAutoScore: true,
          reviewScore: 9.0,
          reviewVerdictTitle: 'Essential',
          reviewBadgeLabel: 'Top Hybrid Rig',
          reviewVerdictSummary:
            'Built for creators who move straight from handheld documentary work to studio affiliate shoots, the FX-C never overheats and renders filmic skin tones straight out of camera.',
          releaseYear: '2026',
          coverImageSource: 'default-image',
          videoUrl: 'https://youtu.be/YE7VzlLtp-4',
          videoTitle: 'Field Footage & Creator Setup Tutorial',
          videoRole: 'Sample Footage & Review',
          videoDuration: '16:05',
          affiliateUrl: 'https://www.bhphotovideo.com/',
          affiliateStoreName: 'B&H Authorized Dealer',
          affiliatePrice: '$1,899',
          affiliateOriginalPrice: '$2,099',
          headerImageClickable: true,
          showHeaderScoreCircle: true,
          showHeaderAffiliateButton: true,
          reviewAspects: [
            { label: 'Image Quality', score: 9.3, note: '15+ stops dynamic range in Log profile.' },
            { label: 'Autofocus', score: 9.1, note: 'Tenacious eye-tracking in dim neon scenes.' },
            { label: 'Video Specs', score: 9.4, note: 'Uncropped 4K60 and internal 10-bit 4:2:2.' },
            { label: 'Ergonomics', score: 8.6, note: 'Deep grip; top tally lamp is super useful.' },
            { label: 'Lens Value', score: 8.7, note: 'Huge ecosystem of fast third-party primes.' },
          ],
          reviewPros: [
            'Silent internal fan allows unlimited 4K60 recording indoors or outdoors',
            'Clean ISO 12,800 second base opens up handheld night shooting',
            'Customizable LUT preview directly on the articulating flip screen',
          ],
          reviewCons: [
            'No mechanical shutter for high-speed flash photography',
            'Single CFexpress Type A slot alongside UHS-II SD',
          ],
          reviewSpecs: [
            { label: 'Sensor', value: 'Full-Frame BSI CMOS' },
            { label: 'Video Max', value: '4K 120p 10-bit RAW' },
            { label: 'Mount', value: 'Full-Frame E-Type' },
            { label: 'Body Weight', value: '615g' },
          ],
          affiliateOffers: [
            {
              store: 'B&H Photo Video',
              price: '$1,899',
              originalPrice: '$2,099',
              url: 'https://www.bhphotovideo.com/',
              label: 'Shop Body',
              highlight: true,
            },
            {
              store: 'Adorama Pro',
              price: '$1,949',
              originalPrice: '$2,099',
              url: 'https://www.adorama.com/',
              label: 'View Kit',
            },
          ],
        },
        blocks: [
          {
            id: 'blk-rc1-1',
            type: 'heading',
            data: { level: 2, text: 'Quick-Start Exposure & Log Profile Guide' },
          },
          {
            id: 'blk-rc1-2',
            type: 'paragraph',
            data: {
              text: 'Shoot at ISO 800 in bright studio light and switch directly to ISO 12,800 after dusk to keep noise floors razor clean. Expose skin tones +0.7 EV over middle gray with the built-in Rec.709 monitoring LUT enabled.',
            },
          },
          {
            id: 'blk-rc1-3',
            type: 'list',
            data: {
              style: 'ordered',
              items: [
                'Set recording codec to 4K 24p/60p 10-bit 4:2:2 All-I for smooth editing',
                'Enable Active Stabilization for handheld b-roll without a gimbal',
                'Map the front tally button to False Color for instant exposure checks',
              ],
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: ts(3),
        updatedAt: ts(3),
      },
      {
        id: 'entry-review-audio-1',
        typeId: 'post',
        title: 'Monolith Planar-7 Reference',
        slug: '/posts/monolith-planar-7-review',
        status: 'published',
        publishedAt: ts(2),
        authorId: 'user-editor',
        fields: {
          category: 'Audio',
          readTime: '5 min read',
          excerpt:
            'Open-back planar magnetic headphones with cavernous stereo imaging, supple perforated lambskin pads, and effortlessly textured sub-bass.',
          featuredImage: '/assets/images/review_audio_studio_headphones.jpg',
          seoTitle: 'Monolith Planar-7 Reference Headphones Review (8.9/10)',
          seoDescription:
            'Acoustic sound test, comfort evaluation, amp pairing advice, and best studio deals for Monolith Planar-7.',
          focusKeyword: 'Monolith Planar-7 review',
          reviewEnabled: true,
          reviewNiche: 'audio',
          articleFormat: 'product',
          reviewAutoScore: true,
          reviewScore: 8.9,
          reviewVerdictTitle: 'Superb',
          reviewBadgeLabel: 'Audiophile Pick',
          reviewVerdictSummary:
            'Rarely does a sub-$700 planar headphone resolve vocal transients and spatial reverb tails with this much poise—and at 32 ohms, even compact DAC dongles drive it gracefully.',
          releaseYear: '2026',
          coverImageSource: 'default-image',
          videoUrl: 'https://www.dailymotion.com/video/x84sh87',
          videoTitle: 'Frequency Response & Soundstage Breakdown',
          videoRole: 'Sound Test & Review',
          videoDuration: '09:34',
          affiliateUrl: 'https://www.sweetwater.com/',
          affiliateStoreName: 'Sweetwater Studio Deals',
          affiliatePrice: '$649',
          affiliateOriginalPrice: '$799',
          affiliateCouponCode: 'HIFI50',
          headerImageClickable: true,
          showHeaderScoreCircle: true,
          showHeaderAffiliateButton: true,
          reviewAspects: [
            { label: 'Sound Clarity', score: 9.2, note: 'Neutral midrange with zero treble sibilance.' },
            { label: 'Bass & Staging', score: 9.1, note: 'Linear planar extension down to 18 Hz.' },
            { label: 'Comfort & Fit', score: 8.7, note: 'Suspension strap spreads weight evenly.' },
            { label: 'Connectivity', score: 8.5, note: 'Includes braided 4.4mm balanced & 6.35mm.' },
            { label: 'Value', score: 9.0, note: 'Punches alongside $1,200 reference cans.' },
          ],
          reviewPros: [
            'Fast, articulate planar drivers excel for both film scores and mixing',
            'Easy 32-ohm impedance works smoothly on desktop interfaces and dongles',
            'Magnetic earpads swap in seconds for long-term serviceability',
          ],
          reviewCons: [
            'Open-back design leaks audio—best reserved for quiet rooms',
            'Carrying case is slightly bulky for small backpacks',
          ],
          reviewSpecs: [
            { label: 'Driver Type', value: '98mm Planar Magnetic' },
            { label: 'Impedance', value: '32 Ohms' },
            { label: 'Weight', value: '395g' },
            { label: 'Connection', value: 'Dual 3.5mm / 4.4mm' },
          ],
          affiliateOffers: [
            {
              store: 'Sweetwater',
              price: '$649',
              originalPrice: '$799',
              url: 'https://www.sweetwater.com/',
              label: 'Shop Studio Deal',
              highlight: true,
            },
            {
              store: 'Amazon Audio',
              price: '$679',
              originalPrice: '$799',
              url: 'https://www.amazon.com/',
              label: 'Check Amazon',
            },
          ],
        },
        blocks: [
          {
            id: 'blk-ra1-1',
            type: 'heading',
            data: { level: 2, text: 'Wide Soundstage Meets Studio Neutrality' },
          },
          {
            id: 'blk-ra1-2',
            type: 'paragraph',
            data: {
              text: 'Whether queuing up a Dolby Atmos game mix or mastering acoustic vocals, the Monolith Planar-7 separates busy passages without ever sounding clinical. Its copper-anodized CNC yokes feel heirloom grade.',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: ts(2),
        updatedAt: ts(2),
      },
      {
        id: 'entry-review-gear-1',
        typeId: 'post',
        title: 'Obsidian 75 CNC Wireless',
        slug: '/posts/obsidian-75-cnc-keyboard-review',
        status: 'published',
        publishedAt: ts(1),
        authorId: 'user-superadmin',
        fields: {
          category: 'Products',
          readTime: '5 min read',
          excerpt:
            'A gasket-mounted aluminum 75% mechanical keyboard with hot-swappable lubricated switches, brass volume encoder, and tri-mode 2.4GHz wireless.',
          featuredImage: '/assets/images/review_gear_mech_keyboard.jpg',
          seoTitle: 'Obsidian 75 CNC Wireless Keyboard Review (8.7/10)',
          seoDescription:
            'Typing sound test, latency comparison, keycap quality, and current discount links for the Obsidian 75 CNC Wireless keyboard.',
          focusKeyword: 'Obsidian 75 keyboard review',
          reviewEnabled: true,
          reviewNiche: 'products',
          articleFormat: 'comparison',
          reviewAutoScore: true,
          reviewScore: 8.7,
          reviewVerdictTitle: 'Superb',
          reviewBadgeLabel: 'Best Value 75%',
          reviewVerdictSummary:
            'Out-of-the-box acoustics that used to require $400 custom group buys, wrapped in a dense aluminum frame with crisp QMK/VIA programmability.',
          releaseYear: '2026',
          coverImageSource: 'default-image',
          videoUrl: 'https://www.facebook.com/watch/?v=10153231379946729',
          videoTitle: 'Desk Setup Reel & Typing Sound Test',
          videoRole: 'Product Walkthrough',
          videoDuration: '04:18',
          affiliateUrl: 'https://www.amazon.com/',
          affiliateStoreName: 'Official Gear Store',
          affiliatePrice: '$189',
          affiliateOriginalPrice: '$229',
          headerImageClickable: true,
          showHeaderScoreCircle: true,
          showHeaderAffiliateButton: true,
          reviewAspects: [
            { label: 'Build Quality', score: 9.1, note: 'Heavy 1.8kg bead-blasted 6063 aluminum.' },
            { label: 'Design & Fit', score: 8.8, note: 'Clean bezel and knurled brass volume knob.' },
            { label: 'Ease of Use', score: 8.5, note: 'Instant QMK/VIA remapping in browser.' },
            { label: 'Durability', score: 8.7, note: 'Double-shot PBT keycaps resist shine.' },
            { label: 'Value for Money', score: 8.6, note: 'Flagship acoustics under $200.' },
          ],
          reviewPros: [
            'Deep, cushioned gasket feel with zero hollow case ping',
            'Tri-mode 1000Hz 2.4GHz wireless, Bluetooth 5.3, and USB-C',
            'Full hot-swap PCB lets you customize switches in minutes',
          ],
          reviewCons: [
            'Weighs nearly 4 lbs—meant for a desk rather than travel',
            'RGB backlighting dims quickly unless plugged in',
          ],
          reviewSpecs: [
            { label: 'Brand', value: 'Obsidian Labs' },
            { label: 'Materials', value: 'CNC 6063 Aluminum' },
            { label: 'Battery', value: '4,000 mAh' },
            { label: 'Warranty', value: '2 Years' },
          ],
        },
        blocks: [
          {
            id: 'blk-rgk1-1',
            type: 'heading',
            data: { level: 2, text: 'How It Compares to Custom Kits' },
          },
          {
            id: 'blk-rgk1-2',
            type: 'paragraph',
            data: {
              text: 'Side-by-side against boutique aluminum boards costing twice as much, the Obsidian 75 holds its own thanks to factory-tuned screw-in stabilizers and multi-layer silicone dampening.',
            },
          },
        ],
        i18n: {},
        revisions: [],
        createdAt: ts(1),
        updatedAt: ts(1),
      },
    ],
    media: [
      {
        id: 'media-1',
        filename: 'hero_editorial_studio.jpg',
        url: '/assets/images/hero_editorial_studio.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 839542,
        width: 1600,
        height: 900,
        alt: 'Minimalist architectural design studio interior with oak desk',
        caption: 'Studio Workspace Hero',
        uploadedBy: 'user-superadmin',
        createdAt: now,
      },
      {
        id: 'media-2',
        filename: 'media_typography_craft.jpg',
        url: '/assets/images/media_typography_craft.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 789543,
        width: 1200,
        height: 900,
        alt: 'Open Swiss grid typography design book on stone table',
        caption: 'Grid Systems Editorial',
        uploadedBy: 'user-superadmin',
        createdAt: now,
      },
      {
        id: 'media-3',
        filename: 'media_architecture_concrete.jpg',
        url: '/assets/images/media_architecture_concrete.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 711935,
        width: 1200,
        height: 900,
        alt: 'Contemporary architectural gallery hallway with daylight shadows',
        caption: 'Concrete & Light Study',
        uploadedBy: 'user-superadmin',
        createdAt: now,
      },
      {
        id: 'media-4',
        filename: 'review_game_cyber_odyssey.jpg',
        url: '/assets/images/review_game_cyber_odyssey.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 946176,
        width: 1600,
        height: 900,
        alt: 'Futuristic neon-lit cyberpunk cityscape scene for Chrono Meridian review',
        caption: 'Chrono Meridian: Echoes of Glass',
        uploadedBy: 'user-superadmin',
        createdAt: ts(6),
      },
      {
        id: 'media-5',
        filename: 'review_movie_solar_horizon.jpg',
        url: '/assets/images/review_movie_solar_horizon.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 637952,
        width: 1600,
        height: 900,
        alt: 'Wide cinematic desert space odyssey frame for Solar Horizon film review',
        caption: 'Solar Horizon 4K Still',
        uploadedBy: 'user-superadmin',
        createdAt: ts(4),
      },
      {
        id: 'media-6',
        filename: 'review_tech_oled_laptop.jpg',
        url: '/assets/images/review_tech_oled_laptop.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 735232,
        width: 1600,
        height: 900,
        alt: 'Sleek anodized aluminum 16-inch OLED creator laptop on dark studio desk',
        caption: 'AetherBook X16 OLED Studio',
        uploadedBy: 'user-superadmin',
        createdAt: ts(5),
      },
      {
        id: 'media-7',
        filename: 'review_audio_studio_headphones.jpg',
        url: '/assets/images/review_audio_studio_headphones.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 696320,
        width: 1200,
        height: 900,
        alt: 'Open-back planar magnetic studio headphones with warm rim lighting',
        caption: 'Monolith Planar-7 Reference',
        uploadedBy: 'user-superadmin',
        createdAt: ts(2),
      },
      {
        id: 'media-8',
        filename: 'review_camera_cinema_rig.jpg',
        url: '/assets/images/review_camera_cinema_rig.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 706560,
        width: 1200,
        height: 900,
        alt: 'Compact full-frame cinema camera rig with prime lens on dark slate surface',
        caption: 'KinoFrame FX-C Full-Frame',
        uploadedBy: 'user-superadmin',
        createdAt: ts(3),
      },
      {
        id: 'media-9',
        filename: 'review_gear_mech_keyboard.jpg',
        url: '/assets/images/review_gear_mech_keyboard.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 777216,
        width: 1200,
        height: 900,
        alt: 'Custom CNC aluminum 75% wireless mechanical keyboard with amber accent glow',
        caption: 'Obsidian 75 CNC Wireless',
        uploadedBy: 'user-superadmin',
        createdAt: ts(1),
      },
    ],
    menus: [
      {
        id: 'menu-primary',
        name: 'Primary Navigation',
        location: 'primary',
        items: [
          { id: 'mi-1', label: 'Home', href: '/', target: '_self', order: 1 },
          { id: 'mi-2', label: 'About', href: '/about', target: '_self', order: 2 },
          { id: 'mi-3', label: 'Articles', href: '/archive/post', target: '_self', order: 3 },
          { id: 'mi-4', label: 'Search', href: '/search', target: '_self', order: 4 },
        ],
        updatedAt: now,
      },
      {
        id: 'menu-footer',
        name: 'Footer Links',
        location: 'footer',
        items: [
          { id: 'mf-1', label: 'About Architecture', href: '/about', target: '_self', order: 1 },
          { id: 'mf-2', label: 'All Articles', href: '/archive/post', target: '_self', order: 2 },
          { id: 'mf-3', label: 'Admin Console', href: '/admin', target: '_self', order: 3 },
        ],
        updatedAt: now,
      },
    ],
    roles: [
      {
        id: 'role-superadmin',
        name: 'SuperAdmin',
        description: 'Full unrestricted access to kernel extensions, RBAC, backups, and content.',
        permissions: ['*'],
        isSystem: true,
      },
      {
        id: 'role-admin',
        name: 'Admin',
        description: 'Manage content, media, menus, themes, and site configuration.',
        permissions: [
          'content:read',
          'content:write',
          'content:schema',
          'media:read',
          'media:write',
          'menus:read',
          'menus:write',
          'settings:read',
          'settings:write',
          'ui:slots',
          'ui:menus',
        ],
        isSystem: true,
      },
      {
        id: 'role-editor',
        name: 'Editor',
        description: 'Create, edit, publish, and revert revisions across all content types.',
        permissions: ['content:read', 'content:write', 'media:read', 'media:write', 'menus:read'],
        isSystem: true,
      },
      {
        id: 'role-author',
        name: 'Author',
        description: 'Author and edit drafts and upload media assets.',
        permissions: ['content:read', 'content:write', 'media:read', 'media:write'],
        isSystem: true,
      },
      {
        id: 'role-viewer',
        name: 'Viewer',
        description: 'Read-only access to published entries and admin analytics.',
        permissions: ['content:read', 'media:read'],
        isSystem: true,
      },
    ],
    users: [
      {
        id: 'user-superadmin',
        name: 'Elena Vance',
        email: 'elena@valdevracms.dev',
        roleId: 'role-superadmin',
        avatarUrl: '/assets/images/avatar_superadmin.jpg',
        status: 'active',
        createdAt: now,
      },
      {
        id: 'user-editor',
        name: 'Marcus Thorne',
        email: 'marcus@valdevracms.dev',
        roleId: 'role-editor',
        status: 'active',
        createdAt: now,
      },
      {
        id: 'user-viewer',
        name: 'Sora Lindqvist',
        email: 'sora@valdevracms.dev',
        roleId: 'role-viewer',
        status: 'active',
        createdAt: now,
      },
    ],
    pluginSettings: {
      'valdevra-seo-pro': {
        titleSuffix: ' — Valdevra Editorial',
        defaultRobots: 'index, follow',
        enableOpenGraph: true,
      },
    },
    themeCustomizers: {
      'valdevra-cine-review': {
        reviewPreset: 'games',
        storeLayout: 'cinema-showcase',
        cardAspectRatio: '16:9',
        gridColumns: '3',
        containerWidth: '1280px',
        showHeroSection: true,
        showCategoryFilterBar: true,
        showSidebar: true,
        colorMode: 'cinema',
        gradientPreset: 'crimson-amber',
        accentColor: '#D61F4B',
        gradientStartColor: '#E11D48',
        gradientEndColor: '#F59E0B',
        showScoreCircleOnImages: true,
        scoreCirclePosition: 'top-right',
        scoreScale: '10',
        showHeaderImageLink: true,
        showAffiliateButtonOnHeader: true,
        headerImageOverlayStyle: 'cinematic-scrim',
        showVideoDurationBadge: true,
        defaultArticleFormat: 'review',
        defaultVideoPosition: 'after-image',
        defaultReviewBoxPosition: 'bottom',
        animationStyle: 'cinematic',
        scoreBarStyle: 'gradient-shimmer',
        showProsCons: true,
        showSpecsTable: true,
        showReadingProgress: true,
        showAffiliateButtonOnCards: true,
        affiliateBrandLabel: 'Verified Partner Store',
        affiliateButtonText: 'Check Best Deal',
        affiliateButtonStyle: 'gradient',
        affiliateButtonStartColor: '#E11D48',
        affiliateButtonEndColor: '#F59E0B',
        affiliateButtonTextColor: '#FFFFFF',
        affiliateDisclosureText:
          'Affiliate disclosure: qualifying purchases via partner links may earn a commission at no extra cost to you.',
        storeHeadingText: '',
        storeSubtitleText: '',
        heroActionLabel: 'Admin Studio',
        verdictHeadingText: '',
        videoSectionTitle: 'Featured Video & Walkthrough',
        prosHeadingText: 'What Stands Out',
        consHeadingText: 'Keep In Mind',
        specsSectionTitle: 'Key Specs & Quick Facts',
      },
      'valdevra-editorial-pro': {
        accentColor: '#1E3A8A',
        colorMode: 'paper',
        containerWidth: '1200px',
        frontPageLayout: 'broadsheet',
        showSidebar: true,
        showEditionRibbon: true,
        showDropCaps: true,
        showReadingProgress: true,
        heroActionLabel: 'Browse Dispatches',
      },
      'valdevra-minimal': {
        accentColor: '#1d4ed8',
        containerWidth: '1120px',
        showSidebar: true,
        heroLayout: 'split',
      },
      'valdevra-obsidian': {
        accentColor: '#38bdf8',
        containerWidth: '1160px',
        showSidebar: true,
        compactHeader: false,
      },
      'valdevra-core-theme': {
        accentColor: '#0f172a',
        showSidebar: true,
      },
    },
    themeLinkedPlugins: {},
    pluginStorage: {},
  };
}

export function migratePersistedState(raw: unknown): ValdevraPersistedState | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as Partial<ValdevraPersistedState>;
  if (typeof candidate.schemaVersion !== 'number' || !candidate.seeded) {
    return null;
  }
  const seed = createSeedState();
  const baseUserThemeLibrary = remapLegacyLibraryMap(
    candidate.userThemeLibrary ?? seed.userThemeLibrary ?? {}
  );
  const mergedUserThemeLibrary: Record<string, string[]> = {};
  for (const [uid, list] of Object.entries(baseUserThemeLibrary)) {
    mergedUserThemeLibrary[uid] = Array.from(
      new Set([...list, 'valdevra-store-pro', 'valdevra-cine-review', 'valdevra-editorial-pro'])
    );
  }
  if (!mergedUserThemeLibrary['user-superadmin']) {
    mergedUserThemeLibrary['user-superadmin'] =
      seed.userThemeLibrary?.['user-superadmin'] ?? [
        'valdevra-core-theme',
        'valdevra-store-pro',
        'valdevra-cine-review',
        'valdevra-editorial-pro',
      ];
  }

  return {
    ...seed,
    ...candidate,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeThemeId: candidate.activeThemeId
      ? remapLegacyExtensionId(candidate.activeThemeId)
      : seed.activeThemeId,
    enabledPlugins: Array.isArray(candidate.enabledPlugins)
      ? remapLegacyIdArray(candidate.enabledPlugins)
      : seed.enabledPlugins,
    coreLinkedModules: Array.isArray(candidate.coreLinkedModules)
      ? Array.from(new Set(candidate.coreLinkedModules))
      : [],
    installedPlugins: Array.isArray(candidate.installedPlugins)
      ? remapLegacyIdArray(candidate.installedPlugins)
      : seed.installedPlugins,
    siteSettings: normalizeLegacySiteSettings(candidate.siteSettings, seed.siteSettings),
    roles: Array.isArray(candidate.roles) && candidate.roles.length > 0 ? candidate.roles : seed.roles,
    users: Array.isArray(candidate.users) && candidate.users.length > 0 ? candidate.users : seed.users,
    pluginSettings: mergeMigratedPluginSettings(candidate.pluginSettings),
    themeCustomizers: {
      ...seed.themeCustomizers,
      ...remapLegacyRecordKeys(candidate.themeCustomizers),
    },
    themeLinkedPlugins: candidate.themeLinkedPlugins
      ? remapLegacyLibraryMap(candidate.themeLinkedPlugins)
      : {},
    pluginStorage: remapLegacyRecordKeys(candidate.pluginStorage),
    pluginVersions: remapLegacyRecordKeys(candidate.pluginVersions),
    userPluginLibrary: candidate.userPluginLibrary
      ? remapLegacyLibraryMap(candidate.userPluginLibrary)
      : seed.userPluginLibrary,
    userHiddenPlugins: remapLegacyLibraryMap(candidate.userHiddenPlugins),
    userThemeLibrary: mergedUserThemeLibrary,
    activeDashboardThemeId: candidate.activeDashboardThemeId ?? seed.activeDashboardThemeId,
    previousDashboardThemeId: candidate.previousDashboardThemeId ?? candidate.activeDashboardThemeId ?? seed.activeDashboardThemeId,
    userDashboardThemeLibrary: candidate.userDashboardThemeLibrary ?? seed.userDashboardThemeLibrary,
    dashboardThemeConfigs: candidate.dashboardThemeConfigs ?? {},
    dashboardThemeLinkedPlugins: candidate.dashboardThemeLinkedPlugins ?? {},
    dashboardPreferences: candidate.dashboardPreferences ?? {},
    externalPluginPackages: Array.isArray(candidate.externalPluginPackages)
      ? candidate.externalPluginPackages
      : [],
    externalThemePackages: Array.isArray(candidate.externalThemePackages)
      ? candidate.externalThemePackages
      : [],
    externalApis: Array.isArray(candidate.externalApis) ? candidate.externalApis : [],
  };
}

export class MemoryDataAdapter implements IValdevraDataAdapter {
  readonly name = 'MemoryDataAdapter';
  readonly schemaVersion = CURRENT_SCHEMA_VERSION;
  private state: ValdevraPersistedState | null = null;

  constructor(initialState: ValdevraPersistedState | null = null) {
    this.state = initialState;
  }

  async loadState(): Promise<ValdevraPersistedState | null> {
    return this.state ? structuredClone(this.state) : null;
  }

  async saveState(state: ValdevraPersistedState): Promise<void> {
    this.state = structuredClone(state);
  }

  async clearState(): Promise<void> {
    this.state = null;
  }
}

export class LocalStorageAdapter implements IValdevraDataAdapter {
  readonly name = 'LocalStorageAdapter';
  readonly schemaVersion = CURRENT_SCHEMA_VERSION;

  async loadCurrentOnly(): Promise<ValdevraPersistedState | null> {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const raw = window.localStorage.getItem(LS_KEY);
      if (!raw) return null;
      return migratePersistedState(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async loadLegacyOnly(): Promise<ValdevraPersistedState | null> {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const legacyRaw = window.localStorage.getItem(LEGACY_LS_KEY);
      if (!legacyRaw) return null;
      return migratePersistedState(JSON.parse(legacyRaw));
    } catch {
      return null;
    }
  }

  async loadState(): Promise<ValdevraPersistedState | null> {
    const current = await this.loadCurrentOnly();
    if (current) return current;
    const migrated = await this.loadLegacyOnly();
    if (migrated) {
      await this.saveState(migrated);
    }
    return migrated;
  }

  async saveState(state: ValdevraPersistedState): Promise<void> {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      // Ignore QuotaExceededError or restricted storage environments
    }
  }

  async clearState(): Promise<void> {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(LS_KEY);
  }
}

export class IndexedDBAdapter implements IValdevraDataAdapter {
  readonly name = 'IndexedDBAdapter';
  readonly schemaVersion = CURRENT_SCHEMA_VERSION;
  private fallback = new LocalStorageAdapter();

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    });
  }

  private async readLegacyIndexedDb(): Promise<ValdevraPersistedState | null> {
    if (typeof indexedDB === 'undefined') return null;
    try {
      if (typeof indexedDB.databases === 'function') {
        const dbs = await indexedDB.databases();
        if (!dbs.some((entry) => entry.name === LEGACY_DB_NAME)) {
          return null;
        }
      }
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        let createdFresh = false;
        const req = indexedDB.open(LEGACY_DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          createdFresh = true;
        };
        req.onsuccess = () => {
          const result = req.result;
          if (createdFresh && !result.objectStoreNames.contains(LEGACY_STORE_NAME)) {
            result.close();
            try {
              indexedDB.deleteDatabase(LEGACY_DB_NAME);
            } catch {
              // Ignore cleanup failure
            }
            reject(new Error('No legacy database'));
            return;
          }
          resolve(result);
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to open legacy IndexedDB'));
      });
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.close();
        return null;
      }
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(LEGACY_STORE_NAME, 'readonly');
        const store = tx.objectStore(LEGACY_STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return raw ? migratePersistedState(raw) : null;
    } catch {
      return null;
    }
  }

  async loadState(): Promise<ValdevraPersistedState | null> {
    try {
      const db = await this.openDb();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (raw) {
        return migratePersistedState(raw);
      }
    } catch {
      // Fall through to localStorage / legacy migration checks
    }

    const currentLs = await this.fallback.loadCurrentOnly();
    if (currentLs) {
      return currentLs;
    }

    // Automatic one-way first-load migration from legacy browser storage
    const legacyIdb = await this.readLegacyIndexedDb();
    if (legacyIdb) {
      await this.saveState(legacyIdb);
      return legacyIdb;
    }

    const legacyLs = await this.fallback.loadLegacyOnly();
    if (legacyLs) {
      await this.saveState(legacyLs);
      return legacyLs;
    }

    return null;
  }

  async saveState(state: ValdevraPersistedState): Promise<void> {
    await this.fallback.saveState(state);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(state, STATE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch {
      // Fallback already persisted to localStorage
    }
  }

  async clearState(): Promise<void> {
    await this.fallback.clearState();
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(STATE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch {
      // Ignore if IndexedDB unavailable
    }
  }
}

export async function seedInitialData(adapter: IValdevraDataAdapter): Promise<ValdevraPersistedState> {
  const existing = await adapter.loadState();
  if (existing && existing.seeded) {
    return existing;
  }
  const seeded = createSeedState();
  await adapter.saveState(seeded);
  return seeded;
}
