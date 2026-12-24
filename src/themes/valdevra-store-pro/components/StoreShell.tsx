import React, { useEffect, useState } from 'react';
import { ValdevraLink as Link } from '@cmsvaldevra/sdk';
import {
  Menu,
  Search,
  ShoppingBag,
  X,
} from '@/src/valdevra/iconsReact';
import {
  SUPPORTED_LOCALES,
  ValdevraSlot,
  buildThemeSlotContext,
  navigateValdevra,
  type ValdevraLocale,
  type ValdevraThemeShellProps,
} from '@cmsvaldevra/sdk';
import {
  buildStorePalette,
  dispatchOpenCart,
  resolveStoreCustomizer,
} from './helpers';
import {
  ProjectDashboardButton,
  useThemeProjectContext,
} from '../../shared/projectDashboard';

export function StoreShell(props: ValdevraThemeShellProps) {
  const { siteSettings, menus, locale, onChangeLocale, children } = props;
  const projectCtx = useThemeProjectContext();
  const customizer = resolveStoreCustomizer(props.customizer);
  const palette = buildStorePalette(customizer);
  const slotContext = buildThemeSlotContext(props);
  const onLocaleChange = onChangeLocale;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [cartSubtotal, setCartSubtotal] = useState('');
  const [commerceReady, setCommerceReady] = useState(false);
  const [bagHint, setBagHint] = useState(false);

  useEffect(() => {
    const onCartUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          count?: number;
          formattedSubtotal?: string;
        }>
      ).detail;
      if (!detail) return;
      setCommerceReady(true);
      setCartCount(typeof detail.count === 'number' ? detail.count : 0);
      setCartSubtotal(typeof detail.formattedSubtotal === 'string' ? detail.formattedSubtotal : '');
    };
    window.addEventListener('valdevra:cart-updated', onCartUpdated);
    window.dispatchEvent(new CustomEvent('valdevra:request-cart-sync'));
    return () => {
      window.removeEventListener('valdevra:cart-updated', onCartUpdated);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const primaryMenu = menus.find((m) => m.location === 'primary') ?? menus[0];
  const footerMenu = menus.find((m) => m.location === 'footer') ?? primaryMenu;
  const navItems = (primaryMenu?.items ?? [])
    .slice()
    .sort((a, b) => a.order - b.order);
  const fallbackLinks =
    navItems.length > 0
      ? navItems
      : [
          { id: 'home', label: 'Store', href: '/' },
          { id: 'catalog', label: 'Catalog', href: '/archive/post' },
          { id: 'search', label: 'Search', href: '/search' },
        ];

  const handleBagClick = () => {
    if (commerceReady) {
      dispatchOpenCart('bag');
    } else {
      dispatchOpenCart('bag');
      setBagHint(true);
      setTimeout(() => setBagHint(false), 4200);
    }
  };

  const cssVars = {
    '--valdevra-bg': palette.bg,
    '--valdevra-surface': palette.surface,
    '--valdevra-surface-muted': palette.surfaceMuted,
    '--valdevra-text': palette.text,
    '--valdevra-text-muted': palette.textMuted,
    '--valdevra-border': palette.border,
    '--valdevra-accent': palette.accent,
    '--valdevra-accent-text': palette.accentText,
    colorScheme: palette.isDark ? 'dark' : 'light',
  } as React.CSSProperties;

  return (
    <div
      className="min-h-screen flex flex-col overflow-x-clip antialiased"
      style={{
        ...cssVars,
        backgroundColor: palette.bg,
        color: palette.text,
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Head Plugin Slot */}
      <ValdevraSlot name="frontend.head" context={slotContext} />

      {/* Header Plugin Slot (e.g. Announcement Bar + Commerce Pro Drawer host) */}
      <div
        className="w-full"
        style={{ backgroundColor: palette.bgSubtle }}
      >
        <div
          className="mx-auto w-full px-4 sm:px-6 lg:px-8"
          style={{ maxWidth: customizer.containerWidth }}
        >
          <ValdevraSlot name="frontend.header" context={slotContext} />
        </div>
      </div>

      {/* Main Sticky Navigation */}
      <header
        className="sticky top-0 z-40 w-full border-b backdrop-blur-md"
        style={{
          backgroundColor: palette.headerBg,
          borderColor: palette.border,
        }}
      >
        <div
          className={`mx-auto flex w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 ${
            customizer.compactHeader ? 'h-14' : 'h-16'
          }`}
          style={{ maxWidth: customizer.containerWidth }}
        >
          {/* Brand Wordmark */}
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0 shrink-0 group"
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-sm shrink-0"
              style={{ background: palette.gradientCss }}
            />
            <span
              className="text-base font-extrabold tracking-tight truncate"
              style={{ color: palette.text }}
            >
              {siteSettings.siteTitle || 'StoreValdevra'}
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm">
            {fallbackLinks.slice(0, 6).map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  if (item.href.startsWith('/')) {
                    e.preventDefault();
                    navigateValdevra(item.href);
                  }
                }}
                className="font-medium transition-opacity hover:opacity-100 opacity-80 whitespace-nowrap"
                style={{ color: palette.text }}
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Search store"
              onClick={() => navigateValdevra('/search')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border transition-opacity hover:opacity-100 opacity-85"
              style={{
                borderColor: palette.border,
                color: palette.text,
              }}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            {onLocaleChange ? (
              <label className="hidden sm:inline-flex items-center">
                <span className="sr-only">Language</span>
                <select
                  aria-label="Language"
                  value={locale}
                  onChange={(e) => onLocaleChange(e.target.value as ValdevraLocale)}
                  className="h-9 rounded-md border px-2 text-xs font-semibold uppercase focus:outline-none"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: palette.text,
                  }}
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option
                      key={loc}
                      value={loc}
                      style={{
                        backgroundColor: palette.surface,
                        color: palette.text,
                      }}
                    >
                      {loc.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <button
              type="button"
              onClick={handleBagClick}
              aria-label={`Open shopping bag (${cartCount} items)`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-bold tabular-nums transition-opacity hover:opacity-95 whitespace-nowrap"
              style={{
                background: palette.gradientCss,
                color: palette.gradButtonText,
              }}
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bag ({cartCount})</span>
              {cartSubtotal && cartCount > 0 ? (
                <span className="hidden lg:inline opacity-90">· {cartSubtotal}</span>
              ) : null}
            </button>

            <ProjectDashboardButton
              className="hidden sm:inline-flex"
              onClickBeforeNavigate={() => setMobileMenuOpen(false)}
            />

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-md border"
              style={{
                borderColor: palette.border,
                color: palette.text,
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

        {/* Helpful inline notice if Bag clicked before Commerce Pro plugin is enabled */}
        {bagHint ? (
          <div
            className="border-t px-4 py-2 text-center text-xs"
            style={{
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            Enable <strong>Valdevra Commerce Pro</strong> inside{' '}
            <button
              type="button"
              onClick={() => projectCtx.navigateToProject('/admin/themes/valdevra-store-pro')}
              className="underline font-semibold cursor-pointer"
              style={{ color: palette.accent }}
            >
              Theme Settings → Plugins
            </button>{' '}
            to unlock the live shopping bag & checkout drawer.
          </div>
        ) : null}

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen ? (
          <div
            className="md:hidden border-t px-4 py-4 space-y-3"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
            }}
          >
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
              {fallbackLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => {
                    if (item.href.startsWith('/')) {
                      e.preventDefault();
                      setMobileMenuOpen(false);
                      navigateValdevra(item.href);
                    }
                  }}
                  className="rounded-md px-3 py-2 text-sm font-medium"
                  style={{ color: palette.text }}
                >
                  {item.label}
                </a>
              ))}
              <ProjectDashboardButton
                fullWidth
                className="mt-1"
                onClickBeforeNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>
            {onLocaleChange ? (
              <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: palette.border }}>
                <span className="text-xs font-medium" style={{ color: palette.textMuted }}>
                  Locale
                </span>
                <select
                  aria-label="Mobile language"
                  value={locale}
                  onChange={(e) => onLocaleChange(e.target.value as ValdevraLocale)}
                  className="rounded-md border px-2.5 py-1 text-xs font-semibold uppercase"
                  style={{
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.text,
                  }}
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">{children}</main>

      {/* Footer */}
      <footer
        className="w-full border-t mt-16"
        style={{
          backgroundColor: palette.bgSubtle,
          borderColor: palette.border,
        }}
      >
        <div
          className="mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8"
          style={{ maxWidth: customizer.containerWidth }}
        >
          <ValdevraSlot name="frontend.footer" context={slotContext} />

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <div className="space-y-2.5 lg:col-span-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: palette.gradientCss }}
                />
                <span className="font-extrabold tracking-tight" style={{ color: palette.text }}>
                  {siteSettings.siteTitle || 'StoreValdevra'}
                </span>
              </div>
              <p className="text-xs leading-relaxed max-w-md" style={{ color: palette.textMuted }}>
                {customizer.footerTagline || siteSettings.tagline}
              </p>
            </div>

            <div className="space-y-2">
              <h3
                className="text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: palette.textMuted }}
              >
                Storefront
              </h3>
              <ul className="space-y-1.5 text-xs">
                {(footerMenu?.items ?? fallbackLinks).slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.href}
                      onClick={(e) => {
                        if (item.href.startsWith('/')) {
                          e.preventDefault();
                          navigateValdevra(item.href);
                        }
                      }}
                      className="hover:underline"
                      style={{ color: palette.textSubtle }}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3
                className="text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: palette.textMuted }}
              >
                Management
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={handleBagClick}
                    className="hover:underline"
                    style={{ color: palette.textSubtle }}
                  >
                    Shopping Bag ({cartCount})
                  </button>
                </li>
                <li>
                  <Link
                    href={projectCtx.resolveAdminHref('/admin/themes/valdevra-store-pro')}
                    onClick={(e) => {
                      e.preventDefault();
                      projectCtx.navigateToProject('/admin/themes/valdevra-store-pro');
                    }}
                    className="hover:underline"
                    style={{ color: palette.textSubtle }}
                  >
                    Theme &amp; Linked Plugins
                  </Link>
                </li>
                <li>
                  <Link
                    href={projectCtx.resolveAdminHref('/admin/content')}
                    onClick={(e) => {
                      e.preventDefault();
                      projectCtx.navigateToProject('/admin/content');
                    }}
                    className="hover:underline"
                    style={{ color: palette.textSubtle }}
                  >
                    Publish Product Review
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t pt-6 text-xs"
            style={{
              borderColor: palette.border,
              color: palette.textMuted,
            }}
          >
            <span>
              &copy; {new Date().getUTCFullYear()} {siteSettings.siteTitle || 'StoreValdevra'} · StoreValdevra Pro
            </span>
            <span className="font-mono text-[11px]">
              Layout: {customizer.storeLayout} · Mode: {customizer.colorMode}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
