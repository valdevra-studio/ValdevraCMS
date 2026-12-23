import { z } from '@/src/valdevra/zodCompat';
import { valdevraSocialShareManifest } from './manifest';

export const socialShareSettingsSchema = z.object({
  headingText: z.string().min(1).max(60),
  enableCopyLink: z.boolean(),
  enableXShare: z.boolean(),
  enableLinkedIn: z.boolean(),
});

export type SocialShareSettings = z.infer<typeof socialShareSettingsSchema>;

export const socialShareSettingsDefaults: SocialShareSettings = {
  headingText: 'Share this article',
  enableCopyLink: true,
  enableXShare: true,
  enableLinkedIn: true,
};

export const socialShareSettingsConfig = {
  id: valdevraSocialShareManifest.id,
  title: 'Social Share Settings',
  description: 'Enable or disable individual share targets.',
  schema: socialShareSettingsSchema,
  defaults: socialShareSettingsDefaults,
};
