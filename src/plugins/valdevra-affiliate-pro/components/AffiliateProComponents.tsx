import React, { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Link2,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from '@/src/valdevra/iconsReact';
import {
  computeDiscountPercentLabel,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  type ValdevraAffiliateButtonStyle,
  type ValdevraAffiliateOffer,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraPluginAPI,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { AffiliateProSettings } from '../settings';
import {
  buildAffiliateRelAttr,
  copyTextSafely,
  normalizeBlockOffers,
  pickContrastTextColor,
  sanitizeAffiliateUrl,
  shouldYieldAffiliateSlot,
  sortAffiliateOffers,
} from './helpers';

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

interface AffiliateButtonProps {
  href: string;
  label: string;
  price?: string;
  styleVariant: ValdevraAffiliateButtonStyle;
  startColor: string;
  endColor: string;
  explicitTextColor?: string;
  rel: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

function AffiliateActionButton({
  href,
  label,
  price,
  styleVariant,
  startColor,
  endColor,
  explicitTextColor,
  rel,
  size = 'md',
  fullWidth = false,
}: AffiliateButtonProps) {
  const safeStart = HEX_RE.test(startColor) ? startColor : '#E11D48';
  const safeEnd = HEX_RE.test(endColor) ? endColor : '#F59E0B';
  const textColor =
    explicitTextColor && HEX_RE.test(explicitTextColor)
      ? explicitTextColor
      : pickContrastTextColor(safeStart);

  const inlineStyle: React.CSSProperties =
    styleVariant === 'outline-glow'
      ? {
          borderColor: safeStart,
          borderWidth: 1.5,
          color: safeStart,
          backgroundColor: `color-mix(in srgb, ${safeStart} 10%, transparent)`,
          borderRadius: 'var(--valdevra-radius-button)',
        }
      : styleVariant === 'solid'
        ? {
            backgroundColor: safeStart,
            color: textColor,
            borderRadius: 'var(--valdevra-radius-button)',
          }
        : {
            backgroundImage: `linear-gradient(100deg, ${safeStart} 0%, ${safeEnd} 100%)`,
            color: textColor,
            borderRadius: 'var(--valdevra-radius-button)',
          };

  const pad = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm';

  return (
    <a
      href={href}
      target="_blank"
      rel={rel}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold shadow-xs transition-transform duration-150 hover:opacity-95 active:scale-[0.98] whitespace-nowrap ${pad} ${fullWidth ? 'w-full' : ''}`}
      style={inlineStyle}
    >
      <span>{label}</span>
      {price ? <span className="font-bold tabular-nums opacity-95">· {price}</span> : null}
      <ArrowUpRight className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
    </a>
  );
}

function CouponCopyChip({
  code,
  api,
  compact = false,
}: {
  code: string;
  api: ValdevraPluginAPI;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextSafely(code);
    if (ok) {
      setCopied(true);
      api.ui.notify({ title: `Coupon "${code}" copied`, variant: 'success' });
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      api.ui.notify({ title: 'Copy unavailable in this browser context', variant: 'warning' });
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy coupon code ${code}`}
      className={`inline-flex items-center gap-1.5 border border-dashed font-mono font-semibold cursor-pointer transition-opacity hover:opacity-85 ${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'}`}
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-button)',
      }}
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
          <span>Copied!</span>
        </>
      ) : (
        <>
          <Tag className="h-3 w-3 opacity-70" aria-hidden="true" />
          <span>{code}</span>
          <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
        </>
      )}
    </button>
  );
}

interface FullDealPanelProps {
  title: string;
  storeName: string;
  price: string;
  originalPrice: string;
  discountLabel: string;
  primaryUrl: string;
  ctaLabel: string;
  couponCode: string;
  offers: readonly ValdevraAffiliateOffer[];
  styleVariant: ValdevraAffiliateButtonStyle;
  startColor: string;
  endColor: string;
  explicitTextColor?: string;
  cfg: AffiliateProSettings;
  api: ValdevraPluginAPI;
}

