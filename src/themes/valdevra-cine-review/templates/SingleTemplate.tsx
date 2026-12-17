import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowUpRight, Play, X } from 'lucide-react';
import {
  ThemeBlockRenderer,
  ValdevraSlot,
  buildThemeSlotContext,
  computeReadingTime,
  formatScoreForScale,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  resolveReviewCoverImage,
  type ValdevraContentEntry,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import { AffiliateCtaButton } from '../components/AffiliateCtaButton';
import { CinemaVideoPlayer } from '../components/CinemaVideoPlayer';
import { ResilientCoverImage } from '../components/ResilientCoverImage';
import { ReviewScoreRing } from '../components/ReviewScoreRing';
import { ReviewScorecardBox } from '../components/ReviewScorecardBox';
import { ReviewStoreCard } from '../components/ReviewStoreCard';
import { VideoLightboxModal } from '../components/VideoLightboxModal';
import {
  formatPublishedDate,
  getHeaderScrimBackground,
  getMotionTimings,
  resolveAffiliateStoreLabel,
  resolveCineCustomizer,
  resolveThemeGradient,
} from '../utils';

const FORMAT_LABELS = {
  review: 'Critic Review',
  movie: 'Cinema & Film Review',
  product: 'Product & Affiliate Guide',
  tutorial: 'Video Tutorial & Guide',
  comparison: 'Head-to-Head Comparison',
} as const;

export function SingleTemplate(props: ValdevraThemeTemplateProps) {
  const { entry, entries, blocks, locale, onNavigate, sanitizeHtml, sanitizeUrl, customizer } =
    props;

  const cfg = resolveCineCustomizer(customizer);
  const grad = resolveThemeGradient(cfg);
  const slotCtx = buildThemeSlotContext(props);

  const relatedPosts = useMemo(
    () =>
      entries
        .filter((e) => e.typeId === 'post' && e.status === 'published' && e.id !== entry?.id)
        .slice(0, 3),
    [entries, entry?.id]
  );

  const [showStickyBuy, setShowStickyBuy] = useState(false);
  const [dismissedStickyBuy, setDismissedStickyBuy] = useState(false);
  const [prevEntryId, setPrevEntryId] = useState<string | undefined>(entry?.id);
  const [previewEntry, setPreviewEntry] = useState<ValdevraContentEntry | null>(null);

  if (entry?.id !== prevEntryId) {
    setPrevEntryId(entry?.id);
    setDismissedStickyBuy(false);
  }

  useEffect(() => {
    const onScroll = () => {
      setShowStickyBuy(window.scrollY > 520);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!entry) return null;

  const localized = getLocalizedContent(entry, locale);
  const review = resolveEntryReviewData(localized.fields, {
    niche: cfg.reviewPreset,
    articleFormat: cfg.defaultArticleFormat,
    videoPosition: cfg.defaultVideoPosition,
    reviewBoxPosition: cfg.defaultReviewBoxPosition,
  });
  const preset = getReviewNichePreset(review.niche);
  const cover = resolveReviewCoverImage(localized.fields, review);
  const animMode =
    review.animationStyle === 'inherit' ? cfg.animationStyle : review.animationStyle;
  const timing = getMotionTimings(animMode);
  const reading = computeReadingTime(localized.blocks);

  const category =
    typeof localized.fields.category === 'string' && localized.fields.category.trim()
      ? localized.fields.category.trim()
      : preset.label;
  const excerpt =
    typeof localized.fields.excerpt === 'string' ? localized.fields.excerpt.trim() : '';

  const safeHeaderHref =
    cfg.showHeaderImageLink && review.headerImageClickable && review.headerImageLink
      ? sanitizeUrl(review.headerImageLink)
      : '';
  const hasClickableHeader = Boolean(safeHeaderHref && safeHeaderHref !== '#');

  const hasVideo = review.parsedVideo.valid && review.videoPosition !== 'none';
  const replaceHeroWithVideo = hasVideo && review.videoPosition === 'replace-image';

  // Split blocks in half so video or review scorecard can sit cleanly at "center"
  const splitIndex = Math.max(1, Math.ceil(localized.blocks.length / 2));
  const firstHalfBlocks = localized.blocks.slice(0, splitIndex);
  const secondHalfBlocks = localized.blocks.slice(splitIndex);

  const showSidebarColumn = cfg.showSidebar || review.reviewBoxPosition === 'sidebar';
  const showSidebarCompactCard =
    review.enabled &&
    review.reviewBoxPosition !== 'top' &&
    review.reviewBoxPosition !== 'split-top-bottom';
  const hasSidebarDetailsBelow =
    review.reviewBoxPosition === 'sidebar' &&
    review.enabled &&
    ((cfg.showProsCons && (review.pros.length > 0 || review.cons.length > 0)) ||
      (cfg.showSpecsTable && review.specs.length > 0) ||
      review.affiliateOffers.length > 0);
  const storeLabel = resolveAffiliateStoreLabel(review, cfg);
  const backLabel = cfg.storeHeadingText.trim() || preset.storeTitle;
  const videoSectionEyebrow =
    review.videoTitle.trim() &&
    review.videoTitle.trim().toLowerCase() !== cfg.videoSectionTitle.trim().toLowerCase()
      ? cfg.videoSectionTitle
      : undefined;

  // Smart placement for videoPosition === 'before-review': follows the actual review box slot
  const beforeReviewAnchor: 'top' | 'center' | 'bottom' =
    review.reviewBoxPosition === 'top'
      ? 'top'
      : review.reviewBoxPosition === 'center'
        ? 'center'
        : 'bottom';

  // Smart placement for reviewBoxPosition === 'after-video': follows the actual video slot
  const afterVideoAnchor: 'top' | 'center' | 'before-review' | 'bottom' = !hasVideo
    ? 'top'
    : review.videoPosition === 'center'
      ? 'center'
      : review.videoPosition === 'before-review'
        ? 'before-review'
        : review.videoPosition === 'bottom'
          ? 'bottom'
          : 'top';

  const shouldSplitBlocks =
    (hasVideo && review.videoPosition === 'center') ||
    (hasVideo && review.videoPosition === 'before-review' && beforeReviewAnchor === 'center') ||
    review.reviewBoxPosition === 'center' ||
    (review.reviewBoxPosition === 'after-video' && afterVideoAnchor === 'center');

  const trimmedFeaturedImage =
    typeof localized.fields.featuredImage === 'string'
      ? localized.fields.featuredImage.trim()
      : '';

  const renderVideoSection = (compactHeader = false) => {
    if (!hasVideo) return null;
    return (
      <div id="article-video" data-video-position={review.videoPosition}>
        <CinemaVideoPlayer
          video={review.parsedVideo}
          title={review.videoTitle || localized.title}
          sectionTitle={review.videoTitle || cfg.videoSectionTitle}
          eyebrowLabel={videoSectionEyebrow}
          videoRole={review.videoRole}
          duration={review.videoDuration}
          showDurationBadge={cfg.showVideoDurationBadge}
          posterUrl={
            review.coverImageSource === 'auto-from-video'
              ? cover.primaryUrl
              : trimmedFeaturedImage || cover.primaryUrl
          }
          fallbackPosterUrl={cover.fallbackUrl}
          gradientStart={grad.start}
          gradientEnd={grad.end}
          sanitizeUrl={sanitizeUrl}
          compactHeader={compactHeader}
          rightOverlayPosition={cfg.scoreCirclePosition}
          rightOverlay={
            replaceHeroWithVideo &&
            cfg.showScoreCircleOnImages &&
            review.showHeaderScoreCircle &&
            review.score !== null ? (
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="lg"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={animMode}
                showVerdictLabel
                labelOverride={review.verdictTitle}
                onImage
              />
            ) : undefined
          }
        />
      </div>
    );
  };

  const renderFullReviewBox = () =>
    review.enabled ? (
      <div data-review-box-position={review.reviewBoxPosition}>
        <ReviewScorecardBox
          title={localized.title}
          review={review}
          cfg={cfg}
          sanitizeUrl={sanitizeUrl}
        />
      </div>
    ) : null;

  const showCoverRing =
    cfg.showScoreCircleOnImages && review.showHeaderScoreCircle && review.score !== null;

  const ringAnchorClass =
    cfg.scoreCirclePosition === 'bottom-right'
      ? 'right-4 bottom-4 sm:right-6 sm:bottom-6'
      : 'right-4 top-4 sm:right-6 sm:top-6';

  const tutorialFacts: { label: string; value: string }[] =
    review.articleFormat === 'tutorial'
      ? [
          { label: 'Format', value: review.videoRole || 'Video Walkthrough' },
          ...(hasVideo ? [{ label: 'Platform', value: review.parsedVideo.platformLabel }] : []),
          ...(cfg.showVideoDurationBadge && review.videoDuration
            ? [{ label: 'Clip Length', value: review.videoDuration }]
            : []),
          { label: 'Read Time', value: reading.label },
          ...review.specs,
        ].slice(0, 4)
      : review.specs.slice(0, 4);

  const showTopFactsRibbon =
    cfg.showSpecsTable &&
    (review.articleFormat === 'movie' ||
      review.articleFormat === 'product' ||
      review.articleFormat === 'tutorial' ||
      review.articleFormat === 'comparison') &&
    tutorialFacts.length > 0;

  return (
    <article
      data-article-format={review.articleFormat}
      className="mx-auto px-4 sm:px-6 pt-6 pb-20 space-y-8"
      style={{ maxWidth: 'var(--valdevra-container-max)' }}
    >
      {/* Back navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline cursor-pointer"
          style={{ color: 'var(--valdevra-text-muted)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {backLabel}</span>
        </button>

        <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
          {FORMAT_LABELS[review.articleFormat]}
          {review.releaseYear ? ` · ${review.releaseYear}` : ''}
          {` · ${reading.label}`}
        </p>
      </div>

      {/* Article Header Title & Meta */}
      <motion.header
        initial={timing.enabled ? { opacity: 0, y: 12 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: timing.duration, ease: timing.ease }}
        className="space-y-4 max-w-4xl"
      >
        <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
          <span>{category}</span>
          <span aria-hidden="true"> · </span>
          <span>{formatPublishedDate(entry.publishedAt)}</span>
          {review.badgeLabel ? (
            <>
              <span aria-hidden="true"> · </span>
              <span style={{ color: 'var(--valdevra-highlight-text)' }}>{review.badgeLabel}</span>
            </>
          ) : null}
          {hasVideo ? (
            <>
              <span aria-hidden="true"> · </span>
              <span>{review.parsedVideo.platformLabel} Clip Included</span>
            </>
          ) : null}
        </p>

        <h1
          className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]"
          style={{
            fontFamily: 'var(--valdevra-font-display)',
            color: 'var(--valdevra-text)',
            textWrap: 'balance',
          }}
        >
          {localized.title}
        </h1>

        {excerpt ? (
          <p
            className="text-base sm:text-lg leading-relaxed max-w-3xl"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            {excerpt}
          </p>
        ) : null}
      </motion.header>

      {/* ================================================================ */}
      {/* HERO COVER IMAGE (with optional link, right circle note & CTA)   */}
      {/* OR Video in place of image when videoPosition === 'replace-image'*/}
      {/* ================================================================ */}
      {replaceHeroWithVideo ? (
        <div className="space-y-4">
          {renderVideoSection(true)}
          {cfg.showAffiliateButtonOnHeader &&
          review.showHeaderAffiliateButton &&
          review.affiliateUrl ? (
            <div
              className="flex flex-wrap items-center justify-between gap-4 border p-4 sm:p-5"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                borderRadius: 'var(--valdevra-radius-card)',
              }}
            >
              <div>
                {hasClickableHeader ? (
                  <a
                    href={safeHeaderHref}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    className="inline-flex items-center gap-1 text-xs hover:underline"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    <span>{storeLabel}</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {storeLabel}
                  </p>
                )}
                {review.affiliatePrice ? (
                  <p
                    className="font-mono text-xl font-bold tabular-nums"
                    style={{ color: 'var(--valdevra-text)' }}
                  >
                    {review.affiliatePrice}
                    {review.affiliateDiscountLabel ? (
                      <span
                        className="ml-2 text-xs font-semibold"
                        style={{ color: 'var(--valdevra-highlight-text)' }}
                      >
                        {review.affiliateDiscountLabel}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
              <AffiliateCtaButton
                review={review}
                cfg={cfg}
                sanitizeUrl={sanitizeUrl}
                size="md"
                showPrice={false}
                showCoupon
                fallbackLabel={preset.defaultCtaText}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <motion.div
          initial={timing.enabled ? { opacity: 0, y: 12 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: timing.duration, delay: 0.06, ease: timing.ease }}
          className="relative overflow-hidden border aspect-[16/9] min-h-[236px] sm:min-h-0 max-h-[470px] w-full"
          style={{
            borderColor: 'var(--valdevra-border)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          {hasClickableHeader ? (
            <a
              href={safeHeaderHref}
              target="_blank"
              rel="noopener noreferrer sponsored"
              aria-label={`Open link for ${localized.title}`}
              className="group block h-full w-full"
            >
              <ResilientCoverImage
                primaryUrl={cover.primaryUrl}
                fallbackUrl={cover.fallbackUrl}
                alt={localized.title}
                title={localized.title}
                gradientStart={grad.start}
                gradientEnd={grad.end}
                loading="eager"
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
              />
            </a>
          ) : (
            <ResilientCoverImage
              primaryUrl={cover.primaryUrl}
              fallbackUrl={cover.fallbackUrl}
              alt={localized.title}
              title={localized.title}
              gradientStart={grad.start}
              gradientEnd={grad.end}
              loading="eager"
              className="h-full w-full object-cover"
            />
          )}

          {/* Measured overlay scrim */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: getHeaderScrimBackground(cfg.headerImageOverlayStyle, 'card-image'),
            }}
          />

          {/* Right-side Animated SVG Circle Gradient Note */}
          {showCoverRing ? (
            <div
              data-score-circle-position={cfg.scoreCirclePosition}
              className={`absolute ${ringAnchorClass} z-20 ${
                cfg.scoreCirclePosition === 'bottom-right'
                  ? 'scale-[0.82] origin-bottom-right sm:scale-100'
                  : 'scale-[0.86] origin-top-right sm:scale-100'
              }`}
            >
              <ReviewScoreRing
                score={review.score!}
                scale={cfg.scoreScale}
                size="lg"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={animMode}
                showVerdictLabel
                labelOverride={review.verdictTitle}
                onImage
              />
            </div>
          ) : null}

          {/* Bottom Header Image Bar: Optional Quick Actions + Affiliate CTA Button */}
          <div
            className={`absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-end justify-between gap-3 sm:gap-4 p-3.5 sm:p-6 ${
              showCoverRing && cfg.scoreCirclePosition === 'bottom-right'
                ? 'pr-[112px] sm:pr-36'
                : ''
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 max-w-full">
              {cfg.showAffiliateButtonOnHeader &&
              review.showHeaderAffiliateButton &&
              review.affiliateUrl ? (
                <AffiliateCtaButton
                  review={review}
                  cfg={cfg}
                  sanitizeUrl={sanitizeUrl}
                  size="md"
                  showPrice
                  onImage
                  fallbackLabel={preset.defaultCtaText}
                />
              ) : null}

              {hasVideo && review.videoPosition !== 'manual' ? (
                <a
                  href="#article-video"
                  className="inline-flex items-center gap-1.5 border border-white/25 bg-black/55 backdrop-blur-md px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs font-semibold text-white hover:bg-black/70 whitespace-nowrap max-w-full min-w-0"
                  style={{ borderRadius: 'var(--valdevra-radius-button)' }}
                >
                  <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                  <span className="truncate">
                    Watch {review.videoRole}
                    {cfg.showVideoDurationBadge && review.videoDuration
                      ? ` · ${review.videoDuration}`
                      : ''}
                  </span>
                </a>
              ) : null}
            </div>

            {hasClickableHeader && cfg.scoreCirclePosition !== 'bottom-right' ? (
              <a
                href={safeHeaderHref}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-white/90 hover:text-white underline-offset-4 hover:underline whitespace-nowrap"
              >
                <span>{storeLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </motion.div>
      )}

      {/* Format-specific compact facts ribbon for movie / product / tutorial / comparison */}
      {showTopFactsRibbon ? (
        <dl
          data-top-specs-ribbon="true"
          className="grid grid-cols-2 sm:grid-cols-4 gap-4 border p-4 sm:p-5 text-xs"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          {tutorialFacts.map((sp) => (
            <div key={sp.label} className="space-y-0.5 min-w-0">
              <dt style={{ color: 'var(--valdevra-text-muted)' }}>{sp.label}</dt>
              <dd
                className="font-mono text-sm font-semibold truncate"
                style={{ color: 'var(--valdevra-text)' }}
              >
                {sp.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {/* Main Content Grid + Optional Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className={`${showSidebarColumn ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-10 min-w-0`}>
          {/* Video: BEFORE-REVIEW when reviewBoxPosition === 'top' */}
          {hasVideo && review.videoPosition === 'before-review' && beforeReviewAnchor === 'top'
            ? renderVideoSection()
            : null}

          {/* Review Box: TOP or SPLIT-TOP-BOTTOM teaser */}
          {review.reviewBoxPosition === 'top' ? renderFullReviewBox() : null}
          {review.reviewBoxPosition === 'split-top-bottom' && review.enabled ? (
            <ReviewScorecardBox
              title={localized.title}
              review={review}
              cfg={cfg}
              sanitizeUrl={sanitizeUrl}
              compact
            />
          ) : null}

          {/* Video: AFTER-IMAGE (default right after default hero image!) */}
          {hasVideo && review.videoPosition === 'after-image' ? renderVideoSection() : null}

          {/* Review Box: AFTER-VIDEO (when video is at top / after-image / replace-image / manual / hidden) */}
          {review.reviewBoxPosition === 'after-video' && afterVideoAnchor === 'top'
            ? renderFullReviewBox()
            : null}

          {/* Article Body — First Half */}
          <div className="space-y-5 text-[15px] sm:text-base leading-[1.75]">
            <ThemeBlockRenderer
              blocks={shouldSplitBlocks ? firstHalfBlocks : localized.blocks}
              definitions={blocks}
              sanitizeHtml={sanitizeHtml}
              sanitizeUrl={sanitizeUrl}
            />
          </div>

          {/* Center-placed Video or Review Scorecard */}
          {hasVideo &&
          (review.videoPosition === 'center' ||
            (review.videoPosition === 'before-review' && beforeReviewAnchor === 'center'))
            ? renderVideoSection()
            : null}
          {review.reviewBoxPosition === 'center' ||
          (review.reviewBoxPosition === 'after-video' && afterVideoAnchor === 'center')
            ? renderFullReviewBox()
            : null}

          {/* Article Body — Second Half (only when split) */}
          {shouldSplitBlocks && secondHalfBlocks.length > 0 ? (
            <div className="space-y-5 text-[15px] sm:text-base leading-[1.75]">
              <ThemeBlockRenderer
                blocks={secondHalfBlocks}
                definitions={blocks}
                sanitizeHtml={sanitizeHtml}
                sanitizeUrl={sanitizeUrl}
              />
            </div>
          ) : null}

          {/* Video: BEFORE-REVIEW (when review is bottom / split / sidebar / after-video) */}
          {hasVideo && review.videoPosition === 'before-review' && beforeReviewAnchor === 'bottom'
            ? renderVideoSection()
            : null}
          {review.reviewBoxPosition === 'after-video' && afterVideoAnchor === 'before-review'
            ? renderFullReviewBox()
            : null}
        </div>

        {/* Sticky Sidebar Rail */}
        {showSidebarColumn ? (
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {showSidebarCompactCard ? (
              <ReviewScorecardBox
                title={localized.title}
                review={review}
                cfg={cfg}
                sanitizeUrl={sanitizeUrl}
                compact
                showDisclosureInCompact={
                  review.reviewBoxPosition === 'sidebar' && !hasSidebarDetailsBelow
                }
              />
            ) : null}

            <ValdevraSlot
              name="frontend.sidebar"
              context={slotCtx}
              className="space-y-4"
            />
          </aside>
        ) : null}
      </div>

      {/* Review Box: BOTTOM (DEFAULT — full-width below article+sidebar so sidebar stops cleanly above it) */}
      {review.reviewBoxPosition === 'bottom' ||
      review.reviewBoxPosition === 'split-top-bottom' ? (
        <div className="pt-2">{renderFullReviewBox()}</div>
      ) : null}

      {/* When reviewBoxPosition is 'sidebar', keep Pros/Cons, Specs & Multi-Store Price Comparison accessible below */}
      {hasSidebarDetailsBelow ? (
        <div className="pt-2">
          <ReviewScorecardBox
            title={localized.title}
            review={review}
            cfg={cfg}
            sanitizeUrl={sanitizeUrl}
            detailsOnly
          />
        </div>
      ) : null}

      {/* Video: BOTTOM */}
      {hasVideo && review.videoPosition === 'bottom' ? (
        <div className="pt-2">{renderVideoSection()}</div>
      ) : null}

      {/* Review Box: AFTER-VIDEO when video is placed at bottom */}
      {review.reviewBoxPosition === 'after-video' && afterVideoAnchor === 'bottom' ? (
        <div className="pt-2">{renderFullReviewBox()}</div>
      ) : null}

      {/* Related Reviews Row */}
      {relatedPosts.length > 0 ? (
        <section
          aria-label="More reviews"
          className="pt-10 border-t space-y-5"
          style={{ borderColor: 'var(--valdevra-border)' }}
        >
          <div className="flex items-center justify-between gap-4">
            <h2
              className="text-xl sm:text-2xl font-bold tracking-tight"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              More Reviews &amp; Deals
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/archive/post')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--valdevra-highlight-text)' }}
            >
              Browse all
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedPosts.map((rel, idx) => (
              <ReviewStoreCard
                key={rel.id}
                entry={rel}
                locale={locale}
                cfg={cfg}
                onNavigate={onNavigate}
                sanitizeUrl={sanitizeUrl}
                onQuickPreviewVideo={setPreviewEntry}
                variant="grid"
                index={idx}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Compact Sticky Scroll Affiliate Quick-Buy Bar (<= 56px, dismissible) */}
      {showStickyBuy && !dismissedStickyBuy && review.affiliateUrl ? (
        <div
          role="region"
          aria-label="Quick partner offer"
          className="fixed inset-x-0 bottom-0 z-30 h-14 border-t backdrop-blur-md"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'color-mix(in srgb, var(--valdevra-surface) 92%, transparent)',
          }}
        >
          <div
            className="mx-auto flex h-full items-center justify-between gap-3 px-4 sm:px-6"
            style={{ maxWidth: 'var(--valdevra-container-max)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              {review.score !== null ? (
                <span
                  className="font-mono text-xs font-extrabold tabular-nums text-white px-2 py-1 shrink-0"
                  style={{
                    backgroundImage: grad.css,
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {formatScoreForScale(review.score, cfg.scoreScale)}/{cfg.scoreScale}
                </span>
              ) : null}
              <div className="min-w-0">
                <p
                  className="text-xs sm:text-sm font-bold truncate"
                  style={{
                    fontFamily: 'var(--valdevra-font-display)',
                    color: 'var(--valdevra-text)',
                  }}
                >
                  {localized.title}
                </p>
                <p
                  className="hidden sm:block text-[11px] truncate"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {storeLabel}
                  {review.affiliateDiscountLabel ? ` · ${review.affiliateDiscountLabel}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <AffiliateCtaButton
                review={review}
                cfg={cfg}
                sanitizeUrl={sanitizeUrl}
                size="sm"
                showPrice
                fallbackLabel={preset.defaultCtaText}
              />
              <button
                type="button"
                onClick={() => setDismissedStickyBuy(true)}
                aria-label="Dismiss quick buy bar"
                className="flex h-8 w-8 items-center justify-center border cursor-pointer transition-opacity hover:opacity-80"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  color: 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <VideoLightboxModal
        entry={previewEntry}
        locale={locale}
        cfg={cfg}
        onClose={() => setPreviewEntry(null)}
        onNavigate={onNavigate}
        sanitizeUrl={sanitizeUrl}
      />
    </article>
  );
}
