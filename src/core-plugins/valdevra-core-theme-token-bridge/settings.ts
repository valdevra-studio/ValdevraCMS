import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreThemeTokenBridgeManifest } from './manifest';

export const coreThemeTokenBridgeSettingsSchema = z.object({
  enforceContrastFloor: z.boolean(),
  fallbackAccentHex: z.string().min(4).max(16),
  maxContainerWidthPx: z.number().int().min(960).max(1600),
  enableReducedMotionToken: z.boolean(),
  injectCssCustomVars: z.boolean(),
  validateMandatorySlots: z.boolean(),
  tokenNamespacePrefix: z.string().min(2).max(24),
});

export type CoreThemeTokenBridgeSettings = z.infer<typeof coreThemeTokenBridgeSettingsSchema>;

export const coreThemeTokenBridgeSettingsDefaults: CoreThemeTokenBridgeSettings = {
  enforceContrastFloor: true,
  fallbackAccentHex: '#2563EB',
  maxContainerWidthPx: 1280,
  enableReducedMotionToken: true,
  injectCssCustomVars: true,
  validateMandatorySlots: true,
  tokenNamespacePrefix: 'valdevra',
};

export const coreThemeTokenBridgeSettingsConfig = {
  id: valdevraCoreThemeTokenBridgeManifest.id,
  title: 'Core Theme Token & Slot Bridge Settings',
  description:
    'Configure WCAG contrast validation, fallback accent tokens, container width limits, and CSS custom variable prefixes.',
  schema: coreThemeTokenBridgeSettingsSchema,
  defaults: coreThemeTokenBridgeSettingsDefaults,
};
