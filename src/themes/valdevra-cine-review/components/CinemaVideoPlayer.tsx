import React, { useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, Play, RotateCcw } from '@/src/valdevra/iconsReact';
import { buildAutoplayEmbedUrl, type ParsedSocialVideo } from '@cmsvaldevra/sdk';
import { ResilientCoverImage } from './ResilientCoverImage';

interface CinemaVideoPlayerProps {
  video: ParsedSocialVideo;
  title: string;
  sectionTitle?: string;
  eyebrowLabel?: string;
  videoRole?: string;
  duration?: string;
  showDurationBadge?: boolean;
  posterUrl?: string;
  fallbackPosterUrl?: string;
  gradientStart: string;
  gradientEnd: string;
  sanitizeUrl: (url: string) => string;
  compactHeader?: boolean;
  rightOverlay?: React.ReactNode;
  rightOverlayPosition?: 'top-right' | 'bottom-right';
}

export function CinemaVideoPlayer({
  video,
  title,
  sectionTitle,
  eyebrowLabel,
  videoRole,
  duration,
  showDurationBadge = true,
  posterUrl,
  fallbackPosterUrl,
  gradientStart,
  gradientEnd,
  sanitizeUrl,
  compactHeader = false,
  rightOverlay,
  rightOverlayPosition = 'top-right',
}: CinemaVideoPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [prevEmbed, setPrevEmbed] = useState(video.embedUrl ?? '');
  const [theaterWide, setTheaterWide] = useState(false);

  if ((video.embedUrl ?? '') !== prevEmbed) {
    setPrevEmbed(video.embedUrl ?? '');
    setPlaying(false);
  }

  if (!video.valid || !video.embedUrl) return null;

  const safeOriginal = sanitizeUrl(video.originalUrl);
  const rawAutoplay = buildAutoplayEmbedUrl(video) ?? video.embedUrl;
  const safeEmbed = rawAutoplay.startsWith('/')
    ? rawAutoplay
    : sanitizeUrl(rawAutoplay);
  if (!safeEmbed || safeEmbed === '#') return null;

  const primaryPoster = posterUrl || video.autoThumbnailUrl || '';
  const secondaryPoster = fallbackPosterUrl || video.fallbackThumbnailUrl || '';

  return (
    <section
      aria-label={sectionTitle || title}
      className={`space-y-3 transition-transform duration-200 ${
        theaterWide ? 'relative z-20 -mx-2 sm:-mx-6' : ''
      }`}
    >
      {!compactHeader ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
              {eyebrowLabel ? (
                <>
                  <span style={{ color: 'var(--valdevra-highlight-text)' }}>{eyebrowLabel}</span>
                  <span aria-hidden="true"> · </span>
                </>
              ) : null}
              {video.platformLabel}
              {videoRole ? ` · ${videoRole}` : ''}
              {showDurationBadge && duration ? ` · ${duration}` : ''}
            </p>
            <h2
              className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight truncate"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              {sectionTitle || title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {playing ? (
              <button
                type="button"
                onClick={() => setPlaying(false)}
                className="inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  color: 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
            <button
              type="button"
              aria-pressed={theaterWide}
              onClick={() => setTheaterWide((w) => !w)}
              className="inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {theaterWide ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Standard</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Theater</span>
                </>
              )}
            </button>
            {safeOriginal && safeOriginal !== '#' ? (
              <a
                href={safeOriginal}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90 whitespace-nowrap shrink-0"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  color: 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <span>Open on {video.platformLabel}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Cinema Frame */}
      <div
        className="relative overflow-hidden border bg-black aspect-video"
        style={{
          borderColor: 'var(--valdevra-border)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        {/* Subtle top gradient cinema rail */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px]"
          style={{
            backgroundImage: `linear-gradient(90deg, ${gradientStart} 0%, ${gradientEnd} 100%)`,
          }}
        />

        {playing ? (
          video.isDirectVideo ? (
            <video
              src={safeEmbed}
              poster={primaryPoster || undefined}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="h-full w-full object-contain bg-black"
            />
          ) : (
            <iframe
              src={safeEmbed}
              title={title}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              loading="lazy"
            />
          )
        ) : (
          <div className="group relative h-full w-full">
            <ResilientCoverImage
              primaryUrl={primaryPoster}
              fallbackUrl={secondaryPoster}
              alt={`${title} — ${video.platformLabel} video preview`}
              title={title}
              gradientStart={gradientStart}
              gradientEnd={gradientEnd}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />

            {/* Measured dark cinema scrim */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/28 to-black/15" />

            {/* Optional right overlay (e.g. score circle when replacing header image) */}
            {rightOverlay ? (
              <div
                className={`absolute z-20 ${
                  rightOverlayPosition === 'bottom-right'
                    ? 'right-3 bottom-3 sm:right-6 sm:bottom-6 scale-[0.82] origin-bottom-right sm:scale-100'
                    : 'right-3 top-3 sm:right-6 sm:top-6 scale-[0.86] origin-top-right sm:scale-100'
                }`}
              >
                {rightOverlay}
              </div>
            ) : null}

            {/* Click-to-play gradient trigger button */}
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`Play ${video.platformLabel} video: ${title}`}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white cursor-pointer"
            >
              <span
                className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full text-white transition-transform duration-200 group-hover:scale-110"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${gradientStart} 0%, ${gradientEnd} 100%)`,
                  boxShadow: `0 14px 40px ${gradientStart}66, 0 0 0 6px rgba(255,255,255,0.14)`,
                }}
              >
                <Play className="h-7 w-7 sm:h-8 sm:w-8 translate-x-0.5 fill-current" aria-hidden="true" />
              </span>
              <span className="text-xs sm:text-sm font-medium text-white/95 drop-shadow">
                Play {videoRole || 'Video'}
                {showDurationBadge ? ` · ${video.platformLabel}` : ''}
                {showDurationBadge && duration ? ` · ${duration}` : ''}
              </span>
            </button>

            {/* Bottom bar inside cinema frame */}
            <div
              className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-4 px-4 sm:px-5 py-3 sm:py-3.5 text-xs text-white/85 ${
                rightOverlay && rightOverlayPosition === 'bottom-right' ? 'pr-[112px] sm:pr-36' : ''
              }`}
            >
              <span className="truncate font-medium">{title}</span>
              <span className="font-mono text-[11px] text-white/70 whitespace-nowrap shrink-0">
                Click to stream
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
