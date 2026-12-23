import React, { useState } from 'react';
import { BookOpen } from '@/src/valdevra/iconsReact';

interface EditorialMediaFrameProps {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
  aspectClassName?: string;
  priority?: boolean;
}

export function EditorialMediaFrame({
  src,
  alt,
  title,
  className = '',
  aspectClassName = 'aspect-[4/3]',
}: EditorialMediaFrameProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = Boolean(src && src !== '#' && !failed);

  return (
    <div
      className={`relative overflow-hidden border ${aspectClassName} ${className}`}
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface-muted)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      {validSrc ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
          style={{
            background:
              'radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--valdevra-accent) 10%, transparent), transparent 60%), var(--valdevra-surface-muted)',
          }}
        >
          <BookOpen
            className="mb-3 h-6 w-6 opacity-50"
            style={{ color: 'var(--valdevra-accent)' }}
            aria-hidden="true"
          />
          <p
            className="max-w-xs text-sm font-semibold leading-snug"
            style={{
              fontFamily: 'var(--valdevra-font-display)',
              color: 'var(--valdevra-text)',
            }}
          >
            {title || alt}
          </p>
        </div>
      )}
    </div>
  );
}
