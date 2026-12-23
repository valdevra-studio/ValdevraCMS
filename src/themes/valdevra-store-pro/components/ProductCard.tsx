import React, { useState } from 'react';
import { ArrowUpRight, Check, Play, ShoppingBag } from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import type { StoreProCustomizer } from '../customizer';
import {
  dispatchAddToCart,
  type StorePalette,
  type StoreProductModel,
} from './helpers';
import { ScoreRing } from './ScoreRing';

interface ProductCardProps {
  product: StoreProductModel;
  variant: 'poster' | 'grid' | 'bento-hero' | 'list' | 'shelf';
  customizer: StoreProCustomizer;
  palette: StorePalette;
}

export function ProductCard({
  product,
  variant,
  customizer,
  palette,
}: ProductCardProps) {
  const [added, setAdded] = useState(false);

  const openProduct = () => navigateValdevra(product.href);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    dispatchAddToCart(product, { openDrawer: true });
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  };

  /* ------------------------------------------------------------------------ */
  /* 1. Cinema Poster Card (2:3 vertical movie-style storefront poster)       */
  /* ------------------------------------------------------------------------ */
  if (variant === 'poster' || variant === 'shelf') {
    const isShelf = variant === 'shelf';
    return (
      <article
        className={`group flex flex-col overflow-hidden rounded-xl border transition-transform duration-300 hover:-translate-y-0.5 ${
          isShelf ? 'w-[228px] sm:w-[248px] shrink-0 snap-start' : 'w-full'
        }`}
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
        }}
      >
        <div
          role="link"
          tabIndex={0}
          onClick={openProduct}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openProduct();
            }
          }}
          className="relative aspect-[2/3] w-full overflow-hidden cursor-pointer bg-black"
        >
          <img
            src={product.coverUrl}
            alt={product.coverAlt}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom, ${palette.scrimTop} 0%, transparent 38%, rgba(9,9,11,0.55) 68%, ${palette.scrimBottom} 100%)`,
            }}
          />

          {/* Top-right Gradient Circular Rating Note */}
          {customizer.showScoreRingOnCards && product.score !== null ? (
            <div className="absolute top-3 right-3 z-10">
              <ScoreRing
                score={product.score}
                scale={customizer.cardScoreScale}
                startColor={palette.gradStart}
                endColor={palette.gradEnd}
                size={isShelf ? 'sm' : 'md'}
              />
            </div>
          ) : null}

          {/* Subtle top-left video trailer indicator (minimal crisp glyph, no loud pill soup) */}
          {product.hasVideo ? (
            <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
              <Play className="h-3 w-3 fill-white" aria-hidden="true" />
              <span>{product.videoDuration || 'Trailer'}</span>
            </div>
          ) : null}

          {/* Bottom title overlay on poster */}
          <div className="absolute inset-x-0 bottom-0 z-10 p-4 space-y-1">
            <p className="text-[11px] font-medium tracking-wide text-zinc-300 truncate">
              {product.category} · {product.year}
              {product.score !== null ? ` · ${product.verdictLabel}` : ''}
            </p>
            <h3 className="text-base font-bold leading-snug text-white line-clamp-2 group-hover:underline">
              {product.title}
            </h3>
          </div>
        </div>

        {/* Crisp Commerce Footer Strip */}
        <div className="flex flex-col gap-2.5 p-3.5">
          {customizer.showPriceOnCards ? (
            <div className="flex items-baseline justify-between gap-2 tabular-nums">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-base font-extrabold" style={{ color: palette.text }}>
                  {product.formattedPrice}
                </span>
                {product.formattedOriginalPrice ? (
                  <span
                    className="text-xs line-through truncate"
                    style={{ color: palette.textMuted }}
                  >
                    {product.formattedOriginalPrice}
                  </span>
                ) : null}
              </div>
              {product.discountLabel ? (
                <span
                  className="text-[11px] font-bold shrink-0"
                  style={{ color: palette.savingsText }}
                >
                  -{product.discountLabel}
                </span>
              ) : null}
            </div>
          ) : null}

          {customizer.showAffiliateBadge && product.partnerStore ? (
            <p className="text-[11px] truncate" style={{ color: palette.textMuted }}>
              Direct + {product.partnerStore}
            </p>
          ) : null}

          <div className="flex items-center gap-2 pt-0.5">
            {customizer.showQuickAddOnCards ? (
              <button
                type="button"
                onClick={handleQuickAdd}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-opacity hover:opacity-95 whitespace-nowrap"
                style={{
                  background: palette.gradientCss,
                  color: palette.gradButtonText,
                }}
              >
                {added ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {added ? 'Added' : 'Add to Cart'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={openProduct}
              className={`inline-flex items-center justify-center rounded-md border px-2.5 py-2 text-xs font-semibold transition-opacity hover:opacity-85 ${
                customizer.showQuickAddOnCards ? '' : 'flex-1'
              }`}
              style={{
                borderColor: palette.border,
                color: palette.text,
              }}
            >
              Details
            </button>
          </div>
        </div>
      </article>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 2. Bento Flagship Hero Tile                                              */
  /* ------------------------------------------------------------------------ */
  if (variant === 'bento-hero') {
    return (
      <article
        className="group relative flex min-h-[420px] flex-col justify-end overflow-hidden rounded-xl border cursor-pointer"
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
        }}
        onClick={openProduct}
      >
        <img
          src={product.coverUrl}
          alt={product.coverAlt}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: `linear-gradient(to top, rgba(9,9,11,0.95) 8%, rgba(9,9,11,0.52) 55%, rgba(9,9,11,0.18) 100%)`,
          }}
        />
        {customizer.showScoreRingOnCards && product.score !== null ? (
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

        <div className="relative z-10 p-6 sm:p-7 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-300">
            Featured Edition · {product.category} · {product.sku}
          </p>
          <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight group-hover:underline">
            {product.title}
          </h3>
          <p className="text-sm text-zinc-200 max-w-xl line-clamp-2">{product.excerpt}</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {customizer.showPriceOnCards ? (
              <div className="flex items-baseline gap-2 tabular-nums text-white mr-2">
                <span className="text-xl font-extrabold">{product.formattedPrice}</span>
                {product.formattedOriginalPrice ? (
                  <span className="text-xs text-zinc-400 line-through">
                    {product.formattedOriginalPrice}
                  </span>
                ) : null}
              </div>
            ) : null}
            {customizer.showQuickAddOnCards ? (
              <button
                type="button"
                onClick={handleQuickAdd}
                className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold"
                style={{
                  background: palette.gradientCss,
                  color: palette.gradButtonText,
                }}
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                {added ? 'Added' : 'Add to Cart'}
              </button>
            ) : null}
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-white/90">
              Read Review <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </article>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Horizontal Catalog List Row                                           */
  /* ------------------------------------------------------------------------ */
  if (variant === 'list') {
    return (
      <article
        className="group flex flex-col sm:flex-row gap-4 sm:items-center justify-between rounded-xl border p-4 transition-colors"
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
        }}
      >
        <div className="flex flex-col sm:flex-row gap-4 sm:items-center min-w-0 flex-1">
          <div
            onClick={openProduct}
            className="relative aspect-[16/10] sm:h-28 sm:w-44 shrink-0 overflow-hidden rounded-lg cursor-pointer bg-black"
          >
            <img
              src={product.coverUrl}
              alt={product.coverAlt}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {product.hasVideo ? (
              <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                <Play className="h-2.5 w-2.5 fill-white" aria-hidden="true" />
                {product.videoDuration || 'Clip'}
              </span>
            ) : null}
          </div>
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium" style={{ color: palette.textMuted }}>
              {product.category} · {product.year} · <span className="font-mono">{product.sku}</span>
              {customizer.showAffiliateBadge && product.partnerStore
                ? ` · Also on ${product.partnerStore}`
                : ''}
            </p>
            <h3 className="text-lg font-bold tracking-tight leading-snug">
              <a
                href={product.href}
                onClick={(e) => {
                  e.preventDefault();
                  openProduct();
                }}
                className="hover:underline"
                style={{ color: palette.text }}
              >
                {product.title}
              </a>
            </h3>
            <p className="text-xs line-clamp-2 max-w-2xl" style={{ color: palette.textMuted }}>
              {product.excerpt}
            </p>
          </div>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0" style={{ borderColor: palette.border }}>
          <div className="flex items-center gap-3">
            {customizer.showScoreRingOnCards && product.score !== null ? (
              <ScoreRing
                score={product.score}
                scale={customizer.cardScoreScale}
                startColor={palette.gradStart}
                endColor={palette.gradEnd}
                size="sm"
              />
            ) : null}
            {customizer.showPriceOnCards ? (
              <div className="text-right tabular-nums">
                <div className="text-lg font-extrabold" style={{ color: palette.text }}>
                  {product.formattedPrice}
                </div>
                {product.formattedOriginalPrice ? (
                  <div className="text-[11px]">
                    <span className="line-through" style={{ color: palette.textMuted }}>
                      {product.formattedOriginalPrice}
                    </span>
                    {product.discountLabel ? (
                      <span className="ml-1.5 font-bold" style={{ color: palette.savingsText }}>
                        -{product.discountLabel}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {customizer.showQuickAddOnCards ? (
              <button
                type="button"
                onClick={handleQuickAdd}
                className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold whitespace-nowrap"
                style={{
                  background: palette.gradientCss,
                  color: palette.gradButtonText,
                }}
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                {added ? 'Added' : 'Add to Cart'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={openProduct}
              className="rounded-md border px-3 py-2 text-xs font-semibold whitespace-nowrap"
              style={{ borderColor: palette.border, color: palette.text }}
            >
              View
            </button>
          </div>
        </div>
      </article>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Boutique Editorial Grid Card (16:10 landscape art + crisp footer)     */
  /* ------------------------------------------------------------------------ */
  return (
    <article
      className="group flex flex-col overflow-hidden rounded-xl border transition-transform duration-300 hover:-translate-y-0.5"
      style={{
        backgroundColor: palette.surface,
        borderColor: palette.border,
      }}
    >
      <div
        role="link"
        tabIndex={0}
        onClick={openProduct}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openProduct();
          }
        }}
        className="relative aspect-[16/10] w-full overflow-hidden cursor-pointer bg-black"
      >
        <img
          src={product.coverUrl}
          alt={product.coverAlt}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        {customizer.showScoreRingOnCards && product.score !== null ? (
          <div className="absolute top-3 right-3 z-10">
            <ScoreRing
              score={product.score}
              scale={customizer.cardScoreScale}
              startColor={palette.gradStart}
              endColor={palette.gradEnd}
              size="sm"
            />
          </div>
        ) : null}
        {product.hasVideo ? (
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white">
            <Play className="h-3 w-3 fill-white" aria-hidden="true" />
            {product.videoDuration || 'Trailer'}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium" style={{ color: palette.textMuted }}>
            {product.category} · {product.year} · <span className="font-mono">{product.sku}</span>
          </p>
          <h3 className="text-base font-bold leading-snug line-clamp-2">
            <a
              href={product.href}
              onClick={(e) => {
                e.preventDefault();
                openProduct();
              }}
              className="hover:underline"
              style={{ color: palette.text }}
            >
              {product.title}
            </a>
          </h3>
          <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: palette.textMuted }}>
            {product.excerpt}
          </p>
        </div>

        <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: palette.border }}>
          {customizer.showPriceOnCards ? (
            <div className="flex items-baseline justify-between gap-2 tabular-nums">
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-extrabold" style={{ color: palette.text }}>
                  {product.formattedPrice}
                </span>
                {product.formattedOriginalPrice ? (
                  <span className="text-xs line-through" style={{ color: palette.textMuted }}>
                    {product.formattedOriginalPrice}
                  </span>
                ) : null}
              </div>
              {product.discountLabel ? (
                <span className="text-[11px] font-bold" style={{ color: palette.savingsText }}>
                  Save {product.discountLabel}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            {customizer.showQuickAddOnCards ? (
              <button
                type="button"
                onClick={handleQuickAdd}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold whitespace-nowrap"
                style={{
                  background: palette.gradientCss,
                  color: palette.gradButtonText,
                }}
              >
                {added ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {added ? 'Added' : 'Add to Cart'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={openProduct}
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                customizer.showQuickAddOnCards ? '' : 'flex-1'
              }`}
              style={{ borderColor: palette.border, color: palette.text }}
            >
              Review
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
