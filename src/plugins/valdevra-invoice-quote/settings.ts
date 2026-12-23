import { z } from '@/src/valdevra/zodCompat';
import { valdevraInvoiceQuoteManifest } from './manifest';

export const invoiceQuoteSettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(220),
  currencySymbol: z.string().min(1).max(4),
  baseFee: z.number().min(0).max(500000),
  unitLabel: z.string().min(1).max(40),
  unitRate: z.number().min(1).max(100000),
  maxUnits: z.number().int().min(1).max(500),
  taxPercent: z.number().min(0).max(50),
  addonsList: z.string().max(500),
  autoShowAfterContent: z.boolean(),
});

export type InvoiceQuoteSettings = z.infer<typeof invoiceQuoteSettingsSchema>;

export const invoiceQuoteSettingsDefaults: InvoiceQuoteSettings = {
  heading: 'Instant Project Estimate',
  subheading: 'Adjust scope and optional deliverables to calculate a transparent quote.',
  currencySymbol: '$',
  baseFee: 450,
  unitLabel: 'Consulting Hours',
  unitRate: 120,
  maxUnits: 80,
  taxPercent: 10,
  addonsList: 'Priority Turnaround:350, Dedicated SLA Support:500, Team Onboarding Workshop:400',
  autoShowAfterContent: false,
};

export const invoiceQuoteSettingsConfig = {
  id: valdevraInvoiceQuoteManifest.id,
  title: 'Instant Quote & Estimator Settings',
  description: 'Configure base fee, unit pricing, tax rate, and optional package add-ons.',
  schema: invoiceQuoteSettingsSchema,
  defaults: invoiceQuoteSettingsDefaults,
};
