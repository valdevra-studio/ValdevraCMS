import React, { useEffect, useMemo, useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { ArrowUpRight, Globe, Menu, X } from '@/src/valdevra/iconsReact';
import {
  ValdevraSlot,
  type ValdevraLocale,
  type ValdevraSlotContext,
  type ValdevraThemeShellProps,
} from '@cmsvaldevra/sdk';
import {
  extractCategoriesWithCounts,
  getPaletteOverrides,
  resolveCustomizer,
} from '../utils';

function buildSlotContext(props: ValdevraThemeShellProps): ValdevraSlotContext {
  return {
    surface: 'frontend',
    pathname: props.pathname,
    entry: props.entry,
    themeId: props.theme.manifest.id,
    locale: props.locale,
    metadata: props.renderHeadMeta ? { meta: props.renderHeadMeta } : undefined,
  };
}

export function EditorialShell(props: ValdevraThemeShellProps) {
  const { siteSettings, menus, entries, contentTypes, onNavigate, customizer, children } = props;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  const cfg = resolveCustomizer(customizer);
  const paletteStyle = useMemo(() => getPaletteOverrides(cfg), [cfg]);
  const slotCtx = buildSlotContext(props);

  const primaryMenu = menus.find((m) => m.location === 'primary') ?? menus[0];
  const footerMenu = menus.find((m) => m.location === 'footer');
  const categories = useMemo(
    () => extractCategoriesWithCounts(entries.filter((e) => e.typeId === 'post')),
    [entries]
  );

  const isReadingEntry = Boolean(props.entry && props.pathname !== '/');
  const activeReadingBar = cfg.showReadingProgress && isReadingEntry;

  useEffect(() => {
    if (!activeReadingBar || typeof window === 'undefined') {
      return;
    }

    const updateProgress = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((scrollTop / maxScroll) * 100)));
      setReadProgress(pct);
    };

    const rafId = window.requestAnimationFrame(updateProgress);
    window.addEventListener('scroll', updateProgress, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateProgress);
    };
  }, [activeReadingBar, props.pathname]);

  const handleLinkClick = (e: React.MouseEvent, href: string, target?: string) => {
    if (href.startsWith('/') && target !== '_blank') {
      e.preventDefault();
      setMobileMenuOpen(false);
      onNavigate(href);
    }
  };

  return (
    <div
      data-valdevra-theme="valdevra-editorial-pro"
      data-color-mode={cfg.colorMode}
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{
        ...paletteStyle,
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
        fontFamily: 'var(--valdevra-font-body)',
      }}
    >
      <ValdevraSlot name="frontend.head" context={slotCtx} />

      {/* Top Bar Contract: Single row, 3 clean zones separated by gap-8 */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'color-mix(in srgb, var(--valdevra-surface) 94%, transparent)',
        }}
      >
        <div
          className="mx-auto flex h-16 items-center justify-between gap-8 px-6"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          {/* Zone 1: Single text wordmark */}
          <Link
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="text-xl font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
            style={{
              fontFamily: 'var(--valdevra-font-display)',
              color: 'var(--valdevra-text)',
            }}
          >
            {siteSettings.siteTitle}
          </Link>

          {/* Zone 2: Clean single-line text links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(primaryMenu?.items ?? []).slice(0, 5).map((item) => {
              const active =
                props.pathname === item.href ||
                (item.href !== '/' && props.pathname.startsWith(item.href));
              return (
                <a
                  key={item.id}
                  href={props.sanitizeUrl(item.href)}
                  target={item.target === '_blank' ? '_blank' : undefined}
                  rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleLinkClick(e, item.href, item.target)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:underline underline-offset-8 ${
                    active ? 'underline font-semibold' : ''
                  }`}
                  style={{
                    color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                    textDecorationColor: 'var(--valdevra-accent)',
                  }}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/admin"
              onClick={(e) => handleLinkClick(e, '/admin')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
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
              className="inline-flex md:hidden items-center justify-center border p-2"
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

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen ? (
          <div
            className="md:hidden border-t px-6 py-4 space-y-3"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
            }}
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-2.5 text-sm font-medium">
              {(primaryMenu?.items ?? []).map((item) => (
                <a
                  key={item.id}
                  href={props.sanitizeUrl(item.href)}
                  onClick={(e) => handleLinkClick(e, item.href, item.target)}
                  className="py-1.5"
                  style={{
                    color:
                      props.pathname === item.href ? 'var(--valdevra-accent)' : 'var(--valdevra-text)',
                  }}
                >
                  {item.label}
                </a>
              ))}
              <Link
                href="/admin"
                onClick={(e) => handleLinkClick(e, '/admin')}
                className="mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold"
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
          </div>
        ) : null}

        <ValdevraSlot
          name="frontend.header"
          context={slotCtx}
          className="mx-auto w-full px-6 pb-2"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        />

        {cfg.showReadingProgress && isReadingEntry ? (
          <div
            aria-hidden="true"
            className="h-[2px] w-full"
            style={{ backgroundColor: 'var(--valdevra-border)' }}
          >
            <div
              className="h-full transition-[width] duration-150 ease-out"
              style={{
                width: `${readProgress}%`,
                backgroundColor: 'var(--valdevra-accent)',
              }}
            />
          </div>
        ) : null}
      </header>

      <main
        className="mx-auto w-full flex-1 px-6 py-10 lg:py-14"
        style={{ maxWidth: 'var(--valdevra-container-max)' }}
      >
        <ValdevraSlot name="frontend.beforeContent" context={slotCtx} className="mb-8" />

        <div className={cfg.showSidebar ? 'grid gap-12 lg:grid-cols-12 items-start' : ''}>
          <div className={cfg.showSidebar ? 'lg:col-span-8 min-w-0' : 'min-w-0'}>{children}</div>

          {cfg.showSidebar ? (
            <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
              {/* Institutional Desk & Locale Control */}
              <div
                className="border p-6 space-y-4"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  borderRadius: 'var(--valdevra-radius-card)',
                }}
              >
                <div className="flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--valdevra-border)' }}>
                  <h2
                    className="text-base font-bold tracking-tight"
                    style={{ fontFamily: 'var(--valdevra-font-display)' }}
                  >
                    Editorial Desk
                  </h2>
                  <label
                    className="inline-flex items-center gap-1.5 text-xs font-medium"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <select
                      aria-label="Site language"
                      value={props.locale}
                      onChange={(e) => props.onChangeLocale(e.target.value as ValdevraLocale)}
                      className="bg-transparent font-mono text-xs font-semibold focus:outline-none cursor-pointer"
                      style={{
                        color: 'var(--valdevra-text)',
                        colorScheme: cfg.colorMode === 'ink' ? 'dark' : 'light',
                      }}
                    >
                      <option value="en" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>EN</option>
                      <option value="fr" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>FR</option>
                      <option value="es" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>ES</option>
                      <option value="de" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>DE</option>
                    </select>
                  </label>
                </div>

                <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                  {siteSettings.tagline}
                </p>

                {categories.length > 0 ? (
                  <div className="pt-2 border-t space-y-2.5" style={{ borderColor: 'var(--valdevra-border)' }}>
                    <p
                      className="text-xs font-semibold tracking-wider uppercase"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      Departments
                    </p>
                    <ul className="divide-y" style={{ borderColor: 'var(--valdevra-border)' }}>
                      {categories.map((cat) => (
                        <li key={cat.category} className="py-2 first:pt-0 last:pb-0">
                          <a
                            href={`/archive/post?category=${encodeURIComponent(cat.category)}`}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate(`/archive/post?category=${encodeURIComponent(cat.category)}`);
                            }}
                            className="flex items-center justify-between text-xs font-medium transition-colors hover:underline underline-offset-4"
                            style={{ color: 'var(--valdevra-text)' }}
                          >
                            <span>{cat.category}</span>
                            <span
                              className="font-mono tabular-nums"
                              style={{ color: 'var(--valdevra-text-muted)' }}
                            >
                              {cat.count}
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <ValdevraSlot name="frontend.sidebar" context={slotCtx} className="space-y-4" />
            </aside>
          ) : null}
        </div>

        <ValdevraSlot name="frontend.afterContent" context={slotCtx} className="mt-12" />
      </main>

      {/* Multi-Column Institutional Footer */}
      <footer
        className="border-t py-12"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
        }}
      >
        <div
          className="mx-auto grid gap-10 px-6 md:grid-cols-12"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <div className="md:col-span-5 space-y-3">
            <p
              className="text-lg font-bold tracking-tight"
              style={{ fontFamily: 'var(--valdevra-font-display)' }}
            >
              {siteSettings.siteTitle}
            </p>
            <p className="max-w-sm text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
              {siteSettings.tagline}
            </p>
            <p className="pt-2 text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
              © {new Date().getFullYear()} {siteSettings.siteTitle}
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              Navigation
            </p>
            <nav aria-label="Footer navigation" className="flex flex-col gap-2 text-xs font-medium">
              {(footerMenu?.items ?? []).map((item) => (
                <a
                  key={item.id}
                  href={props.sanitizeUrl(item.href)}
                  target={item.target === '_blank' ? '_blank' : undefined}
                  rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleLinkClick(e, item.href, item.target)}
                  className="hover:underline underline-offset-4 w-fit"
                  style={{ color: 'var(--valdevra-text)' }}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="md:col-span-4 space-y-3">
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              Content Archives
            </p>
            <div className="flex flex-col gap-2 text-xs font-medium">
              {contentTypes.map((ct) => (
                <a
                  key={ct.id}
                  href={`/archive/${ct.id}`}
                  onClick={(e) => handleLinkClick(e, `/archive/${ct.id}`)}
                  className="flex items-center justify-between max-w-[220px] hover:underline underline-offset-4"
                  style={{ color: 'var(--valdevra-text)' }}
                >
                  <span>{ct.name}</span>
                  <span className="font-mono tabular-nums" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {entries.filter((e) => e.status === 'published' && e.typeId === ct.id).length}
                  </span>
                </a>
              ))}
              <Link
                href="/search"
                onClick={(e) => handleLinkClick(e, '/search')}
                className="hover:underline underline-offset-4 w-fit pt-1"
                style={{ color: 'var(--valdevra-accent)' }}
              >
                Search Publication
              </Link>
            </div>
          </div>
        </div>

        <ValdevraSlot
          name="frontend.footer"
          context={slotCtx}
          className="mx-auto w-full px-6 pt-6"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        />
      </footer>
    </div>
  );
}
