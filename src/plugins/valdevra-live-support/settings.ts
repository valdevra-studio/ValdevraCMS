import { z } from '@/src/valdevra/zodCompat';
import { valdevraLiveSupportManifest } from './manifest';

export const liveSupportSettingsSchema = z.object({
  brandTitle: z.string().min(2).max(60),
  welcomeMessage: z.string().min(4).max(200),
  buttonLabel: z.string().min(2).max(32),
  position: z.enum(['bottom-right', 'bottom-left']),
  hoursLabel: z.string().max(80),
  supportEmail: z.string().email(),
  supportPhone: z.string().max(40),
  whatsappNumber: z.string().max(24),
  quickAnswers: z.string().max(600),
  showFloatingLauncher: z.boolean(),
});

export type LiveSupportSettings = z.infer<typeof liveSupportSettingsSchema>;

export const liveSupportSettingsDefaults: LiveSupportSettings = {
  brandTitle: 'Customer Support Desk',
  welcomeMessage: 'Need help with an order, pricing, or enterprise plan? Reach our specialists.',
  buttonLabel: 'Support',
  position: 'bottom-right',
  hoursLabel: 'Mon–Fri · 09:00–18:00 UTC',
  supportEmail: 'support@valdevra.example',
  supportPhone: '+1-555-0194',
  whatsappNumber: '',
  quickAnswers:
    'Shipping times|Standard orders dispatch within 24h; express takes 2–3 business days.\nReturn policy|30-day money-back guarantee on all direct store purchases.\nVolume pricing|Team licenses of 5+ seats qualify for custom discounts.',
  showFloatingLauncher: true,
};

export const liveSupportSettingsConfig = {
  id: valdevraLiveSupportManifest.id,
  title: 'Live Chat & Support Settings',
  description: 'Customize launcher placement, support channels, hours, and instant help answers.',
  schema: liveSupportSettingsSchema,
  defaults: liveSupportSettingsDefaults,
};
