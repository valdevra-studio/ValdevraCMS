import React, { useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { ArrowUpRight, Globe, Menu, Search, X } from '@/src/valdevra/iconsReact';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  getLocalizedContent,
  type ValdevraLocale,
  type ValdevraThemeShellProps,
  type ValdevraThemeTemplateProps,
  type ValdevraThemeTemplates,
} from '@cmsvaldevra/sdk';

function MinimalShell(props: ValdevraThemeShellProps) {
  const { siteSettings, menus, onNavigate, customizer, children } = props;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const primaryMenu = menus.find((m) => m.location === 'primary') ?? menus[0];
  const footerMenu = menus.find((m) => m.location === 'footer');
  const slotCtx = buildThemeSlotContext(props);
  const showSidebar = customizer.showSidebar !== false;

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
        fontFamily: 'var(--valdevra-font-body)',
      }}
    >
      <ValdevraSlot name="frontend.head" context={slotCtx} />

      <header
        className="sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'color-mix(in srgb, var(--valdevra-surface) 92%, transparent)',
        }}
      >
        <div
          className="mx-auto flex items-center justify-between gap-8 px-6 py-4"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="text-xl font-bold tracking-tight whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            {siteSettings.siteTitle}
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(primaryMenu?.items ?? []).slice(0, 5).map((item) => {
              const active = props.pathname === item.href;
              return (
                <a
                  key={item.id}
                  href={props.sanitizeUrl(item.href)}
                  target={item.target === '_blank' ? '_blank' : undefined}
                  rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (item.href.startsWith('/') && item.target !== '_blank') {
                      e.preventDefault();
                      onNavigate(item.href);
                    }
                  }}
                  className="whitespace-nowrap shrink-0 transition-colors hover:underline underline-offset-8"
                  style={{
                    color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                  }}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                onNavigate('/admin');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Admin Studio
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex md:hidden items-center justify-center border p-2 cursor-pointer"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-button)',
                color: 'var(--valdevra-text)',
              }}
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t px-6 py-4 flex flex-col gap-2.5 text-sm font-medium"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
            }}
          >
            {(primaryMenu?.items ?? []).map((item) => (
              <a
                key={item.id}
                href={props.sanitizeUrl(item.href)}
                target={item.target === '_blank' ? '_blank' : undefined}
                rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  if (item.href.startsWith('/') && item.target !== '_blank') {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    onNavigate(item.href);
                  }
                }}
                className="py-1"
                style={{
                  color: props.pathname === item.href ? 'var(--valdevra-accent)' : 'var(--valdevra-text)',
                }}
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                onNavigate('/admin');
              }}
              className="mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Admin Studio
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </nav>
        ) : null}
        <ValdevraSlot
          name="frontend.header"
          context={slotCtx}
          className="mx-auto w-full px-6 pb-2"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        />
      </header>

      <main
        className="mx-auto w-full flex-1 px-6 py-12"
        style={{ maxWidth: 'var(--valdevra-container-max)' }}
      >
        <ValdevraSlot name="frontend.beforeContent" context={slotCtx} className="mb-8" />

        <div className={showSidebar ? 'grid gap-12 lg:grid-cols-12' : ''}>
          <div className={showSidebar ? 'lg:col-span-8 min-w-0' : 'min-w-0'}>{children}</div>
          {showSidebar ? (
            <aside className="lg:col-span-4 space-y-6">
              <div
                className="border p-6 space-y-4"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  borderRadius: 'var(--valdevra-radius-card)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Editorial Desk</h2>
                  <label className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <select
                      aria-label="Site language"
                      value={props.locale}
                      onChange={(e) => props.onChangeLocale(e.target.value as ValdevraLocale)}
                      className="bg-transparent font-medium focus:outline-none"
                    >
                      <option value="en">EN</option>
                      <option value="fr">FR</option>
                      <option value="es">ES</option>
                      <option value="de">DE</option>
                    </select>
                  </label>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                  {siteSettings.tagline}
                </p>
              </div>
              <ValdevraSlot name="frontend.sidebar" context={slotCtx} className="space-y-4" />
            </aside>
          ) : null}
        </div>

        <ValdevraSlot name="frontend.afterContent" context={slotCtx} className="mt-10" />
      </main>

      <footer
        className="border-t py-10"
        style={{ borderColor: 'var(--valdevra-border)', backgroundColor: 'var(--valdevra-surface)' }}
      >
        <div
          className="mx-auto flex flex-col gap-4 px-6 sm:flex-row sm:items-center sm:justify-between"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
            © {new Date().getFullYear()} {siteSettings.siteTitle} · Built on ValdevraCMS Pro
          </p>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6 text-xs">
            {(footerMenu?.items ?? []).map((item) => (
              <a
                key={item.id}
                href={props.sanitizeUrl(item.href)}
                target={item.target === '_blank' ? '_blank' : undefined}
                rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  if (item.href.startsWith('/') && item.target !== '_blank') {
                    e.preventDefault();
                    onNavigate(item.href);
                  }
                }}
                className="hover:underline"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
        <ValdevraSlot
          name="frontend.footer"
          context={slotCtx}
          className="mx-auto w-full px-6 pt-4"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        />
      </footer>
    </div>
  );
}

