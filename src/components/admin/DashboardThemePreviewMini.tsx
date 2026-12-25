import React from 'react';
import type { ValdevraDashboardTheme } from '@cmsvaldevra/sdk';

interface DashboardThemePreviewMiniProps {
  theme: ValdevraDashboardTheme;
  active?: boolean;
  fillContainer?: boolean;
}

export function DashboardThemePreviewMini({
  theme,
  active = false,
  fillContainer = false,
}: DashboardThemePreviewMiniProps) {
  const { navStyle, appearance } = theme.manifest;
  const c = theme.tokens.colors;
  const isTopNav = navStyle === 'top-nav';
  const isDual = navStyle === 'dual-rail';
  const isCompact = navStyle === 'sidebar-compact' || navStyle === 'command-console';

  return (
    <div
      aria-hidden="true"
      className={`relative w-full overflow-hidden rounded-md border ${
        fillContainer ? 'h-full min-h-24' : 'h-24'
      } ${
        active ? 'ring-2 ring-emerald-500 border-emerald-400' : 'border-slate-200'
      }`}
      style={{ backgroundColor: c.background }}
    >
      {isTopNav ? (
        <div className="flex h-full flex-col">
          <div
            className="flex h-5 items-center justify-between px-2"
            style={{ backgroundColor: c.navBg, borderBottom: `1px solid ${c.navBorder}` }}
          >
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-6 rounded-sm" style={{ backgroundColor: c.accent }} />
              <span className="h-1.5 w-4 rounded-sm opacity-60" style={{ backgroundColor: c.navText }} />
              <span className="h-1.5 w-4 rounded-sm opacity-60" style={{ backgroundColor: c.navText }} />
              <span className="h-1.5 w-4 rounded-sm opacity-60" style={{ backgroundColor: c.navText }} />
            </div>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.accent }} />
          </div>
          <div className="grid flex-1 grid-cols-3 grid-rows-[auto_1fr] gap-1.5 p-2">
            <div className="col-span-3 h-4 rounded-sm border" style={{ backgroundColor: c.surface, borderColor: c.border }} />
            <div className="h-full rounded-sm border" style={{ backgroundColor: c.surface, borderColor: c.border }} />
            <div className="h-full rounded-sm border" style={{ backgroundColor: c.surface, borderColor: c.border }} />
            <div className="h-full rounded-sm border" style={{ backgroundColor: c.surface, borderColor: c.border }} />
          </div>
        </div>
      ) : (
        <div className="flex h-full">
          {/* Primary Rail */}
          <div
            className={`${isCompact ? 'w-5' : isDual ? 'w-8' : 'w-12'} shrink-0 flex flex-col gap-1 p-1.5`}
            style={{ backgroundColor: c.navBg, borderRight: `1px solid ${c.navBorder}` }}
          >
            <span className="h-1.5 w-full rounded-sm" style={{ backgroundColor: c.accent }} />
            <span className="h-1 w-full rounded-sm opacity-75" style={{ backgroundColor: c.navText }} />
            <span className="h-1 w-3/4 rounded-sm opacity-45" style={{ backgroundColor: c.navText }} />
            <span className="h-1 w-full rounded-sm opacity-45" style={{ backgroundColor: c.navText }} />
            <span className="mt-auto h-1 w-2/3 rounded-sm opacity-35" style={{ backgroundColor: c.navText }} />
          </div>

          {/* Secondary Rail for Dual-Rail Enterprise */}
          {isDual ? (
            <div
              className="w-9 shrink-0 flex flex-col gap-1 p-1.5"
              style={{ backgroundColor: c.surface, borderRight: `1px solid ${c.border}` }}
            >
              <span className="h-1.5 w-4/5 rounded-sm" style={{ backgroundColor: c.text }} />
              <span className="h-1 w-full rounded-sm opacity-50" style={{ backgroundColor: c.accent }} />
              <span className="h-1 w-3/4 rounded-sm opacity-35" style={{ backgroundColor: c.textMuted }} />
              <span className="h-1 w-5/6 rounded-sm opacity-35" style={{ backgroundColor: c.textMuted }} />
            </div>
          ) : null}

          {/* Main Area */}
          <div className="flex flex-1 flex-col min-w-0">
            <div
              className="flex h-4 items-center justify-between px-2"
              style={{ backgroundColor: c.headerBg, borderBottom: `1px solid ${c.border}` }}
            >
              <span className="h-1 w-10 rounded-sm opacity-50" style={{ backgroundColor: c.textMuted }} />
              <span className="h-1.5 w-5 rounded-sm" style={{ backgroundColor: c.accent }} />
            </div>
            <div className="flex-1 grid grid-cols-2 grid-rows-[auto_1fr] gap-1.5 p-2">
              <div
                className="col-span-2 h-4 rounded-sm border flex items-center gap-1 px-1"
                style={{ backgroundColor: c.surface, borderColor: c.border }}
              >
                <span className="h-1.5 w-4 rounded-sm" style={{ backgroundColor: c.accent }} />
                <span className="h-1 w-6 rounded-sm opacity-40" style={{ backgroundColor: c.textMuted }} />
              </div>
              <div className="rounded-sm border" style={{ backgroundColor: c.surface, borderColor: c.border }} />
              <div className="rounded-sm border" style={{ backgroundColor: c.surface, borderColor: c.border }} />
            </div>
          </div>
        </div>
      )}

      <span
        className="absolute bottom-1 right-1.5 rounded px-1 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide"
        style={{
          backgroundColor: appearance === 'dark' ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.9)',
          color: appearance === 'dark' ? '#e2e8f0' : '#0f172a',
          border: `1px solid ${c.border}`,
        }}
      >
        {navStyle.replace('sidebar-', '').replace('command-', '')} · {appearance}
      </span>
    </div>
  );
}
