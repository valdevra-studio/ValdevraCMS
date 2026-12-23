import { z } from '@/src/valdevra/zodCompat';
import { valdevraMaintenanceModeManifest } from './manifest';

export const maintenanceModeSettingsSchema = z.object({
  maintenanceActive: z.boolean(),
  headline: z.string().min(2).max(90),
  message: z.string().min(6).max(320),
  etaLabel: z.string().max(80),
  contactEmail: z.string().email(),
  showAdminLoginLink: z.boolean(),
  allowPreviewDismiss: z.boolean(),
});

export type MaintenanceModeSettings = z.infer<typeof maintenanceModeSettingsSchema>;

export const maintenanceModeSettingsDefaults: MaintenanceModeSettings = {
  maintenanceActive: false,
  headline: 'Scheduled Storefront Update',
  message:
    'We are deploying fresh product releases and performance improvements. Normal storefront access will return shortly.',
  etaLabel: 'Estimated return: ~30 minutes',
  contactEmail: 'status@valdevra.example',
  showAdminLoginLink: true,
  allowPreviewDismiss: true,
};

export const maintenanceModeSettingsConfig = {
  id: valdevraMaintenanceModeManifest.id,
  title: 'Maintenance & Coming Soon Settings',
  description: 'Toggle live maintenance mode (defaults to standby) and customize visitor notice copy.',
  schema: maintenanceModeSettingsSchema,
  defaults: maintenanceModeSettingsDefaults,
};
