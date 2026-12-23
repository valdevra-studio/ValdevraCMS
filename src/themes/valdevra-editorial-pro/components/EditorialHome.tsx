import React, { useMemo, useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { ArrowRight } from '@/src/valdevra/iconsReact';
import { ThemeBlockRenderer as BlockRenderer, type ValdevraThemeTemplateProps } from '@cmsvaldevra/sdk';
import { EditorialMediaFrame } from './EditorialMediaFrame';
import {
  estimateReadTime,
  extractCategoriesWithCounts,
  formatEditorialDate,
  getLocalizedEntry,
  resolveAuthorLabel,
  resolveCustomizer,
} from '../utils';

export function EditorialHome(props: ValdevraThemeTemplateProps) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const cfg = resolveCustomizer(props.customizer);

  const homeEntry =
    props.entry ?? props.entries.find((e) => e.slug === '/' && e.status === 'published');
  const publishedPosts = useMemo(
    () =>
      props.entries
        .filter((e) => e.typeId === 'post' && e.status === 'published')
        .sort(
          (a, b) =>
            new Date(b.publishedAt ?? b.updatedAt).getTime() -
            new Date(a.publishedAt ?? a.updatedAt).getTime()
        ),
    [props.entries]
  );

  const secondaryPages = useMemo(
    () =>
      props.entries.filter(
        (e) => e.typeId === 'page' && e.status === 'published' && e.slug !== '/'
      ),
    [props.entries]
  );

  const categories = useMemo(
    () => ['All', ...extractCategoriesWithCounts(publishedPosts).map((c) => c.category)],
    [publishedPosts]
  );

  const filteredPosts = useMemo(() => {
    if (selectedCategory === 'All') return publishedPosts;
    return publishedPosts.filter((p) => {
      const cat = typeof p.fields.category === 'string' ? p.fields.category.trim() : 'General';
      return cat.toLowerCase() === selectedCategory.toLowerCase();
    });
  }, [publishedPosts, selectedCategory]);

  const localizedHome = homeEntry ? getLocalizedEntry(homeEntry, props.locale) : null;
  const heroImage =
    localizedHome && typeof localizedHome.fields.featuredImage === 'string'
      ? props.sanitizeUrl(localizedHome.fields.featuredImage)
      : '/assets/images/hero_editorial_studio.jpg';

  const leadDispatch = filteredPosts[0];
  const secondaryDispatches = filteredPosts.slice(1);

  return (
    <div className="space-y-14">
      {/* Tier 1: Lead Monograph Hero */}
      {homeEntry && localizedHome ? (
        <section className="space-y-10">
          {cfg.frontPageLayout === 'broadsheet' ? (
            <div className="grid gap-8 md:grid-cols-12 md:items-stretch">
              <div className="md:col-span-7 flex flex-col justify-between space-y-6 py-1">
                <div className="space-y-4">
                  <div
                    className="flex items-center gap-2 text-xs font-medium"
                    style={{ color: 'var(--valdevra-accent)' }}
                  >
                    <span>Featured Monograph</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{props.locale.toUpperCase()}</span>
                  </div>

                  <h1
                    className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-balance"
                    style={{ fontFamily: 'var(--valdevra-font-display)' }}
                  >
                    {localizedHome.title}
                  </h1>

                  {typeof localizedHome.fields.excerpt === 'string' ? (
                    <p
                      className="max-w-2xl text-base leading-relaxed"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {localizedHome.fields.excerpt}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href="/archive/post"
                    onClick={(e) => {
                      e.preventDefault();
                      props.onNavigate('/archive/post');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--valdevra-accent)',
                      color: 'var(--valdevra-accent-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    {cfg.heroActionLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>

                  <Link
                    href="/about"
                    onClick={(e) => {
                      e.preventDefault();
                      props.onNavigate('/about');
                    }}
                    className="text-xs font-semibold hover:underline underline-offset-4 whitespace-nowrap"
                    style={{ color: 'var(--valdevra-text)' }}
                  >
                    About the Architecture
                  </Link>
                </div>
              </div>

              <div className="md:col-span-5">
                <EditorialMediaFrame
                  src={heroImage}
                  alt={localizedHome.title}
                  title={localizedHome.title}
                  aspectClassName="h-full min-h-[280px] aspect-[4/3] md:aspect-auto"
                />
              </div>
            </div>
          ) : cfg.frontPageLayout === 'curatorial' ? (
            <div className="space-y-8">
              <div className="max-w-3xl space-y-4">
                <div
                  className="flex items-center gap-2 text-xs font-medium"
                  style={{ color: 'var(--valdevra-accent)' }}
                >
                  <span>Curatorial Edition</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{props.locale.toUpperCase()}</span>
                </div>
                <h1
                  className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-balance"
                  style={{ fontFamily: 'var(--valdevra-font-display)' }}
                >
                  {localizedHome.title}
                </h1>
                {typeof localizedHome.fields.excerpt === 'string' ? (
                  <p
                    className="text-lg leading-relaxed"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {localizedHome.fields.excerpt}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href="/archive/post"
                    onClick={(e) => {
                      e.preventDefault();
                      props.onNavigate('/archive/post');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--valdevra-accent)',
                      color: 'var(--valdevra-accent-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    {cfg.heroActionLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/about"
                    onClick={(e) => {
                      e.preventDefault();
                      props.onNavigate('/about');
                    }}
                    className="text-xs font-semibold hover:underline underline-offset-4 whitespace-nowrap"
                    style={{ color: 'var(--valdevra-text)' }}
                  >
                    About the Architecture
                  </Link>
                </div>
              </div>

              <figure className="space-y-2">
                <EditorialMediaFrame
                  src={heroImage}
                  alt={localizedHome.title}
                  title={localizedHome.title}
                  aspectClassName="aspect-[16/9]"
                />
                <figcaption
                  className="text-xs italic"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  Plate 01 — {localizedHome.title}
                </figcaption>
              </figure>
            </div>
          ) : (
            <div className="space-y-5 border-b pb-8" style={{ borderColor: 'var(--valdevra-border)' }}>
              <div
                className="flex items-center gap-2 text-xs font-medium"
                style={{ color: 'var(--valdevra-accent)' }}
              >
                <span>Edition</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{props.locale.toUpperCase()}</span>
              </div>
              <h1
                className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-balance"
                style={{ fontFamily: 'var(--valdevra-font-display)' }}
              >
                {localizedHome.title}
              </h1>
              {typeof localizedHome.fields.excerpt === 'string' ? (
                <p
                  className="max-w-2xl text-base leading-relaxed"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {localizedHome.fields.excerpt}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href="/archive/post"
                  onClick={(e) => {
                    e.preventDefault();
                    props.onNavigate('/archive/post');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--valdevra-accent)',
                    color: 'var(--valdevra-accent-text)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {cfg.heroActionLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}

          {/* Edition Summary Strip */}
          {cfg.showEditionRibbon ? (
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y py-4 text-xs"
              style={{ borderColor: 'var(--valdevra-border)' }}
            >
              <div>
                <span style={{ color: 'var(--valdevra-text-muted)' }}>Dispatches</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {publishedPosts.length}
                </p>
              </div>
              <div>
                <span style={{ color: 'var(--valdevra-text-muted)' }}>Content Schemas</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {props.contentTypes.length}
                </p>
              </div>
              <div>
                <span style={{ color: 'var(--valdevra-text-muted)' }}>Archival Media</span>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {props.media.length}
                </p>
              </div>
              <div>
                <span style={{ color: 'var(--valdevra-text-muted)' }}>Active Edition</span>
                <p className="mt-0.5 font-mono text-sm font-semibold">
                  {props.locale.toUpperCase()}
                </p>
              </div>
            </div>
          ) : null}

          {/* Monograph Body Blocks */}
          <div
            className={`max-w-prose text-[16px] leading-[1.78] ${
              cfg.showDropCaps
                ? '[&_p:first-of-type]:first-letter:float-left [&_p:first-of-type]:first-letter:mr-3 [&_p:first-of-type]:first-letter:mt-1 [&_p:first-of-type]:first-letter:text-5xl [&_p:first-of-type]:first-letter:font-bold [&_p:first-of-type]:first-letter:leading-none'
                : ''
            }`}
          >
            <BlockRenderer
              blocks={localizedHome.blocks}
              definitions={props.blocks}
              sanitizeHtml={props.sanitizeHtml}
              sanitizeUrl={props.sanitizeUrl}
            />
          </div>
        </section>
      ) : null}

      {/* Tier 2 & 3: Featured Dispatches + Filterable Archive Grid */}
      <section className="border-t pt-12 space-y-8" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{ fontFamily: 'var(--valdevra-font-display)' }}
            >
              Editorial Dispatches
            </h2>
            <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
              Essays, architecture notes, and technical studies published on {props.siteSettings.siteTitle}.
            </p>
          </div>

          <Link
            href="/archive/post"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigate('/archive/post');
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            View Full Archive
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Interactive Category Filter Buttons */}
        {categories.length > 2 ? (
          <div
            role="tablist"
            aria-label="Filter dispatches by department"
            className="inline-flex flex-wrap items-center gap-1 p-1 border"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface-muted)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className="px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--valdevra-surface)' : 'transparent',
                    color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        ) : null}

        {filteredPosts.length === 0 ? (
          <p className="py-8 text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
            No published dispatches found in this department.
          </p>
        ) : (
          <div className="space-y-8">
            {/* Lead Dispatch Feature */}
            {leadDispatch ? (
              <article
                className="group border overflow-hidden grid md:grid-cols-12 md:items-stretch"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  borderRadius: 'var(--valdevra-radius-card)',
                }}
              >
                <div className="md:col-span-6">
                  <EditorialMediaFrame
                    src={
                      typeof leadDispatch.fields.featuredImage === 'string'
                        ? props.sanitizeUrl(leadDispatch.fields.featuredImage)
                        : undefined
                    }
                    alt={getLocalizedEntry(leadDispatch, props.locale).title}
                    title={getLocalizedEntry(leadDispatch, props.locale).title}
                    aspectClassName="h-full min-h-[240px] aspect-[4/3] md:aspect-auto"
                    className="border-0 rounded-none"
                  />
                </div>
                <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      <span>{String(leadDispatch.fields.category ?? 'Dispatch')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatEditorialDate(leadDispatch.publishedAt ?? leadDispatch.updatedAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{estimateReadTime(leadDispatch, props.locale)}</span>
                    </div>

                    <h3
                      className="text-2xl font-bold leading-snug text-balance"
                      style={{ fontFamily: 'var(--valdevra-font-display)' }}
                    >
                      <a
                        href={leadDispatch.slug}
                        onClick={(e) => {
                          e.preventDefault();
                          props.onNavigate(leadDispatch.slug);
                        }}
                        className="hover:underline underline-offset-4"
                      >
                        {getLocalizedEntry(leadDispatch, props.locale).title}
                      </a>
                    </h3>

                    {typeof getLocalizedEntry(leadDispatch, props.locale).fields.excerpt === 'string' ? (
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                        {String(getLocalizedEntry(leadDispatch, props.locale).fields.excerpt)}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
                    <span style={{ color: 'var(--valdevra-text-muted)' }}>
                      By {resolveAuthorLabel(leadDispatch.authorId)}
                    </span>
                    <a
                      href={leadDispatch.slug}
                      onClick={(e) => {
                        e.preventDefault();
                        props.onNavigate(leadDispatch.slug);
                      }}
                      className="inline-flex items-center gap-1 font-semibold hover:underline underline-offset-4"
                      style={{ color: 'var(--valdevra-accent)' }}
                    >
                      Read Dispatch
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            ) : null}

            {/* Secondary Dispatches Grid */}
            {secondaryDispatches.length > 0 ? (
              <div className="grid gap-8 sm:grid-cols-2">
                {secondaryDispatches.map((post) => {
                  const loc = getLocalizedEntry(post, props.locale);
                  const img =
                    typeof loc.fields.featuredImage === 'string'
                      ? props.sanitizeUrl(loc.fields.featuredImage)
                      : undefined;
                  return (
                    <article
                      key={post.id}
                      className="group border overflow-hidden flex flex-col"
                      style={{
                        borderColor: 'var(--valdevra-border)',
                        backgroundColor: 'var(--valdevra-surface)',
                        borderRadius: 'var(--valdevra-radius-card)',
                      }}
                    >
                      <EditorialMediaFrame
                        src={img}
                        alt={loc.title}
                        title={loc.title}
                        aspectClassName="aspect-[4/3]"
                        className="border-0 border-b rounded-none"
                      />
                      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                        <div className="space-y-2.5">
                          <div
                            className="flex items-center gap-2 text-xs"
                            style={{ color: 'var(--valdevra-text-muted)' }}
                          >
                            <span>{String(loc.fields.category ?? 'Dispatch')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{estimateReadTime(post, props.locale)}</span>
                          </div>
                          <h3
                            className="text-xl font-bold leading-snug text-balance"
                            style={{ fontFamily: 'var(--valdevra-font-display)' }}
                          >
                            <a
                              href={post.slug}
                              onClick={(e) => {
                                e.preventDefault();
                                props.onNavigate(post.slug);
                              }}
                              className="hover:underline underline-offset-4"
                            >
                              {loc.title}
                            </a>
                          </h3>
                          {typeof loc.fields.excerpt === 'string' ? (
                            <p
                              className="text-sm leading-relaxed line-clamp-3"
                              style={{ color: 'var(--valdevra-text-muted)' }}
                            >
                              {loc.fields.excerpt}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
                          <span className="tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
                            {formatEditorialDate(post.publishedAt ?? post.updatedAt)}
                          </span>
                          <a
                            href={post.slug}
                            onClick={(e) => {
                              e.preventDefault();
                              props.onNavigate(post.slug);
                            }}
                            className="font-semibold hover:underline underline-offset-4"
                            style={{ color: 'var(--valdevra-accent)' }}
                          >
                            Read Article
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Tier 3: Compact Institutional Pages Index */}
      {secondaryPages.length > 0 ? (
        <section className="border-t pt-10 space-y-4" style={{ borderColor: 'var(--valdevra-border)' }}>
          <h2
            className="text-xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            Institutional Notes & Pages
          </h2>
          <div className="divide-y" style={{ borderColor: 'var(--valdevra-border)' }}>
            {secondaryPages.map((pg) => {
              const loc = getLocalizedEntry(pg, props.locale);
              return (
                <div
                  key={pg.id}
                  className="py-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <a
                      href={pg.slug}
                      onClick={(e) => {
                        e.preventDefault();
                        props.onNavigate(pg.slug);
                      }}
                      className="text-base font-semibold hover:underline underline-offset-4"
                    >
                      {loc.title}
                    </a>
                    {typeof loc.fields.excerpt === 'string' ? (
                      <p className="text-sm line-clamp-1" style={{ color: 'var(--valdevra-text-muted)' }}>
                        {loc.fields.excerpt}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className="font-mono text-xs tabular-nums shrink-0"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {formatEditorialDate(pg.publishedAt ?? pg.updatedAt)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
