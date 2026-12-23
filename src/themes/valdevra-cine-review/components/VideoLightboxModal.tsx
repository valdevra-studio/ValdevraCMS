import React, { useEffect, useRef } from 'react';
import { ArrowRight, ExternalLink, X } from '@/src/valdevra/iconsReact';
import {
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  resolveReviewCoverImage,
  type ValdevraContentEntry,
  type ValdevraLocale,
} from '@cmsvaldevra/sdk';
import type { CineReviewCustomizer } from '../customizer';
import { resolveThemeGradient } from '../utils';
import { AffiliateCtaButton } from './AffiliateCtaButton';
import { CinemaVideoPlayer } from './CinemaVideoPlayer';
import { ReviewScoreRing } from './ReviewScoreRing';

interface VideoLightboxModalProps {
  entry: ValdevraContentEntry | null;
  locale: ValdevraLocale;
  cfg: CineReviewCustomizer;
  onClose: () => void;
  onNavigate: (href: string) => void;
  sanitizeUrl: (url: string) => string;
}

export function VideoLightboxModal({
  entry,
  locale,
  cfg,
  onClose,
  onNavigate,
  sanitizeUrl,
}: VideoLightboxModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!entry) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [entry, onClose]);

  if (!entry) return null;

  const localized = getLocalizedContent(entry, locale);
  const review = resolveEntryReviewData(localized.fields, {
    niche: cfg.reviewPreset,
    articleFormat: cfg.defaultArticleFormat,
    videoPosition: cfg.defaultVideoPosition,
    reviewBoxPosition: cfg.defaultReviewBoxPosition,
  });
  if (!review.parsedVideo.valid) return null;

  const preset = getReviewNichePreset(review.niche);
  const cover = resolveReviewCoverImage(localized.fields, review);
  const grad = resolveThemeGradient(cfg);
  const safeOriginalVideo = sanitizeUrl(review.parsedVideo.originalUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick video preview for ${localized.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 sm:p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto border"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-1 w-full"
          style={{ backgroundImage: grad.css }}
        />

        {/* Modal Header */}
        <div
          className="flex items-center justify-between gap-4 px-5 py-4 border-b"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          <div className="min-w-0">
            <p className="text-xs truncate" style={{ color: 'var(--valdevra-text-muted)' }}>
              <span>{preset.label}</span>
              <span aria-hidden="true"> · </span>
              <span>{review.parsedVideo.platformLabel}</span>
              {cfg.showVideoDurationBadge && review.videoDuration ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{review.videoDuration}</span>
                </>
              ) : null}
            </p>
            <h2
              className="text-lg sm:text-xl font-bold tracking-tight truncate"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              {localized.title}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {safeOriginalVideo && safeOriginalVideo !== '#' ? (
              <a
                href={safeOriginalVideo}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-medium hover:opacity-85 whitespace-nowrap"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <span>Open on {review.parsedVideo.platformLabel}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}
            {review.score !== null ? (
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="sm"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle="none"
              />
            ) : null}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close video preview"
              className="flex h-9 w-9 items-center justify-center border cursor-pointer transition-colors hover:opacity-80"
              style={{
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Lite Click-to-Play Cinema Video Player */}
        <div className="p-4 sm:p-5">
          <CinemaVideoPlayer
            video={review.parsedVideo}
            title={review.videoTitle || localized.title}
            sectionTitle={review.videoTitle || review.videoRole}
            videoRole={review.videoRole}
            duration={review.videoDuration}
            showDurationBadge={cfg.showVideoDurationBadge}
            posterUrl={cover.primaryUrl}
            fallbackPosterUrl={cover.fallbackUrl}
            gradientStart={grad.start}
            gradientEnd={grad.end}
            sanitizeUrl={sanitizeUrl}
            compactHeader
          />
        </div>

        {/* Modal Footer: Affiliate CTA + Full Review */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-t"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate(entry.slug);
            }}
            className="inline-flex items-center justify-center gap-1.5 border px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              borderColor: 'var(--valdevra-border)',
              color: 'var(--valdevra-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            <span>Read Full Review &amp; Scorecard</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          {review.affiliateUrl ? (
            <AffiliateCtaButton
              review={review}
              cfg={cfg}
              sanitizeUrl={sanitizeUrl}
              size="md"
              showPrice
              fallbackLabel={preset.defaultCtaText}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
