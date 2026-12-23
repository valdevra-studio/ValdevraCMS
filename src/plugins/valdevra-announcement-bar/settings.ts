import { z } from '@/src/valdevra/zodCompat';
import { valdevraAnnouncementBarManifest } from './manifest';

export const announcementBarSettingsSchema = z.object({
  message: z.string().min(1).max(180),
  ctaLabel: z.string().max(40),
  ctaHref: z.string().max(120),
  dismissible: z.boolean(),
});

export type AnnouncementBarSettings = z.infer<typeof announcementBarSettingsSchema>;

export const announcementBarSettingsDefaults: AnnouncementBarSettings = {
  message: 'ValdevraCMS Pro modular runtime is active.',
  ctaLabel: 'Explore Articles',
  ctaHref: '/archive/post',
  dismissible: true,
};

export const announcementBarSettingsConfig = {
  id: valdevraAnnouncementBarManifest.id,
  title: 'Announcement Banner Settings',
  description: 'Customize banner message, optional link, and dismissibility.',
  schema: announcementBarSettingsSchema,
  defaults: announcementBarSettingsDefaults,
};
