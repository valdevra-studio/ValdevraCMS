import { z } from '@/src/valdevra/zodCompat';
import { valdevraBookingSchedulerManifest } from './manifest';

export const bookingSchedulerSettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(220),
  serviceTypes: z.string().min(2).max(320),
  timeSlots: z.string().min(2).max(240),
  durationMinutes: z.number().int().min(15).max(240),
  timezoneLabel: z.string().min(2).max(40),
  confirmationPrefix: z.string().min(2).max(8),
  allowWeekendBookings: z.boolean(),
  autoPlacement: z.enum(['none', 'afterContent', 'sidebar']),
});

export type BookingSchedulerSettings = z.infer<typeof bookingSchedulerSettingsSchema>;

export const bookingSchedulerSettingsDefaults: BookingSchedulerSettings = {
  heading: 'Book a Consultation',
  subheading: 'Pick a service, preferred date, and open time slot for an instant confirmation.',
  serviceTypes: 'Discovery Call, Product Demo, Technical Audit, Strategy Session',
  timeSlots: '09:00, 10:30, 13:00, 14:30, 16:00',
  durationMinutes: 45,
  timezoneLabel: 'UTC / Local',
  confirmationPrefix: 'BKG',
  allowWeekendBookings: false,
  autoPlacement: 'none',
};

export const bookingSchedulerSettingsConfig = {
  id: valdevraBookingSchedulerManifest.id,
  title: 'Appointment Booking Settings',
  description: 'Manage bookable services, daily time slots, session length, and automatic placement.',
  schema: bookingSchedulerSettingsSchema,
  defaults: bookingSchedulerSettingsDefaults,
};
