import { z } from '@/src/valdevra/zodCompat';
import { valdevraBusinessHoursManifest } from './manifest';

export const businessHoursSettingsSchema = z.object({
  locationName: z.string().min(2).max(80),
  streetAddress: z.string().min(2).max(120),
  cityCountry: z.string().min(2).max(100),
  phone: z.string().max(40),
  email: z.string().email(),
  weekdayHours: z.string().min(2).max(40),
  saturdayHours: z.string().min(2).max(40),
  sundayHours: z.string().min(2).max(40),
  timezoneLabel: z.string().min(2).max(40),
  placement: z.enum(['none', 'sidebar', 'footer']),
});

export type BusinessHoursSettings = z.infer<typeof businessHoursSettingsSchema>;

export const businessHoursSettingsDefaults: BusinessHoursSettings = {
  locationName: 'Valdevra Studio Flagship',
  streetAddress: '742 Meridian Avenue, Suite 4B',
  cityCountry: 'Zurich, CH-8001, Switzerland',
  phone: '+41 44 555 0194',
  email: 'hello@valdevra.example',
  weekdayHours: '09:00-18:00',
  saturdayHours: '10:00-15:00',
  sundayHours: 'Closed',
  timezoneLabel: 'CET (UTC+1)',
  placement: 'none',
};

export const businessHoursSettingsConfig = {
  id: valdevraBusinessHoursManifest.id,
  title: 'Locations & Business Hours Settings',
  description: 'Set street address, contact details, daily schedule (HH:MM-HH:MM or Closed), and placement.',
  schema: businessHoursSettingsSchema,
  defaults: businessHoursSettingsDefaults,
};
