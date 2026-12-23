import { z } from '@/src/valdevra/zodCompat';
import { valdevraAccessibilityKitManifest } from './manifest';

export const accessibilityKitSettingsSchema = z.object({
  buttonLabel: z.string().min(2).max(36),
  placement: z.enum(['footer', 'floating-left', 'floating-right']),
  enableTextScale: z.boolean(),
  enableUnderlineLinks: z.boolean(),
  enableReadableSpacing: z.boolean(),
  enableHighContrast: z.boolean(),
});

export type AccessibilityKitSettings = z.infer<typeof accessibilityKitSettingsSchema>;

export const accessibilityKitSettingsDefaults: AccessibilityKitSettings = {
  buttonLabel: 'Accessibility',
  placement: 'footer',
  enableTextScale: true,
  enableUnderlineLinks: true,
  enableReadableSpacing: true,
  enableHighContrast: true,
};

export const accessibilityKitSettingsConfig = {
  id: valdevraAccessibilityKitManifest.id,
  title: 'Accessibility Toolbar Settings',
  description: 'Choose visitor reading controls and whether the launcher sits in the footer or floats.',
  schema: accessibilityKitSettingsSchema,
  defaults: accessibilityKitSettingsDefaults,
};
