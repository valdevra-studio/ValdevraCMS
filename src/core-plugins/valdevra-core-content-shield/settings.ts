import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreContentShieldManifest } from './manifest';

export const coreContentShieldSettingsSchema = z.object({
  stripScriptAndEventAttrs: z.boolean(),
  enforceHttpsOutboundLinks: z.boolean(),
  addNoopenerNoreferrer: z.boolean(),
  blockDataUriImages: z.boolean(),
  warnOnExternalIframe: z.boolean(),
  allowedEmbedHostsCsv: z.string().max(320),
  strictMarkdownHtmlFilter: z.boolean(),
});

export type CoreContentShieldSettings = z.infer<typeof coreContentShieldSettingsSchema>;

export const coreContentShieldSettingsDefaults: CoreContentShieldSettings = {
  stripScriptAndEventAttrs: true,
  enforceHttpsOutboundLinks: true,
  addNoopenerNoreferrer: true,
  blockDataUriImages: true,
  warnOnExternalIframe: true,
  allowedEmbedHostsCsv: 'youtube.com, youtu.be, player.vimeo.com',
  strictMarkdownHtmlFilter: true,
};

export const coreContentShieldSettingsConfig = {
  id: valdevraCoreContentShieldManifest.id,
  title: 'Core Content Sanitizer & Link Guard Settings',
  description:
    'Configure HTML sanitizer strictness, HTTPS outbound link enforcement, data-URI blocking, and trusted embed hosts.',
  schema: coreContentShieldSettingsSchema,
  defaults: coreContentShieldSettingsDefaults,
};