function FullAffiliatePanel({
  title,
  storeName,
  price,
  originalPrice,
  discountLabel,
  primaryUrl,
  ctaLabel,
  couponCode,
  offers,
  styleVariant,
  startColor,
  endColor,
  explicitTextColor,
  cfg,
  api,
}: FullDealPanelProps) {
  const rel = buildAffiliateRelAttr(cfg.addSponsoredRel);
  const sortedOffers = sortAffiliateOffers(offers, cfg.highlightBestPrice);
  const safePrimary = sanitizeAffiliateUrl(primaryUrl) || sortedOffers[0]?.safeUrl || '';
  if (!safePrimary && sortedOffers.length === 0) return null;

  const computedDiscount =
    discountLabel || computeDiscountPercentLabel(price, originalPrice);

  return (
    <section
      data-plugin-widget="valdevra-affiliate-panel"
      aria-label="Affiliate Offers & Price Comparison"
      className="border overflow-hidden"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        color: 'var(--valdevra-text)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Multi-Retailer Offer Comparison Table */}
        {cfg.showPriceComparison && sortedOffers.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3
                className="text-sm font-bold tracking-tight"
                style={{ color: 'var(--valdevra-text)', fontFamily: 'var(--valdevra-font-heading)' }}
              >
                Compare Prices Across Retailers
              </h3>
              <span
                className="text-[11px] font-medium"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {sortedOffers.length} verified {sortedOffers.length === 1 ? 'store' : 'stores'}
              </span>
            </div>

            <div
              className="divide-y border overflow-hidden"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {sortedOffers.map((offer, idx) => (
                <div
                  key={`${offer.store}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    backgroundColor: offer.isBest
                      ? `color-mix(in srgb, ${startColor} 7%, var(--valdevra-bg))`
                      : 'var(--valdevra-bg)',
                  }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold">{offer.store}</span>
                      {offer.isBest ? (
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: startColor }}
                        >
                          Best Price
                        </span>
                      ) : null}
                    </div>
                    {cfg.showDiscountBadges && offer.discountLabel ? (
                      <p className="text-[11px] font-semibold text-emerald-500">
                        {offer.discountLabel}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right tabular-nums">
                      {offer.price ? (
                        <span className="text-sm font-bold">{offer.price}</span>
                      ) : null}
                      {offer.originalPrice ? (
                        <span
                          className="ml-1.5 text-xs line-through"
                          style={{ color: 'var(--valdevra-text-muted)' }}
                        >
                          {offer.originalPrice}
                        </span>
                      ) : null}
                    </div>

                    {offer.isBest ? (
                      <AffiliateActionButton
                        href={offer.safeUrl}
                        label={offer.label || 'Buy Now'}
                        styleVariant={styleVariant}
                        startColor={startColor}
                        endColor={endColor}
                        explicitTextColor={explicitTextColor}
                        rel={rel}
                        size="sm"
                      />
                    ) : (
                      <a
                        href={offer.safeUrl}
                        target="_blank"
                        rel={rel}
                        className="inline-flex items-center gap-1 border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-85 whitespace-nowrap"
                        style={{
                          borderColor: 'var(--valdevra-border)',
                          color: 'var(--valdevra-text)',
                          backgroundColor: 'var(--valdevra-surface)',
                          borderRadius: 'var(--valdevra-radius-button)',
                        }}
                      >
                        {offer.label || `Visit ${offer.store}`}
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Primary Partner Offer Row */}
        {safePrimary ? (
          <div
            className={
              cfg.showPriceComparison && sortedOffers.length > 0
                ? 'flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t'
                : 'flex flex-col sm:flex-row sm:items-center justify-between gap-4'
            }
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="min-w-0 space-y-1">
              <p
                className="text-[11px] font-medium uppercase tracking-wider truncate"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {storeName || cfg.brandLabel || 'Verified Partner'} {title ? `· ${title}` : ''}
              </p>
              <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
                {price ? (
                  <span className="text-xl font-bold tracking-tight">{price}</span>
                ) : (
                  <span className="text-sm font-semibold">{ctaLabel}</span>
                )}
                {originalPrice ? (
                  <span
                    className="text-xs line-through"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {originalPrice}
                  </span>
                ) : null}
                {cfg.showDiscountBadges && computedDiscount ? (
                  <span className="text-xs font-semibold text-emerald-500">
                    {computedDiscount}
                  </span>
                ) : null}
              </div>
              {cfg.showDisclosure && cfg.disclosureText.trim() ? (
                <p
                  className="text-[11px] leading-snug max-w-xl"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {cfg.disclosureText}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {cfg.showCouponCopy && couponCode ? (
                <CouponCopyChip code={couponCode} api={api} />
              ) : null}
              <AffiliateActionButton
                href={safePrimary}
                label={ctaLabel}
                styleVariant={styleVariant}
                startColor={startColor}
                endColor={endColor}
                explicitTextColor={explicitTextColor}
                rel={rel}
              />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function resolveEntryAffiliateSlot(
  context: ValdevraSlotComponentProps['context'],
  cfg: AffiliateProSettings
) {
  if (!context.entry) return null;
  if (context.entry.typeId === 'page' && !cfg.showOnPages) return null;
  if (shouldYieldAffiliateSlot(context.themeId, cfg.avoidThemeDuplication)) return null;

  const localized = getLocalizedContent(context.entry, context.locale ?? 'en');
  const review = resolveEntryReviewData(localized.fields);
  const preset = getReviewNichePreset(review.niche);
  const safeAffiliateUrl = sanitizeAffiliateUrl(review.affiliateUrl);
  const safeHeaderUrl = sanitizeAffiliateUrl(review.headerImageLink) || safeAffiliateUrl;
  const sortedOffers = sortAffiliateOffers(review.affiliateOffers, cfg.highlightBestPrice);

  if (!safeAffiliateUrl && !safeHeaderUrl && sortedOffers.length === 0) return null;

  const ctaLabel = review.affiliateLabel || cfg.defaultCtaLabel.trim() || preset.defaultCtaText;
  const styleVariant: ValdevraAffiliateButtonStyle =
    review.affiliateButtonStyle === 'inherit' ? cfg.buttonStyle : review.affiliateButtonStyle;
  const startColor = HEX_RE.test(review.affiliateButtonStartColor)
    ? review.affiliateButtonStartColor
    : cfg.buttonStartColor;
  const endColor = HEX_RE.test(review.affiliateButtonEndColor)
    ? review.affiliateButtonEndColor
    : cfg.buttonEndColor;
  const explicitTextColor =
    review.affiliateButtonTextColor ||
    (HEX_RE.test(cfg.buttonTextColor) ? cfg.buttonTextColor : undefined);

  return {
    localized,
    review,
    safeAffiliateUrl: safeAffiliateUrl || safeHeaderUrl || sortedOffers[0]?.safeUrl || '',
    safeHeaderUrl: safeHeaderUrl || safeAffiliateUrl || sortedOffers[0]?.safeUrl || '',
    ctaLabel,
    styleVariant,
    startColor,
    endColor,
    explicitTextColor,
  };
}

export function createAffiliateBeforeSlot(
  api: ValdevraPluginAPI,
  getSettings: () => AffiliateProSettings
) {
  return function AffiliateBeforeSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const resolved = resolveEntryAffiliateSlot(context, cfg);
    if (!resolved) return null;

    const {
      localized,
      review,
      safeAffiliateUrl,
      safeHeaderUrl,
      ctaLabel,
      styleVariant,
      startColor,
      endColor,
      explicitTextColor,
    } = resolved;

    if (cfg.placement === 'top' || cfg.placement === 'both') {
      return (
        <FullAffiliatePanel
          title={localized.title}
          storeName={review.affiliateStoreName}
          price={review.affiliatePrice}
          originalPrice={review.affiliateOriginalPrice}
          discountLabel={review.affiliateDiscountLabel}
          primaryUrl={safeAffiliateUrl}
          ctaLabel={ctaLabel}
          couponCode={review.affiliateCouponCode}
          offers={review.affiliateOffers}
          styleVariant={styleVariant}
          startColor={startColor}
          endColor={endColor}
          explicitTextColor={explicitTextColor}
          cfg={cfg}
          api={api}
        />
      );
    }

    if (!cfg.showHeaderDealBar || !review.showHeaderAffiliateButton) return null;
    const rel = buildAffiliateRelAttr(cfg.addSponsoredRel);

    return (
      <div
        data-plugin-widget="valdevra-affiliate-header-bar"
        className="border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <a
            href={safeHeaderUrl}
            target="_blank"
            rel={rel}
            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline underline-offset-4 truncate"
            style={{ color: 'var(--valdevra-text)' }}
          >
            <Link2 className="h-3.5 w-3.5 shrink-0" style={{ color: startColor }} aria-hidden="true" />
            <span className="truncate">
              {review.affiliateStoreName || 'Official Partner Link'}
            </span>
          </a>
          {review.affiliatePrice ? (
            <span className="text-xs font-bold tabular-nums">
              {review.affiliatePrice}
              {review.affiliateOriginalPrice ? (
                <span
                  className="ml-1.5 font-normal line-through"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {review.affiliateOriginalPrice}
                </span>
              ) : null}
            </span>
          ) : null}
          {cfg.showDiscountBadges && review.affiliateDiscountLabel ? (
            <span className="text-[11px] font-semibold text-emerald-500">
              {review.affiliateDiscountLabel}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {cfg.showCouponCopy && review.affiliateCouponCode ? (
            <CouponCopyChip code={review.affiliateCouponCode} api={api} compact />
          ) : null}
          <AffiliateActionButton
            href={safeAffiliateUrl}
            label={ctaLabel}
            styleVariant={styleVariant}
            startColor={startColor}
            endColor={endColor}
            explicitTextColor={explicitTextColor}
            rel={rel}
            size="sm"
          />
        </div>
      </div>
    );
  };
}

export function createAffiliateAfterSlot(
  api: ValdevraPluginAPI,
  getSettings: () => AffiliateProSettings
) {
  return function AffiliateAfterSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (cfg.placement !== 'bottom' && cfg.placement !== 'both') return null;
    const resolved = resolveEntryAffiliateSlot(context, cfg);
    if (!resolved) return null;

    const {
      localized,
      review,
      safeAffiliateUrl,
      ctaLabel,
      styleVariant,
      startColor,
      endColor,
      explicitTextColor,
    } = resolved;

    return (
      <div id="valdevra-affiliate-offers-full" className="scroll-mt-24">
        <FullAffiliatePanel
          title={localized.title}
          storeName={review.affiliateStoreName}
          price={review.affiliatePrice}
          originalPrice={review.affiliateOriginalPrice}
          discountLabel={review.affiliateDiscountLabel}
          primaryUrl={safeAffiliateUrl}
          ctaLabel={ctaLabel}
          couponCode={review.affiliateCouponCode}
          offers={review.affiliateOffers}
          styleVariant={styleVariant}
          startColor={startColor}
          endColor={endColor}
          explicitTextColor={explicitTextColor}
          cfg={cfg}
          api={api}
        />
      </div>
    );
  };
}

export function createAffiliateSidebarSlot(
  api: ValdevraPluginAPI,
  getSettings: () => AffiliateProSettings
) {
  return function AffiliateSidebarSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (!cfg.showSidebarDealCard) return null;
    const resolved = resolveEntryAffiliateSlot(context, cfg);
    if (!resolved) return null;

    const {
      review,
      safeAffiliateUrl,
      ctaLabel,
      styleVariant,
      startColor,
      endColor,
      explicitTextColor,
    } = resolved;
    const rel = buildAffiliateRelAttr(cfg.addSponsoredRel);
    const offerCount = sortAffiliateOffers(review.affiliateOffers, cfg.highlightBestPrice).length;

    return (
      <aside
        data-plugin-widget="valdevra-affiliate-sidebar"
        aria-label="Verified Partner Deal"
        className="border p-4 space-y-3"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div className="space-y-1">
          <p
            className="text-[10px] font-semibold uppercase tracking-wider truncate"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            {review.affiliateStoreName || 'Verified Partner Offer'}
          </p>
          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            {review.affiliatePrice ? (
              <span className="text-lg font-bold">{review.affiliatePrice}</span>
            ) : null}
            {review.affiliateOriginalPrice ? (
              <span
                className="text-xs line-through"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {review.affiliateOriginalPrice}
              </span>
            ) : null}
            {cfg.showDiscountBadges && review.affiliateDiscountLabel ? (
              <span className="text-[11px] font-semibold text-emerald-500">
                {review.affiliateDiscountLabel}
              </span>
            ) : null}
          </div>
        </div>

        <AffiliateActionButton
          href={safeAffiliateUrl}
          label={ctaLabel}
          styleVariant={styleVariant}
          startColor={startColor}
          endColor={endColor}
          explicitTextColor={explicitTextColor}
          rel={rel}
          size="sm"
          fullWidth
        />

        {cfg.showCouponCopy && review.affiliateCouponCode ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px]" style={{ color: 'var(--valdevra-text-muted)' }}>
              Promo code:
            </span>
            <CouponCopyChip code={review.affiliateCouponCode} api={api} compact />
          </div>
        ) : null}

        {cfg.showPriceComparison && offerCount > 1 ? (
          <a
            href="#valdevra-affiliate-offers-full"
            onClick={(e) => {
              const target = document.getElementById('valdevra-affiliate-offers-full');
              if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
            className="block text-center text-[11px] font-medium underline underline-offset-4 cursor-pointer"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            Compare {offerCount} store prices
          </a>
        ) : null}
      </aside>
    );
  };
}

/* -------------------------------------------------------------------------- */
/* Standalone Inline Block: affiliate-deal-box                                */
/* -------------------------------------------------------------------------- */

export function AffiliateDealBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data;
  const title = typeof data.title === 'string' ? data.title : 'Featured Partner Deal';
  const storeName = typeof data.storeName === 'string' ? data.storeName : 'Official Store';
  const price = typeof data.price === 'string' ? data.price : '';
  const originalPrice = typeof data.originalPrice === 'string' ? data.originalPrice : '';
  const url = typeof data.url === 'string' ? data.url : '';
  const ctaLabel = typeof data.ctaLabel === 'string' ? data.ctaLabel : 'Check Best Price';
  const couponCode = typeof data.couponCode === 'string' ? data.couponCode : '';
  const buttonStyle = (
    data.buttonStyle === 'solid' || data.buttonStyle === 'outline-glow'
      ? data.buttonStyle
      : 'gradient'
  ) as ValdevraAffiliateButtonStyle;
  const offers = normalizeBlockOffers(data.offers);
  const urlValid = !url.trim() || Boolean(sanitizeAffiliateUrl(url));
  const autoDiscount = computeDiscountPercentLabel(price, originalPrice);

  return (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
          <ShoppingBag className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
          Affiliate Deal Box Block
          {autoDiscount ? (
            <span className="text-[11px] font-semibold text-emerald-700">· {autoDiscount}</span>
          ) : null}
        </span>
        {!urlValid ? (
          <span className="text-[11px] font-medium text-rose-600">
            URL must start with https:// or http://
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Product / Deal Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => onChange({ ...data, title: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Primary Store Name</span>
          <input
            type="text"
            value={storeName}
            onChange={(e) => onChange({ ...data, storeName: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Button Style</span>
          <select
            value={buttonStyle}
            onChange={(e) => onChange({ ...data, buttonStyle: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="gradient">Gradient</option>
            <option value="solid">Solid</option>
            <option value="outline-glow">Outline Tint</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium text-slate-600">Affiliate Link URL</span>
          <input
            type="url"
            value={url}
            placeholder="https://partner.example.com/offer"
            onChange={(e) => onChange({ ...data, url: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Current Price</span>
          <input
            type="text"
            value={price}
            placeholder="$59.99"
            onChange={(e) => onChange({ ...data, price: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Original MSRP</span>
          <input
            type="text"
            value={originalPrice}
            placeholder="$69.99"
            onChange={(e) => onChange({ ...data, originalPrice: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">CTA Button Text</span>
          <input
            type="text"
            value={ctaLabel}
            onChange={(e) => onChange({ ...data, ctaLabel: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Coupon Code (optional)</span>
          <input
            type="text"
            value={couponCode}
            placeholder="SAVE15"
            onChange={(e) => onChange({ ...data, couponCode: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-slate-600">
            Multi-Store Comparison Rows ({offers.length})
          </span>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...data,
                offers: [
                  ...offers,
                  { store: 'Partner Store', price: '$59.99', url: 'https://example.com' },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add Store Offer
          </button>
        </div>
        {offers.map((offer, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
            <input
              type="text"
              value={offer.store}
              placeholder="Store"
              onChange={(e) => {
                const next = [...offers];
                next[idx] = { ...offer, store: e.target.value };
                onChange({ ...data, offers: next });
              }}
              className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
            <input
              type="text"
              value={offer.price}
              placeholder="$59.99"
              onChange={(e) => {
                const next = [...offers];
                next[idx] = { ...offer, price: e.target.value };
                onChange({ ...data, offers: next });
              }}
              className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
            <input
              type="text"
              value={offer.originalPrice ?? ''}
              placeholder="MSRP"
              onChange={(e) => {
                const next = [...offers];
                next[idx] = { ...offer, originalPrice: e.target.value || undefined };
                onChange({ ...data, offers: next });
              }}
              className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
            <input
              type="url"
              value={offer.url}
              placeholder="https://..."
              onChange={(e) => {
                const next = [...offers];
                next[idx] = { ...offer, url: e.target.value };
                onChange({ ...data, offers: next });
              }}
              className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
            />
            <button
              type="button"
              aria-label={`Remove ${offer.store}`}
              onClick={() => onChange({ ...data, offers: offers.filter((_, i) => i !== idx) })}
              className="col-span-1 inline-flex items-center justify-center rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function createAffiliateDealBlockRender(
  api: ValdevraPluginAPI,
  getSettings: () => AffiliateProSettings
) {
  return function AffiliateDealBlockRender({ block }: ValdevraBlockRenderProps) {
    const data = block.data;
    const cfg = getSettings();
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const storeName = typeof data.storeName === 'string' ? data.storeName.trim() : '';
    const price = typeof data.price === 'string' ? data.price.trim() : '';
    const originalPrice = typeof data.originalPrice === 'string' ? data.originalPrice.trim() : '';
    const url = typeof data.url === 'string' ? data.url.trim() : '';
    const ctaLabel =
      typeof data.ctaLabel === 'string' && data.ctaLabel.trim()
        ? data.ctaLabel.trim()
        : cfg.defaultCtaLabel;
    const couponCode = typeof data.couponCode === 'string' ? data.couponCode.trim() : '';
    const styleVariant = (
      data.buttonStyle === 'solid' || data.buttonStyle === 'outline-glow' || data.buttonStyle === 'gradient'
        ? data.buttonStyle
        : cfg.buttonStyle
    ) as ValdevraAffiliateButtonStyle;
    const offers = normalizeBlockOffers(data.offers);

    return (
      <FullAffiliatePanel
        title={title}
        storeName={storeName}
        price={price}
        originalPrice={originalPrice}
        discountLabel={computeDiscountPercentLabel(price, originalPrice)}
        primaryUrl={url}
        ctaLabel={ctaLabel}
        couponCode={couponCode}
        offers={offers}
        styleVariant={styleVariant}
        startColor={cfg.buttonStartColor}
        endColor={cfg.buttonEndColor}
        cfg={cfg}
        api={api}
      />
    );
  };
}
