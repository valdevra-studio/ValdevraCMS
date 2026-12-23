import { z } from '@/src/valdevra/zodCompat';
import { valdevraAffiliateProManifest } from './manifest';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const affiliateProSettingsSchema = z.object({
  placement: z
    .enum(['bottom', 'top', 'both'])
    .describe('Where the full Affiliate & Price Comparison card automatically renders on articles.'),
  showHeaderDealBar: z
    .boolean()
    .describe('Display a compact clickable partner & header link strip above the article body.'),
  showSidebarDealCard: z
    .boolean()
    .describe('Display a compact verified partner price & coupon card in the theme sidebar.'),
  showOnPages: z
    .boolean()
    .describe('Also render automatic affiliate widgets on static pages that have partner links.'),
  brandLabel: z
    .string()
    .min(1)
    .max(60)
    .describe('Default partner store name shown above affiliate CTA blocks when not overridden per article.'),
  defaultCtaLabel: z
    .string()
    .min(1)
    .max(60)
    .describe('Fallback call-to-action button label when an article leaves affiliateLabel blank.'),
  showPriceComparison: z
    .boolean()
    .describe('Show the multi-retailer offer comparison table when multiple stores are listed.'),
  highlightBestPrice: z
    .boolean()
    .describe('Automatically elevate and highlight the best-value or featured retailer offer.'),
  showDiscountBadges: z
    .boolean()
    .describe('Display calculated percentage savings next to discounted prices.'),
  showCouponCopy: z
    .boolean()
    .describe('Show one-click clipboard copy buttons for article coupon codes.'),
  buttonStyle: z
    .enum(['gradient', 'solid', 'outline-glow'])
    .describe('Default visual style for affiliate CTA buttons (per-article overrides take priority).'),
  buttonStartColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #E11D48')
    .describe('Primary/start color for affiliate CTA buttons.'),
  buttonEndColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #F59E0B')
    .describe('End color used when button style is gradient.'),
  buttonTextColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #FFFFFF')
    .describe('Text color used on solid and gradient affiliate CTA buttons.'),
  showDisclosure: z
    .boolean()
    .describe('Show a transparent FTC-style partner disclosure note under deal buttons.'),
  disclosureText: z
    .string()
    .max(220)
    .describe('Disclosure statement shown beneath full affiliate comparison panels.'),
  addSponsoredRel: z
    .boolean()
    .describe('Add rel="sponsored noopener noreferrer" to outbound affiliate partner links.'),
  avoidThemeDuplication: z
    .boolean()
    .describe('Automatically yield built-in slots on Valdevra CineReview Pro so deal boxes never duplicate.'),
});

export type AffiliateProSettings = z.infer<typeof affiliateProSettingsSchema>;

export const affiliateProSettingsDefaults: AffiliateProSettings = {
  placement: 'bottom',
  showHeaderDealBar: true,
  showSidebarDealCard: true,
  showOnPages: false,
  brandLabel: 'Verified Partner Store',
  defaultCtaLabel: 'Check Best Price',
  showPriceComparison: true,
  highlightBestPrice: true,
  showDiscountBadges: true,
  showCouponCopy: true,
  buttonStyle: 'gradient',
  buttonStartColor: '#E11D48',
  buttonEndColor: '#F59E0B',
  buttonTextColor: '#FFFFFF',
  showDisclosure: true,
  disclosureText:
    'Affiliate disclosure: qualifying purchases made via verified partner links may earn a commission at no extra cost to you.',
  addSponsoredRel: true,
  avoidThemeDuplication: true,
};

export const affiliateProSettingsConfig = {
  id: valdevraAffiliateProManifest.id,
  title: 'Affiliate & Header Link Pro Settings',
  description: 'Configure partner link styles, header deal strip, multi-store comparisons, coupons, and disclosures.',
  schema: affiliateProSettingsSchema,
  defaults: affiliateProSettingsDefaults,
};
