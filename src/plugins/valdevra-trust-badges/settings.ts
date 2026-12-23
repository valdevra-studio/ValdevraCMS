import { z } from '@/src/valdevra/zodCompat';
import { valdevraTrustBadgesManifest } from './manifest';

export const trustBadgesSettingsSchema = z.object({
  heading: z.string().max(80),
  layoutStyle: z.enum(['bar', 'cards', 'minimal']),
  guaranteeDays: z.number().int().min(7).max(365),
  showSslBadge: z.boolean(),
  showGuaranteeBadge: z.boolean(),
  showShippingBadge: z.boolean(),
  showSupportBadge: z.boolean(),
  paymentMethods: z.string().max(180),
  placement: z.enum(['footer', 'afterContent', 'both', 'blockOnly']),
});

export type TrustBadgesSettings = z.infer<typeof trustBadgesSettingsSchema>;

export const trustBadgesSettingsDefaults: TrustBadgesSettings = {
  heading: 'Buyer Protection & Guarantees',
  layoutStyle: 'bar',
  guaranteeDays: 30,
  showSslBadge: true,
  showGuaranteeBadge: true,
  showShippingBadge: true,
  showSupportBadge: true,
  paymentMethods: 'Visa · Mastercard · Amex · Apple Pay · SEPA Invoice',
  placement: 'footer',
};

export const trustBadgesSettingsConfig = {
  id: valdevraTrustBadgesManifest.id,
  title: 'Trust Badges Settings',
  description: 'Select trust guarantees, layout density, accepted payment labels, and slot location.',
  schema: trustBadgesSettingsSchema,
  defaults: trustBadgesSettingsDefaults,
};
