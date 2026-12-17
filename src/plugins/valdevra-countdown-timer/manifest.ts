import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCountdownTimerManifest: ValdevraPluginManifest = {
  id: 'valdevra-countdown-timer',
  name: 'Flash Sale Countdown Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Live ticking campaign countdown clock with fixed target date or evergreen deadline, copyable voucher code, call-to-action button, inline block, and flexible content slots.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
