import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LayoutDashboard,
  Palette,
  Plug,
  Puzzle,
  Search,
  Settings,
  ShieldCheck,
  Store,
} from '@/src/valdevra/iconsReact';
import {
  ValdevraErrorBoundary,
  type ValdevraDashboardTheme,
  type ValdevraPlugin,
  type ValdevraTheme,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import {
  DASHBOARD_WIDGET_CATALOG,
  WEBSITE_WIDGET_CATALOG,
} from '@/src/catalog/widgetsCatalog';
import {
  REAL_DOM_SNAPSHOT_VERSION,
  buildSnapshotKey,
  encodeCanvasToSnapshotDataUrl,
  registerLiveSnapshotProvider,
  saveComponentSnapshot,
  type ComponentSnapshotInput,
  type ComponentSnapshotRecord,
} from '@/src/core/componentSnapshots';
import type { KernelSnapshot, ValdevraKernel } from '@/src/core/kernel';
import { sanitizeHtml, sanitizeUrl } from '@/src/core/security/sanitizer';
import { useValdevraStore } from '@/src/core/store';
import { valdevraCoreTheme } from '@/src/themes/valdevra-core-theme';
import { PluginSettingsStudio } from '../ExtensionSettingsStudio';
import { inspectZodObject } from '../SchemaForm';
import { buildPluginSettingsSections } from '../extensionSettingsSections';
import {
  DashboardWidgetPreview,
  WebsiteWidgetPreview,
  type PreviewPalette,
} from '../widgets/WidgetCardPreview';

interface CaptureJob {
  input: ComponentSnapshotInput;
  options?: { format?: 'webp' | 'png'; quality?: number };
  resolve: (record: ComponentSnapshotRecord | null) => void;
}

interface StageDimensions {
  width: number;
  height: number;
  background: string;
}

function getStageDimensions(
  input: ComponentSnapshotInput,
  kernel: ValdevraKernel
): StageDimensions {
  if (input.kind === 'website-theme') {
    const t = kernel.getThemeById(input.id) ?? kernel.getCatalogThemeEntry(input.id)?.theme;
    return {
      width: 1280,
      height: 720,
      background: t?.tokens.colors.background ?? input.palette?.background ?? '#ffffff',
    };
  }
  if (input.kind === 'dashboard-theme') {
    const dt =
      kernel.getDashboardThemeById(input.id) ??
      kernel.getDashboardThemeCatalog().find((e) => e.id === input.id)?.theme;
    return {
      width: 1280,
      height: 720,
      background: dt?.tokens.colors.background ?? input.palette?.background ?? '#f8fafc',
    };
  }
  if (input.kind === 'website-widget' || input.kind === 'dashboard-widget') {
    return {
      width: 720,
      height: 405,
      background: input.palette?.background ?? '#f8fafc',
    };
  }
  return {
    width: 1120,
    height: 630,
    background: '#f8fafc',
  };
}

function waitForNextFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
      } else {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  });
}

async function waitForImages(root: HTMLElement, timeoutMs = 1100): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;
  const pending = imgs.filter((img) => !img.complete);
  if (pending.length === 0) return;

  await Promise.race([
    Promise.all(
      pending.map(
        (img) =>
          new Promise<void>((res) => {
            img.addEventListener('load', () => res(), { once: true });
            img.addEventListener('error', () => res(), { once: true });
          })
      )
    ),
    new Promise<void>((res) => window.setTimeout(res, timeoutMs)),
  ]);
}

