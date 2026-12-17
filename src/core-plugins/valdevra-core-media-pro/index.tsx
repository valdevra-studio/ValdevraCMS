import { defineValdevraPlugin, type ValdevraMediaItem } from '@cmsvaldevra/sdk';
import { valdevraCoreMediaProManifest } from './manifest';
import { coreMediaProSettingsConfig, type CoreMediaProSettings } from './settings';

export { valdevraCoreMediaProManifest, coreMediaProSettingsConfig };

export function computeFocalObjectPosition(xPercent: number, yPercent: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  return `${clamp(xPercent)}% ${clamp(yPercent)}%`;
}

export function auditMediaAltCompliance(
  items: readonly Pick<ValdevraMediaItem, 'id' | 'alt' | 'sizeBytes'>[],
  maxSizeKb: number
): { total: number; missingAltCount: number; oversizedCount: number } {
  const maxBytes = Math.max(1, maxSizeKb) * 1024;
  let missingAltCount = 0;
  let oversizedCount = 0;
  for (const item of items) {
    if (!item.alt || !item.alt.trim()) missingAltCount += 1;
    if ((item.sizeBytes ?? 0) > maxBytes) oversizedCount += 1;
  }
  return { total: items.length, missingAltCount, oversizedCount };
}

export const valdevraCoreMediaProPlugin = defineValdevraPlugin<CoreMediaProSettings>({
  manifest: valdevraCoreMediaProManifest,
  settings: coreMediaProSettingsConfig,
  services: (_api, ctx) => ({
    'core:media-pipeline': {
      getDefaultFocalCss: () => {
        const s = ctx.getSettings();
        return computeFocalObjectPosition(s.defaultFocalPointX, s.defaultFocalPointY);
      },
      getDeliveryFormat: () => ctx.getSettings().preferredDeliveryFormat,
      shouldEmitSrcsetHints: () => ctx.getSettings().generateResponsiveSrcsetHints,
      auditAssets: (items: readonly Pick<ValdevraMediaItem, 'id' | 'alt' | 'sizeBytes'>[]) =>
        auditMediaAltCompliance(items, ctx.getSettings().maxUploadSizeKb),
      getPipelineConfig: () => ({ ...ctx.getSettings() }),
    },
  }),
  hooks: (api, ctx) => ({
    filters: [
      {
        hook: 'media:beforeAdd',
        priority: 10,
        handler: (value: unknown) => {
          if (!value || typeof value !== 'object') return value;
          const s = ctx.getSettings();
          const item = value as Omit<ValdevraMediaItem, 'id' | 'createdAt'>;
          let nextAlt = item.alt ?? '';
          if (s.requireAltText && !nextAlt.trim()) {
            nextAlt = (item.filename ?? 'Media asset')
              .replace(/\.[a-z0-9]+$/i, '')
              .replace(/[-_]+/g, ' ')
              .trim();
            api.logger.info(
              `Core Media Pipeline auto-populated missing alt text "${nextAlt}" (${computeFocalObjectPosition(s.defaultFocalPointX, s.defaultFocalPointY)}).`
            );
          }
          if (s.autoFlagOversizedAssets && (item.sizeBytes ?? 0) > s.maxUploadSizeKb * 1024) {
            api.ui.notify({
              title: 'Oversized Media Asset Flagged',
              description: `"${item.filename}" exceeds the ${s.maxUploadSizeKb} KB Core Media Pro limit (${s.preferredDeliveryFormat}).`,
              variant: 'warning',
            });
          }
          return {
            ...item,
            alt: nextAlt,
          };
        },
      },
    ],
    actions: [
      {
        hook: 'media:afterAdd',
        priority: 10,
        handler: (payload: unknown) => {
          const item = payload as ValdevraMediaItem | undefined;
          if (!item) return;
          const s = ctx.getSettings();
          api.logger.info(
            `Registered media "${item.filename}" [format=${s.preferredDeliveryFormat}, srcset=${s.generateResponsiveSrcsetHints}, focal=${computeFocalObjectPosition(s.defaultFocalPointX, s.defaultFocalPointY)}].`
          );
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-media-audit',
      label: 'Core Media: Audit Alt Text & Payload Budgets',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const items = await api.media.list();
        const report = auditMediaAltCompliance(items, s.maxUploadSizeKb);
        const warnings: string[] = [];
        if (s.requireAltText && report.missingAltCount > 0) {
          warnings.push(`${report.missingAltCount} missing alt text`);
        }
        if (s.autoFlagOversizedAssets && report.oversizedCount > 0) {
          warnings.push(`${report.oversizedCount} over ${s.maxUploadSizeKb}KB`);
        }
        api.ui.notify({
          title: 'Core Media Pipeline Audit',
          description:
            warnings.length > 0
              ? `Checked ${report.total} assets (${s.preferredDeliveryFormat}): ${warnings.join(', ')}.`
              : `All ${report.total} media assets pass alt-text and ${s.maxUploadSizeKb}KB budgets.`,
          variant: warnings.length > 0 ? 'warning' : 'success',
        });
      },
    },
  ],
});

export default valdevraCoreMediaProPlugin;
