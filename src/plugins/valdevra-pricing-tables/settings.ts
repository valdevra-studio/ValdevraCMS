import { z } from '@/src/valdevra/zodCompat';
import { valdevraPricingTablesManifest } from './manifest';

export const pricingTablesSettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(220),
  currencySymbol: z.string().min(1).max(4),
  enableAnnualToggle: z.boolean(),
  annualDiscountPercent: z.number().int().min(0).max(60),
  highlightTier: z.enum(['starter', 'pro', 'enterprise']),
  connectToCart: z.boolean(),
  starterPlanSpec: z.string().min(5).max(400),
  proPlanSpec: z.string().min(5).max(400),
  enterprisePlanSpec: z.string().min(5).max(400),
  autoShowAfterContent: z.boolean(),
});

export type PricingTablesSettings = z.infer<typeof pricingTablesSettingsSchema>;

export const pricingTablesSettingsDefaults: PricingTablesSettings = {
  heading: 'Transparent Plans for Every Team',
  subheading: 'Switch between monthly flexibility and discounted annual billing at any time.',
  currencySymbol: '$',
  enableAnnualToggle: true,
  annualDiscountPercent: 20,
  highlightTier: 'pro',
  connectToCart: true,
  starterPlanSpec:
    'Starter|29|For solo creators & launches|Up to 3 team seats;Standard email support;Custom domain SSL;Weekly exports|Choose Starter',
  proPlanSpec:
    'Growth Pro|79|For scaling businesses & stores|Up to 15 team seats;Priority 24/7 support;Multi-currency checkout;Advanced role permissions;Automated webhooks|Start Growth Pro',
  enterprisePlanSpec:
    'Enterprise|249|For multi-brand organizations|Unlimited seats;Dedicated SLA manager;Custom security review;Audit trail retention;Onboarding workshop|Select Enterprise',
  autoShowAfterContent: false,
};

export const pricingTablesSettingsConfig = {
  id: valdevraPricingTablesManifest.id,
  title: 'Pricing Tables Settings',
  description: 'Define tier titles, monthly prices, feature lists (pipe-delimited), and billing toggles.',
  schema: pricingTablesSettingsSchema,
  defaults: pricingTablesSettingsDefaults,
};
