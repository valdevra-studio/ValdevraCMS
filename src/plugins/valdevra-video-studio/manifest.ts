import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraVideoStudioManifest: ValdevraPluginManifest = {
  id: 'valdevra-video-studio',
  name: 'Video & Cover Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Studio Lab',
  description:
    'Independent official video clip & cover player for YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, and direct MP4/WebM with lite facades, theater mode, cinema lightbox, and an inline Video Showcase block.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read',
    'settings:read',
    'settings:write',
  ],
};
