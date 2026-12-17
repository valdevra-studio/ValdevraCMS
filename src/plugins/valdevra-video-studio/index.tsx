import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraVideoStudioManifest } from './manifest';
import { videoStudioSettingsConfig, type VideoStudioSettings } from './settings';
import {
  VideoShowcaseBlockEditor,
  createVideoAfterSlot,
  createVideoBeforeSlot,
  createVideoShowcaseBlockRender,
  createVideoSidebarSlot,
} from './components/VideoStudioComponents';

export { valdevraVideoStudioManifest, videoStudioSettingsConfig };

export const valdevraVideoStudioPlugin = defineValdevraPlugin<VideoStudioSettings>({
  manifest: valdevraVideoStudioManifest,
  settings: videoStudioSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'video-showcase',
      label: 'Video Showcase',
      category: 'plugin',
      description: 'Official YouTube/Vimeo/Facebook/TikTok/Twitch/MP4 clip player with auto poster and lightbox.',
      defaultData: {
        url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        title: 'Official Walkthrough & Feature Reel',
        role: 'Hands-On Demo',
        duration: '09:56',
        posterUrl: '',
        coverMode: 'auto-from-video',
        aspectRatio: '16:9',
      },
      EditorComponent: VideoShowcaseBlockEditor,
      RenderComponent: createVideoShowcaseBlockRender(ctx.getSettings),
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.beforeContent',
      priority: 18,
      Component: createVideoBeforeSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.afterContent',
      priority: 4,
      Component: createVideoAfterSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.sidebar',
      priority: 16,
      Component: createVideoSidebarSlot(ctx.getSettings),
    },
  ],
});

export default valdevraVideoStudioPlugin;
