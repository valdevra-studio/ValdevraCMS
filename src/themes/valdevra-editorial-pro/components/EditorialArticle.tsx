import React, { useMemo } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { ArrowLeft, ArrowRight, BookOpen } from '@/src/valdevra/iconsReact';
import { ThemeBlockRenderer as BlockRenderer, type ValdevraThemeTemplateProps } from '@cmsvaldevra/sdk';
import { EditorialMediaFrame } from './EditorialMediaFrame';
import {
  estimateReadTime,
  formatEditorialDate,
  getLocalizedEntry,
  resolveAuthorLabel,
  resolveCustomizer,
} from '../utils';

export function EditorialSingle(props: ValdevraThemeTemplateProps) {
  const { entry, entries, media, locale, customizer, onNavigate, sanitizeHtml, sanitizeUrl } = props;
  const cfg = resolveCustomizer(customizer);

  const publishedPosts = useMemo(
    () =>
      entries
        .filter((e) => e.typeId === 'post' && e.status === 'published')
        .sort(
          (a, b) =>
            new Date(b.publishedAt ?? b.updatedAt).getTime() -
            new Date(a.publishedAt ?? a.updatedAt).getTime()
        ),
    [entries]
  );

  if (!entry) {
    return (
      <div className="py-12 space-y-4">
        <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
          This dispatch could not be located.
        </p>
        <Link
          href="/archive/post"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/archive/post');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline underline-offset-4"
          style={{ color: 'var(--valdevra-accent)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Return to Articles Archive
        </Link>
      </div>
    );
  }

  const loc = getLocalizedEntry(entry, locale);
  const category =
    typeof loc.fields.category === 'string' && loc.fields.category.trim()
      ? loc.fields.category.trim()
      : 'Dispatch';
  const featuredImage =
    typeof loc.fields.featuredImage === 'string' ? sanitizeUrl(loc.fields.featuredImage) : undefined;
  const mediaRecord = featuredImage
    ? media.find((m) => m.url === loc.fields.featuredImage)
    : undefined;
  const figCaption = mediaRecord?.caption || mediaRecord?.alt || loc.title;
  const readTime = estimateReadTime(entry, locale);
  const authorName = resolveAuthorLabel(entry.authorId);

  const currentIdx = publishedPosts.findIndex((p) => p.id === entry.id);
  const prevPost = currentIdx > 0 ? publishedPosts[currentIdx - 1] : undefined;
  const nextPost =
    currentIdx >= 0 && currentIdx < publishedPosts.length - 1
      ? publishedPosts[currentIdx + 1]
      : undefined;

  const relatedPosts = publishedPosts.filter((p) => p.id !== entry.id).slice(0, 2);

  return (
    <article className="space-y-12">
      {/* Breadcrumb & Header */}
      <header className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:underline underline-offset-4"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            Home
          </Link>
          <span style={{ color: 'var(--valdevra-text-muted)' }}>/</span>
          <Link
            href="/archive/post"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/archive/post');
            }}
            className="hover:underline underline-offset-4"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            Articles
          </Link>
          <span style={{ color: 'var(--valdevra-text-muted)' }}>/</span>
          <a
            href={`/archive/post?category=${encodeURIComponent(category)}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/archive/post?category=${encodeURIComponent(category)}`);
            }}
            className="font-semibold hover:underline underline-offset-4"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            {category}
          </a>
        </nav>

        <div className="space-y-4">
          <div
            className="flex flex-wrap items-center gap-2 text-xs"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--valdevra-accent)' }}>
              {category}
            </span>
            <span aria-hidden="true">·</span>
            <time dateTime={entry.publishedAt ?? entry.updatedAt} className="tabular-nums">
              {formatEditorialDate(entry.publishedAt ?? entry.updatedAt)}
            </time>
            <span aria-hidden="true">·</span>
            <span>{readTime}</span>
          </div>

          <h1
            className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-balance"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            {loc.title}
          </h1>

          {typeof loc.fields.excerpt === 'string' && loc.fields.excerpt.trim() ? (
            <p
              className="max-w-2xl text-lg leading-relaxed"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              {loc.fields.excerpt}
            </p>
          ) : null}

          <div
            className="flex flex-wrap items-center justify-between gap-4 border-y py-3.5 text-xs"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--valdevra-text-muted)' }}>By</span>
              <span className="font-semibold">{authorName}</span>
            </div>
            <div className="flex items-center gap-3 font-mono" style={{ color: 'var(--valdevra-text-muted)' }}>
              <span>Edition {locale.toUpperCase()}</span>
              {entry.revisions.length > 0 ? (
                <span className="tabular-nums">Rev. {entry.revisions.length}</span>
              ) : null}
            </div>
          </div>
        </div>

        {featuredImage ? (
          <figure className="space-y-2.5 pt-2">
            <EditorialMediaFrame
              src={featuredImage}
              alt={mediaRecord?.alt || loc.title}
              title={loc.title}
              aspectClassName="aspect-[16/9]"
            />
            <figcaption className="text-xs italic" style={{ color: 'var(--valdevra-text-muted)' }}>
              Fig. 01 — {figCaption}
            </figcaption>
          </figure>
        ) : null}
      </header>

      {/* Body Copy */}
      <div
        className={`max-w-prose text-[16.5px] leading-[1.8] ${
          cfg.showDropCaps
            ? '[&_p:first-of-type]:first-letter:float-left [&_p:first-of-type]:first-letter:mr-3 [&_p:first-of-type]:first-letter:mt-1 [&_p:first-of-type]:first-letter:text-5xl [&_p:first-of-type]:first-letter:font-bold [&_p:first-of-type]:first-letter:leading-none'
            : ''
        }`}
      >
        <BlockRenderer
          blocks={loc.blocks}
          definitions={props.blocks}
          sanitizeHtml={sanitizeHtml}
          sanitizeUrl={sanitizeUrl}
        />
      </div>

      {/* Previous / Next Dispatch Navigation */}
      {prevPost || nextPost ? (
        <nav
          aria-label="Dispatch sequence"
          className="grid gap-6 border-y py-8 sm:grid-cols-2"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          <div>
            {prevPost ? (
              <a
                href={prevPost.slug}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(prevPost.slug);
                }}
                className="group block space-y-1.5"
              >
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Newer Dispatch
                </span>
                <p
                  className="text-base font-bold group-hover:underline underline-offset-4 text-balance"
                  style={{ fontFamily: 'var(--valdevra-font-display)' }}
                >
                  {getLocalizedEntry(prevPost, locale).title}
                </p>
              </a>
            ) : null}
          </div>

          <div className="sm:text-right">
            {nextPost ? (
              <a
                href={nextPost.slug}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(nextPost.slug);
                }}
                className="group inline-block space-y-1.5"
              >
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  Earlier Dispatch
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <p
                  className="text-base font-bold group-hover:underline underline-offset-4 text-balance"
                  style={{ fontFamily: 'var(--valdevra-font-display)' }}
                >
                  {getLocalizedEntry(nextPost, locale).title}
                </p>
              </a>
            ) : null}
          </div>
        </nav>
      ) : null}

      {/* Further Reading */}
      {relatedPosts.length > 0 ? (
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2
              className="text-xl font-bold tracking-tight flex items-center gap-2"
              style={{ fontFamily: 'var(--valdevra-font-display)' }}
            >
              <BookOpen className="h-4 w-4" style={{ color: 'var(--valdevra-accent)' }} aria-hidden="true" />
              Further Reading
            </h2>
            <Link
              href="/archive/post"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/archive/post');
              }}
              className="text-xs font-semibold hover:underline underline-offset-4"
              style={{ color: 'var(--valdevra-accent)' }}
            >
              All Dispatches
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            {relatedPosts.map((rel) => {
              const relLoc = getLocalizedEntry(rel, locale);
              return (
                <a
                  key={rel.id}
                  href={rel.slug}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(rel.slug);
                  }}
                  className="group border p-5 space-y-2 transition-colors"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    backgroundColor: 'var(--valdevra-surface)',
                    borderRadius: 'var(--valdevra-radius-card)',
                  }}
                >
                  <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    <span>{String(relLoc.fields.category ?? 'Dispatch')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{estimateReadTime(rel, locale)}</span>
                  </div>
                  <h3
                    className="text-lg font-bold leading-snug group-hover:underline underline-offset-4 text-balance"
                    style={{ fontFamily: 'var(--valdevra-font-display)' }}
                  >
                    {relLoc.title}
                  </h3>
                  {typeof relLoc.fields.excerpt === 'string' ? (
                    <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--valdevra-text-muted)' }}>
                      {relLoc.fields.excerpt}
                    </p>
                  ) : null}
                </a>
              );
            })}
          </div>
        </section>
      ) : null}
    </article>
  );
}

