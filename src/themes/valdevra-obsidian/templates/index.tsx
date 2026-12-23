import React, { useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { ArrowRight, Globe, Menu, Search, X } from '@/src/valdevra/iconsReact';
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

function ObsidianShell(props: ValdevraThemeShellProps) {
  const { siteSettings, menus, onNavigate, customizer, children } = props;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const primaryMenu = menus.find((m) => m.location === 'primary') ?? menus[0];
  const footerMenu = menus.find((m) => m.location === 'footer');
  const slotCtx = buildThemeSlotContext(props);
  const showSidebar = customizer.showSidebar !== false;
  const compact = customizer.compactHeader === true;

  return (
    <div
      className="min-h-screen flex flex-col tracking-[0.01em]"
      style={{
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
        fontFamily: 'var(--valdevra-font-body)',
      }}
    >
      <ValdevraSlot name="frontend.head" context={slotCtx} />

      <header
        className="border-b"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
        }}
      >
        <div
          className={`mx-auto flex items-center justify-between gap-8 px-6 ${compact ? 'py-3' : 'py-5'}`}
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            {siteSettings.siteTitle}
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(primaryMenu?.items ?? []).slice(0, 5).map((item) => (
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
                className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
                style={{
                  color: props.pathname === item.href ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                }}
              >
                {item.label}
              </a>
            ))}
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
              Admin Console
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
              className="mt-1 inline-flex items-center justify-center px-4 py-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Admin Console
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

        <div className={showSidebar ? 'grid gap-10 lg:grid-cols-12' : ''}>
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
                  <h2 className="text-sm font-semibold">Studio Dispatch</h2>
                  <label className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <select
                      aria-label="Site language"
                      value={props.locale}
                      onChange={(e) => props.onChangeLocale(e.target.value as ValdevraLocale)}
                      className="bg-transparent font-medium focus:outline-none cursor-pointer"
                      style={{ color: 'var(--valdevra-text)', colorScheme: 'dark' }}
                    >
                      <option value="en" className="bg-slate-900">EN</option>
                      <option value="fr" className="bg-slate-900">FR</option>
                      <option value="es" className="bg-slate-900">ES</option>
                      <option value="de" className="bg-slate-900">DE</option>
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
            © {new Date().getFullYear()} {siteSettings.siteTitle} · Obsidian Studio Theme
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

function ObsidianNotFound(props: ValdevraThemeTemplateProps) {
  return (
    <div className="py-16 space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">404 — Route Not Found</h1>
      <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
        No published entry matched <code className="font-mono">{props.pathname}</code>.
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
        Return Home
      </button>
    </div>
  );
}

