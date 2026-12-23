import { z } from '@/src/valdevra/zodCompat';
import { valdevraFaqAccordionManifest } from './manifest';

export const faqAccordionSettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(200),
  enableSearch: z.boolean(),
  allowMultipleOpen: z.boolean(),
  expandFirstByDefault: z.boolean(),
  showCategoryFilter: z.boolean(),
  faqEntriesText: z.string().min(8).max(2200),
  autoShowAfterContent: z.boolean(),
});

export type FaqAccordionSettings = z.infer<typeof faqAccordionSettingsSchema>;

export const faqAccordionSettingsDefaults: FaqAccordionSettings = {
  heading: 'Frequently Asked Questions',
  subheading: 'Quick answers about ordering, shipping, licensing, and warranties.',
  enableSearch: true,
  allowMultipleOpen: false,
  expandFirstByDefault: true,
  showCategoryFilter: true,
  faqEntriesText:
    'Orders|How quickly do direct orders ship?|In-stock hardware dispatches within one business day with full tracking. Digital editions arrive immediately after confirmation.\nOrders|Can I apply promo codes like STORE10?|Yes. Open the Shopping Bag drawer, enter your voucher code in the promo field, and click Apply before checking out.\nWarranty|What is covered by the 30-day guarantee?|Every direct store purchase includes a 30-day return window plus manufacturer warranty coverage.\nBilling|Do you provide VAT or team invoices?|Yes. Every receipt includes an order reference, line-item tax breakdown, and PO billing option at checkout.',
  autoShowAfterContent: false,
};

export const faqAccordionSettingsConfig = {
  id: valdevraFaqAccordionManifest.id,
  title: 'FAQ Accordion Settings',
  description: 'Add questions using Category|Question|Answer (one per line) and toggle filters.',
  schema: faqAccordionSettingsSchema,
  defaults: faqAccordionSettingsDefaults,
};
