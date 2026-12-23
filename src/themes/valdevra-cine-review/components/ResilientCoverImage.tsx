import React, { useState } from 'react';
import { Film } from '@/src/valdevra/iconsReact';

interface ResilientCoverImageProps {
  primaryUrl?: string;
  fallbackUrl?: string;
  alt: string;
  title?: string;
  className?: string;
  gradientStart: string;
  gradientEnd: string;
  loading?: 'eager' | 'lazy';
}

export function ResilientCoverImage({
  primaryUrl,
  fallbackUrl,
  alt,
  title,
  className = 'h-full w-full object-cover',
  gradientStart,
  gradientEnd,
  loading = 'lazy',
}: ResilientCoverImageProps) {
  const candidates = [primaryUrl?.trim(), fallbackUrl?.trim()].filter(
    (u): u is string => Boolean(u)
  );
  const signature = candidates.join('|');
  const [prevSig, setPrevSig] = useState(signature);
  const [attemptIndex, setAttemptIndex] = useState(0);

  if (signature !== prevSig) {
    setPrevSig(signature);
    setAttemptIndex(0);
  }

  const activeSrc = candidates[attemptIndex];

  if (!activeSrc) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center select-none"
        style={{
          backgroundImage: `radial-gradient(circle at 22% 20%, ${gradientStart}44 0%, transparent 55%), radial-gradient(circle at 80% 78%, ${gradientEnd}3d 0%, transparent 55%), linear-gradient(145deg, #101420 0%, #090b11 100%)`,
        }}
      >
        <Film className="h-9 w-9 text-white/45" aria-hidden="true" />
        {title ? (
          <p
            className="max-w-xs text-sm font-semibold text-white/75 line-clamp-2"
            style={{ fontFamily: 'var(--valdevra-font-display)' }}
          >
            {title}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        setAttemptIndex((idx) => idx + 1);
      }}
      className={className}
    />
  );
}