export function EditorialPage(props: ValdevraThemeTemplateProps) {
  const { entry, entries, media, locale, customizer, onNavigate, sanitizeHtml, sanitizeUrl } = props;
  const cfg = resolveCustomizer(customizer);

  if (!entry) {
    return (
      <div className="py-12 space-y-4">
        <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
          This institutional page is unavailable.
        </p>
        <Link
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline underline-offset-4"
          style={{ color: 'var(--valdevra-accent)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Return Home
        </Link>
      </div>
    );
  }

  const loc = getLocalizedEntry(entry, locale);
  const featuredImage =
    typeof loc.fields.featuredImage === 'string' ? sanitizeUrl(loc.fields.featuredImage) : undefined;
  const mediaRecord = featuredImage
    ? media.find((m) => m.url === loc.fields.featuredImage)
    : undefined;

  const siblingPages = entries.filter(
    (e) => e.typeId === 'page' && e.status === 'published' && e.id !== entry.id
  );

  return (
    <article className="space-y-10">
      <header className="space-y-5 border-b pb-8" style={{ borderColor: 'var(--valdevra-border)' }}>
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:underline underline-offset-4"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            Home
          </Link>
          <span style={{ color: 'var(--valdevra-text-muted)' }}>/</span>
          <span className="font-semibold" style={{ color: 'var(--valdevra-accent)' }}>
            {loc.title}
          </span>
        </nav>

        <h1
          className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-balance"
          style={{ fontFamily: 'var(--valdevra-font-display)' }}
        >
          {loc.title}
        </h1>

        {typeof loc.fields.excerpt === 'string' && loc.fields.excerpt.trim() ? (
          <p className="max-w-2xl text-lg leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {loc.fields.excerpt}
          </p>
        ) : null}

        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          <span>Updated</span>
          <time dateTime={entry.updatedAt} className="tabular-nums">
            {formatEditorialDate(entry.updatedAt)}
          </time>
          <span aria-hidden="true">·</span>
          <span>Edition {locale.toUpperCase()}</span>
        </div>
      </header>

      {featuredImage ? (
        <figure className="space-y-2.5">
          <EditorialMediaFrame
            src={featuredImage}
            alt={mediaRecord?.alt || loc.title}
            title={loc.title}
            aspectClassName="aspect-[16/9]"
          />
          {mediaRecord?.caption || mediaRecord?.alt ? (
            <figcaption className="text-xs italic" style={{ color: 'var(--valdevra-text-muted)' }}>
              Fig. 01 — {mediaRecord.caption || mediaRecord.alt}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      <div
        className={`max-w-prose text-[16.5px] leading-[1.8] ${
          cfg.showDropCaps
            ? '[&_p:first-of-type]:first-letter:float-left [&_p:first-of-type]:first-letter:mr-3 [&_p:first-of-type]:first-letter:mt-1 [&_p:first-of-type]:first-letter:text-5xl [&_p:first-of-type]:first-letter:font-bold [&_p:first-of-type]:first-letter:leading-none'
            : ''
        }`}
      >
        <BlockRenderer
          blocks={loc.blocks}
          definitions={props.blocks}
          sanitizeHtml={sanitizeHtml}
          sanitizeUrl={sanitizeUrl}
        />
      </div>

      {siblingPages.length > 0 ? (
        <section className="border-t pt-8 space-y-4" style={{ borderColor: 'var(--valdevra-border)' }}>
          <h2
            className="text-lg font-bold tracking-tight"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            Publication Pages
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {siblingPages.map((pg) => {
              const pgLoc = getLocalizedEntry(pg, locale);
              return (
                <a
                  key={pg.id}
                  href={pg.slug}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(pg.slug);
                  }}
                  className="group border p-4 space-y-1.5"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    backgroundColor: 'var(--valdevra-surface)',
                    borderRadius: 'var(--valdevra-radius-card)',
                  }}
                >
                  <p className="text-sm font-bold group-hover:underline underline-offset-4">
                    {pgLoc.title}
                  </p>
                  {typeof pgLoc.fields.excerpt === 'string' ? (
                    <p className="text-xs line-clamp-2" style={{ color: 'var(--valdevra-text-muted)' }}>
                      {pgLoc.fields.excerpt}
                    </p>
                  ) : null}
                </a>
              );
            })}
          </div>
        </section>
      ) : null}
    </article>
  );
}