function WebsiteThemeStageView({
  kernel,
  snapshot,
  theme,
}: {
  kernel: ValdevraKernel;
  snapshot: KernelSnapshot;
  theme: ValdevraTheme;
}) {
  const fallbackTheme = kernel.getThemeById('valdevra-core-theme') ?? valdevraCoreTheme;
  const tokenStyles = kernel.getFrontendTokenStyles(theme.manifest.id);
  const defaults = (theme.customizerDefaults as Record<string, unknown> | undefined) ?? {};
  const customizer = {
    ...defaults,
    ...(snapshot.themeCustomizers[theme.manifest.id] ?? {}),
  };

  const templateProps: ValdevraThemeTemplateProps = {
    theme,
    customizer,
    siteSettings: snapshot.siteSettings,
    menus: snapshot.menus,
    entries: snapshot.entries,
    entry: undefined,
    contentTypes: snapshot.contentTypes,
    media: snapshot.media,
    blocks: snapshot.blocks,
    pathname: '/',
    locale: snapshot.siteSettings.defaultLocale ?? 'en',
    onNavigate: () => {},
    onChangeLocale: () => {},
    sanitizeHtml,
    sanitizeUrl,
  };

  const Shell = theme.templates.Shell ?? fallbackTheme.templates.Shell;
  const Home = theme.templates.Home ?? fallbackTheme.templates.Home;

  return (
    <div
      data-valdevra-surface="frontend"
      style={{
        ...tokenStyles,
        width: '1280px',
        height: '720px',
        overflow: 'hidden',
        backgroundColor: 'var(--valdevra-bg)',
        color: 'var(--valdevra-text)',
        fontFamily: 'var(--valdevra-font-body)',
      }}
    >
      <Shell {...templateProps}>
        <Home {...templateProps} />
      </Shell>
    </div>
  );
}

