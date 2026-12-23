import { z } from '@/src/valdevra/zodCompat';
import { valdevraCountdownTimerManifest } from './manifest';

export const countdownTimerSettingsSchema = z.object({
  campaignTitle: z.string().min(2).max(90),
  campaignSubtitle: z.string().max(200),
  targetIsoDate: z.string().max(40),
  evergreenHours: z.number().int().min(1).max(720),
  couponCode: z.string().max(32),
  ctaLabel: z.string().max(40),
  ctaHref: z.string().max(200),
  expiredMessage: z.string().max(120),
  autoPlacement: z.enum(['none', 'beforeContent', 'afterContent']),
});

export type CountdownTimerSettings = z.infer<typeof countdownTimerSettingsSchema>;

export const countdownTimerSettingsDefaults: CountdownTimerSettings = {
  campaignTitle: 'Seasonal Direct Store Event',
  campaignSubtitle: 'Save on collector editions and flagship hardware bundles before the clock resets.',
  targetIsoDate: '',
  evergreenHours: 48,
  couponCode: 'STORE10',
  ctaLabel: 'Shop Event',
  ctaHref: '/archive/post',
  expiredMessage: 'This limited campaign window has ended.',
  autoPlacement: 'none',
};

export const countdownTimerSettingsConfig = {
  id: valdevraCountdownTimerManifest.id,
  title: 'Flash Sale Countdown Settings',
  description: 'Set fixed ISO deadlines or rolling evergreen hours, voucher codes, and placement.',
  schema: countdownTimerSettingsSchema,
  defaults: countdownTimerSettingsDefaults,
};
