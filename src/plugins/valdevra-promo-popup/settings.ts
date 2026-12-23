import { z } from '@/src/valdevra/zodCompat';
import { valdevraPromoPopupManifest } from './manifest';

export const promoPopupSettingsSchema = z.object({
  headline: z.string().min(2).max(90),
  bodyText: z.string().min(4).max(280),
  offerCode: z.string().max(32),
  ctaLabel: z.string().min(2).max(40),
  ctaHref: z.string().max(200),
  delaySeconds: z.number().int().min(1).max(120),
  dismissDays: z.number().int().min(1).max(90),
  autoShowOnLoad: z.boolean(),
  showCornerTrigger: z.boolean(),
});

export type PromoPopupSettings = z.infer<typeof promoPopupSettingsSchema>;

export const promoPopupSettingsDefaults: PromoPopupSettings = {
  headline: 'Unlock 15% Off Your First Direct Order',
  bodyText: 'Apply our studio welcome voucher at checkout for instant savings on hardware, books, and digital releases.',
  offerCode: 'VALDEVRA15',
  ctaLabel: 'Browse Offers',
  ctaHref: '/archive/post',
  delaySeconds: 8,
  dismissDays: 7,
  autoShowOnLoad: false,
  showCornerTrigger: false,
};

export const promoPopupSettingsConfig = {
  id: valdevraPromoPopupManifest.id,
  title: 'Promo Popup Modal Settings',
  description: 'Control modal copy, voucher code, delay timing, frequency cap, and automatic display.',
  schema: promoPopupSettingsSchema,
  defaults: promoPopupSettingsDefaults,
};
