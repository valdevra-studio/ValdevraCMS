import { useSyncExternalStore } from 'react';
import { getScopedStorageId } from '@/src/valdevra/navigationScope';
import {
  DEFAULT_LOADING_PAGE_SETTINGS,
  SPINNER_STYLE_IDS,
  type LoadingPageSettings,
  type SpinnerStyleId,
} from './settings';

export const LOADING_PAGE_STORAGE_KEY = 'valdevra:loading-page:v1';

export function getLoadingPageStorageKey(projectId?: string | null): string {
  return `${LOADING_PAGE_STORAGE_KEY}:${getScopedStorageId(projectId)}`;
}

export type LoadingPageScope =
  | 'initial-boot'
  | 'boot'
  | 'admin-studio'
  | 'workspace'
  | 'frontend'
  | 'hydration'
  | 'inline';

export interface LoadingPageRuntimeState {
  active: boolean;
  settings: LoadingPageSettings;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

function sanitizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function sanitizeString(value: unknown, fallback: string, maxLen = 180): string {
  return typeof value === 'string' ? value.slice(0, maxLen) : fallback;
}

export function normalizeLoadingPageSettings(raw: unknown): LoadingPageSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_LOADING_PAGE_SETTINGS;

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : d.enabled,
    spinnerStyle: sanitizeEnum<SpinnerStyleId>(src.spinnerStyle, SPINNER_STYLE_IDS, d.spinnerStyle),
    sizePx: clampNumber(src.sizePx, 14, 96, d.sizePx),
    strokeWidth: clampNumber(src.strokeWidth, 1.5, 8, d.strokeWidth),
    color: sanitizeHex(src.color, d.color),
    trackMode: sanitizeEnum(src.trackMode, ['transparent', 'subtle', 'tinted'] as const, d.trackMode),
    trackOpacity: clampNumber(src.trackOpacity, 0, 0.4, d.trackOpacity),
    speedMs: clampNumber(src.speedMs, 350, 2400, d.speedMs),
    showText: typeof src.showText === 'boolean' ? src.showText : d.showText,
    loadingText: sanitizeString(src.loadingText, d.loadingText, 120),
    subtitleText: sanitizeString(src.subtitleText, d.subtitleText, 200),
    textPosition: sanitizeEnum(src.textPosition, ['bottom', 'right'] as const, d.textPosition),
    textSize: sanitizeEnum(src.textSize, ['xs', 'sm', 'base'] as const, d.textSize),
    textColor: sanitizeHex(src.textColor, d.textColor),
    backdropMode: sanitizeEnum(
      src.backdropMode,
      ['transparent', 'subtle', 'blur', 'solid'] as const,
      d.backdropMode
    ),
    backdropColor: sanitizeHex(src.backdropColor, d.backdropColor),
    backdropOpacity: clampNumber(src.backdropOpacity, 0, 1, d.backdropOpacity),
    delayMs: clampNumber(src.delayMs, 0, 1000, d.delayMs),
    minDurationMs: clampNumber(src.minDurationMs, 0, 2000, d.minDurationMs),
    fadeDurationMs: clampNumber(src.fadeDurationMs, 0, 600, d.fadeDurationMs),
    applyToInitialBoot:
      typeof src.applyToInitialBoot === 'boolean' ? src.applyToInitialBoot : d.applyToInitialBoot,
    applyToKernelBoot:
      typeof src.applyToKernelBoot === 'boolean' ? src.applyToKernelBoot : d.applyToKernelBoot,
    applyToAdminStudio:
      typeof src.applyToAdminStudio === 'boolean' ? src.applyToAdminStudio : d.applyToAdminStudio,
    applyToAdminRoutes:
      typeof src.applyToAdminRoutes === 'boolean' ? src.applyToAdminRoutes : d.applyToAdminRoutes,
    applyToFrontend:
      typeof src.applyToFrontend === 'boolean' ? src.applyToFrontend : d.applyToFrontend,
    applyToInlineViews:
      typeof src.applyToInlineViews === 'boolean' ? src.applyToInlineViews : d.applyToInlineViews,
    respectReducedMotion:
      typeof src.respectReducedMotion === 'boolean'
        ? src.respectReducedMotion
        : d.respectReducedMotion,
    ariaLabel: sanitizeString(src.ariaLabel, d.ariaLabel, 80) || 'Loading',
    overrideBootText: sanitizeString(src.overrideBootText, d.overrideBootText, 140),
    overrideAdminStudioText: sanitizeString(
      src.overrideAdminStudioText,
      d.overrideAdminStudioText,
      140
    ),
    overrideWorkspaceText: sanitizeString(src.overrideWorkspaceText, d.overrideWorkspaceText, 140),
    overrideFrontendText: sanitizeString(src.overrideFrontendText, d.overrideFrontendText, 140),
    overrideHydrationText: sanitizeString(src.overrideHydrationText, d.overrideHydrationText, 140),
  };
}

