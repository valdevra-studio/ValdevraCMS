import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Film,
  LayoutGrid,
  List,
  Rows3,
  ShoppingBag,
  SquareKanban,
} from '@/src/valdevra/iconsReact';
import {
  ValdevraSlot,
  buildThemeSlotContext,
  navigateValdevra,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import type { StoreProCustomizer } from '../customizer';
import {
  STORE_LAYOUT_OPTIONS,
  buildStorePalette,
  dispatchAddToCart,
  extractStoreProduct,
  resolveStoreCustomizer,
  type StoreProductModel,
} from '../components/helpers';
import { ProductCard } from '../components/ProductCard';
import { ScoreRing } from '../components/ScoreRing';

function LayoutIcon({ id }: { id: StoreProCustomizer['storeLayout'] }) {
  switch (id) {
    case 'cinema-posters':
      return <Film className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'boutique-grid':
      return <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'editorial-bento':
      return <SquareKanban className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'catalog-list':
      return <List className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'streaming-shelf':
      return <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function HomeTemplate(props: ValdevraThemeTemplateProps) {
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);
  const slotContext = buildThemeSlotContext(props);

  const [layoutOverride, setLayoutOverride] = useState<StoreProCustomizer['storeLayout'] | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'score' | 'price-asc' | 'price-desc'>('featured');

  const activeLayout = layoutOverride ?? customizer.storeLayout;

  const products = useMemo<StoreProductModel[]>(() => {
    const publishedPosts = props.entries.filter(
      (e) => e.typeId === 'post' && e.status === 'published'
    );
    return publishedPosts
      .map((e) => extractStoreProduct(e, props.locale, customizer.defaultCurrencySymbol))
      .sort((a, b) => {
        const aRated = a.score !== null ? 1 : 0;
        const bRated = b.score !== null ? 1 : 0;
        if (aRated !== bRated) return bRated - aRated;
        if (a.score !== null && b.score !== null && a.score !== b.score) {
          return b.score - a.score;
        }
        return 0;
      });
  }, [props.entries, props.locale, customizer.defaultCurrencySymbol]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ['All', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const list =
      selectedCategory === 'All'
        ? products
        : products.filter((p) => p.category === selectedCategory);

    if (sortBy === 'score') {
      return [...list].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    }
    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.priceNum - b.priceNum);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceNum - a.priceNum);
    }
    return list;
  }, [products, selectedCategory, sortBy]);

  const groupedShelves = useMemo(() => {
    const map = new Map<string, StoreProductModel[]>();
    for (const p of filteredProducts) {
      const key = p.category || 'Featured';
      const arr = map.get(key) ?? [];
      arr.push(p);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filteredProducts]);

  const flagship = products[0];
  const gridColClass =
    customizer.gridColumns === '4'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : customizer.gridColumns === '2'
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <>
      {/* Storefront Hero Showcase */}
      {customizer.showHeroShowcase ? (
        <section
          className="w-full border-b"
          style={{
            backgroundColor: palette.bgSubtle,
            borderColor: palette.border,
          }}
        >
          <div
            className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-14"
            style={{ maxWidth: customizer.containerWidth }}
          >
            {customizer.heroStyle === 'minimal-banner' || !flagship ? (
              <div className="max-w-3xl space-y-4">
                {customizer.heroEyebrow ? (
                  <p
                    className="text-xs font-bold uppercase tracking-[0.16em]"
                    style={{ color: palette.accent }}
                  >
                    {customizer.heroEyebrow}
                  </p>
                ) : null}
                <h1
                  className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]"
                  style={{ color: palette.text }}
                >
                  {customizer.heroHeadline}
                </h1>
                {customizer.heroSubheadline ? (
                  <p
                    className="text-sm sm:text-base leading-relaxed max-w-2xl"
                    style={{ color: palette.textMuted }}
                  >
                    {customizer.heroSubheadline}
                  </p>
                ) : null}
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <a
                    href="#store-catalog"
                    className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-bold tracking-wide"
                    style={{
                      background: palette.gradientCss,
                      color: palette.gradButtonText,
                    }}
                  >
                    {customizer.heroCtaLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ) : customizer.heroStyle === 'poster-spotlight' ? (
              <div className="relative overflow-hidden rounded-2xl border min-h-[420px] flex items-end" style={{ borderColor: palette.border }}>
                <img
                  src={flagship.coverUrl}
                  alt={flagship.coverAlt}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to right, rgba(9,9,11,0.92) 0%, rgba(9,9,11,0.72) 48%, rgba(9,9,11,0.22) 100%)',
                  }}
                />
                {flagship.score !== null ? (
                  <div className="absolute top-5 right-5 z-10">
                    <ScoreRing
                      score={flagship.score}
                      scale={customizer.cardScoreScale}
                      startColor={palette.gradStart}
                      endColor={palette.gradEnd}
                      size="lg"
                    />
                  </div>
                ) : null}
                <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-4">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                    {customizer.heroEyebrow}
                  </p>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06]">
                    {customizer.heroHeadline}
                  </h1>
                  <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
                    {customizer.heroSubheadline}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => dispatchAddToCart(flagship, { openDrawer: true })}
                      className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-bold"
                      style={{
                        background: palette.gradientCss,
                        color: palette.gradButtonText,
                      }}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      Add {flagship.formattedPrice}
                    </button>
                    <a
                      href="#store-catalog"
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/30 bg-black/40 px-4 py-2.5 text-xs font-semibold text-white hover:bg-black/60"
                    >
                      {customizer.heroCtaLabel}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              /* Default: cinematic-split */
              <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7 space-y-5">
                  {customizer.heroEyebrow ? (
                    <p
                      className="text-xs font-bold uppercase tracking-[0.16em]"
                      style={{ color: palette.accent }}
                    >
                      {customizer.heroEyebrow}
                    </p>
                  ) : null}
                  <h1
                    className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.06]"
                    style={{ color: palette.text }}
                  >
                    {customizer.heroHeadline}
                  </h1>
                  {customizer.heroSubheadline ? (
                    <p
                      className="text-sm sm:text-base leading-relaxed max-w-xl"
                      style={{ color: palette.textMuted }}
                    >
                      {customizer.heroSubheadline}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="#store-catalog"
                      className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-bold tracking-wide"
                      style={{
                        background: palette.gradientCss,
                        color: palette.gradButtonText,
                      }}
                    >
                      {customizer.heroCtaLabel}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => navigateValdevra(flagship.href)}
                      className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2.5 text-xs font-semibold hover:opacity-85"
                      style={{ borderColor: palette.borderStrong, color: palette.text }}
                    >
                      Inspect Flagship Release
                    </button>
                  </div>

                  <p className="text-xs tabular-nums pt-1" style={{ color: palette.textMuted }}>
                    <strong style={{ color: palette.text }}>{products.length}</strong> reviewed items in stock · Direct bag checkout · Multi-retailer price comparison
                  </p>
                </div>

                {/* Flagship Poster Preview Card */}
                <div className="lg:col-span-5">
                  <div
                    role="link"
                    tabIndex={0}
                    onClick={() => navigateValdevra(flagship.href)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigateValdevra(flagship.href);
                      }
                    }}
                    className="group relative overflow-hidden rounded-2xl border aspect-[16/11] cursor-pointer shadow-2xl bg-black"
                    style={{ borderColor: palette.border }}
                  >
                    <img
                      src={flagship.coverUrl}
                      alt={flagship.coverAlt}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(9,9,11,0.92) 6%, rgba(9,9,11,0.28) 55%, rgba(9,9,11,0.12) 100%)',
                      }}
                    />
                    {flagship.score !== null ? (
                      <div className="absolute top-3.5 right-3.5 z-10">
                        <ScoreRing
                          score={flagship.score}
                          scale={customizer.cardScoreScale}
                          startColor={palette.gradStart}
                          endColor={palette.gradEnd}
                          size="lg"
                        />
                      </div>
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 z-10 p-5 flex items-end justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                          Flagship · {flagship.category}
                        </p>
                        <h2 className="text-lg font-bold text-white leading-snug line-clamp-1 group-hover:underline">
                          {flagship.title}
                        </h2>
                        <p className="text-xs font-bold tabular-nums text-white">
                          {flagship.formattedPrice}
                          {flagship.formattedOriginalPrice ? (
                            <span className="ml-2 font-normal text-zinc-400 line-through">
                              {flagship.formattedOriginalPrice}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dispatchAddToCart(flagship, { openDrawer: true });
                        }}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold"
                        style={{
                          background: palette.gradientCss,
                          color: palette.gradButtonText,
                        }}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                        Buy
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Container-aligned beforeContent plugin slot */}
      <div
        className="mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6"
        style={{ maxWidth: customizer.containerWidth }}
      >
        <ValdevraSlot name="frontend.beforeContent" context={slotContext} />
      </div>

      {/* Primary Storefront Catalog */}
      <section
        id="store-catalog"
        className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6"
        style={{ maxWidth: customizer.containerWidth }}
      >
        {/* Section Heading + Live Layout Switcher + Sort */}
        <div
          className="flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-end lg:justify-between"
          style={{ borderColor: palette.border }}
        >
          <div className="space-y-1">
            <h2
              className="text-xl sm:text-2xl font-extrabold tracking-tight"
              style={{ color: palette.text }}
            >
              {customizer.storeHeadingText}
            </h2>
            <p className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
              Showing <strong style={{ color: palette.text }}>{filteredProducts.length}</strong> of{' '}
              {products.length} products
              {selectedCategory !== 'All' ? ` · Category: ${selectedCategory}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {customizer.showLayoutSwitcher ? (
              <div
                role="group"
                aria-label="Product display layout"
                className="inline-flex flex-wrap items-center rounded-lg border p-1 gap-0.5"
                style={{
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                }}
              >
                {STORE_LAYOUT_OPTIONS.map((opt) => {
                  const selected = activeLayout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayoutOverride(opt.id)}
                      className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
                      style={
                        selected
                          ? {
                              background: palette.gradientCss,
                              color: palette.gradButtonText,
                            }
                          : {
                              color: palette.textMuted,
                            }
                      }
                    >
                      <LayoutIcon id={opt.id} />
                      <span className="hidden sm:inline">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            <label className="inline-flex items-center">
              <span className="sr-only">Sort products</span>
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'featured' | 'score' | 'price-asc' | 'price-desc')
                }
                className="h-9 rounded-lg border px-3 text-xs font-semibold focus:outline-none"
                style={{
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                }}
              >
                <option value="featured" style={{ backgroundColor: palette.surface, color: palette.text }}>
                  Sort: Featured
                </option>
                <option value="score" style={{ backgroundColor: palette.surface, color: palette.text }}>
                  Highest Rated
                </option>
                <option value="price-asc" style={{ backgroundColor: palette.surface, color: palette.text }}>
                  Price: Low to High
                </option>
                <option value="price-desc" style={{ backgroundColor: palette.surface, color: palette.text }}>
                  Price: High to Low
                </option>
              </select>
            </label>
          </div>
        </div>

        {/* Category Filter Tabs (clean underlined bar, zero pill soup) */}
        {customizer.showCategoryBar && categories.length > 1 ? (
          <div
            role="tablist"
            aria-label="Filter by product category"
            className="flex items-center gap-5 overflow-x-auto border-b pb-px text-xs"
            style={{ borderColor: palette.border }}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className="shrink-0 pb-2.5 font-semibold border-b-2 transition-colors whitespace-nowrap"
                  style={{
                    borderColor: active ? palette.accent : 'transparent',
                    color: active ? palette.text : palette.textMuted,
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Empty State */}
        {filteredProducts.length === 0 ? (
          <div
            className="rounded-xl border p-12 text-center text-sm"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.textMuted,
            }}
          >
            No published products found in this category.
          </div>
        ) : activeLayout === 'cinema-posters' ? (
          <div className={`grid gap-5 ${gridColClass}`}>
            {filteredProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                variant="poster"
                customizer={customizer}
                palette={palette}
              />
            ))}
          </div>
        ) : activeLayout === 'boutique-grid' ? (
          <div className={`grid gap-5 ${gridColClass}`}>
            {filteredProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                variant="grid"
                customizer={customizer}
                palette={palette}
              />
            ))}
          </div>
        ) : activeLayout === 'editorial-bento' ? (
          <div className="space-y-5">
            {filteredProducts[0] ? (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <ProductCard
                    product={filteredProducts[0]}
                    variant="bento-hero"
                    customizer={customizer}
                    palette={palette}
                  />
                </div>
                <div className="lg:col-span-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
                  {filteredProducts.slice(1, 3).map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      variant="grid"
                      customizer={customizer}
                      palette={palette}
                    />
                  ))}
                </div>
              </div>
            ) : null}
            {filteredProducts.length > 3 ? (
              <div className={`grid gap-5 ${gridColClass}`}>
                {filteredProducts.slice(3).map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    variant="poster"
                    customizer={customizer}
                    palette={palette}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : activeLayout === 'catalog-list' ? (
          <div className="space-y-3.5">
            {filteredProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                variant="list"
                customizer={customizer}
                palette={palette}
              />
            ))}
          </div>
        ) : (
          /* streaming-shelf */
          <div className="space-y-9">
            {groupedShelves.map(([catName, shelfItems]) => (
              <div key={catName} className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-base font-bold tracking-tight" style={{ color: palette.text }}>
                    {catName}
                  </h3>
                  <span className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
                    {shelfItems.length} {shelfItems.length === 1 ? 'title' : 'titles'}
                  </span>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
                  {shelfItems.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      variant="shelf"
                      customizer={customizer}
                      palette={palette}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Container-aligned afterContent plugin slot */}
      <div
        className="mx-auto w-full px-4 sm:px-6 lg:px-8 pb-6"
        style={{ maxWidth: customizer.containerWidth }}
      >
        <ValdevraSlot name="frontend.afterContent" context={slotContext} />
      </div>
    </>
  );
}
