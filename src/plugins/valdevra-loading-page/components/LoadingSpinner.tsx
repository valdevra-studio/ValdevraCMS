import React, { useEffect, useState } from 'react';
import { cx } from '@/src/valdevra/classes';
import type { LoadingPageSettings, SpinnerStyleId } from '../settings';
import {
  getLoadingScopeLabel,
  hexToRgba,
  shouldRenderLoadingPage,
  useLoadingPageState,
  type LoadingPageScope,
} from '../runtime';

export interface MatteSpinnerProps {
  styleId: SpinnerStyleId;
  sizePx: number;
  strokeWidth: number;
  color: string;
  trackMode: 'transparent' | 'subtle' | 'tinted';
  trackOpacity: number;
  speedMs: number;
  respectReducedMotion?: boolean;
  className?: string;
}

function getTrackStroke(
  color: string,
  trackMode: 'transparent' | 'subtle' | 'tinted',
  trackOpacity: number
): string {
  if (trackMode === 'transparent' || trackOpacity <= 0) return 'transparent';
  if (trackMode === 'tinted') return hexToRgba(color, Math.min(0.4, trackOpacity));
  return `rgba(148, 163, 184, ${Math.min(0.4, trackOpacity)})`;
}

export function MatteSpinner({
  styleId,
  sizePx,
  strokeWidth,
  color,
  trackMode,
  trackOpacity,
  speedMs,
  respectReducedMotion = true,
  className,
}: MatteSpinnerProps) {
  const safeSize = Math.max(14, Math.min(96, sizePx));
  const safeStroke = Math.max(1.5, Math.min(8, strokeWidth));
  const viewBox = 32;
  const center = viewBox / 2;
  const radius = Math.max(4, center - safeStroke - 1.5);
  const circumference = 2 * Math.PI * radius;
  const trackStroke = getTrackStroke(color, trackMode, trackOpacity);
  const duration = `${Math.max(350, Math.min(2400, speedMs))}ms`;
  const motionClass = respectReducedMotion ? 'valdevra-loader-motion' : '';

  return (
    <span
      className={cx('inline-flex items-center justify-center shrink-0', className)}
      style={{ width: safeSize, height: safeSize }}
      aria-hidden="true"
    >
      {styleId === 'matte-ring' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
          className={cx('valdevra-spin-cw', motionClass)}
          style={{ animationDuration: duration }}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={trackStroke}
            strokeWidth={safeStroke}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={safeStroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.28} ${circumference * 0.72}`}
          />
        </svg>
      )}

      {styleId === 'thin-arc' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
          className={cx('valdevra-spin-cw', motionClass)}
          style={{ animationDuration: duration }}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={trackStroke}
            strokeWidth={Math.max(1.25, safeStroke * 0.7)}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={Math.max(1.25, safeStroke * 0.7)}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.52} ${circumference * 0.48}`}
          />
        </svg>
      )}

      {styleId === 'dual-ring' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
        >
          <g
            className={cx('valdevra-spin-cw', motionClass)}
            style={{
              transformOrigin: '16px 16px',
              animationDuration: duration,
            }}
          >
            <circle
              cx={center}
              cy={center}
              r={radius}
              stroke={trackStroke}
              strokeWidth={Math.max(1.25, safeStroke * 0.8)}
            />
            <circle
              cx={center}
              cy={center}
              r={radius}
              stroke={color}
              strokeWidth={Math.max(1.25, safeStroke * 0.8)}
              strokeLinecap="round"
              strokeDasharray={`${circumference * 0.3} ${circumference * 0.7}`}
            />
          </g>
          <g
            className={cx('valdevra-spin-ccw', motionClass)}
            style={{
              transformOrigin: '16px 16px',
              animationDuration: `${Math.round(Math.max(350, speedMs) * 1.25)}ms`,
            }}
          >
            <circle
              cx={center}
              cy={center}
              r={Math.max(3, radius * 0.62)}
              stroke={hexToRgba(color, 0.55)}
              strokeWidth={Math.max(1.25, safeStroke * 0.65)}
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * Math.max(3, radius * 0.62) * 0.35} ${2 * Math.PI * Math.max(3, radius * 0.62) * 0.65}`}
            />
          </g>
        </svg>
      )}

      {styleId === 'dashed-orbit' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
          className={cx('valdevra-spin-cw', motionClass)}
          style={{ animationDuration: `${Math.round(Math.max(350, speedMs) * 1.45)}ms` }}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={safeStroke}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(2, circumference / 12)} ${Math.max(3, circumference / 12)}`}
          />
        </svg>
      )}

      {styleId === 'dotted-halo' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
          className={cx('valdevra-spin-cw', motionClass)}
          style={{ animationDuration: duration }}
        >
          {Array.from({ length: 8 }).map((_, idx) => {
            const angle = (idx * Math.PI * 2) / 8;
            const cxDot = center + Math.cos(angle) * radius;
            const cyDot = center + Math.sin(angle) * radius;
            const dotR = Math.max(1.1, safeStroke * 0.65);
            const alpha = 0.18 + (idx / 7) * 0.82;
            return (
              <circle
                key={idx}
                cx={cxDot}
                cy={cyDot}
                r={dotR}
                fill={hexToRgba(color, alpha)}
              />
            );
          })}
        </svg>
      )}

      {styleId === 'quarter-sweep' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
          className={cx('valdevra-spin-cw', motionClass)}
          style={{ animationDuration: `${Math.round(Math.max(350, speedMs) * 0.85)}ms` }}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={trackStroke}
            strokeWidth={safeStroke}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={safeStroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.22} ${circumference * 0.78}`}
          />
        </svg>
      )}

      {styleId === 'pulse-ring' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={trackStroke}
            strokeWidth={safeStroke}
          />
          <circle
            cx={center}
            cy={center}
            r={radius * 0.85}
            stroke={color}
            strokeWidth={safeStroke}
            className={cx('valdevra-spin-pulse', motionClass)}
            style={{
              transformOrigin: '16px 16px',
              animationDuration: `${Math.round(Math.max(600, speedMs * 1.4))}ms`,
            }}
          />
        </svg>
      )}

      {styleId === 'segment-track' && (
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          width={safeSize}
          height={safeSize}
          fill="none"
          className={cx('valdevra-spin-cw', motionClass)}
          style={{ animationDuration: `${Math.round(Math.max(350, speedMs) * 1.15)}ms` }}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={trackStroke}
            strokeWidth={safeStroke}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={safeStroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.18} ${circumference * 0.1533}`}
          />
        </svg>
      )}
    </span>
  );
}

