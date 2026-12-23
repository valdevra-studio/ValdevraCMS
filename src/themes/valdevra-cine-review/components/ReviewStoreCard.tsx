import React from 'react';
import { motion } from '@/src/valdevra/motionReact';
import { Play } from '@/src/valdevra/iconsReact';
import {
  formatScoreForScale,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  resolveReviewCoverImage,
  type ValdevraContentEntry,
  type ValdevraLocale,
} from '@cmsvaldevra/sdk';
import type { CineReviewCustomizer } from '../customizer';
import {
  formatPublishedDate,
  getAspectRatioClass,
  getMotionTimings,
  resolveThemeGradient,
} from '../utils';
import { AffiliateCtaButton } from './AffiliateCtaButton';
import { AnimatedScoreBar } from './AnimatedScoreBar';
import { ResilientCoverImage } from './ResilientCoverImage';
import { ReviewScoreRing } from './ReviewScoreRing';

interface ReviewStoreCardProps {
  entry: ValdevraContentEntry;
  locale: ValdevraLocale;
  cfg: CineReviewCustomizer;
  onNavigate: (href: string) => void;
  sanitizeUrl: (url: string) => string;
  onQuickPreviewVideo?: (entry: ValdevraContentEntry) => void;
  variant?: 'grid' | 'poster' | 'compact' | 'shelf' | 'lead';
  index?: number;
}

