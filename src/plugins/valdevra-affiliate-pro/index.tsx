import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraAffiliateProManifest } from './manifest';
import { affiliateProSettingsConfig, type AffiliateProSettings } from './settings';
import {
  AffiliateDealBlockEditor,
  createAffiliateAfterSlot,
  createAffiliateBeforeSlot,
  createAffiliateDealBlockRender,
  createAffiliateSidebarSlot,
} from './components/AffiliateProComponents';

export { valdevraAffiliateProManifest, affiliateProSettingsConfig };

export const valdevraAffiliateProPlugin = defineValdevraPlugin<AffiliateProSettings>({
  manifest: valdevraAffiliateProManifest,
  settings: affiliateProSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'affiliate-deal-box',
      label: 'Affiliate Deal Box',
      category: 'plugin',
      description: 'Standalone partner offer box with price comparison, savings badge, and copyable coupon.',
      defaultData: {
        title: 'Verified Partner Edition',
        storeName: 'Official Partner Store',
        price: '$59.99',
        originalPrice: '$69.99',
        url: 'https://example.com/partner-offer',
        ctaLabel: 'Check Best Price',
        couponCode: 'VALDEVRA15',
        buttonStyle: 'gradient',
        offers: [
          {
            store: 'Official Partner Store',
            price: '$59.99',
            originalPrice: '$69.99',
            url: 'https://example.com/partner-offer',
            highlight: true,
          },
          {
            store: 'Direct Digital Store',
            price: '$64.99',
            originalPrice: '$69.99',
            url: 'https://example.com/direct-store',
          },
        ],
      },
      EditorComponent: AffiliateDealBlockEditor,
      RenderComponent: createAffiliateDealBlockRender(api, ctx.getSettings),
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.beforeContent',
      priority: 12,
      Component: createAffiliateBeforeSlot(api, ctx.getSettings),
    },
    {
      slotName: 'frontend.afterContent',
      priority: 6,
      Component: createAffiliateAfterSlot(api, ctx.getSettings),
    },
    {
      slotName: 'frontend.sidebar',
      priority: 14,
      Component: createAffiliateSidebarSlot(api, ctx.getSettings),
    },
  ],
});

export default valdevraAffiliateProPlugin;
