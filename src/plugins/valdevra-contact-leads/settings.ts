import { z } from '@/src/valdevra/zodCompat';
import { valdevraContactLeadsManifest } from './manifest';

export const contactLeadsSettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(220),
  submitLabel: z.string().min(2).max(40),
  serviceOptions: z.string().min(2).max(320),
  recipientEmail: z.string().email(),
  showPhoneField: z.boolean(),
  requireConsent: z.boolean(),
  consentText: z.string().min(4).max(200),
  successMessage: z.string().min(4).max(200),
  autoPlacement: z.enum(['none', 'afterContent', 'sidebar']),
});

export type ContactLeadsSettings = z.infer<typeof contactLeadsSettingsSchema>;

export const contactLeadsSettingsDefaults: ContactLeadsSettings = {
  heading: 'Start a Project or Request a Quote',
  subheading: 'Share your goals and our team will respond within one business day.',
  submitLabel: 'Send Inquiry',
  serviceOptions: 'General Inquiry, Enterprise Sales, Custom Implementation, Partnership',
  recipientEmail: 'sales@valdevra.example',
  showPhoneField: true,
  requireConsent: true,
  consentText: 'I agree to be contacted regarding this inquiry.',
  successMessage: 'Thank you. Your inquiry has been recorded in our leads inbox.',
  autoPlacement: 'none',
};

export const contactLeadsSettingsConfig = {
  id: valdevraContactLeadsManifest.id,
  title: 'Contact & Lead Form Settings',
  description: 'Configure inquiry fields, service topics, consent text, and automatic page placement.',
  schema: contactLeadsSettingsSchema,
  defaults: contactLeadsSettingsDefaults,
};
