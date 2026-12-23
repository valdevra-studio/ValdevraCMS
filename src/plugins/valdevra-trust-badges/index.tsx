import React from 'react';
import { Award, Headphones, Lock, ShieldCheck, Truck } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
} from '@cmsvaldevra/sdk';
import { valdevraTrustBadgesManifest } from './manifest';
import { trustBadgesSettingsConfig, type TrustBadgesSettings } from './settings';

export { valdevraTrustBadgesManifest, trustBadgesSettingsConfig };

function TrustStripView({
  cfg,
  headingOverride,
}: {
  cfg: TrustBadgesSettings;
  headingOverride?: string;
}) {
  const items: Array<{ id: string; title: string; subtitle: string; icon: React.ReactNode }> = [];
  if (cfg.showSslBadge) {
    items.push({
      id: 'ssl',
      title: '256-Bit Encrypted Checkout',
      subtitle: 'Protected payment & privacy',
      icon: <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />,
    });
  }
  if (cfg.showGuaranteeBadge) {
    items.push({
      id: 'guarantee',
      title: `${cfg.guaranteeDays}-Day Money-Back`,
      subtitle: 'Hassle-free returns & warranty',
      icon: <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
    });
  }
  if (cfg.showShippingBadge) {
    items.push({
      id: 'shipping',
      title: 'Fast Tracked Dispatch',
      subtitle: 'Same-day digital & express parcel',
      icon: <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />,
    });
  }
  if (cfg.showSupportBadge) {
    items.push({
      id: 'support',
      title: 'Verified Specialist Support',
      subtitle: 'Real human response in <24h',
      icon: <Headphones className="h-4 w-4 shrink-0" aria-hidden="true" />,
    });
  }

  if (items.length === 0 && !cfg.paymentMethods.trim()) return null;

  const title = headingOverride ?? cfg.heading;

  return (
    <section
      aria-label={title || 'Trust guarantees'}
      className={cfg.layoutStyle === 'minimal' ? 'border-t border-b py-4 space-y-2' : 'border p-4 sm:p-5 space-y-3'}
      style={{
        backgroundColor: cfg.layoutStyle === 'minimal' ? 'transparent' : 'var(--valdevra-surface)',
        borderColor: 'var(--valdevra-border)',
        color: 'var(--valdevra-text)',
        borderRadius: cfg.layoutStyle === 'minimal' ? '0' : 'var(--valdevra-radius-card)',
      }}
    >
      {title.trim() ? (
        <p
          className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
          style={{ color: 'var(--valdevra-text-muted)' }}
        >
          <Award className="h-3.5 w-3.5" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          {title}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.id}
            className={cfg.layoutStyle === 'cards' ? 'flex items-start gap-2.5 border p-3' : 'flex items-start gap-2.5'}
            style={
              cfg.layoutStyle === 'cards'
                ? {
                    borderColor: 'var(--valdevra-border)',
                    backgroundColor: 'var(--valdevra-surface-muted)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }
                : undefined
            }
          >
            <span style={{ color: 'var(--valdevra-accent)' }} className="mt-0.5">
              {item.icon}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold leading-snug">{item.title}</p>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--valdevra-text-muted)' }}>
                {item.subtitle}
              </p>
            </div>
          </div>
        ))}
      </div>

      {cfg.paymentMethods.trim() ? (
        <p
          className="border-t pt-2.5 font-mono text-[11px]"
          style={{
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text-muted)',
          }}
        >
          Accepted: {cfg.paymentMethods}
        </p>
      ) : null}
    </section>
  );
}

function TrustBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const heading = typeof data.heading === 'string' ? data.heading : '';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Trust Badges & Guarantee Block</p>
      <input
        type="text"
        value={heading}
        onChange={(e) => onChange({ ...data, heading: e.target.value })}
        placeholder="Custom heading (optional)"
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraTrustBadgesPlugin = defineValdevraPlugin<TrustBadgesSettings>({
  manifest: valdevraTrustBadgesManifest,
  settings: trustBadgesSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'trust-badge-strip',
      label: 'Trust Badges Strip',
      category: 'plugin',
      description: 'Storefront buyer protection, warranty, and payment methods strip.',
      defaultData: { heading: '' },
      EditorComponent: TrustBlockEditor,
      RenderComponent: function TrustBlockRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const override = typeof data.heading === 'string' && data.heading.trim() ? data.heading.trim() : undefined;
        return <TrustStripView cfg={ctx.getSettings()} headingOverride={override} />;
      },
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.afterContent',
      priority: 52,
      Component: function TrustAfterSlot() {
        const cfg = ctx.getSettings();
        if (cfg.placement !== 'afterContent' && cfg.placement !== 'both') return null;
        return <TrustStripView cfg={cfg} />;
      },
    },
    {
      slotName: 'frontend.footer',
      priority: 20,
      Component: function TrustFooterSlot() {
        const cfg = ctx.getSettings();
        if (cfg.placement !== 'footer' && cfg.placement !== 'both') return null;
        return <TrustStripView cfg={cfg} />;
      },
    },
  ],
});

export default valdevraTrustBadgesPlugin;
