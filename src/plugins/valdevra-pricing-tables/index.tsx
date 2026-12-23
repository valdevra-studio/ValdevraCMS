import React, { useState } from 'react';
import { Check, Layers, ShoppingBag } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraPricingTablesManifest } from './manifest';
import { pricingTablesSettingsConfig, type PricingTablesSettings } from './settings';

export { valdevraPricingTablesManifest, pricingTablesSettingsConfig };

export interface ParsedPlanTier {
  key: 'starter' | 'pro' | 'enterprise';
  name: string;
  monthlyPrice: number;
  tagline: string;
  features: string[];
  ctaLabel: string;
}

export function parsePlanTierSpec(
  key: 'starter' | 'pro' | 'enterprise',
  raw: string
): ParsedPlanTier {
  const parts = raw.split('|').map((s) => s.trim());
  const num = Number((parts[1] ?? '0').replace(/[^0-9.]/g, ''));
  const features = (parts[3] ?? '')
    .split(';')
    .map((f) => f.trim())
    .filter(Boolean);
  return {
    key,
    name: parts[0] || key.toUpperCase(),
    monthlyPrice: Number.isFinite(num) && num >= 0 ? num : 0,
    tagline: parts[2] || '',
    features: features.length > 0 ? features : ['Full platform access'],
    ctaLabel: parts[4] || `Select ${parts[0] || key}`,
  };
}

export function computeBilledMonthlyPrice(
  monthly: number,
  annual: boolean,
  discountPercent: number
): number {
  if (!annual || discountPercent <= 0) return Math.round(monthly * 100) / 100;
  return Math.round(monthly * (1 - discountPercent / 100) * 100) / 100;
}

function PricingMatrixView({
  api,
  cfg,
  headingOverride,
}: {
  api: ValdevraPluginAPI;
  cfg: PricingTablesSettings;
  headingOverride?: string;
}) {
  const [annual, setAnnual] = useState(cfg.enableAnnualToggle);
  const tiers: ParsedPlanTier[] = [
    parsePlanTierSpec('starter', cfg.starterPlanSpec),
    parsePlanTierSpec('pro', cfg.proPlanSpec),
    parsePlanTierSpec('enterprise', cfg.enterprisePlanSpec),
  ];

  const handleSelectPlan = (tier: ParsedPlanTier, unitPrice: number) => {
    const billing = annual && cfg.enableAnnualToggle ? 'Annual' : 'Monthly';
    const charged = billing === 'Annual' ? Math.round(unitPrice * 12 * 100) / 100 : unitPrice;
    if (cfg.connectToCart && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('valdevra:add-to-cart', {
          detail: {
            id: `plan-${tier.key}-${billing.toLowerCase()}`,
            title: `${tier.name} Plan (${billing})`,
            slug: '/',
            price: charged,
            quantity: 1,
            variant: `${billing} Billing`,
            sku: `PLAN-${tier.key.toUpperCase()}`,
            openDrawer: true,
          },
        })
      );
    }
    api.ui.notify({
      title: `${tier.name} selected`,
      description: `${cfg.currencySymbol}${charged.toFixed(2)} (${billing})${cfg.connectToCart ? ' · Sent to bag.' : '.'}`,
      variant: 'success',
    });
  };

  return (
    <section
      aria-label={headingOverride || cfg.heading}
      className="border p-5 sm:p-7 space-y-5"
      style={{
        backgroundColor: 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
            <h3 className="text-lg sm:text-xl font-bold tracking-tight">
              {headingOverride || cfg.heading}
            </h3>
          </div>
          {cfg.subheading ? (
            <p className="text-xs max-w-xl" style={{ color: 'var(--valdevra-text-muted)' }}>
              {cfg.subheading}
            </p>
          ) : null}
        </div>

        {cfg.enableAnnualToggle ? (
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center border p-0.5 text-xs self-start"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-bg)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <button
              type="button"
              aria-pressed={!annual}
              onClick={() => setAnnual(false)}
              className="px-3 py-1 font-semibold cursor-pointer"
              style={{
                backgroundColor: !annual ? 'var(--valdevra-accent)' : 'transparent',
                color: !annual ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text-muted)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={annual}
              onClick={() => setAnnual(true)}
              className="px-3 py-1 font-semibold cursor-pointer tabular-nums"
              style={{
                backgroundColor: annual ? 'var(--valdevra-accent)' : 'transparent',
                color: annual ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text-muted)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Annual{cfg.annualDiscountPercent > 0 ? ` · -${cfg.annualDiscountPercent}%` : ''}
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {tiers.map((tier) => {
          const isFeatured = tier.key === cfg.highlightTier;
          const displayMonthly = computeBilledMonthlyPrice(
            tier.monthlyPrice,
            annual && cfg.enableAnnualToggle,
            cfg.annualDiscountPercent
          );
          return (
            <div
              key={tier.key}
              className="flex flex-col justify-between border p-5 space-y-4"
              style={{
                borderColor: isFeatured ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                backgroundColor: isFeatured ? 'var(--valdevra-surface-muted)' : 'var(--valdevra-bg)',
                borderRadius: 'var(--valdevra-radius-card)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-base font-bold">{tier.name}</h4>
                  {isFeatured ? (
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--valdevra-accent)' }}
                    >
                      Recommended
                    </span>
                  ) : null}
                </div>
                {tier.tagline ? (
                  <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {tier.tagline}
                  </p>
                ) : null}
                <div className="flex items-baseline gap-1 pt-1">
                  <span className="text-3xl font-extrabold tracking-tight tabular-nums">
                    {cfg.currencySymbol}
                    {displayMonthly % 1 === 0 ? displayMonthly : displayMonthly.toFixed(2)}
                  </span>
                  <span className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    / mo
                  </span>
                  {annual && cfg.enableAnnualToggle && cfg.annualDiscountPercent > 0 ? (
                    <span
                      className="ml-1.5 text-xs line-through tabular-nums"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {cfg.currencySymbol}
                      {tier.monthlyPrice}
                    </span>
                  ) : null}
                </div>
                <ul className="space-y-2 border-t pt-3 text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check
                        className="h-3.5 w-3.5 mt-0.5 shrink-0"
                        style={{ color: 'var(--valdevra-accent)' }}
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleSelectPlan(tier, displayMonthly)}
                className="w-full inline-flex items-center justify-center gap-1.5 border px-4 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: isFeatured ? 'var(--valdevra-accent)' : 'transparent',
                  color: isFeatured ? 'var(--valdevra-accent-text)' : 'var(--valdevra-text)',
                  borderColor: isFeatured ? 'var(--valdevra-accent)' : 'var(--valdevra-border)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                {cfg.connectToCart ? <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {tier.ctaLabel}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PricingBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Pricing Tables & Plans Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom heading override (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraPricingTablesPlugin = defineValdevraPlugin<PricingTablesSettings>({
  manifest: valdevraPricingTablesManifest,
  settings: pricingTablesSettingsConfig,
  blocks: (api, ctx) => [
    {
      type: 'pricing-table',
      label: 'Pricing Tables',
      category: 'plugin',
      description: '3-tier SaaS/service pricing grid with Monthly & Annual toggle.',
      defaultData: { heading: '' },
      EditorComponent: PricingBlockEditor,
      RenderComponent: function PricingBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <PricingMatrixView api={api} cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 48,
      Component: function PricingAfterSlot() {
        const cfg = ctx.getSettings();
        if (!cfg.autoShowAfterContent) return null;
        return <PricingMatrixView api={api} cfg={cfg} />;
      },
    },
  ],
});

export default valdevraPricingTablesPlugin;
