import React, { createContext, useContext, useMemo } from 'react';
import { LayoutDashboard } from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import {
  DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
  getDefaultDashboardHrefForSettings,
  resolveEffectiveDashboardSettings,
  resolveThemeProjectHref,
  type ReturnToProjectPluginConfigInput,
  type ThemeProjectDashboardSettings,
} from './projectDashboardLogic';

export interface ThemeProjectContextValue {
  projectId: string;
  projectName?: string;
  dashboardHref: string;
  settings: ThemeProjectDashboardSettings;
  canAccessDashboard: boolean;
  enforceTopRightOverlay: boolean;
  resolveAdminHref: (rawHref?: string | null) => string;
  navigateToProject: (rawHref?: string | null) => void;
}

const DEFAULT_CONTEXT: ThemeProjectContextValue = {
  projectId: 'project-default',
  projectName: undefined,
  dashboardHref: '/admin/projects/project-default',
  settings: DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
  canAccessDashboard: true,
  enforceTopRightOverlay: false,
  resolveAdminHref: (rawHref) => resolveThemeProjectHref('project-default', rawHref),
  navigateToProject: (rawHref) =>
    navigateValdevra(resolveThemeProjectHref('project-default', rawHref)),
};

const ThemeProjectContext = createContext<ThemeProjectContextValue>(DEFAULT_CONTEXT);

export interface ThemeProjectProviderProps {
  projectId: string;
  projectName?: string;
  customizer?: Record<string, unknown> | null;
  pluginConfig?: ReturnToProjectPluginConfigInput | null;
  canAccessDashboard?: boolean;
  enforceTopRightOverlay?: boolean;
  onNavigate?: (href: string) => void;
  children: React.ReactNode;
}

export function ThemeProjectProvider({
  projectId,
  projectName,
  customizer,
  pluginConfig,
  canAccessDashboard = true,
  enforceTopRightOverlay = false,
  onNavigate,
  children,
}: ThemeProjectProviderProps) {
  const value = useMemo<ThemeProjectContextValue>(() => {
    const safeProjectId = (projectId || '').trim() || 'project-default';
    const settings = resolveEffectiveDashboardSettings(customizer, pluginConfig);
    const dashboardHref = getDefaultDashboardHrefForSettings(safeProjectId, settings);
    const resolveAdminHref = (rawHref?: string | null) =>
      resolveThemeProjectHref(safeProjectId, rawHref);
    const navigateToProject = (rawHref?: string | null) => {
      const target = rawHref ? resolveThemeProjectHref(safeProjectId, rawHref) : dashboardHref;
      if (onNavigate) {
        onNavigate(target);
      } else {
        navigateValdevra(target);
      }
    };
    return {
      projectId: safeProjectId,
      projectName,
      dashboardHref,
      settings,
      canAccessDashboard,
      enforceTopRightOverlay,
      resolveAdminHref,
      navigateToProject,
    };
  }, [
    projectId,
    projectName,
    customizer,
    pluginConfig,
    canAccessDashboard,
    enforceTopRightOverlay,
    onNavigate,
  ]);

  return (
    <ThemeProjectContext.Provider value={value}>{children}</ThemeProjectContext.Provider>
  );
}

export function useThemeProjectContext(): ThemeProjectContextValue {
  return useContext(ThemeProjectContext);
}

export interface ProjectDashboardButtonProps {
  className?: string;
  /** Compact padding for tight docks or toolbars. */
  compact?: boolean;
  /** Icon-only square trigger (used in narrow icon rails). */
  iconOnly?: boolean;
  /** Stretch to full container width (used in mobile drawers). */
  fullWidth?: boolean;
  /** Render as the fixed top-right overlay button enforced by Return to Project plugin. */
  floating?: boolean;
  /** Show even if the theme's toggle hides the header button (used in recovery/inactive states). */
  forceVisible?: boolean;
  /** Optional override text label. */
  labelOverride?: string;
  /** Optional sub-path within the owning project (never escapes to Studio or another project). */
  targetHref?: string;
  /** Runs before navigation (e.g., closing a mobile menu drawer). */
  onClickBeforeNavigate?: () => void;
}

/**
 * Shared, uniform "Return to Project Dashboard" button across all Valdevra
 * frontend themes. Strictly hidden from users without project dashboard rights
 * and always targets `/admin/projects/:projectId` (never Studio root or another project).
 */
