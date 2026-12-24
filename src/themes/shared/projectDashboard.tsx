import React, { createContext, useContext, useMemo } from 'react';
import { LayoutDashboard } from '@/src/valdevra/iconsReact';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import {
  DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
  getDefaultDashboardHrefForSettings,
  resolveThemeProjectDashboardSettings,
  resolveThemeProjectHref,
  type ThemeProjectDashboardSettings,
} from './projectDashboardLogic';

export interface ThemeProjectContextValue {
  projectId: string;
  projectName?: string;
  dashboardHref: string;
  settings: ThemeProjectDashboardSettings;
  resolveAdminHref: (rawHref?: string | null) => string;
  navigateToProject: (rawHref?: string | null) => void;
}

const DEFAULT_CONTEXT: ThemeProjectContextValue = {
  projectId: 'project-default',
  projectName: undefined,
  dashboardHref: '/admin/projects/project-default',
  settings: DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
  resolveAdminHref: (rawHref) => resolveThemeProjectHref('project-default', rawHref),
  navigateToProject: (rawHref) =>
    navigateValdevra(resolveThemeProjectHref('project-default', rawHref)),
};

const ThemeProjectContext = createContext<ThemeProjectContextValue>(DEFAULT_CONTEXT);

export interface ThemeProjectProviderProps {
  projectId: string;
  projectName?: string;
  customizer?: Record<string, unknown> | null;
  onNavigate?: (href: string) => void;
  children: React.ReactNode;
}

export function ThemeProjectProvider({
  projectId,
  projectName,
  customizer,
  onNavigate,
  children,
}: ThemeProjectProviderProps) {
  const value = useMemo<ThemeProjectContextValue>(() => {
    const safeProjectId = (projectId || '').trim() || 'project-default';
    const settings = resolveThemeProjectDashboardSettings(customizer);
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
      resolveAdminHref,
      navigateToProject,
    };
  }, [projectId, projectName, customizer, onNavigate]);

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
 * Shared, uniform "Project Dashboard" button rendered identically across all
 * Valdevra frontend themes. Always targets `/admin/projects/:projectId` (or a
 * strictly scoped sub-route of the owning project), never Studio root or
 * another project.
 */
export function ProjectDashboardButton({
  className = '',
  compact = false,
  iconOnly = false,
  fullWidth = false,
  forceVisible = false,
  labelOverride,
  targetHref,
  onClickBeforeNavigate,
}: ProjectDashboardButtonProps) {
  const ctx = useThemeProjectContext();

  if (!forceVisible && !ctx.settings.enabled) {
    return null;
  }

  const href = targetHref ? ctx.resolveAdminHref(targetHref) : ctx.dashboardHref;
  const baseLabel = (labelOverride ?? ctx.settings.label).trim() || 'Project Dashboard';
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
            backgroundColor: 'color-mix(in srgb, var(--valdevra-text, #0f172a) 7%, transparent)',
            color: 'var(--valdevra-text, #0f172a)',
            borderColor: 'transparent',
            borderRadius: 'var(--valdevra-radius-button, 0.5rem)',
          }
        : {
            backgroundColor: 'var(--valdevra-surface, #ffffff)',
            color: 'var(--valdevra-text, #0f172a)',
            borderColor: 'var(--valdevra-border, rgba(148, 163, 184, 0.45))',
            borderRadius: 'var(--valdevra-radius-button, 0.5rem)',
          };

  const sizeClass = iconOnly
    ? 'h-9 w-9 justify-center p-0'
    : compact
      ? 'h-8 px-2.5 text-[11px]'
      : 'h-9 px-3 text-xs';

  const hasCustomDisplay = /\b(hidden|block|flex|grid)\b/.test(className);
  const displayClass = hasCustomDisplay ? '' : 'inline-flex';

  return (
    <a
      href={href}
      title={ariaLabel}
      aria-label={ariaLabel}
      data-testid="theme-project-dashboard-btn"
      data-project-id={ctx.projectId}
      data-variant={ctx.settings.variant}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
        onClickBeforeNavigate?.();
        ctx.navigateToProject(href);
      }}
      style={variantStyle}
      className={`${displayClass} items-center gap-1.5 border font-semibold leading-none whitespace-nowrap shrink-0 transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 ${sizeClass} ${fullWidth ? 'w-full justify-center' : ''} ${className}`}
    >
      <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {iconOnly ? null : <span className="truncate max-w-[14rem]">{displayLabel}</span>}
    </a>
  );
}