function MinimalNotFound(props: ValdevraThemeTemplateProps) {
  return (
    <div className="py-16 space-y-4">
      <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        Entry Not Found
      </h1>
      <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
        The requested route <code className="font-mono">{props.pathname}</code> could not be located.
      </p>
      <button
        type="button"
        onClick={() => props.onNavigate('/')}
        className="px-4 py-2 text-xs font-semibold"
        style={{
          backgroundColor: 'var(--valdevra-accent)',
          color: 'var(--valdevra-accent-text)',
          borderRadius: 'var(--valdevra-radius-button)',
        }}
      >
        Back to Home
      </button>
    </div>
  );
}

function MinimalHome(props: ValdevraThemeTemplateProps) {
  const homeEntry = props.entry ?? props.entries.find((e) => e.slug === '/' && e.status === 'published');
  const posts = props.entries.filter((e) => e.typeId === 'post' && e.status === 'published');
  const localized = homeEntry ? getLocalizedContent(homeEntry, props.locale) : null;
  const heroImg =
    localized && typeof localized.fields.featuredImage === 'string'
      ? props.sanitizeUrl(localized.fields.featuredImage)
      : '/assets/images/hero_editorial_studio.jpg';
  const isSplit = props.customizer.heroLayout !== 'editorial';

  return (
    <div className="space-y-14">
      {homeEntry && localized ? (
        <section className="space-y-8">
          <div className={isSplit ? 'grid gap-8 md:grid-cols-12 md:items-center' : 'space-y-6'}>
            <div className={isSplit ? 'md:col-span-6 space-y-4' : 'space-y-4'}>
              <p className="text-xs font-medium tracking-wide" style={{ color: 'var(--valdevra-accent)' }}>
                Featured Monograph · {props.locale.toUpperCase()}
              </p>
              <h1
                className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12] text-balance"
                style={{ fontFamily: 'var(--valdevra-font-display)' }}
              >
                {localized.title}
              </h1>
              {typeof localized.fields.excerpt === 'string' ? (
                <p className="max-w-2xl text-base leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                  {localized.fields.excerpt}
                </p>
              ) : null}
            </div>

            <div
              className={`overflow-hidden border ${isSplit ? 'md:col-span-6' : ''}`}
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'var(--valdevra-radius-card)',
              }}
            >
              <img
                src={heroImg}
                alt={localized.title}
                referrerPolicy="no-referrer"
                className={`w-full object-cover ${isSplit ? 'h-64 sm:h-80' : 'h-72 sm:h-96'}`}
              />
            </div>
          </div>

          <div className="prose-valdevra max-w-none">
            <ThemeBlockRenderer
              blocks={localized.blocks}
              definitions={props.blocks}
              sanitizeHtml={props.sanitizeHtml}
              sanitizeUrl={props.sanitizeUrl}
            />
          </div>
        </section>
      ) : null}

      <section className="border-t pt-10 space-y-6" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="flex items-baseline justify-between">
          <h2
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            Recent Dispatches
          </h2>
          <Link
            href="/archive/post"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigate('/archive/post');
            }}
            className="text-xs font-semibold hover:underline"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            All Articles
          </Link>
        </div>

        <div className="grid gap-8 sm:grid-cols-2">
          {posts.map((post) => {
            const loc = getLocalizedContent(post, props.locale);
            const img =
              typeof loc.fields.featuredImage === 'string'
                ? props.sanitizeUrl(loc.fields.featuredImage)
                : '';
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
                {img && img !== '#' ? (
                  <div className="aspect-[4/3] overflow-hidden border-b" style={{ borderColor: 'var(--valdevra-border)' }}>
                    <img
                      src={img}
                      alt={loc.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                ) : null}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                      <span>{String(loc.fields.category ?? 'Dispatch')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{String(loc.fields.readTime ?? '4 min read')}</span>
                    </div>
                    <h3
                      className="text-lg font-bold leading-snug"
                      style={{ fontFamily: 'var(--valdevra-font-display)' }}
                    >
                      <a
                        href={post.slug}
                        onClick={(e) => {
                          e.preventDefault();
                          props.onNavigate(post.slug);
                        }}
                        className="hover:underline"
                      >
                        {loc.title}
                      </a>
                    </h3>
                    {typeof loc.fields.excerpt === 'string' ? (
                      <p className="text-sm leading-relaxed line-clamp-3" style={{ color: 'var(--valdevra-text-muted)' }}>
                        {loc.fields.excerpt}
                      </p>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function MinimalSingle(props: ValdevraThemeTemplateProps) {
  if (!props.entry) return <MinimalNotFound {...props} />;
  const localized = getLocalizedContent(props.entry, props.locale);
  const cover =
    typeof localized.fields.featuredImage === 'string'
      ? props.sanitizeUrl(localized.fields.featuredImage)
      : '';

  return (
    <article className="space-y-8">
      <header className="space-y-4 border-b pb-8" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          <span>{String(localized.fields.category ?? props.entry.typeId)}</span>
          <span aria-hidden="true">·</span>
          <span>{new Date(props.entry.publishedAt ?? props.entry.updatedAt).toLocaleDateString()}</span>
          {typeof localized.fields.readTime === 'string' ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{localized.fields.readTime}</span>
            </>
          ) : null}
        </div>
        <h1
          className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance"
          style={{ fontFamily: 'var(--valdevra-font-display)' }}
        >
          {localized.title}
        </h1>
        {typeof localized.fields.excerpt === 'string' ? (
          <p className="text-base leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {localized.fields.excerpt}
          </p>
        ) : null}
      </header>

      {cover && cover !== '#' ? (
        <img
          src={cover}
          alt={localized.title}
          referrerPolicy="no-referrer"
          className="w-full max-h-[440px] object-cover border"
          style={{
            borderColor: 'var(--valdevra-border)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        />
      ) : null}

      <ThemeBlockRenderer
        blocks={localized.blocks}
        definitions={props.blocks}
        sanitizeHtml={props.sanitizeHtml}
        sanitizeUrl={props.sanitizeUrl}
      />
    </article>
  );
}

function MinimalPage(props: ValdevraThemeTemplateProps) {
  return <MinimalSingle {...props} />;
}

function MinimalArchive(props: ValdevraThemeTemplateProps) {
  const [page, setPage] = useState(1);
  const seg = props.pathname.replace(/^\/archive\/?/, '').split('/').filter(Boolean)[0];
  const matchedType = seg ? props.contentTypes.find((c) => c.id === seg) : undefined;
  const posts = props.entries.filter((e) =>
    seg ? e.status === 'published' && e.typeId === seg : e.status === 'published' && e.typeId !== 'page'
  );
  const perPage = Math.max(1, props.siteSettings.postsPerPage || 10);
  const totalPages = Math.max(1, Math.ceil(posts.length / perPage));
  const safePage = Math.min(page, totalPages);
  const pagedPosts = posts.slice((safePage - 1) * perPage, safePage * perPage);

  return (
    <div className="space-y-8">
      <div className="border-b pb-6" style={{ borderColor: 'var(--valdevra-border)' }}>
        <h1
          className="text-3xl font-bold tracking-tight"
          style={{ fontFamily: 'var(--valdevra-font-display)' }}
        >
          {matchedType ? `${matchedType.name} Archive` : seg ? `${seg} Archive` : 'Editorial Archive'}
        </h1>
        <p className="mt-2 text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
          {posts.length} published {matchedType ? matchedType.name.toLowerCase() : 'entries'} indexed across ValdevraCMS Pro.
        </p>
      </div>
      <div className="divide-y" style={{ borderColor: 'var(--valdevra-border)' }}>
        {pagedPosts.length === 0 ? (
          <p className="py-8 text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
            No published entries found in this archive.
          </p>
        ) : (
          pagedPosts.map((post) => {
            const loc = getLocalizedContent(post, props.locale);
            return (
              <article key={post.id} className="py-6 space-y-2">
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                  <span>{String(loc.fields.category ?? post.typeId)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(post.publishedAt ?? post.updatedAt).toLocaleDateString()}</span>
                </div>
                <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
                  <a
                    href={post.slug}
                    onClick={(e) => {
                      e.preventDefault();
                      props.onNavigate(post.slug);
                    }}
                    className="hover:underline"
                  >
                    {loc.title}
                  </a>
                </h2>
                {typeof loc.fields.excerpt === 'string' ? (
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {loc.fields.excerpt}
                  </p>
                ) : null}
              </article>
            );
          })
        )}
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t pt-4 text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="border px-3 py-1.5 font-medium disabled:opacity-40"
            style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}
          >
            Previous
          </button>
          <span style={{ color: 'var(--valdevra-text-muted)' }}>
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="border px-3 py-1.5 font-medium disabled:opacity-40"
            style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MinimalSearch(props: ValdevraThemeTemplateProps) {
  const [query, setQuery] = useState(props.searchQuery ?? '');
  const published = props.entries.filter((e) => e.status === 'published');
  const results = query.trim()
    ? published.filter((e) => {
        const loc = getLocalizedContent(e, props.locale);
        return `${loc.title} ${JSON.stringify(loc.fields)} ${JSON.stringify(loc.blocks)}`
          .toLowerCase()
          .includes(query.toLowerCase());
      })
    : published;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        Search Archive
      </h1>
      <div className="relative">
        <Search className="absolute left-3.5 top-3 h-4 w-4 opacity-50" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search entries"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search titles, excerpts, or blocks..."
          className="w-full border py-2.5 pl-10 pr-4 text-sm"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            color: 'var(--valdevra-text)',
            borderRadius: 'var(--valdevra-radius-button)',
          }}
        />
      </div>
      <div className="divide-y" style={{ borderColor: 'var(--valdevra-border)' }}>
        {results.map((item) => {
          const loc = getLocalizedContent(item, props.locale);
          return (
            <div key={item.id} className="py-4 space-y-1">
              <a
                href={item.slug}
                onClick={(e) => {
                  e.preventDefault();
                  props.onNavigate(item.slug);
                }}
                className="text-base font-semibold hover:underline"
              >
                {loc.title}
              </a>
              <p className="font-mono text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                {item.slug}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const valdevraMinimalTemplates: ValdevraThemeTemplates = {
  Shell: MinimalShell,
  Home: MinimalHome,
  Single: MinimalSingle,
  Page: MinimalPage,
  Archive: MinimalArchive,
  Search: MinimalSearch,
  NotFound: MinimalNotFound,
};
