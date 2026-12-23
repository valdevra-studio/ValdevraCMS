import { z } from '@/src/valdevra/zodCompat';
import { valdevraCookieConsentManifest } from './manifest';

export const cookieConsentSettingsSchema = z.object({
  bannerTitle: z.string().min(2).max(80),
  bannerMessage: z.string().min(8).max(320),
  acceptAllLabel: z.string().min(2).max(32),
  rejectLabel: z.string().min(2).max(32),
  policyLabel: z.string().max(40),
  policyHref: z.string().max(200),
  enableGranularCategories: z.boolean(),
  showFooterReopenLink: z.boolean(),
});

export type CookieConsentSettings = z.infer<typeof cookieConsentSettingsSchema>;

export const cookieConsentSettingsDefaults: CookieConsentSettings = {
  bannerTitle: 'Your Privacy Preferences',
  bannerMessage:
    'We use essential storage to keep your storefront bag working and optional categories to improve performance and site experience.',
  acceptAllLabel: 'Accept All',
  rejectLabel: 'Essential Only',
  policyLabel: 'Privacy Policy',
  policyHref: '/about',
  enableGranularCategories: true,
  showFooterReopenLink: true,
};

export const cookieConsentSettingsConfig = {
  id: valdevraCookieConsentManifest.id,
  title: 'Cookie & GDPR Consent Settings',
  description: 'Customize consent copy, button labels, policy URL, and category customization controls.',
  schema: cookieConsentSettingsSchema,
  defaults: cookieConsentSettingsDefaults,
};
