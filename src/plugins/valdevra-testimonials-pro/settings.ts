import { z } from '@/src/valdevra/zodCompat';
import { valdevraTestimonialsProManifest } from './manifest';

export const testimonialsProSettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(200),
  layoutStyle: z.enum(['grid', 'carousel', 'stack']),
  showStars: z.boolean(),
  showVerifiedNote: z.boolean(),
  verifiedSummary: z.string().max(120),
  entriesText: z.string().min(10).max(1600),
  autoShowAfterContent: z.boolean(),
});

export type TestimonialsProSettings = z.infer<typeof testimonialsProSettingsSchema>;

export const testimonialsProSettingsDefaults: TestimonialsProSettings = {
  heading: 'Trusted by Teams & Verified Buyers',
  subheading: 'Real feedback from direct storefront customers and studio partners.',
  layoutStyle: 'grid',
  showStars: true,
  showVerifiedNote: true,
  verifiedSummary: '4.9 / 5 average · 1,240+ verified orders',
  entriesText:
    'Nadia Kovacs|VP Operations, Nordik Audio|5|Switching to direct storefront editions streamlined our procurement and saved our studio 18% this quarter.\nMarcus Chen|Lead Film Editor, Framehouse|5|Honest benchmark breakdowns paired with instant checkout make choosing cinema gear effortless.\nPriya Nair|Founder, Atelier Mono|5|Fast tracked delivery, crisp packaging, and knowledgeable human support when we had a licensing question.',
  autoShowAfterContent: false,
};

export const testimonialsProSettingsConfig = {
  id: valdevraTestimonialsProManifest.id,
  title: 'Testimonials & Social Proof Settings',
  description: 'Manage client quotes (Name|Role & Company|Rating 1-5|Quote per line) and layout style.',
  schema: testimonialsProSettingsSchema,
  defaults: testimonialsProSettingsDefaults,
};
