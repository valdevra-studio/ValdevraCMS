import React, { useEffect, useMemo, useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { ArrowLeft, ArrowRight, Compass, Search } from '@/src/valdevra/iconsReact';
import type { ValdevraThemeTemplateProps } from '@cmsvaldevra/sdk';
import { EditorialMediaFrame } from './EditorialMediaFrame';
import {
  estimateReadTime,
  extractCategoriesWithCounts,
  filterAndSortEntries,
  formatEditorialDate,
  getLocalizedEntry,
  resolveAuthorLabel,
  type ArchiveSortOrder,
} from '../utils';

function readCategoryFromPath(pathname: string): string {
  const queryIdx = pathname.indexOf('?');
  if (queryIdx !== -1) {
    const param = new URLSearchParams(pathname.slice(queryIdx + 1)).get('category');
    if (param && param.trim()) return param.trim();
  }
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('category');
    if (param && param.trim()) return param.trim();
  }
  return 'All';
}

export function EditorialArchive(props: ValdevraThemeTemplateProps) {
  const { entries, contentTypes, siteSettings, locale, pathname, onNavigate, sanitizeUrl } = props;
  const typeSegment = pathname.replace('/archive/', '').split('?')[0]?.split('/')[0] || 'post';
  const typeSchema = contentTypes.find((c) => c.id === typeSegment);

  const [categoryOverride, setCategoryOverride] = useState<{ pathname: string; category: string } | null>(
    null
  );
  const [sortBy, setSortBy] = useState<ArchiveSortOrder>('newest');
  const [inlineQuery, setInlineQuery] = useState('');
  const [pageState, setPageState] = useState<{ pathname: string; page: number }>({
    pathname,
    page: 1,
  });

  const selectedCategory =
    categoryOverride && categoryOverride.pathname === pathname
      ? categoryOverride.category
      : readCategoryFromPath(pathname);

  const setSelectedCategory = (category: string) => {
    setCategoryOverride({ pathname, category });
    setPageState({ pathname, page: 1 });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      setCategoryOverride({ pathname, category: readCategoryFromPath(window.location.search) });
      setPageState({ pathname, page: 1 });
    };
    const onNav = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === 'string' && detail.includes('/archive/')) {
        setCategoryOverride({ pathname, category: readCategoryFromPath(detail) });
        setPageState({ pathname, page: 1 });
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('valdevra:navigate', onNav);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('valdevra:navigate', onNav);
    };
  }, [pathname]);

  const page = pageState.pathname === pathname ? pageState.page : 1;
  const setPage = (updater: number | ((prev: number) => number)) => {
    setPageState((prev) => {
      const current = prev.pathname === pathname ? prev.page : 1;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { pathname, page: next };
    });
  };

  const typeEntries = useMemo(
    () => entries.filter((e) => e.typeId === typeSegment && e.status === 'published'),
    [entries, typeSegment]
  );

  const categories = useMemo(
    () => extractCategoriesWithCounts(typeEntries),
    [typeEntries]
  );

  const filtered = useMemo(
    () =>
      filterAndSortEntries(typeEntries, {
        typeId: typeSegment,
        category: selectedCategory,
        sortBy,
        query: inlineQuery,
        locale,
      }),
    [typeEntries, typeSegment, selectedCategory, sortBy, inlineQuery, locale]
  );

  const perPage = Math.max(1, siteSettings.postsPerPage || 10);
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  return (
    <div className="space-y-10">
      <header className="space-y-4 border-b pb-8" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--valdevra-accent)' }}>
          <span>Publication Archive</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{filtered.length} entries</span>
        </div>

        <h1
          className="text-3xl sm:text-5xl font-bold tracking-tight text-balance"
          style={{ fontFamily: 'var(--valdevra-font-display)' }}
        >
          {typeSchema?.name ?? typeSegment} Archive
        </h1>

        {typeSchema?.description ? (
          <p className="max-w-2xl text-base leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {typeSchema.description}
          </p>
        ) : null}
      </header>

      {/* Filter & Sort Controls */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--valdevra-text-muted)' }}
              aria-hidden="true"
            />
            <input
              type="search"
              value={inlineQuery}
              onChange={(e) => {
                setInlineQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Filter ${typeSchema?.name.toLowerCase() ?? 'archive'}...`}
              aria-label="Filter archive entries"
              className="w-full border pl-9 pr-3 py-2 text-sm focus:outline-2 focus:outline-offset-2"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <span style={{ color: 'var(--valdevra-text-muted)' }}>Sort order</span>
            <select
              aria-label="Sort archive"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as ArchiveSortOrder);
                setPage(1);
              }}
              className="border px-3 py-2 text-xs font-semibold focus:outline-none"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <option value="newest" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Newest First</option>
              <option value="oldest" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Oldest First</option>
              <option value="title" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Alphabetical (A–Z)</option>
            </select>
          </label>
        </div>

        {categories.length > 0 ? (
          <div
            role="tablist"
            aria-label="Filter archive by department"
            className="inline-flex flex-wrap items-center gap-1 border p-1"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface-muted)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'All'}
              onClick={() => setSelectedCategory('All')}
              className="px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: selectedCategory === 'All' ? 'var(--valdevra-surface)' : 'transparent',
                color: selectedCategory === 'All' ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              All ({typeEntries.length})
            </button>
            {categories.map((cat) => {
              const active = selectedCategory.toLowerCase() === cat.category.toLowerCase();
              return (
                <button
                  key={cat.category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.category)}
                  className="px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--valdevra-surface)' : 'transparent',
                    color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {cat.category} ({cat.count})
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Results List */}
      {pagedItems.length === 0 ? (
        <div
          className="border p-8 text-center space-y-3"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          <p className="text-sm font-medium">No published entries match the current filters.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setInlineQuery('');
            }}
            className="text-xs font-semibold hover:underline underline-offset-4"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            Reset Archive Filters
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {pagedItems.map((item) => {
            const loc = getLocalizedEntry(item, locale);
            const img =
              typeof loc.fields.featuredImage === 'string'
                ? sanitizeUrl(loc.fields.featuredImage)
                : undefined;
            return (
              <article
                key={item.id}
                className="group border overflow-hidden grid sm:grid-cols-12"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  borderRadius: 'var(--valdevra-radius-card)',
                }}
              >
                <div className="sm:col-span-4">
                  <EditorialMediaFrame
                    src={img}
                    alt={loc.title}
                    title={loc.title}
                    aspectClassName="h-full min-h-[180px] aspect-[4/3] sm:aspect-auto"
                    className="border-0 rounded-none"
                  />
                </div>
                <div className="sm:col-span-8 p-6 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      <span className="font-semibold" style={{ color: 'var(--valdevra-accent)' }}>
                        {String(loc.fields.category ?? typeSchema?.name ?? item.typeId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={item.publishedAt ?? item.updatedAt} className="tabular-nums">
                        {formatEditorialDate(item.publishedAt ?? item.updatedAt)}
                      </time>
                      <span aria-hidden="true">·</span>
                      <span>{estimateReadTime(item, locale)}</span>
                    </div>

                    <h2
                      className="text-xl sm:text-2xl font-bold leading-snug text-balance"
                      style={{ fontFamily: 'var(--valdevra-font-display)' }}
                    >
                      <a
                        href={item.slug}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(item.slug);
                        }}
                        className="hover:underline underline-offset-4"
                      >
                        {loc.title}
                      </a>
                    </h2>

                    {typeof loc.fields.excerpt === 'string' ? (
                      <p
                        className="text-sm leading-relaxed line-clamp-2"
                        style={{ color: 'var(--valdevra-text-muted)' }}
                      >
                        {loc.fields.excerpt}
                      </p>
                    ) : null}
                  </div>

                  <div
                    className="flex items-center justify-between pt-3 border-t text-xs"
                    style={{ borderColor: 'var(--valdevra-border)' }}
                  >
                    <span style={{ color: 'var(--valdevra-text-muted)' }}>
                      By {resolveAuthorLabel(item.authorId)}
                    </span>
                    <a
                      href={item.slug}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(item.slug);
                      }}
                      className="inline-flex items-center gap-1 font-semibold hover:underline underline-offset-4"
                      style={{ color: 'var(--valdevra-accent)' }}
                    >
                      Read Entry
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <div
          className="flex items-center justify-between border-t pt-6 text-xs"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          <span className="font-mono tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 border px-3 py-1.5 font-semibold disabled:opacity-40"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 border px-3 py-1.5 font-semibold disabled:opacity-40"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function EditorialSearch(props: ValdevraThemeTemplateProps) {
  const { entries, contentTypes, locale, searchQuery, onNavigate } = props;
  const [query, setQuery] = useState(searchQuery ?? '');
  const [typeFilter, setTypeFilter] = useState('all');

  const results = useMemo(
    () =>
      filterAndSortEntries(entries, {
        typeId: typeFilter,
        query,
        sortBy: 'newest',
        locale,
      }),
    [entries, typeFilter, query, locale]
  );

  return (
    <div className="space-y-8">
      <header className="space-y-4 border-b pb-8" style={{ borderColor: 'var(--valdevra-border)' }}>
        <p className="text-xs font-medium" style={{ color: 'var(--valdevra-accent)' }}>
          Index Search
        </p>
        <h1
          className="text-3xl sm:text-5xl font-bold tracking-tight"
          style={{ fontFamily: 'var(--valdevra-font-display)' }}
        >
          Search Publication
        </h1>

        <div className="relative max-w-2xl pt-2">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 mt-1 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--valdevra-text-muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dispatches, pages, categories, or slugs..."
            aria-label="Search publication content"
            className="w-full border pl-10 pr-4 py-3 text-sm focus:outline-2 focus:outline-offset-2"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
              color: 'var(--valdevra-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          />
        </div>

        {/* Dynamic Content Type Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter search by content type"
          className="inline-flex flex-wrap items-center gap-1 border p-1"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface-muted)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={typeFilter === 'all'}
            onClick={() => setTypeFilter('all')}
            className="px-3 py-1.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: typeFilter === 'all' ? 'var(--valdevra-surface)' : 'transparent',
              color: typeFilter === 'all' ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            All Schemas
          </button>
          {contentTypes.map((ct) => {
            const active = typeFilter === ct.id;
            return (
              <button
                key={ct.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTypeFilter(ct.id)}
                className="px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--valdevra-surface)' : 'transparent',
                  color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                {ct.name}
              </button>
            );
          })}
        </div>
      </header>

      <div className="space-y-2">
        <p className="font-mono text-xs tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
          {results.length} matching {results.length === 1 ? 'entry' : 'entries'}
        </p>

        {results.length === 0 ? (
          <p className="py-6 text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
            No published content matched your query.
          </p>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--valdevra-border)' }}>
            {results.map((item) => {
              const loc = getLocalizedEntry(item, locale);
              const schemaName = contentTypes.find((c) => c.id === item.typeId)?.name ?? item.typeId;
              return (
                <article key={item.id} className="py-5 space-y-2">
                  <div
                    className="flex flex-wrap items-center gap-2 text-xs"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    <span className="font-semibold" style={{ color: 'var(--valdevra-accent)' }}>
                      {schemaName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatEditorialDate(item.publishedAt ?? item.updatedAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{estimateReadTime(item, locale)}</span>
                  </div>

                  <h2
                    className="text-xl font-bold leading-snug text-balance"
                    style={{ fontFamily: 'var(--valdevra-font-display)' }}
                  >
                    <a
                      href={item.slug}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(item.slug);
                      }}
                      className="hover:underline underline-offset-4"
                    >
                      {loc.title}
                    </a>
                  </h2>

                  {typeof loc.fields.excerpt === 'string' ? (
                    <p className="text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--valdevra-text-muted)' }}>
                      {loc.fields.excerpt}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function EditorialNotFound(props: ValdevraThemeTemplateProps) {
  return (
    <div
      className="border p-10 sm:p-14 text-center space-y-5"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center border" style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}>
        <Compass className="h-5 w-5" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
      </div>
      <p className="font-mono text-xs tracking-wider uppercase" style={{ color: 'var(--valdevra-text-muted)' }}>
        Error 404 — Uncatalogued Route
      </p>
      <h1
        className="text-3xl sm:text-4xl font-bold tracking-tight"
        style={{ fontFamily: 'var(--valdevra-font-display)' }}
      >
        Page Not Found
      </h1>
      <p className="mx-auto max-w-md text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
        No published monograph, dispatch, or extension route exists at{' '}
        <code className="font-mono">{props.pathname}</code>.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          href="/"
          onClick={(e) => {
            e.preventDefault();
            props.onNavigate('/');
          }}
          className="px-4 py-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--valdevra-accent)',
            color: 'var(--valdevra-accent-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          Return Home
        </Link>
        <Link
          href="/archive/post"
          onClick={(e) => {
            e.preventDefault();
            props.onNavigate('/archive/post');
          }}
          className="border px-4 py-2 text-xs font-semibold"
          style={{
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          Browse Articles
        </Link>
        <Link
          href="/search"
          onClick={(e) => {
            e.preventDefault();
            props.onNavigate('/search');
          }}
          className="border px-4 py-2 text-xs font-semibold"
          style={{
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        >
          Search Site
        </Link>
      </div>
    </div>
  );
}
