import { z } from '@/src/valdevra/zodCompat';
import { valdevraAnalyticsManifest } from './manifest';

export const analyticsSettingsSchema = z.object({
  enableTracking: z.boolean(),
  maxTopRoutes: z.number().int().min(3).max(20),
  ignoreAdminReferrers: z.boolean(),
});

export type AnalyticsSettings = z.infer<typeof analyticsSettingsSchema>;

export const analyticsSettingsDefaults: AnalyticsSettings = {
  enableTracking: true,
  maxTopRoutes: 5,
  ignoreAdminReferrers: true,
};

export const analyticsSettingsConfig = {
  id: valdevraAnalyticsManifest.id,
  title: 'Analytics Widget Configuration',
  description: 'Control route traffic collection and dashboard display limits.',
  schema: analyticsSettingsSchema,
  defaults: analyticsSettingsDefaults,
};
