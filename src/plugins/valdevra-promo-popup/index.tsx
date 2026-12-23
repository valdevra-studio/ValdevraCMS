import React, { useEffect, useState } from 'react';
import { Check, Copy, Gift, X } from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { valdevraPromoPopupManifest } from './manifest';
import { promoPopupSettingsConfig, type PromoPopupSettings } from './settings';

export { valdevraPromoPopupManifest, promoPopupSettingsConfig };

const DISMISS_KEY = 'promo_popup_dismissed_until_v1';
const PREVIEW_EVENT = 'valdevra:open-promo-popup';

function PromoPopupHost({
  api,
  getSettings,
}: {
  api: ValdevraPluginAPI;
  getSettings: () => PromoPopupSettings;
}) {
  const cfg = getSettings();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpen = () => setOpen(true);
    window.addEventListener(PREVIEW_EVENT, onOpen);
    return () => window.removeEventListener(PREVIEW_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!cfg.autoShowOnLoad) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void api.storage.get<number>(DISMISS_KEY).then((until) => {
      if (cancelled) return;
      if (typeof until === 'number' && until > Date.now()) return;
      timer = setTimeout(() => {
        if (!cancelled) setOpen(true);
      }, Math.max(1, cfg.delaySeconds) * 1000);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [api, cfg.autoShowOnLoad, cfg.delaySeconds]);

  const dismiss = async () => {
    setOpen(false);
    const until = Date.now() + Math.max(1, cfg.dismissDays) * 86400 * 1000;
    await api.storage.set(DISMISS_KEY, until);
  };

  const copyOffer = () => {
    if (!cfg.offerCode.trim()) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(cfg.offerCode.trim());
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    api.ui.notify({
      title: `Voucher ${cfg.offerCode.trim()} copied`,
      description: 'Apply it at checkout before placing your order.',
      variant: 'success',
    });
  };

  const safeHref = cfg.ctaHref.trim() ? api.security.sanitizeUrl(cfg.ctaHref.trim()) : '';
  const isInternal = safeHref.startsWith('/');

  return (
    <>
      {cfg.showCornerTrigger && !open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 left-4 z-30 inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold shadow-md cursor-pointer"
          style={{
            backgroundColor: 'var(--valdevra-surface)',
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <Gift className="h-3.5 w-3.5" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
          Special Offer
        </button>
      ) : null}

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={cfg.headline}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => void dismiss()}
        >
          <div
            className="relative w-full max-w-md border p-6 space-y-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--valdevra-surface)',
              borderColor: 'var(--valdevra-border)',
              color: 'var(--valdevra-text)',
              borderRadius: 'var(--valdevra-radius-card)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close promotional modal"
              onClick={() => void dismiss()}
              className="absolute right-3.5 top-3.5 p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="space-y-2 pr-6">
              <p
                className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
                style={{ color: 'var(--valdevra-accent)' }}
              >
                <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                Limited Store Offer
              </p>
              <h3 className="text-xl font-extrabold tracking-tight leading-snug">{cfg.headline}</h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                {cfg.bodyText}
              </p>
            </div>

            {cfg.offerCode.trim() ? (
              <div
                className="flex items-center justify-between gap-2 border px-3.5 py-2.5"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <span className="font-mono text-sm font-bold tracking-wider">{cfg.offerCode.trim()}</span>
                <button
                  type="button"
                  onClick={copyOffer}
                  className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                  style={{ color: 'var(--valdevra-accent)' }}
                >
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {safeHref && safeHref !== '#' ? (
                <a
                  href={safeHref}
                  target={isInternal ? undefined : '_blank'}
                  rel={isInternal ? undefined : 'noopener noreferrer'}
                  onClick={(e) => {
                    if (isInternal) {
                      e.preventDefault();
                      void dismiss();
                      navigateValdevra(safeHref);
                    }
                  }}
                  className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--valdevra-accent)',
                    color: 'var(--valdevra-accent-text)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {cfg.ctaLabel}
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => void dismiss()}
                className="text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                Hide for {cfg.dismissDays} days
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function OfferTriggerEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data ?? {};
  const label = typeof data.label === 'string' ? data.label : 'Reveal Welcome Voucher';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <p className="font-semibold text-slate-800">Promo Modal Trigger Button</p>
      <input
        type="text"
        value={label}
        onChange={(e) => onChange({ ...data, label: e.target.value })}
        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      />
    </div>
  );
}

export const valdevraPromoPopupPlugin = defineValdevraPlugin<PromoPopupSettings>({
  manifest: valdevraPromoPopupManifest,
  settings: promoPopupSettingsConfig,
  blocks: () => [
    {
      type: 'promo-offer-trigger',
      label: 'Promo Offer Trigger',
      category: 'plugin',
      description: 'Inline button that opens the configured promotional popup modal.',
      defaultData: { label: 'Reveal Welcome Voucher' },
      EditorComponent: OfferTriggerEditor,
      RenderComponent: function OfferTriggerRender({ block }: ValdevraBlockRenderProps) {
        const data = block.data ?? {};
        const label = typeof data.label === 'string' && data.label.trim() ? data.label : 'Reveal Offer';
        return (
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREVIEW_EVENT));
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--valdevra-accent)',
              color: 'var(--valdevra-accent-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        );
      },
    },
  ],
  slots: (api, ctx) => [
    {
      slotName: 'frontend.footer',
      priority: 85,
      Component: function PromoPopupFooterHost() {
        return <PromoPopupHost api={api} getSettings={ctx.getSettings} />;
      },
    },
  ],
  commands: () => [
    {
      id: 'promo-popup-preview',
      label: 'Marketing: Preview Promo Popup Modal',
      action: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREVIEW_EVENT));
      },
    },
  ],
});

export default valdevraPromoPopupPlugin;
