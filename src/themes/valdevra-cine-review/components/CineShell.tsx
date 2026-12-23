import React, { useEffect, useMemo, useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import { Menu, X } from '@/src/valdevra/iconsReact';
import {
  ValdevraSlot,
  getReviewNichePreset,
  type ValdevraLocale,
  type ValdevraSlotContext,
  type ValdevraThemeShellProps,
} from '@cmsvaldevra/sdk';
import {
  extractReviewCategories,
  getCinePaletteVars,
  resolveCineCustomizer,
  resolveThemeGradient,
} from '../utils';

function buildShellSlotContext(props: ValdevraThemeShellProps): ValdevraSlotContext {
  return {
    surface: 'frontend',
    pathname: props.pathname,
    entry: props.entry,
    themeId: props.theme.manifest.id,
    locale: props.locale,
    metadata: props.renderHeadMeta ? { meta: props.renderHeadMeta } : undefined,
  };
}

export function CineShell(props: ValdevraThemeShellProps) {
  const { siteSettings, menus, entries, onNavigate, customizer, children } = props;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  const cfg = resolveCineCustomizer(customizer);
  const paletteVars = useMemo(() => getCinePaletteVars(cfg), [cfg]);
  const grad = resolveThemeGradient(cfg);
  const preset = getReviewNichePreset(cfg.reviewPreset);
  const slotCtx = buildShellSlotContext(props);

  const primaryMenu = menus.find((m) => m.location === 'primary') ?? menus[0];
  const footerMenu = menus.find((m) => m.location === 'footer');
  const categories = useMemo(
    () =>
      extractReviewCategories(
        entries.filter((e) => e.typeId === 'post' && e.status === 'published'),
        props.locale
      ),
    [entries, props.locale]
  );

  const isReadingEntry = Boolean(props.entry && props.pathname !== '/');
  const showProgress = cfg.showReadingProgress && isReadingEntry;

  useEffect(() => {
    if (!showProgress || typeof window === 'undefined') return;

    const update = () => {
      const doc = document.documentElement;
      const top = window.scrollY || doc.scrollTop || 0;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      setReadProgress(Math.min(100, Math.max(0, (top / max) * 100)));
    };

    const rafId = window.requestAnimationFrame(update);
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', update);
    };
  }, [showProgress, props.pathname]);

  const handleLinkClick = (e: React.MouseEvent, href: string, target?: string) => {
    if (href.startsWith('/') && target !== '_blank') {
      e.preventDefault();
      setMobileMenuOpen(false);
      onNavigate(href);
    }
  };

  const navItems = useMemo(() => {
    const base = primaryMenu?.items ?? [];
    if (base.length > 0) return base.slice(0, 5);
    return [
      { id: 'nav-home', label: 'Reviews', href: '/', order: 0 },
      { id: 'nav-archive', label: 'Catalog', href: '/archive/post', order: 1 },
      { id: 'nav-search', label: 'Search', href: '/search', order: 2 },
      { id: 'nav-about', label: 'About', href: '/about', order: 3 },
    ];
  }, [primaryMenu]);

  return (
    <div
      data-valdevra-theme="valdevra-cine-review"
      data-color-mode={cfg.colorMode}
      data-review-preset={cfg.reviewPreset}
      className="min-h-screen flex flex-col overflow-x-clip transition-colors duration-200"
      style={{
        ...paletteVars,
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
          backgroundColor: 'color-mix(in srgb, var(--valdevra-bg) 88%, transparent)',
        }}
      >
        <div
          className="mx-auto flex h-14 md:h-16 items-center justify-between gap-8 px-4 sm:px-6"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          {/* Zone 1: Single text wordmark */}
          <Link
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="text-lg sm:text-xl font-extrabold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
            style={{
              fontFamily: 'var(--valdevra-font-display)',
              color: 'var(--valdevra-text)',
            }}
          >
            {siteSettings.siteTitle}
          </Link>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active =
                props.pathname === item.href ||
                (item.href !== '/' && props.pathname.startsWith(item.href));
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  target={item.target}
                  onClick={(e) => handleLinkClick(e, item.href, item.target)}
                  className="relative py-1 transition-colors whitespace-nowrap shrink-0 hover:opacity-100"
                  style={{
                    color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                  }}
                >
                  {item.label}
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[19px] h-[2px]"
                      style={{
                        backgroundColor: 'var(--valdevra-accent)',
                        backgroundImage: grad.css,
                      }}
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Single primary CTA action + mobile drawer button */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
              style={{
                backgroundImage: grad.css,
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {cfg.heroActionLabel || 'Admin Studio'}
            </Link>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center border"
              style={{
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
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

        {/* Reading progress gradient line on articles */}
        {showProgress ? (
          <div
            data-valdevra-reading-progress="true"
            aria-hidden="true"
            className="h-[2.5px] w-full origin-left"
            style={{
              backgroundImage: grad.css,
              transform: `scaleX(${readProgress / 100})`,
              transition: cfg.animationStyle === 'none' ? 'none' : 'transform 80ms linear',
            }}
          />
        ) : null}

        {/* Mobile navigation sheet */}
        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t px-4 py-4 space-y-2"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
            }}
          >
            {navItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                target={item.target}
                onClick={(e) => handleLinkClick(e, item.href, item.target)}
                className="block py-2 text-sm font-medium"
                style={{ color: 'var(--valdevra-text)' }}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
              <Link
                href="/admin"
                className="inline-flex w-full items-center justify-center px-4 py-2.5 text-xs font-semibold text-white"
                style={{
                  backgroundImage: grad.css,
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                {cfg.heroActionLabel || 'Admin Studio'}
              </Link>
            </div>
          </nav>
        ) : null}
      </header>

      {/* Mandatory Plugin Header & BeforeContent Slots */}
      <ValdevraSlot
        name="frontend.header"
        context={slotCtx}
        className="mx-auto w-full px-4 sm:px-6 pt-3 flex flex-col gap-3"
        style={{ maxWidth: 'var(--valdevra-container-max)' }}
      />
      <ValdevraSlot
        name="frontend.beforeContent"
        context={slotCtx}
        className="mx-auto w-full px-4 sm:px-6 pt-3 flex flex-col gap-3"
        style={{ maxWidth: 'var(--valdevra-container-max)' }}
      />

      <main className="flex-1 w-full">{children}</main>

      {/* Mandatory Plugin AfterContent Slot */}
      <ValdevraSlot
        name="frontend.afterContent"
        context={slotCtx}
        className="mx-auto w-full px-4 sm:px-6 pt-4 pb-2 flex flex-col gap-4"
        style={{ maxWidth: 'var(--valdevra-container-max)' }}
      />

      {/* Clean Editorial Footer */}
      <footer
        className="mt-16 border-t"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
        }}
      >
        <div
          className="h-[2px] w-full opacity-75"
          style={{ backgroundImage: grad.css }}
        />
        <div
          className="mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <div className="md:col-span-5 space-y-3">
            <p
              className="text-lg font-extrabold tracking-tight"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              {siteSettings.siteTitle}
            </p>
            <p
              className="text-sm leading-relaxed max-w-md"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              {siteSettings.tagline || preset.storeSubtitle}
            </p>
            {cfg.affiliateDisclosureText ? (
              <p
                className="text-xs leading-relaxed max-w-md pt-1"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {cfg.affiliateDisclosureText}
              </p>
            ) : null}
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <p className="text-xs font-semibold" style={{ color: 'var(--valdevra-text)' }}>
              Navigation
            </p>
            <ul className="space-y-1.5 text-sm">
              {(footerMenu?.items ?? navItems).slice(0, 6).map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    target={item.target}
                    onClick={(e) => handleLinkClick(e, item.href, item.target)}
                    className="hover:underline"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <p className="text-xs font-semibold" style={{ color: 'var(--valdevra-text)' }}>
              Categories
            </p>
            <ul className="space-y-1.5 text-sm">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.name}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/archive/post?category=${encodeURIComponent(cat.name)}`)}
                    className="hover:underline text-left cursor-pointer"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {cat.name} ({cat.count})
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--valdevra-text)' }}>
                Language
              </span>
              <select
                value={props.locale}
                onChange={(e) => props.onChangeLocale(e.target.value as ValdevraLocale)}
                className="w-full border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-bg)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                  colorScheme: cfg.colorMode === 'studio-light' ? 'light' : 'dark',
                }}
              >
                <option value="en" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>English (EN)</option>
                <option value="fr" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Français (FR)</option>
                <option value="es" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Español (ES)</option>
                <option value="de" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Deutsch (DE)</option>
              </select>
            </label>
          </div>
        </div>

        <ValdevraSlot
          name="frontend.footer"
          context={slotCtx}
          className="mx-auto w-full px-4 sm:px-6 pb-8 flex flex-col gap-3"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        />

        <div
          className="border-t py-5"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          <div
            className="mx-auto flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 text-xs"
            style={{
              maxWidth: 'var(--valdevra-container-max)',
              color: 'var(--valdevra-text-muted)',
            }}
          >
            <span>
              © {new Date().getFullYear()} {siteSettings.siteTitle}. All rights reserved.
            </span>
            <span>
              {preset.label} Edition · Powered by ValdevraCMS Pro
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
