import { z } from '@/src/valdevra/zodCompat';
import { valdevraReturnToProjectManifest } from './manifest';

export const returnToProjectSettingsSchema = z.object({
  enforceTopRight: z.boolean(),
  requireDashboardPermission: z.boolean(),
  allowThemeOverrides: z.boolean(),
  defaultLabel: z.string().min(1).max(32),
  defaultSize: z.enum(['xs', 'sm', 'md']),
  defaultVariant: z.enum(['outline', 'solid', 'subtle']),
  defaultOffsetTopPx: z.number().min(8).max(96),
  defaultOffsetRightPx: z.number().min(8).max(96),
});

export type ReturnToProjectSettings = z.infer<typeof returnToProjectSettingsSchema>;

export const returnToProjectSettingsDefaults: ReturnToProjectSettings = {
  enforceTopRight: true,
  requireDashboardPermission: true,
  allowThemeOverrides: true,
  defaultLabel: 'Dashboard',
  defaultSize: 'sm',
  defaultVariant: 'outline',
  defaultOffsetTopPx: 12,
  defaultOffsetRightPx: 12,
};

export const returnToProjectSettingsConfig = {
  id: valdevraReturnToProjectManifest.id,
  title: 'Return to Project Settings',
  description:
    'Configure global enforcement and defaults for the compact top-right back-to-dashboard button across every theme. Per-theme appearance and placement overrides are configured in each theme’s Project Dashboard tab.',
  schema: returnToProjectSettingsSchema,
  defaults: returnToProjectSettingsDefaults,
};