export function ProjectDashboardButton({
  className = '',
  compact = false,
  iconOnly = false,
  fullWidth = false,
  floating = false,
  forceVisible = false,
  labelOverride,
  targetHref,
  onClickBeforeNavigate,
}: ProjectDashboardButtonProps) {
  const ctx = useThemeProjectContext();

  // Strict RBAC guard: only users with rights to go to this project dashboard see this button.
  if (!ctx.canAccessDashboard) {
    return null;
  }

  if (!forceVisible) {
    if (!ctx.settings.enabled) {
      return null;
    }
    if (floating) {
      // Only show the floating top-right button when enforced placement includes top-right.
      if (!ctx.enforceTopRightOverlay) return null;
      if (ctx.settings.placement === 'header') return null;
    } else if (ctx.enforceTopRightOverlay && ctx.settings.placement === 'top-right') {
      // Avoid duplicate header buttons when the plugin enforces the single top-right corner button.
      return null;
    }
  }

  const href = targetHref ? ctx.resolveAdminHref(targetHref) : ctx.dashboardHref;
  const effectiveIconOnly = iconOnly || ctx.settings.iconOnly;
  const effectiveSize = compact ? 'xs' : ctx.settings.size;
  const baseLabel = (labelOverride ?? ctx.settings.label).trim() || 'Dashboard';
  const displayLabel =
    ctx.settings.showProjectName && ctx.projectName && !labelOverride
      ? `${baseLabel} · ${ctx.projectName}`
      : baseLabel;

  const ariaLabel = ctx.projectName
    ? `Go back to ${ctx.projectName} project dashboard`
    : `Go back to ${baseLabel}`;

  const variantStyle: React.CSSProperties =
    ctx.settings.variant === 'solid'
      ? {
          backgroundColor: 'var(--valdevra-accent, #0f172a)',
          color: 'var(--valdevra-accent-text, #ffffff)',
          borderColor: 'transparent',
          borderRadius: 'var(--valdevra-radius-button, 0.5rem)',
        }
      : ctx.settings.variant === 'subtle'
        ? {
            backgroundColor: floating
              ? 'color-mix(in srgb, var(--valdevra-surface, #0f172a) 82%, transparent)'
              : 'color-mix(in srgb, var(--valdevra-text, #0f172a) 7%, transparent)',
            color: 'var(--valdevra-text, #0f172a)',
            borderColor: floating ? 'var(--valdevra-border, rgba(148, 163, 184, 0.35))' : 'transparent',
            borderRadius: 'var(--valdevra-radius-button, 0.5rem)',
          }
        : {
            backgroundColor: 'var(--valdevra-surface, #ffffff)',
            color: 'var(--valdevra-text, #0f172a)',
            borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.45))',
            borderRadius: 'var(--valdevra-radius-button, 0.5rem)',
          };

  const sizeClass = effectiveIconOnly
    ? effectiveSize === 'xs'
      ? 'h-7 w-7 justify-center p-0'
      : effectiveSize === 'md'
        ? 'h-9 w-9 justify-center p-0'
        : 'h-8 w-8 justify-center p-0'
    : effectiveSize === 'xs'
      ? 'h-7 px-2 text-[11px]'
      : effectiveSize === 'md'
        ? 'h-9 px-3 text-xs'
        : 'h-8 px-2.5 text-[11px]';

  const iconClass = effectiveSize === 'xs' ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0';

  const hasCustomDisplay = /\b(hidden|block|flex|grid)\b/.test(className);
  const displayClass = hasCustomDisplay ? '' : 'inline-flex';

  const positionStyle: React.CSSProperties = floating
    ? ({
        position: 'fixed',
        '--rtp-top': `${ctx.settings.offsetTopPx}px`,
        '--rtp-right': `${ctx.settings.offsetRightPx}px`,
        zIndex: 45,
        backdropFilter: 'blur(8px)',
        boxShadow: '0 4px 14px rgba(15, 23, 42, 0.16)',
      } as React.CSSProperties)
    : {};

  return (
    <a
      href={href}
      title={ariaLabel}
      aria-label={ariaLabel}
      data-testid={floating ? 'return-to-project-floating-btn' : 'theme-project-dashboard-btn'}
      data-project-id={ctx.projectId}
      data-variant={ctx.settings.variant}
      data-placement={floating ? 'top-right' : ctx.settings.placement}
      data-size={effectiveSize}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
        onClickBeforeNavigate?.();
        ctx.navigateToProject(href);
      }}
      style={{ ...variantStyle, ...positionStyle }}
      className={`${displayClass} ${floating ? 'rtp-floating-btn' : ''} items-center gap-1.5 border font-semibold leading-none whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 ${sizeClass} ${fullWidth ? 'w-full justify-center' : ''} ${className}`}
    >
      <LayoutDashboard className={iconClass} aria-hidden="true" />
      {effectiveIconOnly ? null : <span className="truncate max-w-[14rem]">{displayLabel}</span>}
    </a>
  );
}
