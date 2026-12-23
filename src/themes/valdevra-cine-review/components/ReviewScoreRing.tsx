import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useInView } from '@/src/valdevra/motionReact';
import {
  clampReviewScore,
  formatScoreForScale,
  getScoreVerdictLabel,
  type ValdevraAnimationStyle,
} from '@cmsvaldevra/sdk';

interface ReviewScoreRingProps {
  score: number;
  scale?: '10' | '100';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  gradientStart: string;
  gradientEnd: string;
  animationStyle?: ValdevraAnimationStyle;
  showVerdictLabel?: boolean;
  onImage?: boolean;
  labelOverride?: string;
}

const SIZE_SPECS = {
  sm: { px: 54, stroke: 4.5, numClass: 'text-sm font-bold', subClass: 'text-[9px]' },
  md: { px: 68, stroke: 5, numClass: 'text-lg font-bold', subClass: 'text-[9px]' },
  lg: { px: 92, stroke: 6, numClass: 'text-2xl font-bold', subClass: 'text-[10px]' },
  xl: { px: 118, stroke: 7.5, numClass: 'text-3xl font-extrabold', subClass: 'text-[11px]' },
} as const;

export function ReviewScoreRing({
  score,
  scale = '10',
  size = 'md',
  gradientStart,
  gradientEnd,
  animationStyle = 'cinematic',
  showVerdictLabel = false,
  onImage = false,
  labelOverride,
}: ReviewScoreRingProps) {
  const gradId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(containerRef, { once: true, amount: 0.25 });

  const clamped = clampReviewScore(score, 0);
  const ratio = clamped / 10;
  const spec = SIZE_SPECS[size];
  const radius = (spec.px - spec.stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - ratio);
  const verdict = labelOverride || getScoreVerdictLabel(clamped);

  const animate = animationStyle !== 'none';
  const [displayScore, setDisplayScore] = useState<number>(clamped);
  const [prevClamped, setPrevClamped] = useState<number>(clamped);

  if (clamped !== prevClamped) {
    setPrevClamped(clamped);
    setDisplayScore(clamped);
  }

  useEffect(() => {
    if (!animate || !inView || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const durationMs =
      animationStyle === 'energetic' ? 680 : animationStyle === 'subtle' ? 420 : 880;
    const startTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(clamped * eased * 10) / 10);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplayScore(clamped);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [animate, animationStyle, clamped, inView]);

  const formatted = formatScoreForScale(animate ? displayScore : clamped, scale);
  const ringDuration =
    animationStyle === 'energetic' ? 0.65 : animationStyle === 'subtle' ? 0.4 : 0.95;

  return (
    <div
      ref={containerRef}
      aria-label={`Review score ${formatScoreForScale(clamped, scale)} out of ${scale} (${verdict})`}
      className="inline-flex flex-col items-center gap-1 select-none shrink-0"
    >
      <div
        className="relative inline-flex items-center justify-center rounded-full transition-transform duration-200 hover:scale-105"
        style={{
          width: spec.px,
          height: spec.px,
          backgroundColor: onImage ? 'rgba(9, 11, 17, 0.84)' : 'var(--valdevra-surface-muted)',
          backdropFilter: onImage ? 'blur(10px)' : undefined,
          boxShadow: onImage
            ? `0 8px 24px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255,255,255,0.14)`
            : `0 0 0 1px var(--valdevra-border)`,
        }}
      >
        <svg
          width={spec.px}
          height={spec.px}
          viewBox={`0 0 ${spec.px} ${spec.px}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`ring-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradientStart} />
              <stop offset="100%" stopColor={gradientEnd} />
            </linearGradient>
          </defs>
          <circle
            cx={spec.px / 2}
            cy={spec.px / 2}
            r={radius}
            fill="none"
            stroke={onImage ? 'rgba(255,255,255,0.14)' : 'var(--valdevra-border)'}
            strokeWidth={spec.stroke}
          />
          <motion.circle
            cx={spec.px / 2}
            cy={spec.px / 2}
            r={radius}
            fill="none"
            stroke={`url(#ring-${gradId})`}
            strokeWidth={spec.stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: animate ? circumference : targetOffset }}
            animate={{
              strokeDashoffset: animate ? (inView ? targetOffset : circumference) : targetOffset,
            }}
            transition={{
              duration: animate ? ringDuration : 0,
              ease: [0.16, 1, 0.3, 1],
            }}
          />
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span
            className={`font-mono tabular-nums tracking-tight ${spec.numClass}`}
            style={{ color: onImage ? '#FFFFFF' : 'var(--valdevra-text)' }}
          >
            {formatted}
          </span>
          {size === 'lg' || size === 'xl' ? (
            <span
              className={`mt-0.5 font-mono tabular-nums ${spec.subClass}`}
              style={{ color: onImage ? 'rgba(255,255,255,0.68)' : 'var(--valdevra-text-muted)' }}
            >
              /{scale}
            </span>
          ) : null}
        </div>
      </div>

      {showVerdictLabel ? (
        <span
          className="text-[11px] font-semibold tracking-wide whitespace-nowrap"
          style={{
            color: onImage ? '#F8FAFC' : 'var(--valdevra-text)',
            textShadow: onImage ? '0 1px 4px rgba(0,0,0,0.8)' : undefined,
          }}
        >
          {verdict}
        </span>
      ) : null}
    </div>
  );
}
