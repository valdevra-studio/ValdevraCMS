import { z } from '@/src/valdevra/zodCompat';

export const socialNetworkCustomizerSchema = z.object({
  // Identity & Brand
  networkBrandName: z.string().min(1).describe('Network brand name displayed in the top header'),
  networkTagline: z.string().describe('Short subtitle shown in onboarding and public overview'),
  showVerifiedBadges: z.boolean().describe('Display verification checkmarks beside verified members'),
  showActiveModulesCount: z.boolean().describe('Show active module summary in the left navigation rail'),
  stickyTopBar: z.boolean().describe('Keep the primary navigation header pinned while scrolling'),

  // Appearance & Presets
  colorMode: z
    .enum(['snow', 'paper', 'sage', 'plum', 'slate', 'midnight', 'graphite'])
    .describe('Surface color mode preset'),
  accentColor: z.string().min(4).describe('Primary interactive accent color'),
  cardRadius: z
    .enum(['crisp', 'rounded', 'soft'])
    .describe('Corner roundness for feed cards and panels'),
  fontScale: z
    .enum(['compact', 'default', 'comfortable'])
    .describe('Global text readability scale across streams'),
  compactCards: z.boolean().describe('Use denser vertical spacing on feed cards'),

  // Feed & Stories
  defaultFeedTab: z
    .enum(['home', 'following', 'latest'])
    .describe('Default feed tab selected on first load'),
  defaultContentFilter: z
    .enum(['all', 'media', 'polls'])
    .describe('Default post format filter applied to the stream'),
  showStories: z.boolean().describe('Show 24-hour stories strip when capability is enabled'),
  storyRingStyle: z
    .enum(['accent', 'subtle', 'dashed'])
    .describe('Visual ring style around active story avatars'),
  showPostTimestamps: z.boolean().describe('Show relative publish timestamps on post headers'),
  enableKeyboardShortcuts: z.boolean().describe('Enable N to compose and Esc to close dialogs'),

  // Layout & Rails
  layoutTemplate: z
    .enum([
      'classic-commons',
      'bento-magazine',
      'micro-timeline',
      'forum-workspace',
      'media-showcase',
    ])
    .describe('Structural layout template governing navigation chrome, columns, and card style'),
  showRightRail: z.boolean().describe('Show discovery, trending, and event sidebar on desktop'),
  containerMaxWidth: z
    .enum(['1160px', '1240px', '1360px'])
    .describe('Maximum width of the social shell'),
  showTrendingPanel: z.boolean().describe('Show Trending Topics card in the right rail'),
  showPeopleToFollow: z.boolean().describe('Show People to Follow card in the right rail'),
  showUpcomingEvents: z.boolean().describe('Show Upcoming Events card in the right rail'),
  mobileNavLabels: z.boolean().describe('Display text labels under icons on the mobile bottom bar'),

  // Composer & Reading
  composerPlaceholder: z.string().describe('Placeholder prompt inside the post composer box'),
  showCharCounter: z.boolean().describe('Display live character counter in the composer footer'),
  showTopicChips: z.boolean().describe('Show one-click hashtag suggestion chips below the composer'),
  showAltTextField: z.boolean().describe('Show accessibility alt-text input when attaching media'),
  enablePollsInFeed: z.boolean().describe('Allow creating polls from the inline feed composer'),
});

export type SocialNetworkCustomizer = z.infer<typeof socialNetworkCustomizerSchema>;

export const socialNetworkCustomizerDefaults: SocialNetworkCustomizer = {
  // Identity & Brand
  networkBrandName: 'Valdevra Commons',
  networkTagline: 'An independent network for builders, editors, and creative studios.',
  showVerifiedBadges: true,
  showActiveModulesCount: true,
  stickyTopBar: true,

  // Appearance & Presets
  colorMode: 'snow',
  accentColor: '#0F52BA',
  cardRadius: 'rounded',
  fontScale: 'default',
  compactCards: false,

  // Feed & Stories
  defaultFeedTab: 'home',
  defaultContentFilter: 'all',
  showStories: true,
  storyRingStyle: 'accent',
  showPostTimestamps: true,
  enableKeyboardShortcuts: true,

  // Layout & Rails
  layoutTemplate: 'classic-commons',
  showRightRail: true,
  containerMaxWidth: '1240px',
  showTrendingPanel: true,
  showPeopleToFollow: true,
  showUpcomingEvents: true,
  mobileNavLabels: true,

  // Composer & Reading
  composerPlaceholder: 'Share an update, link, or question with #hashtags...',
  showCharCounter: true,
  showTopicChips: true,
  showAltTextField: true,
  enablePollsInFeed: true,
};
