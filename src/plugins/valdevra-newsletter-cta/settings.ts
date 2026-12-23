import { z } from '@/src/valdevra/zodCompat';
import { valdevraNewsletterManifest } from './manifest';

export const newsletterSettingsSchema = z.object({
  headline: z.string().min(2).max(120),
  description: z.string().max(240),
  buttonLabel: z.string().min(1).max(40),
  showAfterContent: z.boolean(),
});

export type NewsletterSettings = z.infer<typeof newsletterSettingsSchema>;

export const newsletterSettingsDefaults: NewsletterSettings = {
  headline: 'Stay updated on ValdevraCMS Pro releases',
  description: 'Receive monthly notes on modular architecture and design systems.',
  buttonLabel: 'Join Dispatch',
  showAfterContent: true,
};

export const newsletterSettingsConfig = {
  id: valdevraNewsletterManifest.id,
  title: 'Newsletter CTA Configuration',
  description: 'Configure subscription prompt copy and placement.',
  schema: newsletterSettingsSchema,
  defaults: newsletterSettingsDefaults,
};
