import { defineValdevraPlugin, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreContentShieldManifest } from './manifest';
import {
  coreContentShieldSettingsConfig,
  type CoreContentShieldSettings,
} from './settings';

export { valdevraCoreContentShieldManifest, coreContentShieldSettingsConfig };

export function isAllowedEmbedHost(url: string, allowedHostsCsv: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const allowed = allowedHostsCsv
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    return allowed.some((dom) => host === dom || host.endsWith(`.${dom}`));
  } catch {
    return false;
  }
}

export function sanitizeOutboundUrlStrict(rawUrl: string, enforceHttps: boolean): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '#';
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return '#';
  if (trimmed.startsWith('/')) return trimmed;
  if (enforceHttps && /^http:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  return trimmed;
}

export const valdevraCoreContentShieldPlugin = defineValdevraPlugin<CoreContentShieldSettings>({
  manifest: valdevraCoreContentShieldManifest,
  settings: coreContentShieldSettingsConfig,
  services: (api, ctx) => ({
    'core:content-shield': {
      sanitizeRichHtml: (html: string) => {
        const s = ctx.getSettings();
        if (!s.stripScriptAndEventAttrs && !s.strictMarkdownHtmlFilter) return html;
        let out = api.security.sanitizeHtml(html);
        if (s.blockDataUriImages) {
          out = out.replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, '');
        }
        return out;
      },
      cleanLink: (url: string) =>
        sanitizeOutboundUrlStrict(url, ctx.getSettings().enforceHttpsOutboundLinks),
      getLinkRelAttribute: () =>
        ctx.getSettings().addNoopenerNoreferrer ? 'noopener noreferrer' : 'noopener',
      isTrustedEmbed: (url: string) =>
        isAllowedEmbedHost(url, ctx.getSettings().allowedEmbedHostsCsv),
    },
  }),
  hooks: (api, ctx) => ({
    filters: [
      {
        hook: 'content:beforeSave',
        priority: 12,
        handler: (value: unknown) => {
          if (!value || typeof value !== 'object') return value;
          const s = ctx.getSettings();
          const entry = value as ValdevraContentEntry;
          const cleanBlocks = (entry.blocks ?? []).map((blk) => {
            const nextData = { ...(blk.data ?? {}) };
            if (typeof nextData.text === 'string' && (s.stripScriptAndEventAttrs || s.strictMarkdownHtmlFilter)) {
              let cleaned = api.security.sanitizeHtml(nextData.text);
              if (s.blockDataUriImages) {
                cleaned = cleaned.replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, '');
              }
              nextData.text = cleaned;
            }
            if (typeof nextData.url === 'string') {
              const cleanUrl = sanitizeOutboundUrlStrict(
                nextData.url,
                s.enforceHttpsOutboundLinks
              );
              nextData.url = cleanUrl;
              if (
                blk.type === 'video' &&
                s.warnOnExternalIframe &&
                cleanUrl.startsWith('http') &&
                !isAllowedEmbedHost(cleanUrl, s.allowedEmbedHostsCsv)
              ) {
                api.logger.warn(
                  `Content Shield: embed URL "${cleanUrl}" is outside allowlist [${s.allowedEmbedHostsCsv}].`
                );
              }
            }
            if (typeof nextData.src === 'string' && s.blockDataUriImages && /^data:image\//i.test(nextData.src)) {
              nextData.src = '';
            }
            return { ...blk, data: nextData };
          });

          const nextFields = { ...(entry.fields ?? {}) };
          if (typeof nextFields.affiliateUrl === 'string' && nextFields.affiliateUrl.trim()) {
            nextFields.affiliateUrl = sanitizeOutboundUrlStrict(
              nextFields.affiliateUrl,
              s.enforceHttpsOutboundLinks
            );
          }

          return {
            ...entry,
            fields: nextFields,
            blocks: cleanBlocks,
          };
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-shield-scan',
      label: 'Core Shield: Scan Published Entries for Unsafe Links & Embeds',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const entries = await api.content.query('*');
        let iframeWarnings = 0;
        if (s.warnOnExternalIframe) {
          for (const entry of entries) {
            const raw = JSON.stringify(entry.blocks ?? []);
            if (raw.includes('<iframe')) iframeWarnings += 1;
          }
        }
        api.ui.notify({
          title: 'Core Content Shield Scan Complete',
          description: `Audited ${entries.length} entries (HTTPS=${s.enforceHttpsOutboundLinks ? 'strict' : 'off'}, rel=${s.addNoopenerNoreferrer ? 'noopener noreferrer' : 'default'}). Flagged iframes: ${iframeWarnings}.`,
          variant: iframeWarnings > 0 ? 'warning' : 'success',
        });
      },
    },
  ],
});

export default valdevraCoreContentShieldPlugin;