function DashboardThemeStageView({
  theme,
  snapshot,
}: {
  theme: ValdevraDashboardTheme;
  snapshot: KernelSnapshot;
}) {
  const c = theme.tokens.colors;
  const { navStyle, appearance, density, name, version, category } = theme.manifest;
  const isTopNav = navStyle === 'top-nav';
  const isDual = navStyle === 'dual-rail';
  const isCompact = navStyle === 'sidebar-compact';
  const isConsole = navStyle === 'command-console';
  const pad = density === 'compact' ? '18px' : density === 'spacious' ? '28px' : '22px';
  const radius = theme.tokens.radii.card || '0.625rem';

  const navItems = [
    { label: 'Dashboard', icon: LayoutDashboard, active: true },
    { label: 'Content', icon: FileText, active: false },
    { label: 'Media', icon: ImageIcon, active: false },
    { label: 'Catalog', icon: Store, active: false },
    { label: 'Themes', icon: Palette, active: false },
    { label: 'Plugins', icon: Puzzle, active: false },
    { label: 'Settings', icon: Settings, active: false },
  ];

  const publishedCount = snapshot.entries.filter((e) => e.status === 'published').length;
  const recentEntries = snapshot.entries.slice(0, 4);

  const cardStyle: React.CSSProperties = {
    backgroundColor: c.surface,
    borderColor: c.border,
    borderRadius: radius,
  };

  return (
    <div
      style={{
        width: '1280px',
        height: '720px',
        overflow: 'hidden',
        backgroundColor: c.background,
        color: c.text,
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
      className="flex flex-col"
    >
      {isTopNav ? (
        <header
          style={{
            backgroundColor: c.navBg,
            borderBottom: `1px solid ${c.navBorder}`,
            color: c.navText,
          }}
          className="flex h-14 shrink-0 items-center justify-between px-6"
        >
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2.5">
              <div
                style={{ backgroundColor: c.accent, color: c.accentText }}
                className="flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold"
              >
                V
              </div>
              <span className="text-sm font-bold" style={{ color: c.navText }}>
                {snapshot.siteSettings.siteTitle}
              </span>
            </div>
            <nav className="flex items-center gap-1.5">
              {navItems.slice(0, 6).map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    style={{
                      backgroundColor: item.active ? c.navActiveBg : 'transparent',
                      color: item.active ? c.navActiveText : c.navText,
                    }}
                    className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold"
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </nav>
          </div>
          <div
            style={{
              backgroundColor: c.surface,
              borderColor: c.border,
              color: c.textMuted,
            }}
            className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Search...</span>
          </div>
        </header>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {!isTopNav ? (
          <aside
            style={{
              backgroundColor: c.navBg,
              borderRight: `1px solid ${c.navBorder}`,
              color: c.navText,
              width: isCompact || isConsole ? '72px' : isDual ? '68px' : '232px',
            }}
            className="flex shrink-0 flex-col gap-2 p-3"
          >
            <div className="flex items-center gap-2.5 px-1.5 py-2">
              <div
                style={{ backgroundColor: c.accent, color: c.accentText }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
              >
                V
              </div>
              {!isCompact && !isConsole && !isDual ? (
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold" style={{ color: c.navText }}>
                    ValdevraCMS
                  </p>
                  <p className="truncate text-[10px] opacity-65" style={{ color: c.navText }}>
                    {category}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-2 flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    style={{
                      backgroundColor: item.active ? c.navActiveBg : 'transparent',
                      color: item.active ? c.navActiveText : c.navText,
                    }}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium ${
                      isCompact || isConsole || isDual ? 'justify-center' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCompact && !isConsole && !isDual ? <span>{item.label}</span> : null}
                  </div>
                );
              })}
            </div>
          </aside>
        ) : null}

        {isDual ? (
          <aside
            style={{
              backgroundColor: c.surface,
              borderRight: `1px solid ${c.border}`,
              width: '188px',
            }}
            className="flex shrink-0 flex-col gap-1.5 p-4"
          >
            <p
              className="mb-2 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: c.textMuted }}
            >
              Workspace
            </p>
            {['Overview', 'Editorial Queue', 'Analytics', 'Extensions', 'Preferences'].map(
              (sub, idx) => (
                <div
                  key={sub}
                  style={{
                    backgroundColor: idx === 0 ? c.surfaceMuted : 'transparent',
                    color: idx === 0 ? c.accent : c.textMuted,
                  }}
                  className="rounded-md px-3 py-2 text-xs font-semibold"
                >
                  {sub}
                </div>
              )
            )}
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          {!isTopNav ? (
            <header
              style={{
                backgroundColor: c.headerBg,
                borderBottom: `1px solid ${c.border}`,
              }}
              className="flex h-14 shrink-0 items-center justify-between px-6"
            >
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold" style={{ color: c.text }}>
                  {name}
                </span>
                <span
                  style={{
                    backgroundColor: c.surfaceMuted,
                    color: c.textMuted,
                    borderColor: c.border,
                  }}
                  className="rounded border px-2 py-0.5 font-mono text-[10px] font-semibold"
                >
                  {navStyle} · {appearance} · v{version}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div
                  style={{
                    backgroundColor: c.background,
                    borderColor: c.border,
                    color: c.textMuted,
                  }}
                  className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Command Palette (⌘K)</span>
                </div>
                <div
                  style={{ backgroundColor: c.accent, color: c.accentText }}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold"
                >
                  New Entry
                </div>
              </div>
            </header>
          ) : null}

          <main style={{ padding: pad }} className="flex flex-1 flex-col gap-5 overflow-hidden">
            <div className="flex items-end justify-between">
              <div>
                <h1 className="text-xl font-bold tracking-tight" style={{ color: c.text }}>
                  Editorial Overview
                </h1>
                <p className="mt-0.5 text-xs" style={{ color: c.textMuted }}>
                  {theme.manifest.description}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  style={{
                    backgroundColor: c.surface,
                    borderColor: c.border,
                    color: c.text,
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold"
                >
                  <ShieldCheck className="h-3.5 w-3.5" style={{ color: c.accent }} aria-hidden="true" />
                  {density} density
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-4">
              {[
                { label: 'Total Entries', value: snapshot.entries.length, icon: FileText, highlight: true },
                { label: 'Published', value: publishedCount, icon: FolderOpen, highlight: false },
                { label: 'Active Plugins', value: snapshot.enabledPlugins.length, icon: Plug, highlight: false },
                { label: 'Media Assets', value: snapshot.media.length, icon: ImageIcon, highlight: false },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="border p-4" style={cardStyle}>
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wide"
                        style={{ color: c.textMuted }}
                      >
                        {stat.label}
                      </span>
                      <Icon
                        className="h-4 w-4"
                        style={{ color: stat.highlight ? c.accent : c.textMuted }}
                        aria-hidden="true"
                      />
                    </div>
                    <p
                      className="mt-2 font-mono text-3xl font-bold tabular-nums"
                      style={{ color: stat.highlight ? c.accent : c.text }}
                    >
                      {stat.value}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
              <div className="col-span-7 flex flex-col border p-5" style={cardStyle}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4" style={{ color: c.accent }} aria-hidden="true" />
                    <h2 className="text-sm font-bold" style={{ color: c.text }}>
                      Publishing Pulse
                    </h2>
                  </div>
                  <span className="font-mono text-[11px]" style={{ color: c.textMuted }}>
                    Last 12 cycles
                  </span>
                </div>
                <div className="mt-6 flex flex-1 items-end gap-3 px-1 pb-1">
                  {[36, 54, 42, 72, 58, 86, 66, 94, 78, 62, 88, 96].map((pct, i) => (
                    <div key={i} className="flex h-full flex-1 items-end">
                      <div
                        style={{
                          height: `${pct}%`,
                          backgroundColor: i >= 9 ? c.accent : c.surfaceMuted,
                          border: `1px solid ${i >= 9 ? c.accent : c.border}`,
                          borderRadius: '6px 6px 2px 2px',
                        }}
                        className="w-full"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="col-span-5 flex flex-col border p-5" style={cardStyle}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4" style={{ color: c.accent }} aria-hidden="true" />
                    <h2 className="text-sm font-bold" style={{ color: c.text }}>
                      Recent Content
                    </h2>
                  </div>
                  <span className="font-mono text-[11px]" style={{ color: c.accent }}>
                    Live
                  </span>
                </div>
                <div className="mt-4 flex flex-1 flex-col gap-2.5 overflow-hidden">
                  {recentEntries.map((entry) => (
                    <div
                      key={entry.id}
                      style={{
                        backgroundColor: c.background,
                        borderColor: c.border,
                      }}
                      className="flex items-center justify-between gap-3 rounded-md border px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold" style={{ color: c.text }}>
                          {entry.title}
                        </p>
                        <p className="truncate font-mono text-[10px]" style={{ color: c.textMuted }}>
                          {entry.typeId} · {entry.slug}
                        </p>
                      </div>
                      <span
                        style={{
                          backgroundColor: entry.status === 'published' ? c.accent : c.surfaceMuted,
                          color: entry.status === 'published' ? c.accentText : c.textMuted,
                        }}
                        className="shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold capitalize"
                      >
                        {entry.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

function PluginSettingsStageView({
  kernel,
  snapshot,
  plugin,
  category,
}: {
  kernel: ValdevraKernel;
  snapshot: KernelSnapshot;
  plugin: ValdevraPlugin;
  category?: string;
}) {
  const settingsConfig = kernel.getPluginSettingsConfig(plugin.manifest.id);
  const settingsValues =
    (snapshot.pluginSettings?.[plugin.manifest.id] as Record<string, unknown> | undefined) ??
    kernel.getPluginSettingsValues(plugin.manifest.id) ??
    {};
  const isCore = Boolean(plugin.manifest.isCoreModule || plugin.manifest.isCoreSdkPlugin);
  const isActive = isCore || snapshot.enabledPlugins.includes(plugin.manifest.id);

  const fields = settingsConfig?.schema ? inspectZodObject(settingsConfig.schema) : [];
  const sections = buildPluginSettingsSections(
    plugin.manifest.id,
    fields.map((f) => f.key),
    { includeManifestPanel: true }
  );
  const firstSettingsSection =
    sections.find((s) => !s.specialPanel && s.fieldKeys.length > 0)?.id ??
    sections[0]?.id;

  return (
    <div
      style={{ width: '1120px', height: '630px', overflow: 'hidden' }}
      className="flex flex-col bg-slate-50 p-5"
    >
      <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-200 pb-3.5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-xl font-bold tracking-tight text-slate-900">
              {plugin.manifest.name}
            </h1>
            <span
              className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                isCore
                  ? 'border-sky-200 bg-sky-50 text-sky-800'
                  : isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {isCore ? 'Core Module' : isActive ? 'Active' : 'Settings Preview'}
            </span>
            {category ? (
              <span className="shrink-0 rounded bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                {category}
              </span>
            ) : null}
          </div>
          <p className="truncate text-xs text-slate-600">{plugin.manifest.description}</p>
        </div>
        <div className="shrink-0 text-right font-mono text-[11px] text-slate-500">
          <p>{plugin.manifest.id}</p>
          <p>v{plugin.manifest.version} · API {plugin.manifest.apiVersion}</p>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <PluginSettingsStudio
          plugin={plugin}
          settingsSchema={settingsConfig?.schema}
          settingsValues={settingsValues}
          settingsDefaults={settingsConfig?.defaults as Record<string, unknown> | undefined}
          canManage
          isActive={isActive}
          isCore={isCore}
          inAccount
          fullPage
          initialSectionId={firstSettingsSection}
          onSave={() => {}}
        />
      </div>
    </div>
  );
}

function WidgetStageView({
  input,
  kernel,
  snapshot,
}: {
  input: ComponentSnapshotInput;
  kernel: ValdevraKernel;
  snapshot: KernelSnapshot;
}) {
  const isDash = input.kind === 'dashboard-widget';
  const dashWidget = isDash
    ? DASHBOARD_WIDGET_CATALOG.find((w) => w.id === input.id)
    : undefined;
  const siteWidget = !isDash
    ? WEBSITE_WIDGET_CATALOG.find((w) => w.id === input.id)
    : undefined;

  const activeSite = kernel.getThemeById(snapshot.activeThemeId) ?? kernel.getActiveTheme();
  const activeDash =
    kernel.getDashboardThemeById(snapshot.activeDashboardThemeId) ??
    kernel.getActiveDashboardTheme();
  const sourceTheme = isDash ? activeDash : activeSite;

  const palette: PreviewPalette = {
    background: input.palette?.background ?? sourceTheme.tokens.colors.background,
    surface: input.palette?.surface ?? sourceTheme.tokens.colors.surface,
    surfaceMuted: input.palette?.surfaceMuted ?? sourceTheme.tokens.colors.surfaceMuted,
    text: input.palette?.text ?? sourceTheme.tokens.colors.text,
    textMuted: input.palette?.textMuted ?? sourceTheme.tokens.colors.textMuted,
    border: input.palette?.border ?? sourceTheme.tokens.colors.border,
    accent: input.palette?.accent ?? sourceTheme.tokens.colors.accent,
    accentText: input.palette?.accentText ?? sourceTheme.tokens.colors.accentText,
    cardRadius: input.palette?.cardRadius ?? sourceTheme.tokens.radii.card,
    displayFont: !isDash ? activeSite.tokens.typography.displayFont : undefined,
  };

  return (
    <div
      style={{
        width: '720px',
        height: '405px',
        overflow: 'hidden',
        backgroundColor: palette.background,
        color: palette.text,
      }}
      className="flex flex-col justify-between p-7"
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span
            className="font-mono text-[11px] font-bold uppercase tracking-wider"
            style={{ color: palette.accent }}
          >
            {isDash ? 'Dashboard Widget' : 'Website Widget'} · {input.category ?? 'UI'}
          </span>
          {input.badge ? (
            <span
              className="rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase"
              style={{
                borderColor: palette.border,
                backgroundColor: palette.surface,
                color: palette.textMuted,
              }}
            >
              {input.badge}
            </span>
          ) : null}
        </div>
        <h2
          className="truncate text-2xl font-bold tracking-tight"
          style={{ color: palette.text, fontFamily: palette.displayFont }}
        >
          {input.title}
        </h2>
        <p className="truncate text-xs" style={{ color: palette.textMuted }}>
          {input.description}
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center py-3">
        <div className="w-full" style={{ transform: 'scale(1.22)', transformOrigin: 'center', maxWidth: '520px' }}>
          {isDash && dashWidget ? (
            <DashboardWidgetPreview kind={dashWidget.previewKind} palette={palette} />
          ) : !isDash && siteWidget ? (
            <WebsiteWidgetPreview kind={siteWidget.previewKind} palette={palette} />
          ) : (
            <div
              className="h-32 w-full rounded-md border p-4 text-xs"
              style={{
                backgroundColor: palette.surface,
                borderColor: palette.border,
                color: palette.textMuted,
              }}
            >
              {input.description}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between pt-1 font-mono text-[10px]" style={{ color: palette.textMuted }}>
        <div className="flex items-center gap-1.5">
          {[palette.background, palette.surface, palette.accent, palette.text].map((col, idx) => (
            <span
              key={idx}
              className="inline-block h-3 w-4 rounded-xs border"
              style={{ backgroundColor: col, borderColor: palette.border }}
            />
          ))}
        </div>
        <span>Styled with {input.themeName ?? sourceTheme.manifest.name}</span>
      </div>
    </div>
  );
}

/**
 * Off-screen live React rendering stage that captures REAL pixel screenshots of:
 * - Website Themes (exact live Shell + Home layout)
 * - Dashboard Themes (exact nav style, palette, density, and dashboard widgets)
 * - Plugins / Dashboard Plugins / Core Modules (exact live PluginSettingsStudio UI)
 * - Website & Dashboard Widgets (exact themed WidgetCardPreview UI)
 */
export function SnapshotRenderStage() {
  const { kernel, snapshot } = useValdevraStore();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const queueRef = useRef<CaptureJob[]>([]);
  const processingRef = useRef(false);
  const activeJobRef = useRef<CaptureJob | null>(null);
  const [activeJob, setActiveJob] = useState<CaptureJob | null>(null);

  const kernelRef = useRef(kernel);
  const snapshotRef = useRef(snapshot);
  useEffect(() => {
    kernelRef.current = kernel;
    snapshotRef.current = snapshot;
  }, [kernel, snapshot]);

  const pumpQueue = useCallback(() => {
    if (processingRef.current) return;
    const next = queueRef.current.shift();
    if (!next) return;
    processingRef.current = true;
    activeJobRef.current = next;
    setActiveJob(next);
  }, []);

  useEffect(() => {
    const queue = queueRef.current;
    const unregister = registerLiveSnapshotProvider((input, options) => {
      return new Promise<ComponentSnapshotRecord | null>((resolve) => {
        queue.push({ input, options, resolve });
        pumpQueue();
      });
    });
    return () => {
      unregister();
      const pending = queue.splice(0, queue.length);
      for (const job of pending) {
        job.resolve(null);
      }
      if (activeJobRef.current) {
        activeJobRef.current.resolve(null);
        activeJobRef.current = null;
      }
      processingRef.current = false;
    };
  }, [pumpQueue]);

  useEffect(() => {
    if (!activeJob) return;
    let cancelled = false;

    const runCapture = async () => {
      const currentKernel = kernelRef.current;
      const node = stageRef.current;
      if (!currentKernel || !node) {
        return null;
      }

      const dims = getStageDimensions(activeJob.input, currentKernel);
      await waitForNextFrames(3);
      await waitForImages(node, 1100);
      await new Promise<void>((res) => window.setTimeout(res, 40));
      if (cancelled) return null;

      try {
        const { domToCanvas } = await import('modern-screenshot');
        const scale = Math.min(1, 960 / dims.width);
        const capturedCanvas = await domToCanvas(node, {
          width: dims.width,
          height: dims.height,
          scale,
          backgroundColor: dims.background,
          font: false,
          timeout: 3000,
          filter: (el) => {
            if (el instanceof HTMLElement && el.dataset?.snapshotIgnore === 'true') {
              return false;
            }
            return true;
          },
          features: {
            restoreScrollPosition: false,
          },
          fetch: {
            requestInit: { mode: 'cors' },
          },
        });

        const encoded = encodeCanvasToSnapshotDataUrl(
          capturedCanvas,
          dims.background,
          activeJob.options
        );
        if (!encoded) return null;

        return saveComponentSnapshot({
          key: buildSnapshotKey(activeJob.input.kind, activeJob.input.id),
          kind: activeJob.input.kind,
          id: activeJob.input.id,
          title: activeJob.input.title,
          dataUrl: encoded.dataUrl,
          mimeType: encoded.mimeType,
          width: encoded.width,
          height: encoded.height,
          sizeBytes: encoded.sizeBytes,
          source: 'live-dom',
          themeLabel: activeJob.input.themeName,
          capturedAt: new Date().toISOString(),
          renderVersion: REAL_DOM_SNAPSHOT_VERSION,
        });
      } catch {
        return null;
      }
    };

    void runCapture().then((record) => {
      if (cancelled) return;
      const doneJob = activeJob;
      activeJobRef.current = null;
      doneJob.resolve(record);
      processingRef.current = false;
      setActiveJob(null);
      window.setTimeout(pumpQueue, 10);
    });

    return () => {
      cancelled = true;
    };
  }, [activeJob, pumpQueue]);

  if (!activeJob || !kernel || !snapshot) return null;

  const { input } = activeJob;
  const dims = getStageDimensions(input, kernel);

  let content: React.ReactNode = null;
  if (input.kind === 'website-theme') {
    const theme = kernel.getThemeById(input.id) ?? kernel.getCatalogThemeEntry(input.id)?.theme;
    if (theme) {
      content = <WebsiteThemeStageView kernel={kernel} snapshot={snapshot} theme={theme} />;
    }
  } else if (input.kind === 'dashboard-theme') {
    const dt =
      kernel.getDashboardThemeById(input.id) ??
      kernel.getDashboardThemeCatalog().find((e) => e.id === input.id)?.theme;
    if (dt) {
      content = <DashboardThemeStageView theme={dt} snapshot={snapshot} />;
    }
  } else if (input.kind === 'website-widget' || input.kind === 'dashboard-widget') {
    content = <WidgetStageView input={input} kernel={kernel} snapshot={snapshot} />;
  } else {
    const plugin =
      kernel.getPluginById(input.id) ??
      kernel.getCatalogPluginEntry(input.id)?.plugin ??
      kernel.getCorePluginCatalog().find((e) => e.id === input.id)?.plugin;
    if (plugin) {
      content = (
        <PluginSettingsStageView
          kernel={kernel}
          snapshot={snapshot}
          plugin={plugin}
          category={input.category}
        />
      );
    }
  }

  if (!content) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="snapshot-render-stage"
      style={{
        position: 'fixed',
        left: '-12000px',
        top: '0px',
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: -1,
        opacity: 1,
      }}
    >
      <div
        ref={stageRef}
        style={{
          width: `${dims.width}px`,
          height: `${dims.height}px`,
          overflow: 'hidden',
          backgroundColor: dims.background,
        }}
      >
        <ValdevraErrorBoundary
          sourceLabel={`Snapshot stage: ${input.id}`}
          fallback={<div style={{ width: dims.width, height: dims.height }} />}
        >
          {content}
        </ValdevraErrorBoundary>
      </div>
    </div>
  );
}
