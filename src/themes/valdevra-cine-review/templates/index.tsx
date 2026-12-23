import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Film,
  LayoutGrid,
  List,
  Search as SearchIcon,
  SlidersHorizontal,
} from '@/src/valdevra/iconsReact';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  computeDiscountPercentValue,
  extractPlainTextFromBlocks,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  type ValdevraContentEntry,
  type ValdevraThemeTemplateProps,
  type ValdevraThemeTemplates,
} from '@cmsvaldevra/sdk';
import { CineShell } from '../components/CineShell';
import { ResilientCoverImage } from '../components/ResilientCoverImage';
import { ReviewStoreCard } from '../components/ReviewStoreCard';
import { VideoLightboxModal } from '../components/VideoLightboxModal';
import {
  extractReviewCategories,
  getGridColumnsClass,
  getPosterGridColumnsClass,
  resolveCineCustomizer,
  resolveThemeGradient,
} from '../utils';
import { HomeTemplate } from './HomeTemplate';
import { SingleTemplate } from './SingleTemplate';

function PageTemplate(props: ValdevraThemeTemplateProps) {
  const { entry, blocks, locale, sanitizeHtml, sanitizeUrl, customizer, onNavigate } = props;
  const cfg = resolveCineCustomizer(customizer);
  const grad = resolveThemeGradient(cfg);
  const preset = getReviewNichePreset(cfg.reviewPreset);
  const backLabel = cfg.storeHeadingText.trim() || preset.storeTitle;
  const slotCtx = buildThemeSlotContext(props);

  if (!entry) return null;
  const localized = getLocalizedContent(entry, locale);
  const featuredImage =
    typeof localized.fields.featuredImage === 'string' ? localized.fields.featuredImage : '';
  const excerpt =
    typeof localized.fields.excerpt === 'string' ? localized.fields.excerpt : '';

  return (
    <article
      className="mx-auto px-4 sm:px-6 pt-10 pb-12 space-y-8"
      style={{ maxWidth: 'var(--valdevra-container-max)' }}
    >
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline cursor-pointer"
        style={{ color: 'var(--valdevra-text-muted)' }}
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to {backLabel}</span>
      </button>

      <header className="max-w-3xl space-y-3">
        <h1
          className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]"
          style={{
            fontFamily: 'var(--valdevra-font-display)',
            color: 'var(--valdevra-text)',
            textWrap: 'balance',
          }}
        >
          {localized.title}
        </h1>
        {excerpt ? (
          <p className="text-base sm:text-lg leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {excerpt}
          </p>
        ) : null}
      </header>

      {featuredImage ? (
        <div
          className="overflow-hidden border aspect-[16/9] max-h-[460px] w-full"
          style={{
            borderColor: 'var(--valdevra-border)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <ResilientCoverImage
            primaryUrl={featuredImage}
            alt={localized.title}
            title={localized.title}
            gradientStart={grad.start}
            gradientEnd={grad.end}
            loading="eager"
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className={`${cfg.showSidebar ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-5 text-base leading-[1.75]`}>
          <ThemeBlockRenderer
            blocks={localized.blocks}
            definitions={blocks}
            sanitizeHtml={sanitizeHtml}
            sanitizeUrl={sanitizeUrl}
          />
        </div>
        {cfg.showSidebar ? (
          <aside className="lg:col-span-4">
            <ValdevraSlot name="frontend.sidebar" context={slotCtx} className="space-y-4" />
          </aside>
        ) : null}
      </div>
    </article>
  );
}

type ArchiveSortMode = 'top-rated' | 'newest' | 'video-first' | 'deals' | 'savings';
type ArchiveViewMode = 'grid' | 'poster' | 'compact';

function readCategoryFromSearch(searchStr: string): string {
  const qIdx = searchStr.indexOf('?');
  const raw = qIdx >= 0 ? searchStr.slice(qIdx) : searchStr;
  const cat = new URLSearchParams(raw).get('category')?.trim();
  return cat || 'all';
}

function ArchiveTemplate(props: ValdevraThemeTemplateProps) {
  const { entries, locale, onNavigate, sanitizeUrl, customizer, pathname } = props;
  const cfg = resolveCineCustomizer(customizer);
  const grad = resolveThemeGradient(cfg);
  const preset = getReviewNichePreset(cfg.reviewPreset);
  const slotCtx = buildThemeSlotContext(props);

  const [selectedCategory, setSelectedCategory] = useState(() =>
    typeof window !== 'undefined' ? readCategoryFromSearch(window.location.search) : 'all'
  );
  const [sortMode, setSortMode] = useState<ArchiveSortMode>('top-rated');
  const deriveArchiveView = (layout: string): ArchiveViewMode =>
    layout === 'poster-wall' ? 'poster' : layout === 'compact-store' ? 'compact' : 'grid';

  const [viewModeOverride, setViewModeOverride] = useState<ArchiveViewMode | null>(null);
  const [prevStoreLayout, setPrevStoreLayout] = useState(cfg.storeLayout);
  const [previewEntry, setPreviewEntry] = useState<ValdevraContentEntry | null>(null);

  if (cfg.storeLayout !== prevStoreLayout) {
    setPrevStoreLayout(cfg.storeLayout);
    setViewModeOverride(null);
  }
  const viewMode: ArchiveViewMode = viewModeOverride ?? deriveArchiveView(cfg.storeLayout);

  useEffect(() => {
    const syncFromUrl = () => {
      setSelectedCategory(readCategoryFromSearch(window.location.search));
    };
    syncFromUrl();
    const onNav = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === 'string' && detail.includes('/archive/')) {
        setSelectedCategory(readCategoryFromSearch(detail));
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('valdevra:navigate', onNav);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('valdevra:navigate', onNav);
    };
  }, [pathname]);

  const posts = useMemo(
    () =>
      entries
        .filter((e) => e.typeId === 'post' && e.status === 'published')
        .sort((a, b) => {
          const da = new Date(a.publishedAt ?? a.updatedAt).getTime();
          const db = new Date(b.publishedAt ?? b.updatedAt).getTime();
          return db - da;
        }),
    [entries]
  );
  const categories = useMemo(() => extractReviewCategories(posts, locale), [posts, locale]);

  const enrichedPosts = useMemo(
    () =>
      posts.map((post) => {
        const loc = getLocalizedContent(post, locale);
        const review = resolveEntryReviewData(loc.fields, {
          niche: cfg.reviewPreset,
          articleFormat: cfg.defaultArticleFormat,
          videoPosition: cfg.defaultVideoPosition,
          reviewBoxPosition: cfg.defaultReviewBoxPosition,
        });
        const cat =
          typeof loc.fields.category === 'string' && loc.fields.category.trim()
            ? loc.fields.category.trim()
            : 'Reviews';
        return { post, review, cat };
      }),
    [
      posts,
      locale,
      cfg.reviewPreset,
      cfg.defaultArticleFormat,
      cfg.defaultVideoPosition,
      cfg.defaultReviewBoxPosition,
    ]
  );

  const visiblePosts = useMemo(() => {
    const list = enrichedPosts.filter((item) => {
      if (
        selectedCategory !== 'all' &&
        item.cat.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }
      if (sortMode === 'video-first' && !item.review.parsedVideo.valid) return false;
      if (sortMode === 'deals' && !item.review.affiliateUrl) return false;
      if (sortMode === 'savings') {
        const pct = computeDiscountPercentValue(
          item.review.affiliatePrice,
          item.review.affiliateOriginalPrice,
          item.review.affiliateDiscountLabel
        );
        if (pct <= 0) return false;
      }
      return true;
    });

    if (sortMode === 'savings') {
      return [...list].sort((a, b) => {
        const da = computeDiscountPercentValue(
          a.review.affiliatePrice,
          a.review.affiliateOriginalPrice,
          a.review.affiliateDiscountLabel
        );
        const db = computeDiscountPercentValue(
          b.review.affiliatePrice,
          b.review.affiliateOriginalPrice,
          b.review.affiliateDiscountLabel
        );
        return db - da || (b.review.score ?? -1) - (a.review.score ?? -1);
      });
    }
    if (sortMode === 'top-rated' || sortMode === 'video-first' || sortMode === 'deals') {
      return [...list].sort((a, b) => (b.review.score ?? -1) - (a.review.score ?? -1));
    }
    return list;
  }, [enrichedPosts, selectedCategory, sortMode]);

  return (
    <section
      className="mx-auto px-4 sm:px-6 pt-10 pb-12 space-y-6"
      style={{ maxWidth: 'var(--valdevra-container-max)' }}
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
            {preset.label} Archive · {visiblePosts.length}{' '}
            {visiblePosts.length === 1 ? 'entry' : 'entries'}
          </p>
          <h1
            className="text-3xl sm:text-4xl font-extrabold tracking-tight"
            style={{
              fontFamily: 'var(--valdevra-font-display)',
              color: 'var(--valdevra-text)',
            }}
          >
            {selectedCategory === 'all' ? 'All Reviews & Affiliate Guides' : selectedCategory}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Archive view style"
            className="inline-flex items-center gap-1 border p-1"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            {(
              [
                { id: 'grid', label: 'Grid', icon: LayoutGrid },
                { id: 'poster', label: 'Posters', icon: Film },
                { id: 'compact', label: 'Store', icon: List },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setViewModeOverride(id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundImage: active ? grad.css : undefined,
                    color: active ? '#FFFFFF' : 'var(--valdevra-text-muted)',
                    borderRadius: 'calc(var(--valdevra-radius-button) - 2px)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs">
            <SlidersHorizontal
              className="h-3.5 w-3.5"
              style={{ color: 'var(--valdevra-text-muted)' }}
              aria-hidden="true"
            />
            <span className="sr-only">Sort archive</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as ArchiveSortMode)}
              className="border px-3 py-2 text-xs font-medium"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
                colorScheme: cfg.colorMode === 'studio-light' ? 'light' : 'dark',
              }}
            >
              <option value="top-rated" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Top Rated</option>
              <option value="newest" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Newest First</option>
              <option value="video-first" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>With Video Clip</option>
              <option value="deals" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Affiliate Deals</option>
              <option value="savings" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Biggest Savings</option>
            </select>
          </label>
        </div>
      </div>

      {cfg.showCategoryFilterBar ? (
        <div
          className="flex flex-wrap items-center gap-2 pb-3 border-b"
          style={{ borderColor: 'var(--valdevra-border)' }}
          role="group"
          aria-label="Filter archive by category"
        >
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className="px-3 py-1.5 text-xs font-medium cursor-pointer border"
            style={{
              backgroundColor:
                selectedCategory === 'all' ? 'var(--valdevra-surface-muted)' : 'transparent',
              borderColor:
                selectedCategory === 'all' ? 'var(--valdevra-accent)' : 'transparent',
              color:
                selectedCategory === 'all' ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            All ({posts.length})
          </button>
          {categories.map((cat) => {
            const active = selectedCategory.toLowerCase() === cat.name.toLowerCase();
            return (
              <button
                key={cat.name}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat.name)}
                className="px-3 py-1.5 text-xs font-medium cursor-pointer border"
                style={{
                  backgroundColor: active ? 'var(--valdevra-surface-muted)' : 'transparent',
                  borderColor: active ? 'var(--valdevra-accent)' : 'transparent',
                  color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                {cat.name} ({cat.count})
              </button>
            );
          })}
        </div>
      ) : null}

      {visiblePosts.length === 0 ? (
        <div
          className="border p-12 text-center space-y-3"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <p className="text-sm font-medium" style={{ color: 'var(--valdevra-text)' }}>
            No published reviews matched this category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSortMode('top-rated');
            }}
            className="px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            style={{
              backgroundImage: grad.css,
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            Show All Reviews
          </button>
        </div>
      ) : viewMode === 'compact' ? (
        <div className="space-y-3">
          {visiblePosts.map((item, idx) => (
            <ReviewStoreCard
              key={item.post.id}
              entry={item.post}
              locale={locale}
              cfg={cfg}
              onNavigate={onNavigate}
              sanitizeUrl={sanitizeUrl}
              onQuickPreviewVideo={setPreviewEntry}
              variant="compact"
              index={idx}
            />
          ))}
        </div>
      ) : viewMode === 'poster' ? (
        <div className={`grid gap-5 ${getPosterGridColumnsClass(cfg.gridColumns)}`}>
          {visiblePosts.map((item, idx) => (
            <ReviewStoreCard
              key={item.post.id}
              entry={item.post}
              locale={locale}
              cfg={cfg}
              onNavigate={onNavigate}
              sanitizeUrl={sanitizeUrl}
              onQuickPreviewVideo={setPreviewEntry}
              variant="poster"
              index={idx}
            />
          ))}
        </div>
      ) : (
        <div className={`grid gap-6 ${getGridColumnsClass(cfg.gridColumns)}`}>
          {visiblePosts.map((item, idx) => (
            <ReviewStoreCard
              key={item.post.id}
              entry={item.post}
              locale={locale}
              cfg={cfg}
              onNavigate={onNavigate}
              sanitizeUrl={sanitizeUrl}
              onQuickPreviewVideo={setPreviewEntry}
              variant="grid"
              index={idx}
            />
          ))}
        </div>
      )}

      {cfg.showSidebar ? (
        <ValdevraSlot name="frontend.sidebar" context={slotCtx} className="pt-4 space-y-4" />
      ) : null}

      <VideoLightboxModal
        entry={previewEntry}
        locale={locale}
        cfg={cfg}
        onClose={() => setPreviewEntry(null)}
        onNavigate={onNavigate}
        sanitizeUrl={sanitizeUrl}
      />
    </section>
  );
}

function SearchTemplate(props: ValdevraThemeTemplateProps) {
  const { entries, locale, onNavigate, sanitizeUrl, customizer, searchQuery } = props;
  const cfg = resolveCineCustomizer(customizer);
  const grad = resolveThemeGradient(cfg);
  const [query, setQuery] = useState(searchQuery ?? '');
  const [prevPropQuery, setPrevPropQuery] = useState(searchQuery ?? '');
  const [previewEntry, setPreviewEntry] = useState<ValdevraContentEntry | null>(null);

  if ((searchQuery ?? '') !== prevPropQuery) {
    setPrevPropQuery(searchQuery ?? '');
    setQuery(searchQuery ?? '');
  }

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const published = entries.filter((e) => e.status === 'published');
    if (!q) return published.filter((e) => e.typeId === 'post');
    return published.filter((e) => {
      const loc = getLocalizedContent(e, locale);
      const review = resolveEntryReviewData(loc.fields, {
        niche: cfg.reviewPreset,
        articleFormat: cfg.defaultArticleFormat,
        videoPosition: cfg.defaultVideoPosition,
        reviewBoxPosition: cfg.defaultReviewBoxPosition,
      });
      const excerpt = typeof loc.fields.excerpt === 'string' ? loc.fields.excerpt : '';
      const cat = typeof loc.fields.category === 'string' ? loc.fields.category : '';
      const specsText = review.specs.map((s) => `${s.label} ${s.value}`).join(' ');
      const storesText = [
        review.affiliateStoreName,
        ...review.affiliateOffers.map((o) => o.store),
      ].join(' ');
      const body = extractPlainTextFromBlocks(loc.blocks);
      return `${loc.title} ${excerpt} ${cat} ${review.niche} ${review.badgeLabel} ${review.verdictSummary} ${review.pros.join(' ')} ${specsText} ${storesText} ${body}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    entries,
    locale,
    query,
    cfg.reviewPreset,
    cfg.defaultArticleFormat,
    cfg.defaultVideoPosition,
    cfg.defaultReviewBoxPosition,
  ]);

  return (
    <section
      className="mx-auto px-4 sm:px-6 pt-10 pb-12 space-y-6"
      style={{ maxWidth: 'var(--valdevra-container-max)' }}
    >
      <div className="max-w-2xl space-y-3">
        <h1
          className="text-3xl sm:text-4xl font-extrabold tracking-tight"
          style={{
            fontFamily: 'var(--valdevra-font-display)',
            color: 'var(--valdevra-text)',
          }}
        >
          Search Reviews &amp; Deals
        </h1>
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4"
            style={{ color: 'var(--valdevra-text-muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search games, movies, electronics, stores, specs..."
            aria-label="Search reviews"
            className="w-full border pl-10 pr-4 py-3 text-sm focus:outline-none"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
              color: 'var(--valdevra-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          />
        </div>
        <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          {results.length} matching {results.length === 1 ? 'result' : 'results'} (instant local search)
        </p>
      </div>

      {results.length === 0 ? (
        <div
          className="border p-12 text-center space-y-3"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <p className="text-sm font-medium" style={{ color: 'var(--valdevra-text)' }}>
            No reviews or offers matched &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            style={{
              backgroundImage: grad.css,
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            Clear Search
          </button>
        </div>
      ) : (
        <div className={`grid gap-6 ${getGridColumnsClass(cfg.gridColumns)}`}>
          {results.map((entryItem, idx) => (
            <ReviewStoreCard
              key={entryItem.id}
              entry={entryItem}
              locale={locale}
              cfg={cfg}
              onNavigate={onNavigate}
              sanitizeUrl={sanitizeUrl}
              onQuickPreviewVideo={setPreviewEntry}
              variant="grid"
              index={idx}
            />
          ))}
        </div>
      )}
      <VideoLightboxModal
        entry={previewEntry}
        locale={locale}
        cfg={cfg}
        onClose={() => setPreviewEntry(null)}
        onNavigate={onNavigate}
        sanitizeUrl={sanitizeUrl}
      />
    </section>
  );
}

function NotFoundTemplate(props: ValdevraThemeTemplateProps) {
  const { onNavigate, customizer, pathname } = props;
  const cfg = resolveCineCustomizer(customizer);
  const grad = resolveThemeGradient(cfg);

  return (
    <section
      className="mx-auto px-4 sm:px-6 py-24 text-center space-y-5"
      style={{ maxWidth: '720px' }}
    >
      <p
        className="font-mono text-sm font-bold"
        style={{ color: 'var(--valdevra-highlight-text)' }}
      >
        404 · Not Found
      </p>
      <h1
        className="text-3xl sm:text-4xl font-extrabold tracking-tight"
        style={{
          fontFamily: 'var(--valdevra-font-display)',
          color: 'var(--valdevra-text)',
        }}
      >
        We couldn&apos;t find that review
      </h1>
      <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
        No published entry matched <code className="font-mono">{pathname}</code>.
      </p>
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        style={{
          backgroundImage: grad.css,
          borderRadius: 'var(--valdevra-radius-button)',
        }}
      >
        Return to Storefront
      </button>
    </section>
  );
}

export const valdevraCineReviewTemplates: ValdevraThemeTemplates = {
  Shell: CineShell,
  Home: HomeTemplate,
  Single: SingleTemplate,
  Page: PageTemplate,
  Archive: ArchiveTemplate,
  Search: SearchTemplate,
  NotFound: NotFoundTemplate,
};