export function buildBackdropStyle(settings: LoadingPageSettings): React.CSSProperties {
  if (settings.backdropMode === 'transparent') {
    return { backgroundColor: 'transparent' };
  }
  if (settings.backdropMode === 'solid') {
    return { backgroundColor: hexToRgba(settings.backdropColor, Math.max(0.85, settings.backdropOpacity || 1)) };
  }
  if (settings.backdropMode === 'blur') {
    return {
      backgroundColor: hexToRgba(settings.backdropColor, Math.min(0.85, settings.backdropOpacity || 0.55)),
      backdropFilter: 'blur(6px)',
      WebkitBackdropFilter: 'blur(6px)',
    };
  }
  return {
    backgroundColor: hexToRgba(settings.backdropColor, Math.min(0.95, settings.backdropOpacity || 0.35)),
  };
}

export interface ValdevraLoadingPageProps {
  scope?: LoadingPageScope;
  label?: string;
  subtitle?: string;
  heading?: string | null;
  excerpt?: string | null;
  fullScreen?: boolean;
  surface?: 'admin' | 'frontend';
  className?: string;
  settingsOverride?: LoadingPageSettings;
  forceShow?: boolean;
}

const TEXT_SIZE_CLASS: Record<LoadingPageSettings['textSize'], string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  base: 'text-base',
};

/**
 * Unified native loading page rendered by the Loading Page plugin.
 * Returns null when the plugin is deactivated or disabled for the given scope.
 */
