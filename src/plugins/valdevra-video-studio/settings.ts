import { z } from '@/src/valdevra/zodCompat';
import { valdevraVideoStudioManifest } from './manifest';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const videoStudioSettingsSchema = z.object({
  placement: z
    .enum(['auto', 'top', 'bottom', 'sidebar'])
    .describe('Auto honors each article video position (top for after/replace-image, bottom otherwise).'),
  showSidebarThumbnail: z
    .boolean()
    .describe('Show a compact clickable clip preview card in the sidebar when an article has a video.'),
  showOnPages: z
    .boolean()
    .describe('Also render automatic video players on static pages with attached video URLs.'),
  coverSourceMode: z
    .enum(['auto', 'entry-cover', 'video-thumbnail'])
    .describe('Choose whether the player poster prefers the article image or the official video thumbnail.'),
  aspectRatio: z
    .enum(['16:9', '21:9', '4:3'])
    .describe('Default frame aspect ratio for embedded video players.'),
  liteFacade: z
    .boolean()
    .describe('Render a fast click-to-play poster facade first and load the iframe only on play.'),
  enableLightbox: z
    .boolean()
    .describe('Allow opening clips in a fullscreen cinema lightbox overlay with Escape-key close.'),
  showPlatformBadge: z
    .boolean()
    .describe('Display the detected platform name and video role in the player header.'),
  showDurationBadge: z
    .boolean()
    .describe('Display the clip duration badge on the player header and poster overlay.'),
  showTheaterToggle: z
    .boolean()
    .describe('Display a Theater Width toggle button in the video header bar.'),
  showOpenExternalLink: z
    .boolean()
    .describe('Display an external link button to open the clip on its official platform.'),
  playButtonColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #E11D48')
    .describe('Accent fill color for the circular play trigger button.'),
  sectionHeading: z
    .string()
    .max(80)
    .describe('Optional eyebrow label displayed above the video title.'),
  avoidThemeDuplication: z
    .boolean()
    .describe('Automatically yield built-in slots on Valdevra CineReview Pro so videos never duplicate.'),
});

export type VideoStudioSettings = z.infer<typeof videoStudioSettingsSchema>;

export const videoStudioSettingsDefaults: VideoStudioSettings = {
  placement: 'auto',
  showSidebarThumbnail: false,
  showOnPages: false,
  coverSourceMode: 'auto',
  aspectRatio: '16:9',
  liteFacade: true,
  enableLightbox: true,
  showPlatformBadge: true,
  showDurationBadge: true,
  showTheaterToggle: true,
  showOpenExternalLink: true,
  playButtonColor: '#E11D48',
  sectionHeading: 'Featured Video & Walkthrough',
  avoidThemeDuplication: true,
};

export const videoStudioSettingsConfig = {
  id: valdevraVideoStudioManifest.id,
  title: 'Video & Cover Studio Settings',
  description: 'Configure social video embeds, poster thumbnail strategy, lite facade, lightbox, and placement.',
  schema: videoStudioSettingsSchema,
  defaults: videoStudioSettingsDefaults,
};