export function ReviewStoreCard({
  entry,
  locale,
  cfg,
  onNavigate,
  sanitizeUrl,
  onQuickPreviewVideo,
  variant = 'grid',
  index = 0,
}: ReviewStoreCardProps) {
  const localized = getLocalizedContent(entry, locale);
  const review = resolveEntryReviewData(localized.fields, {
    niche: cfg.reviewPreset,
    articleFormat: cfg.defaultArticleFormat,
    videoPosition: cfg.defaultVideoPosition,
    reviewBoxPosition: cfg.defaultReviewBoxPosition,
  });
  const preset = getReviewNichePreset(review.niche);
  const cover = resolveReviewCoverImage(localized.fields, review);
  const grad = resolveThemeGradient(cfg);
  const timing = getMotionTimings(cfg.animationStyle);
  const category =
    typeof localized.fields.category === 'string' && localized.fields.category.trim()
      ? localized.fields.category.trim()
      : preset.shortLabel;
  const excerpt =
    typeof localized.fields.excerpt === 'string' ? localized.fields.excerpt.trim() : '';

  const ringAnchorClass =
    cfg.scoreCirclePosition === 'bottom-right' ? 'right-3 bottom-3' : 'right-3 top-3';

  const openArticle = () => onNavigate(entry.slug);

  if (variant === 'lead') {
    return (
      <motion.article
        initial={timing.enabled ? { opacity: 1, y: Math.min(8, timing.offsetY) } : false}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: timing.duration, ease: timing.ease }}
        className="group grid grid-cols-1 lg:grid-cols-12 overflow-hidden border transition-transform duration-200 hover:-translate-y-0.5"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div
          onClick={openArticle}
          role="link"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openArticle();
            }
          }}
          className="relative lg:col-span-7 aspect-video lg:aspect-auto lg:min-h-[340px] w-full overflow-hidden cursor-pointer"
        >
          <ResilientCoverImage
            primaryUrl={cover.primaryUrl}
            fallbackUrl={cover.fallbackUrl}
            alt={localized.title}
            title={localized.title}
            gradientStart={grad.start}
            gradientEnd={grad.end}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/10" />
          {cfg.showScoreCircleOnImages && review.score !== null ? (
            <div className={`absolute ${ringAnchorClass} z-10`}>
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="md"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={cfg.animationStyle}
                showVerdictLabel
                onImage
              />
            </div>
          ) : null}
          {review.parsedVideo.valid && onQuickPreviewVideo && cfg.showVideoDurationBadge ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickPreviewVideo(entry);
              }}
              aria-label={`Quick preview ${review.parsedVideo.platformLabel} video for ${localized.title}`}
              className="absolute left-4 bottom-4 z-10 inline-flex items-center gap-1.5 bg-black/72 hover:bg-black/90 backdrop-blur-sm px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
              style={{ borderRadius: 'var(--valdevra-radius-button)' }}
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>
                {review.parsedVideo.platformLabel}
                {review.videoDuration ? ` · ${review.videoDuration}` : ''}
              </span>
            </button>
          ) : null}
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between gap-4 p-5 sm:p-7">
          <div className="space-y-3">
            <p className="text-xs font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
              <span>Lead {preset.itemNoun}</span>
              <span aria-hidden="true"> · </span>
              <span>{category}</span>
              {review.releaseYear ? ` · ${review.releaseYear}` : ''}
              {review.badgeLabel ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span style={{ color: 'var(--valdevra-highlight-text)' }}>
                    {review.badgeLabel}
                  </span>
                </>
              ) : null}
            </p>
            <button
              type="button"
              onClick={openArticle}
              className="block text-left text-xl sm:text-2xl font-extrabold leading-tight tracking-tight hover:underline cursor-pointer"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              {localized.title}
            </button>
            {excerpt ? (
              <p
                className="text-sm leading-relaxed line-clamp-3"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {excerpt}
              </p>
            ) : null}
            {review.aspects.length > 0 ? (
              <div className="space-y-2 pt-2">
                {review.aspects.slice(0, 3).map((asp, aspIdx) => (
                  <div key={asp.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: 'var(--valdevra-text)' }}>{asp.label}</span>
                      <span
                        className="font-mono font-semibold tabular-nums"
                        style={{ color: 'var(--valdevra-text)' }}
                      >
                        {formatScoreForScale(asp.score, cfg.scoreScale)}/{cfg.scoreScale}
                      </span>
                    </div>
                    <AnimatedScoreBar
                      score={asp.score}
                      barStyle={cfg.scoreBarStyle}
                      animationStyle={cfg.animationStyle}
                      gradientStart={grad.start}
                      gradientEnd={grad.end}
                      index={aspIdx}
                      size="sm"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            {review.affiliatePrice ? (
              <div>
                <p className="flex items-baseline gap-2">
                  <span
                    className="font-mono text-base font-bold tabular-nums"
                    style={{ color: 'var(--valdevra-text)' }}
                  >
                    {review.affiliatePrice}
                  </span>
                  {review.affiliateOriginalPrice ? (
                    <span
                      className="font-mono text-xs line-through tabular-nums"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {review.affiliateOriginalPrice}
                    </span>
                  ) : null}
                </p>
                {review.affiliateDiscountLabel ? (
                  <p
                    className="font-mono text-[11px] font-medium"
                    style={{ color: 'var(--valdevra-highlight-text)' }}
                  >
                    {review.affiliateDiscountLabel}
                  </p>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={openArticle}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--valdevra-highlight-text)' }}
              >
                Read full review
              </button>
            )}
            {cfg.showAffiliateButtonOnCards && review.affiliateUrl ? (
              <AffiliateCtaButton
                review={review}
                cfg={cfg}
                sanitizeUrl={sanitizeUrl}
                size="md"
                showPrice={false}
                fallbackLabel={preset.defaultCtaText}
              />
            ) : null}
          </div>
        </div>
      </motion.article>
    );
  }

  if (variant === 'poster') {
    return (
      <motion.article
        initial={timing.enabled ? { opacity: 1, y: Math.min(8, timing.offsetY) } : false}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{
          duration: timing.duration,
          delay: timing.enabled ? Math.min(index, 6) * timing.stagger : 0,
          ease: timing.ease,
        }}
        className="group relative flex flex-col overflow-hidden border transition-transform duration-200 hover:-translate-y-1"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div
          onClick={openArticle}
          role="link"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openArticle();
            }
          }}
          className="relative aspect-[3/4] w-full overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        >
          <ResilientCoverImage
            primaryUrl={cover.primaryUrl}
            fallbackUrl={cover.fallbackUrl}
            alt={localized.title}
            title={localized.title}
            gradientStart={grad.start}
            gradientEnd={grad.end}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/32 to-black/10" />

          {/* Right Animated Circle Gradient Note */}
          {cfg.showScoreCircleOnImages && review.score !== null ? (
            <div className={`absolute ${ringAnchorClass} z-10`}>
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="sm"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={cfg.animationStyle}
                onImage
              />
            </div>
          ) : null}

          {/* Hover quick-preview play button when clip video is attached */}
          {review.parsedVideo.valid ? (
            onQuickPreviewVideo ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickPreviewVideo(entry);
                }}
                aria-label={`Quick preview video for ${localized.title}`}
                className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full text-white opacity-90 sm:opacity-0 transition-opacity duration-200 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${grad.start} 0%, ${grad.end} 100%)`,
                  boxShadow: `0 10px 26px ${grad.start}66`,
                }}
              >
                <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${grad.start} 0%, ${grad.end} 100%)`,
                    boxShadow: `0 10px 26px ${grad.start}66`,
                  }}
                >
                  <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
                </span>
              </div>
            )
          ) : null}

          <div
            className={`absolute inset-x-0 bottom-0 p-4 space-y-1.5 ${
              cfg.showScoreCircleOnImages &&
              review.score !== null &&
              cfg.scoreCirclePosition === 'bottom-right'
                ? 'pr-16'
                : ''
            }`}
          >
            <p className="text-[11px] text-white/75 truncate">
              {category}
              {review.releaseYear ? ` · ${review.releaseYear}` : ''}
              {cfg.showVideoDurationBadge && review.parsedVideo.valid
                ? ` · ${review.parsedVideo.platformLabel}${review.videoDuration ? ` (${review.videoDuration})` : ''}`
                : ''}
            </p>
            <h3
              className="text-base font-bold leading-snug text-white line-clamp-2"
              style={{ fontFamily: 'var(--valdevra-font-display)' }}
            >
              {localized.title}
            </h3>
            {review.affiliatePrice ? (
              <p className="font-mono text-xs font-semibold tabular-nums text-white/95 flex flex-wrap items-baseline gap-1.5">
                <span>{review.affiliatePrice}</span>
                {review.affiliateOriginalPrice ? (
                  <span className="text-[10px] font-normal line-through text-white/60">
                    {review.affiliateOriginalPrice}
                  </span>
                ) : null}
                {review.affiliateDiscountLabel ? (
                  <span className="font-normal" style={{ color: grad.end }}>
                    {review.affiliateDiscountLabel}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>

        {cfg.showAffiliateButtonOnCards && review.affiliateUrl ? (
          <div className="p-3 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
            <AffiliateCtaButton
              review={review}
              cfg={cfg}
              sanitizeUrl={sanitizeUrl}
              size="sm"
              showPrice={false}
              fullWidth
              fallbackLabel={preset.defaultCtaText}
            />
          </div>
        ) : null}
      </motion.article>
    );
  }

  if (variant === 'compact') {
    return (
      <motion.article
        initial={timing.enabled ? { opacity: 1, y: 6 } : false}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{
          duration: timing.duration,
          delay: timing.enabled ? Math.min(index, 6) * 0.035 : 0,
        }}
        className="group flex flex-col sm:flex-row sm:items-center gap-4 border p-3.5 transition-colors"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div
          onClick={openArticle}
          role="link"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openArticle();
            }
          }}
          className="relative aspect-video sm:w-48 shrink-0 overflow-hidden cursor-pointer"
          style={{ borderRadius: 'calc(var(--valdevra-radius-card) - 4px)' }}
        >
          <ResilientCoverImage
            primaryUrl={cover.primaryUrl}
            fallbackUrl={cover.fallbackUrl}
            alt={localized.title}
            title={localized.title}
            gradientStart={grad.start}
            gradientEnd={grad.end}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {cfg.showScoreCircleOnImages && review.score !== null ? (
            <div
              className={`absolute ${
                cfg.scoreCirclePosition === 'bottom-right' ? 'right-2 bottom-2' : 'right-2 top-2'
              }`}
            >
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="sm"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={cfg.animationStyle}
                onImage
              />
            </div>
          ) : null}
          {review.parsedVideo.valid && onQuickPreviewVideo ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickPreviewVideo(entry);
              }}
              aria-label={`Preview video for ${localized.title}`}
              className="absolute left-2 bottom-2 inline-flex items-center gap-1 bg-black/72 px-2 py-1 text-[10px] font-semibold text-white hover:bg-black/90 cursor-pointer"
              style={{ borderRadius: 'var(--valdevra-radius-button)' }}
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Preview</span>
            </button>
          ) : null}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <p className="text-xs truncate" style={{ color: 'var(--valdevra-text-muted)' }}>
            {category}
            {review.releaseYear ? ` · ${review.releaseYear}` : ''}
            {cfg.showVideoDurationBadge && review.parsedVideo.valid
              ? ` · ${review.parsedVideo.platformLabel} Clip${review.videoDuration ? ` (${review.videoDuration})` : ''}`
              : ''}
          </p>
          <button
            type="button"
            onClick={openArticle}
            className="block text-left text-base sm:text-lg font-bold tracking-tight hover:underline truncate w-full cursor-pointer"
            style={{
              fontFamily: 'var(--valdevra-font-display)',
              color: 'var(--valdevra-text)',
            }}
          >
            {localized.title}
          </button>
          {excerpt ? (
            <p className="text-xs line-clamp-2" style={{ color: 'var(--valdevra-text-muted)' }}>
              {excerpt}
            </p>
          ) : null}
          {review.score !== null ? (
            <div className="flex items-center gap-3 pt-1 max-w-xs">
              <AnimatedScoreBar
                score={review.score}
                barStyle={cfg.scoreBarStyle}
                animationStyle={cfg.animationStyle}
                gradientStart={grad.start}
                gradientEnd={grad.end}
                index={index}
                size="sm"
                className="flex-1"
              />
              <span
                className="font-mono text-xs font-bold tabular-nums shrink-0"
                style={{ color: 'var(--valdevra-text)' }}
              >
                {formatScoreForScale(review.score, cfg.scoreScale)}/{cfg.scoreScale}
              </span>
            </div>
          ) : null}
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
          {review.affiliatePrice ? (
            <div className="sm:text-right">
              <p className="flex items-baseline sm:justify-end gap-1.5">
                <span
                  className="font-mono text-base font-bold tabular-nums"
                  style={{ color: 'var(--valdevra-text)' }}
                >
                  {review.affiliatePrice}
                </span>
                {review.affiliateOriginalPrice ? (
                  <span
                    className="font-mono text-[11px] line-through tabular-nums"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {review.affiliateOriginalPrice}
                  </span>
                ) : null}
              </p>
              {review.affiliateDiscountLabel ? (
                <p
                  className="font-mono text-[11px]"
                  style={{ color: 'var(--valdevra-highlight-text)' }}
                >
                  {review.affiliateDiscountLabel}
                </p>
              ) : null}
            </div>
          ) : null}
          {cfg.showAffiliateButtonOnCards && review.affiliateUrl ? (
            <AffiliateCtaButton
              review={review}
              cfg={cfg}
              sanitizeUrl={sanitizeUrl}
              size="sm"
              showPrice={false}
              fallbackLabel={preset.defaultCtaText}
            />
          ) : (
            <button
              type="button"
              onClick={openArticle}
              className="border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Read Review
            </button>
          )}
        </div>
      </motion.article>
    );
  }

  const ratioClass =
    variant === 'shelf' ? 'aspect-video' : getAspectRatioClass(cfg.cardAspectRatio);

  return (
    <motion.article
      initial={timing.enabled ? { opacity: 1, y: Math.min(8, timing.offsetY) } : false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{
        duration: timing.duration,
        delay: timing.enabled ? Math.min(index, 6) * timing.stagger : 0,
        ease: timing.ease,
      }}
      className={`group flex flex-col overflow-hidden border transition-transform duration-200 hover:-translate-y-0.5 ${
        variant === 'shelf' ? 'w-[290px] sm:w-[320px] shrink-0 snap-start' : 'h-full'
      }`}
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      {/* Cover Image with Right Circle Gradient Note */}
      <div
        onClick={openArticle}
        role="link"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openArticle();
          }
        }}
        className={`relative w-full overflow-hidden cursor-pointer ${ratioClass}`}
      >
        <ResilientCoverImage
          primaryUrl={cover.primaryUrl}
          fallbackUrl={cover.fallbackUrl}
          alt={localized.title}
          title={localized.title}
          gradientStart={grad.start}
          gradientEnd={grad.end}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/72 via-black/12 to-black/15" />

        {cfg.showScoreCircleOnImages && review.score !== null ? (
          <div className={`absolute ${ringAnchorClass} z-10`}>
            <ReviewScoreRing
              score={review.score}
              scale={cfg.scoreScale}
              size="sm"
              gradientStart={grad.start}
              gradientEnd={grad.end}
              animationStyle={cfg.animationStyle}
              onImage
            />
          </div>
        ) : null}

        {review.parsedVideo.valid && cfg.showVideoDurationBadge ? (
          onQuickPreviewVideo ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickPreviewVideo(entry);
              }}
              aria-label={`Quick preview ${review.parsedVideo.platformLabel} video for ${localized.title}`}
              className="absolute left-3 bottom-3 z-10 inline-flex items-center gap-1.5 bg-black/68 hover:bg-black/88 backdrop-blur-sm px-2.5 py-1 text-[11px] font-medium text-white transition-colors cursor-pointer"
              style={{ borderRadius: 'var(--valdevra-radius-button)' }}
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>
                {review.parsedVideo.platformLabel}
                {review.videoDuration ? ` · ${review.videoDuration}` : ''}
              </span>
            </button>
          ) : (
            <div className="pointer-events-none absolute left-3 bottom-3 flex items-center gap-1.5 text-[11px] font-medium text-white/95 drop-shadow">
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>
                {review.parsedVideo.platformLabel}
                {review.videoDuration ? ` · ${review.videoDuration}` : ''}
              </span>
            </div>
          )
        ) : null}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5 gap-3">
        <div className="space-y-1.5 flex-1">
          <p className="text-xs truncate" style={{ color: 'var(--valdevra-text-muted)' }}>
            <span>{category}</span>
            <span aria-hidden="true"> · </span>
            <span>{review.releaseYear || formatPublishedDate(entry.publishedAt)}</span>
            {review.badgeLabel ? (
              <>
                <span aria-hidden="true"> · </span>
                <span style={{ color: 'var(--valdevra-highlight-text)' }}>{review.badgeLabel}</span>
              </>
            ) : null}
          </p>
          <button
            type="button"
            onClick={openArticle}
            className="block text-left text-base sm:text-lg font-bold leading-snug tracking-tight hover:underline line-clamp-2 cursor-pointer"
            style={{
              fontFamily: 'var(--valdevra-font-display)',
              color: 'var(--valdevra-text)',
            }}
          >
            {localized.title}
          </button>
          {excerpt ? (
            <p
              className="text-xs sm:text-sm leading-relaxed line-clamp-2"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              {excerpt}
            </p>
          ) : null}
        </div>

        {/* Mini animated gradient score line */}
        {review.score !== null ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: 'var(--valdevra-text-muted)' }}>{review.verdictTitle}</span>
              <span
                className="font-mono font-semibold tabular-nums"
                style={{ color: 'var(--valdevra-text)' }}
              >
                {formatScoreForScale(review.score, cfg.scoreScale)}/{cfg.scoreScale}
              </span>
            </div>
            <AnimatedScoreBar
              score={review.score}
              barStyle={cfg.scoreBarStyle}
              animationStyle={cfg.animationStyle}
              gradientStart={grad.start}
              gradientEnd={grad.end}
              index={index}
              size="xs"
            />
          </div>
        ) : null}

        {/* Baseline-aligned Affiliate Footer */}
        <div
          className="flex items-center justify-between gap-3 pt-3 border-t"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          {review.affiliatePrice ? (
            <div className="min-w-0">
              <p className="flex items-baseline gap-1.5 truncate">
                <span
                  className="font-mono text-sm font-bold tabular-nums"
                  style={{ color: 'var(--valdevra-text)' }}
                >
                  {review.affiliatePrice}
                </span>
                {review.affiliateOriginalPrice ? (
                  <span
                    className="font-mono text-[10px] line-through tabular-nums"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {review.affiliateOriginalPrice}
                  </span>
                ) : null}
              </p>
              {review.affiliateDiscountLabel ? (
                <p
                  className="font-mono text-[10px] truncate"
                  style={{ color: 'var(--valdevra-highlight-text)' }}
                >
                  {review.affiliateDiscountLabel}
                </p>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={openArticle}
              className="text-xs font-semibold hover:underline whitespace-nowrap cursor-pointer"
              style={{ color: 'var(--valdevra-highlight-text)' }}
            >
              Read review
            </button>
          )}

          {cfg.showAffiliateButtonOnCards && review.affiliateUrl ? (
            <AffiliateCtaButton
              review={review}
              cfg={cfg}
              sanitizeUrl={sanitizeUrl}
              size="sm"
              showPrice={false}
              fallbackLabel={preset.defaultCtaText}
            />
          ) : (
            <button
              type="button"
              onClick={openArticle}
              className="text-xs font-medium hover:underline whitespace-nowrap cursor-pointer"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              Details
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