export function ValdevraLoadingPage({
  scope = 'workspace',
  label,
  subtitle,
  heading,
  excerpt,
  fullScreen = false,
  surface,
  className,
  settingsOverride,
  forceShow = false,
}: ValdevraLoadingPageProps) {
  const state = useLoadingPageState();
  const activeSettings = settingsOverride ?? state.settings;
  const enabled = forceShow || shouldRenderLoadingPage(state, scope);

  const needsDelay = enabled && !forceShow && activeSettings.delayMs > 0;
  const delayKey = `${scope}:${activeSettings.delayMs}`;
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!needsDelay) return;
    const timer = window.setTimeout(() => setRevealedKey(delayKey), activeSettings.delayMs);
    return () => window.clearTimeout(timer);
  }, [activeSettings.delayMs, delayKey, needsDelay]);

  const delayPassed = !needsDelay || revealedKey === delayKey;

  if (!enabled || !delayPassed) {
    // Still render SSR heading/excerpt cleanly if provided without a loader
    if (heading || excerpt) {
      return (
        <div
          data-valdevra-surface={surface}
          data-valdevra-loading-disabled="true"
          className={cx(
            fullScreen && 'min-h-screen flex items-center justify-center px-6 text-center',
            className
          )}
        >
          <div className="max-w-lg space-y-2">
            {heading ? <h1 className="text-xl font-semibold text-stone-900">{heading}</h1> : null}
            {excerpt ? <p className="text-sm text-stone-600">{excerpt}</p> : null}
          </div>
        </div>
      );
    }
    return null;
  }

  const resolvedLabel = activeSettings.showText
    ? label ?? getLoadingScopeLabel(state, scope)
    : '';
  const resolvedSubtitle = activeSettings.showText
    ? subtitle ?? activeSettings.subtitleText
    : '';

  const backdropStyle = fullScreen ? buildBackdropStyle(activeSettings) : undefined;
  const fadeStyle: React.CSSProperties =
    activeSettings.fadeDurationMs > 0
      ? { animation: `valdevra-loader-fade ${activeSettings.fadeDurationMs}ms ease-out both` }
      : {};

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={activeSettings.ariaLabel || 'Loading'}
      data-valdevra-surface={surface}
      data-valdevra-loader="valdevra-loading-page"
      data-valdevra-loader-style={activeSettings.spinnerStyle}
      className={cx(
        'flex items-center justify-center',
        fullScreen ? 'min-h-screen w-full px-6 text-center' : 'w-full py-10 px-4',
        className
      )}
      style={{ ...backdropStyle, ...fadeStyle }}
    >
      <div className="flex flex-col items-center gap-3 max-w-lg">
        {heading ? <h1 className="text-xl font-semibold text-stone-900">{heading}</h1> : null}
        {excerpt ? <p className="text-sm text-stone-600">{excerpt}</p> : null}

        <div
          className={cx(
            'flex items-center justify-center',
            activeSettings.textPosition === 'right' ? 'flex-row gap-2.5' : 'flex-col gap-2'
          )}
        >
          <MatteSpinner
            styleId={activeSettings.spinnerStyle}
            sizePx={activeSettings.sizePx}
            strokeWidth={activeSettings.strokeWidth}
            color={activeSettings.color}
            trackMode={activeSettings.trackMode}
            trackOpacity={activeSettings.trackOpacity}
            speedMs={activeSettings.speedMs}
            respectReducedMotion={activeSettings.respectReducedMotion}
          />
          {resolvedLabel || resolvedSubtitle ? (
            <div
              className={cx(
                activeSettings.textPosition === 'right' ? 'text-left' : 'text-center',
                'space-y-0.5'
              )}
            >
              {resolvedLabel ? (
                <p
                  className={cx('font-medium leading-snug', TEXT_SIZE_CLASS[activeSettings.textSize])}
                  style={{ color: activeSettings.textColor }}
                >
                  {resolvedLabel}
                </p>
              ) : null}
              {resolvedSubtitle ? (
                <p
                  className="text-[11px] opacity-75"
                  style={{ color: activeSettings.textColor }}
                >
                  {resolvedSubtitle}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
