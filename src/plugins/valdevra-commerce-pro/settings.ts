import { z } from '@/src/valdevra/zodCompat';
import { valdevraCommerceProManifest } from './manifest';

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const commerceProSettingsSchema = z.object({
  storeName: z
    .string()
    .min(1)
    .max(80)
    .describe('Brand name printed inside the shopping bag drawer, checkout summary, and order receipts.'),
  currencyCode: z
    .enum(['USD', 'EUR', 'GBP'])
    .describe('ISO currency code shown on order receipts and checkout totals.'),
  currencySymbol: z
    .string()
    .min(1)
    .max(4)
    .describe('Currency symbol prefixed to product prices (e.g. $, €, £).'),
  defaultProductPrice: z
    .number()
    .min(1)
    .max(50000)
    .describe('Fallback direct-store unit price when an article does not specify a price field.'),
  taxRatePercent: z
    .number()
    .min(0)
    .max(35)
    .describe('Estimated sales tax / VAT percentage applied at checkout.'),
  shippingFlatRate: z
    .number()
    .min(0)
    .max(500)
    .describe('Standard flat-rate shipping fee added when subtotal is below the free-shipping threshold.'),
  freeShippingThreshold: z
    .number()
    .min(0)
    .max(10000)
    .describe('Order subtotal required to unlock complimentary shipping (set 0 for always free).'),
  enableCoupons: z
    .boolean()
    .describe('Allow shoppers to apply promo codes inside the shopping bag drawer.'),
  storeCouponCode: z
    .string()
    .max(32)
    .describe('Storewide promo code accepted at checkout (e.g. STORE10).'),
  storeCouponPercent: z
    .number()
    .int()
    .min(0)
    .max(80)
    .describe('Percentage discount granted when the storewide promo code is applied.'),
  enableWishlist: z
    .boolean()
    .describe('Display Save to Wishlist toggles on buy boxes and inside the bag drawer.'),
  enableBuyBoxTop: z
    .boolean()
    .describe('Automatically display a compact direct-purchase bar above article content.'),
  enableBuyBoxBottom: z
    .boolean()
    .describe('Automatically display the full Product Buy Box below article content.'),
  showSidebarBuyCard: z
    .boolean()
    .describe('Display a sticky quick-buy & wishlist card in the theme sidebar slot.'),
  showHeaderCartButton: z
    .boolean()
    .describe('Render a compact Shopping Bag button bar inside the theme frontend.header slot.'),
  buttonStartColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #E11D48')
    .describe('Start color for Add to Cart and Checkout gradient buttons.'),
  buttonEndColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Use a valid hex color such as #F59E0B')
    .describe('End color for Add to Cart and Checkout gradient buttons.'),
  checkoutNotice: z
    .string()
    .max(200)
    .describe('Short shipping or checkout assurance message shown inside the drawer.'),
  showOnPages: z
    .boolean()
    .describe('Also render automatic product buy boxes on static pages when enabled.'),
});

export type CommerceProSettings = z.infer<typeof commerceProSettingsSchema>;

export const commerceProSettingsDefaults: CommerceProSettings = {
  storeName: 'StoreValdevra Direct',
  currencyCode: 'USD',
  currencySymbol: '$',
  defaultProductPrice: 59.99,
  taxRatePercent: 8,
  shippingFlatRate: 9.95,
  freeShippingThreshold: 75,
  enableCoupons: true,
  storeCouponCode: 'STORE10',
  storeCouponPercent: 10,
  enableWishlist: true,
  enableBuyBoxTop: false,
  enableBuyBoxBottom: true,
  showSidebarBuyCard: true,
  showHeaderCartButton: true,
  buttonStartColor: '#E11D48',
  buttonEndColor: '#F59E0B',
  checkoutNotice: 'Simulated direct checkout · Free express shipping on orders over $75.',
  showOnPages: false,
};

export const commerceProSettingsConfig = {
  id: valdevraCommerceProManifest.id,
  title: 'Valdevra Commerce Pro Settings',
  description: 'Configure currency, shipping & tax rules, promo coupons, cart drawer, and automatic buy boxes.',
  schema: commerceProSettingsSchema,
  defaults: commerceProSettingsDefaults,
};
