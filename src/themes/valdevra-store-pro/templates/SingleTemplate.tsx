import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  ShoppingBag,
  Tag,
} from '@/src/valdevra/iconsReact';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  formatScoreForScale,
  getLocalizedContent,
  navigateValdevra,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import {
  buildStorePalette,
  dispatchAddToCart,
  extractStoreProduct,
  resolveStoreCustomizer,
} from '../components/helpers';
import { ProductCard } from '../components/ProductCard';
import { ScoreRing } from '../components/ScoreRing';

export function SingleTemplate(props: ValdevraThemeTemplateProps) {
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);
  const slotContext = buildThemeSlotContext(props);
  const entry = props.entry;

  const [added, setAdded] = useState(false);

  const related = useMemo(() => {
    if (!entry) return [];
    return props.entries
      .filter((e) => e.typeId === 'post' && e.status === 'published' && e.id !== entry.id)
      .slice(0, 4)
      .map((e) => extractStoreProduct(e, props.locale, customizer.defaultCurrencySymbol));
  }, [entry, props.entries, props.locale, customizer.defaultCurrencySymbol]);

  if (!entry) {
    return (
      <div
        className="mx-auto px-4 py-20 text-center"
        style={{ maxWidth: customizer.containerWidth }}
      >
        <p className="text-sm" style={{ color: palette.textMuted }}>
          Product article not found.
        </p>
      </div>
    );
  }

  const localized = getLocalizedContent(entry, props.locale);
  const product = extractStoreProduct(entry, props.locale, customizer.defaultCurrencySymbol);

  const handleQuickAdd = (startCheckout = false) => {
    dispatchAddToCart(product, { openDrawer: true, startCheckout });
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  };

  return (
    <article
      className="mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 pb-12 space-y-8"
      style={{ maxWidth: customizer.containerWidth }}
    >
        {/* Clean Back Breadcrumb */}
        <div className="flex items-center justify-between gap-4 text-xs" style={{ color: palette.textMuted }}>
          <button
            type="button"
            onClick={() => navigateValdevra('/')}
            className="inline-flex items-center gap-1.5 font-semibold hover:underline"
            style={{ color: palette.textSubtle }}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Storefront
          </button>
          <span className="font-mono">
            {product.category} · {product.sku}
          </span>
        </div>

        {/* 2-Column Product Showcase & Quick-Buy Panel */}
        <header
          className={`grid gap-8 items-start border-b pb-8 ${
            customizer.singleShowBuySummary ? 'lg:grid-cols-12' : 'grid-cols-1'
          }`}
          style={{ borderColor: palette.border }}
        >
          {/* Product Hero Artwork with top-right gradient circular rating note */}
          <div className={customizer.singleShowBuySummary ? 'lg:col-span-7' : 'w-full'}>
            <div
              className="relative overflow-hidden rounded-2xl border aspect-[16/10] bg-black"
              style={{ borderColor: palette.border }}
            >
              <img
                src={product.coverUrl}
                alt={product.coverAlt}
                className="h-full w-full object-cover"
              />
              {customizer.singleShowGalleryScore && product.score !== null ? (
                <div className="absolute top-4 right-4 z-10">
                  <ScoreRing
                    score={product.score}
                    scale={customizer.cardScoreScale}
                    startColor={palette.gradStart}
                    endColor={palette.gradEnd}
                    size="lg"
                  />
                </div>
              ) : null}
              {product.headerLinkUrl ? (
                <a
                  href={product.headerLinkUrl}
                  target={product.headerLinkUrl.startsWith('http') ? '_blank' : undefined}
                  rel={product.headerLinkUrl.startsWith('http') ? 'sponsored noopener noreferrer' : undefined}
                  className="absolute bottom-3.5 left-3.5 z-10 inline-flex items-center gap-1.5 rounded-md bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/90"
                >
                  {product.headerLinkLabel || product.partnerStore || 'Official Listing'}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>

          {/* Product Details & Direct Buy Panel */}
          <div
            className={`${
              customizer.singleShowBuySummary ? 'lg:col-span-5' : 'max-w-3xl'
            } space-y-5`}
          >
            <div className="space-y-2.5">
              <p
                className="text-xs font-bold uppercase tracking-[0.14em]"
                style={{ color: palette.accent }}
              >
                {product.category} · {product.year}
                {product.score !== null
                  ? ` · ${formatScoreForScale(product.score, customizer.cardScoreScale)}/${customizer.cardScoreScale} ${product.verdictLabel}`
                  : ''}
              </p>
              <h1
                className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-[1.1]"
                style={{ color: palette.text }}
              >
                {localized.title}
              </h1>
              <p className="text-sm leading-relaxed" style={{ color: palette.textMuted }}>
                {product.excerpt}
              </p>
            </div>

            {customizer.singleShowBuySummary ? (
              <div
                className="rounded-xl border p-5 space-y-4"
                style={{
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                }}
              >
                <div className="flex items-baseline justify-between gap-3 tabular-nums">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold tracking-tight" style={{ color: palette.text }}>
                      {product.formattedPrice}
                    </span>
                    {product.formattedOriginalPrice ? (
                      <span className="text-sm line-through" style={{ color: palette.textMuted }}>
                        {product.formattedOriginalPrice}
                      </span>
                    ) : null}
                  </div>
                  {product.discountLabel ? (
                    <span className="text-xs font-bold" style={{ color: palette.savingsText }}>
                      Save {product.discountLabel}
                    </span>
                  ) : null}
                </div>

                <p className="text-xs" style={{ color: palette.textMuted }}>
                  In stock · Direct checkout via Bag · SKU{' '}
                  <span className="font-mono" style={{ color: palette.textSubtle }}>
                    {product.sku}
                  </span>
                </p>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(false)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold tracking-wide transition-opacity hover:opacity-95"
                    style={{
                      background: palette.gradientCss,
                      color: palette.gradButtonText,
                    }}
                  >
                    {added ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    )}
                    {added ? 'Added to Bag' : 'Add to Cart'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(true)}
                    className="rounded-lg border px-4 py-2.5 text-xs font-bold hover:opacity-85 whitespace-nowrap"
                    style={{ borderColor: palette.borderStrong, color: palette.text }}
                  >
                    Buy Now
                  </button>
                </div>

                {product.partnerUrl ? (
                  <a
                    href={product.partnerUrl}
                    target="_blank"
                    rel="sponsored noopener noreferrer"
                    className="flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium hover:opacity-90"
                    style={{
                      backgroundColor: palette.bgSubtle,
                      borderColor: palette.border,
                      color: palette.textSubtle,
                    }}
                  >
                    <span>
                      {product.partnerLabel}
                      {product.partnerStore ? ` · ${product.partnerStore}` : ''}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : null}

                {product.couponCode ? (
                  <p className="text-[11px] flex items-center gap-1.5" style={{ color: palette.textMuted }}>
                    <Tag className="h-3 w-3" aria-hidden="true" />
                    Code <strong className="font-mono" style={{ color: palette.text }}>{product.couponCode}</strong> accepted in checkout
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </header>

        {/* Body + Optional Sidebar with Full Container-Aligned Plugin Slots */}
        <div
          className={`grid gap-8 items-start ${
            customizer.showSidebar ? 'lg:grid-cols-12' : 'grid-cols-1'
          }`}
        >
          <div className={customizer.showSidebar ? 'lg:col-span-8 min-w-0 space-y-6' : 'min-w-0 space-y-6'}>
            <ValdevraSlot name="frontend.beforeContent" context={slotContext} />

            <div className="space-y-5 text-[15px] leading-relaxed" style={{ color: palette.textSubtle }}>
              <ThemeBlockRenderer
                blocks={localized.blocks}
                definitions={props.blocks}
                sanitizeHtml={props.sanitizeHtml}
                sanitizeUrl={props.sanitizeUrl}
              />
            </div>

            <ValdevraSlot name="frontend.afterContent" context={slotContext} />
          </div>

          {customizer.showSidebar ? (
            <aside aria-label="Product sidebar" className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
              <ValdevraSlot name="frontend.sidebar" context={slotContext} />
            </aside>
          ) : null}
        </div>

        {/* Related Store Shelf */}
        {customizer.singleShowRelatedShelf && related.length > 0 ? (
          <section className="border-t pt-10 space-y-5" style={{ borderColor: palette.border }}>
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl font-extrabold tracking-tight" style={{ color: palette.text }}>
                {customizer.relatedHeading}
              </h2>
              <button
                type="button"
                onClick={() => navigateValdevra('/archive/post')}
                className="text-xs font-semibold hover:underline"
                style={{ color: palette.accent }}
              >
                Browse all releases
              </button>
            </div>
            <div className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  variant="poster"
                  customizer={customizer}
                  palette={palette}
                />
              ))}
            </div>
          </section>
        ) : null}
      </article>
  );
}