function readPersistedState(projectId?: string | null): LoadingPageRuntimeState {
  if (typeof window === 'undefined') {
    return { active: true, settings: DEFAULT_LOADING_PAGE_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(getLoadingPageStorageKey(projectId));
    if (!raw) return { active: true, settings: DEFAULT_LOADING_PAGE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<LoadingPageRuntimeState>;
    return {
      active: typeof parsed.active === 'boolean' ? parsed.active : true,
      settings: normalizeLoadingPageSettings(parsed.settings),
    };
  } catch {
    return { active: true, settings: DEFAULT_LOADING_PAGE_SETTINGS };
  }
}

const memoryStateByScope = new Map<string, LoadingPageRuntimeState>();
const listeners = new Set<() => void>();

function emitChange(): void {
  listeners.forEach((fn) => fn());
}

function getOrLoadScopeState(projectId?: string | null): LoadingPageRuntimeState {
  const scopeId = getScopedStorageId(projectId);
  const existing = memoryStateByScope.get(scopeId);
  if (existing) return existing;
  const loaded = readPersistedState(scopeId);
  memoryStateByScope.set(scopeId, loaded);
  return loaded;
}

export function resolveLoadingPageState(projectId?: string | null): LoadingPageRuntimeState {
  return getOrLoadScopeState(projectId);
}

export function syncLoadingPageRuntime(
  next: {
    active: boolean;
    settings?: Partial<LoadingPageSettings> | Record<string, unknown>;
  },
  projectId?: string | null
): LoadingPageRuntimeState {
  const scopeId = getScopedStorageId(projectId);
  const current = getOrLoadScopeState(scopeId);
  const normalized: LoadingPageRuntimeState = {
    active: Boolean(next.active),
    settings: normalizeLoadingPageSettings(next.settings ?? current.settings),
  };

  const prevJson = JSON.stringify(current);
  const nextJson = JSON.stringify(normalized);
  if (prevJson === nextJson) return current;

  memoryStateByScope.set(scopeId, normalized);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getLoadingPageStorageKey(scopeId), nextJson);
    } catch {
      // Ignore quota / privacy mode storage errors
    }
  }

  emitChange();
  return normalized;
}

export function subscribeLoadingPageState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function evictLoadingPageScope(projectId: string): void {
  const scopeId = getScopedStorageId(projectId);
  if (scopeId === 'studio-global') return;
  memoryStateByScope.delete(scopeId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.removeItem(getLoadingPageStorageKey(scopeId));
    } catch {
      // Ignore storage errors
    }
  }
  emitChange();
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('valdevra:project-deleted', (ev: Event) => {
    const pid = (ev as CustomEvent<{ projectId?: string }>).detail?.projectId;
    if (typeof pid === 'string' && pid) {
      evictLoadingPageScope(pid);
    }
  });
}

export function useLoadingPageState(projectId?: string | null): LoadingPageRuntimeState {
  return useSyncExternalStore(
    subscribeLoadingPageState,
    () => resolveLoadingPageState(projectId),
    () => resolveLoadingPageState(projectId)
  );
}

export function shouldRenderLoadingPage(
  state: LoadingPageRuntimeState,
  scope: LoadingPageScope
): boolean {
  if (!state.active || !state.settings.enabled) return false;
  switch (scope) {
    case 'initial-boot':
      return state.settings.applyToInitialBoot;
    case 'boot':
      return state.settings.applyToKernelBoot;
    case 'admin-studio':
      return state.settings.applyToAdminStudio;
    case 'workspace':
      return state.settings.applyToAdminRoutes;
    case 'frontend':
    case 'hydration':
      return state.settings.applyToFrontend;
    case 'inline':
      return state.settings.applyToInlineViews;
    default:
      return true;
  }
}

export function getLoadingScopeLabel(
  state: LoadingPageRuntimeState,
  scope: LoadingPageScope,
  fallback?: string
): string {
  const s = state.settings;
  switch (scope) {
    case 'boot':
      return s.overrideBootText || s.loadingText || fallback || 'Loading…';
    case 'admin-studio':
      return s.overrideAdminStudioText || s.loadingText || fallback || 'Loading…';
    case 'workspace':
      return s.overrideWorkspaceText || s.loadingText || fallback || 'Loading…';
    case 'frontend':
      return s.overrideFrontendText || s.loadingText || fallback || 'Loading…';
    case 'hydration':
      return s.overrideHydrationText || s.loadingText || fallback || 'Loading…';
    case 'initial-boot':
    case 'inline':
    default:
      return fallback || s.loadingText || 'Loading…';
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16) || 71;
  const g = parseInt(full.slice(2, 4), 16) || 85;
  const b = parseInt(full.slice(4, 6), 16) || 105;
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
