import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreMediaProManifest } from './manifest';

export const coreMediaProSettingsSchema = z.object({
  requireAltText: z.boolean(),
  defaultFocalPointX: z.number().int().min(0).max(100),
  defaultFocalPointY: z.number().int().min(0).max(100),
  maxUploadSizeKb: z.number().int().min(128).max(10240),
  preferredDeliveryFormat: z.enum(['avif-webp', 'webp', 'original']),
  generateResponsiveSrcsetHints: z.boolean(),
  autoFlagOversizedAssets: z.boolean(),
});

export type CoreMediaProSettings = z.infer<typeof coreMediaProSettingsSchema>;

export const coreMediaProSettingsDefaults: CoreMediaProSettings = {
  requireAltText: true,
  defaultFocalPointX: 50,
  defaultFocalPointY: 50,
  maxUploadSizeKb: 2048,
  preferredDeliveryFormat: 'avif-webp',
  generateResponsiveSrcsetHints: true,
  autoFlagOversizedAssets: true,
};

export const coreMediaProSettingsConfig = {
  id: valdevraCoreMediaProManifest.id,
  title: 'Core Media Pipeline Settings',
  description:
    'Configure alt-text compliance, focal coordinates, delivery formats, srcset hints, and asset payload budgets.',
  schema: coreMediaProSettingsSchema,
  defaults: coreMediaProSettingsDefaults,
};
