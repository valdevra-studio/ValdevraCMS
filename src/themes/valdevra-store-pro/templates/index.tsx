import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search } from '@/src/valdevra/iconsReact';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  getLocalizedContent,
  navigateValdevra,
  type ValdevraThemeTemplateProps,
  type ValdevraThemeTemplates,
} from '@cmsvaldevra/sdk';
import {
  buildStorePalette,
  extractStoreProduct,
  resolveStoreCustomizer,
} from '../components/helpers';
import { ProductCard } from '../components/ProductCard';
import { StoreShell } from '../components/StoreShell';
import { HomeTemplate } from './HomeTemplate';
import { SingleTemplate } from './SingleTemplate';

function PageTemplate(props: ValdevraThemeTemplateProps) {
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);
  const slotContext = buildThemeSlotContext(props);
  const entry = props.entry;
  const localized = entry ? getLocalizedContent(entry, props.locale) : null;

  return (
    <div
      className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-6"
      style={{ maxWidth: customizer.containerWidth }}
    >
      <ValdevraSlot name="frontend.beforeContent" context={slotContext} />
      <div
        className={`grid gap-8 items-start ${
          customizer.showSidebar ? 'lg:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        <div className={customizer.showSidebar ? 'lg:col-span-8 space-y-6' : 'max-w-3xl space-y-6'}>
          <header className="border-b pb-5 space-y-2" style={{ borderColor: palette.border }}>
            <p className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: palette.accent }}>
              Store Information
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: palette.text }}>
              {localized?.title ?? props.siteSettings.siteTitle}
            </h1>
          </header>
          {localized ? (
            <div className="space-y-5 text-[15px] leading-relaxed" style={{ color: palette.textSubtle }}>
              <ThemeBlockRenderer
                blocks={localized.blocks}
                definitions={props.blocks}
                sanitizeHtml={props.sanitizeHtml}
                sanitizeUrl={props.sanitizeUrl}
              />
            </div>
          ) : null}
        </div>
        {customizer.showSidebar ? (
          <aside className="lg:col-span-4 space-y-5">
            <ValdevraSlot name="frontend.sidebar" context={slotContext} />
          </aside>
        ) : null}
      </div>
      <ValdevraSlot name="frontend.afterContent" context={slotContext} />
    </div>
  );
}

function ArchiveTemplate(props: ValdevraThemeTemplateProps) {
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);
  const slotContext = buildThemeSlotContext(props);
  const archiveSlug = props.pathname.split('/').filter(Boolean)[1] ?? '';
  const matchedType = props.contentTypes.find((t) => t.id === archiveSlug);
  const typeLabel = matchedType?.name ?? 'All Products';

  const items = useMemo(() => {
    return props.entries
      .filter((e) => e.status === 'published' && (!matchedType || e.typeId === matchedType.id))
      .map((e) => extractStoreProduct(e, props.locale, customizer.defaultCurrencySymbol));
  }, [props.entries, matchedType, props.locale, customizer.defaultCurrencySymbol]);

  const cardVariant =
    customizer.storeLayout === 'catalog-list'
      ? 'list'
      : customizer.storeLayout === 'boutique-grid'
        ? 'grid'
        : 'poster';

  const gridColClass =
    customizer.gridColumns === '4'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : customizer.gridColumns === '2'
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div
      className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-7"
      style={{ maxWidth: customizer.containerWidth }}
    >
      <header className="border-b pb-5 space-y-2" style={{ borderColor: palette.border }}>
        <p className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: palette.accent }}>
          Store Catalog Archive
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: palette.text }}>
          {typeLabel}
        </h1>
        <p className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
          {items.length} published {items.length === 1 ? 'item' : 'items'} available
        </p>
      </header>

      <ValdevraSlot name="frontend.beforeContent" context={slotContext} />

      {items.length === 0 ? (
        <p className="text-sm py-12 text-center" style={{ color: palette.textMuted }}>
          No published items in this archive yet.
        </p>
      ) : cardVariant === 'list' ? (
        <div className="space-y-3.5">
          {items.map((p) => (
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
        <div className={`grid gap-5 ${gridColClass}`}>
          {items.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              variant={cardVariant}
              customizer={customizer}
              palette={palette}
            />
          ))}
        </div>
      )}

      <ValdevraSlot name="frontend.afterContent" context={slotContext} />
    </div>
  );
}

function SearchTemplate(props: ValdevraThemeTemplateProps) {
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);
  const [query, setQuery] = useState(props.searchQuery ?? '');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const published = props.entries
      .filter((e) => e.status === 'published' && e.typeId === 'post')
      .map((e) => extractStoreProduct(e, props.locale, customizer.defaultCurrencySymbol));
    if (!q) return published;
    return published.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }, [props.entries, props.locale, customizer.defaultCurrencySymbol, query]);

  return (
    <div
      className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-6"
      style={{ maxWidth: customizer.containerWidth }}
    >
      <header className="space-y-4 border-b pb-6" style={{ borderColor: palette.border }}>
        <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: palette.text }}>
          Search Storefront
        </h1>
        <div className="relative max-w-xl">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4"
            style={{ color: palette.textMuted }}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search products and reviews"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, categories, or SKU..."
            className="w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm focus:outline-none"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.borderStrong,
              color: palette.text,
            }}
          />
        </div>
        <p className="text-xs tabular-nums" style={{ color: palette.textMuted }}>
          {results.length} matching {results.length === 1 ? 'product' : 'products'}
        </p>
      </header>

      <div className="space-y-3.5">
        {results.map((p) => (
          <ProductCard
            key={p.id}
            product={p}
            variant="list"
            customizer={customizer}
            palette={palette}
          />
        ))}
      </div>
    </div>
  );
}

function NotFoundTemplate(props: ValdevraThemeTemplateProps) {
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);

  return (
    <div
      className="mx-auto w-full px-4 py-24 text-center space-y-4"
      style={{ maxWidth: customizer.containerWidth }}
    >
      <p className="font-mono text-xs font-bold uppercase tracking-[0.2em]" style={{ color: palette.accent }}>
        404 · Not Found
      </p>
      <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: palette.text }}>
        Product page not found
      </h1>
      <p className="text-sm max-w-md mx-auto" style={{ color: palette.textMuted }}>
        The release you requested may have moved or been unpublished from the catalog.
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => navigateValdevra('/')}
          className="inline-flex items-center gap-1.5 rounded-md px-4 py-2.5 text-xs font-bold"
          style={{
            background: palette.gradientCss,
            color: palette.gradButtonText,
          }}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Return to Storefront
        </button>
      </div>
    </div>
  );
}

export const valdevraStoreProTemplates: ValdevraThemeTemplates = {
  Shell: StoreShell,
  Home: HomeTemplate,
  Single: SingleTemplate,
  Page: PageTemplate,
  Archive: ArchiveTemplate,
  Search: SearchTemplate,
  NotFound: NotFoundTemplate,
};