function ObsidianHome(props: ValdevraThemeTemplateProps) {
  const homeEntry = props.entry ?? props.entries.find((e) => e.slug === '/' && e.status === 'published');
  const posts = props.entries.filter((e) => e.typeId === 'post' && e.status === 'published');
  const localized = homeEntry ? getLocalizedContent(homeEntry, props.locale) : null;

  return (
    <div className="space-y-12">
      {homeEntry && localized ? (
        <section className="space-y-6">
          <p className="font-mono text-xs" style={{ color: 'var(--valdevra-accent)' }}>
            Obsidian Edition · {props.locale.toUpperCase()}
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
          <ThemeBlockRenderer
            blocks={localized.blocks}
            definitions={props.blocks}
            sanitizeHtml={props.sanitizeHtml}
            sanitizeUrl={props.sanitizeUrl}
          />
        </section>
      ) : null}

      <section className="border-t pt-10 space-y-6" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
            Engineering & Architecture Index
          </h2>
          <Link
            href="/archive/post"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigate('/archive/post');
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
            style={{ color: 'var(--valdevra-accent)' }}
          >
            Browse Archive
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {posts.map((post) => {
            const loc = getLocalizedContent(post, props.locale);
            return (
              <article
                key={post.id}
                className="border p-6 space-y-3"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  borderRadius: 'var(--valdevra-radius-card)',
                }}
              >
                <div className="flex items-center gap-2 font-mono text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                  <span>{String(loc.fields.category ?? 'Engineering')}</span>
                  <span aria-hidden="true">/</span>
                  <span>{String(loc.fields.readTime ?? '4 min read')}</span>
                </div>
                <h3 className="text-lg font-semibold leading-snug">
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
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {loc.fields.excerpt}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function ObsidianSingle(props: ValdevraThemeTemplateProps) {
  if (!props.entry) return <ObsidianNotFound {...props} />;
  const localized = getLocalizedContent(props.entry, props.locale);
  return (
    <article className="space-y-6">
      <header className="space-y-3 border-b pb-6" style={{ borderColor: 'var(--valdevra-border)' }}>
        <div className="flex items-center gap-2 font-mono text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          <span>{String(localized.fields.category ?? props.entry.typeId)}</span>
          <span aria-hidden="true">·</span>
          <span>{new Date(props.entry.publishedAt ?? props.entry.updatedAt).toLocaleDateString()}</span>
        </div>
        <h1
          className="text-3xl sm:text-4xl font-bold tracking-tight text-balance"
          style={{ fontFamily: 'var(--valdevra-font-display)' }}
        >
          {localized.title}
        </h1>
      </header>
      <ThemeBlockRenderer
        blocks={localized.blocks}
        definitions={props.blocks}
        sanitizeHtml={props.sanitizeHtml}
        sanitizeUrl={props.sanitizeUrl}
      />
    </article>
  );
}

function ObsidianPage(props: ValdevraThemeTemplateProps) {
  return <ObsidianSingle {...props} />;
}

function ObsidianArchive(props: ValdevraThemeTemplateProps) {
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
    <div className="space-y-6">
      <div className="border-b pb-5" style={{ borderColor: 'var(--valdevra-border)' }}>
        <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
          {matchedType ? `${matchedType.name} Index` : seg ? `${seg} Index` : 'Articles Index'}
        </h1>
        <p className="mt-1 font-mono text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          {posts.length} published {matchedType ? matchedType.name.toLowerCase() : 'entries'}
        </p>
      </div>
      <div className="divide-y" style={{ borderColor: 'var(--valdevra-border)' }}>
        {pagedPosts.length === 0 ? (
          <p className="py-6 text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
            No published entries found in this index.
          </p>
        ) : (
          pagedPosts.map((post) => {
            const loc = getLocalizedContent(post, props.locale);
            return (
              <article key={post.id} className="py-5 space-y-1.5">
                <h2 className="text-lg font-semibold">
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
                  <p className="text-sm" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {loc.fields.excerpt}
                  </p>
                ) : null}
              </article>
            );
          })
        )}
      </div>
      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t pt-4 font-mono text-xs" style={{ borderColor: 'var(--valdevra-border)' }}>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="border px-3 py-1.5 disabled:opacity-40"
            style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}
          >
            Previous
          </button>
          <span style={{ color: 'var(--valdevra-text-muted)' }}>
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="border px-3 py-1.5 disabled:opacity-40"
            style={{ borderColor: 'var(--valdevra-border)', borderRadius: 'var(--valdevra-radius-button)' }}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ObsidianSearch(props: ValdevraThemeTemplateProps) {
  const [query, setQuery] = useState(props.searchQuery ?? '');
  const published = props.entries.filter((e) => e.status === 'published');
  const results = query.trim()
    ? published.filter((e) => {
        const loc = getLocalizedContent(e, props.locale);
        return `${loc.title} ${JSON.stringify(loc.fields)}`
          .toLowerCase()
          .includes(query.toLowerCase());
      })
    : published;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
        Search Index
      </h1>
      <div className="relative">
        <Search className="absolute left-3.5 top-3 h-4 w-4 opacity-50" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search published content"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter published entries..."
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
            <div key={item.id} className="py-4">
              <a
                href={item.slug}
                onClick={(e) => {
                  e.preventDefault();
                  props.onNavigate(item.slug);
                }}
                className="font-semibold hover:underline"
              >
                {loc.title}
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const valdevraObsidianTemplates: ValdevraThemeTemplates = {
  Shell: ObsidianShell,
  Home: ObsidianHome,
  Single: ObsidianSingle,
  Page: ObsidianPage,
  Archive: ObsidianArchive,
  Search: ObsidianSearch,
  NotFound: ObsidianNotFound,
};
