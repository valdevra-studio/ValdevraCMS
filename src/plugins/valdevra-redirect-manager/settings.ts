import { z } from '@/src/valdevra/zodCompat';
import { valdevraRedirectManagerManifest } from './manifest';

export const redirectManagerSettingsSchema = z.object({
  enableRedirects: z.boolean(),
  defaultStatusCode: z.enum(['301', '302']),
  caseInsensitiveMatch: z.boolean(),
  preserveQueryParams: z.boolean(),
  seedRulesText: z.string().max(1200),
  showRedirectToast: z.boolean(),
});

export type RedirectManagerSettings = z.infer<typeof redirectManagerSettingsSchema>;

export const redirectManagerSettingsDefaults: RedirectManagerSettings = {
  enableRedirects: true,
  defaultStatusCode: '301',
  caseInsensitiveMatch: true,
  preserveQueryParams: true,
  seedRulesText: '/shop -> /archive/post\n/deals -> /archive/post',
  showRedirectToast: true,
};

export const redirectManagerSettingsConfig = {
  id: valdevraRedirectManagerManifest.id,
  title: 'URL Redirect Manager Settings',
  description: 'Configure redirect matching behavior and static fallback rules (source -> destination per line).',
  schema: redirectManagerSettingsSchema,
  defaults: redirectManagerSettingsDefaults,
};
