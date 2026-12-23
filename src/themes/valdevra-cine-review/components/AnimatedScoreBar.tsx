import React from 'react';
import { motion } from '@/src/valdevra/motionReact';
import type { ValdevraAnimationStyle } from '@cmsvaldevra/sdk';
import type { CineReviewCustomizer } from '../customizer';
import { getMotionTimings } from '../utils';

interface AnimatedScoreBarProps {
  score: number;
  barStyle: CineReviewCustomizer['scoreBarStyle'];
  animationStyle: ValdevraAnimationStyle;
  gradientStart: string;
  gradientEnd: string;
  index?: number;
  size?: 'xs' | 'sm' | 'md';
  onImage?: boolean;
  animateOnMount?: boolean;
  className?: string;
}

/**
 * Shared animated rating line bar supporting all 4 CineReview Pro `scoreBarStyle`
 * presets (`gradient-shimmer`, `segmented`, `neon-line`, `minimal-thin`) so front-page
 * heroes, store cards, leaderboards, and article scorecards stay visually unified.
 */
export function AnimatedScoreBar({
  score,
  barStyle,
  animationStyle,
  gradientStart,
  gradientEnd,
  index = 0,
  size = 'md',
  onImage = false,
  animateOnMount = false,
  className = '',
}: AnimatedScoreBarProps) {
  const clamped = Math.min(10, Math.max(0, Number.isFinite(score) ? score : 0));
  const ratio = clamped / 10;
  const timing = getMotionTimings(animationStyle);
  const trackBg = onImage ? 'rgba(255, 255, 255, 0.22)' : 'var(--valdevra-surface-muted)';
  const gradBg = `linear-gradient(90deg, ${gradientStart} 0%, ${gradientEnd} 100%)`;

  if (barStyle === 'segmented') {
    const totalSegs = 10;
    const activeSegs = Math.round(clamped);
    const segHeight = size === 'xs' ? 'h-1' : size === 'sm' ? 'h-1.5' : 'h-2';
    const gapClass = size === 'xs' ? 'gap-0.5' : 'gap-1';

    return (
      <div
        data-score-bar-style="segmented"
        className={`grid grid-cols-10 w-full ${gapClass} ${className}`}
        aria-hidden="true"
      >
        {Array.from({ length: totalSegs }).map((_, sIdx) => {
          const filled = sIdx < activeSegs;
          const animProps = animateOnMount
            ? {
                initial: timing.enabled ? { scaleX: 0, opacity: 0.25 } : false,
                animate: { scaleX: 1, opacity: 1 },
              }
            : {
                initial: timing.enabled ? { scaleX: 0, opacity: 0.25 } : false,
                whileInView: { scaleX: 1, opacity: 1 },
                viewport: { once: true, amount: 'some' as const },
              };
          return (
            <motion.span
              key={sIdx}
              className={`${segHeight} rounded-[2px] origin-left`}
              {...animProps}
              transition={{
                duration: timing.enabled ? 0.24 : 0,
                delay: timing.enabled ? index * timing.stagger + sIdx * 0.02 : 0,
                ease: timing.ease,
              }}
              style={{
                backgroundImage: filled ? gradBg : undefined,
                backgroundColor: filled ? undefined : trackBg,
              }}
            />
          );
        })}
      </div>
    );
  }

  const trackHeight =
    barStyle === 'minimal-thin'
      ? size === 'md'
        ? 'h-1'
        : 'h-[3px]'
      : barStyle === 'neon-line'
        ? size === 'md'
          ? 'h-1.5'
          : 'h-1'
        : size === 'xs'
          ? 'h-1.5'
          : size === 'sm'
            ? 'h-2'
            : 'h-2.5';

  const fillAnimProps = animateOnMount
    ? {
        initial: timing.enabled ? { scaleX: 0 } : { scaleX: ratio },
        animate: { scaleX: ratio },
      }
    : {
        initial: timing.enabled ? { scaleX: 0 } : { scaleX: ratio },
        whileInView: { scaleX: ratio },
        viewport: { once: true, amount: 'some' as const },
      };

  return (
    <div
      data-score-bar-style={barStyle}
      className={`relative w-full overflow-hidden rounded-full ${trackHeight} ${className}`}
      style={{ backgroundColor: trackBg }}
      aria-hidden="true"
    >
      <motion.div
        className={`relative h-full w-full origin-left rounded-full overflow-hidden ${
          barStyle === 'gradient-shimmer' && timing.enabled ? 'valdevra-shimmer-track' : ''
        }`}
        {...fillAnimProps}
        transition={{
          duration: timing.enabled ? timing.duration + 0.18 : 0,
          delay: timing.enabled ? index * timing.stagger : 0,
          ease: timing.ease,
        }}
        style={{
          backgroundImage: gradBg,
          boxShadow: barStyle === 'neon-line' ? `0 0 12px ${gradientStart}aa` : undefined,
        }}
      />
    </div>
  );
}
