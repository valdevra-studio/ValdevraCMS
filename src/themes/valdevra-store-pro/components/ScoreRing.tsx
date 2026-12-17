import React, { useId } from 'react';
import { formatScoreForScale } from '@cmsvaldevra/sdk';

interface ScoreRingProps {
  score: number;
  scale: '10' | '100';
  startColor: string;
  endColor: string;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function ScoreRing({
  score,
  scale,
  startColor,
  endColor,
  size = 'md',
  label,
}: ScoreRingProps) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(10, score));
  const pct = clamped / 10;
  const dim = size === 'sm' ? 46 : size === 'lg' ? 74 : 56;
  const stroke = size === 'sm' ? 3.5 : size === 'lg' ? 5 : 4;
  const radius = (dim - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);
  const formatted = formatScoreForScale(clamped, scale);
  const fontClass =
    size === 'sm'
      ? 'text-[12px] font-extrabold'
      : size === 'lg'
        ? 'text-[19px] font-extrabold'
        : 'text-[14px] font-extrabold';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center rounded-full shadow-lg"
      style={{
        width: dim,
        height: dim,
        backgroundColor: 'rgba(9, 9, 11, 0.86)',
        backdropFilter: 'blur(6px)',
      }}
      aria-label={label ?? `Review score ${formatted} out of ${scale}`}
      title={`Review score: ${formatted}/${scale}`}
    >
      <svg
        width={dim}
        height={dim}
        viewBox={`0 0 ${dim} ${dim}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
        </defs>
        <circle
          cx={dim / 2}
          cy={dim / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth={stroke}
        />
        <circle
          cx={dim / 2}
          cy={dim / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center tabular-nums tracking-tight text-white ${fontClass}`}
      >
        {formatted}
      </span>
    </div>
  );
}
