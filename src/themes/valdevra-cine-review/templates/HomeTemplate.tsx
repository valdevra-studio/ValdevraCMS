import React, { useMemo, useState } from 'react';
import { motion } from '@/src/valdevra/motionReact';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Columns2,
  Film,
  LayoutGrid,
  List,
  Newspaper,
  Play,
  SlidersHorizontal,
} from '@/src/valdevra/iconsReact';
import {
  REVIEW_NICHE_PRESETS,
  ValdevraSlot,
  buildThemeSlotContext,
  computeDiscountPercentValue,
  formatScoreForScale,
  getLocalizedContent,
  getReviewNichePreset,
  resolveEntryReviewData,
  resolveReviewCoverImage,
  type ValdevraContentEntry,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import { AffiliateCtaButton } from '../components/AffiliateCtaButton';
import { AnimatedScoreBar } from '../components/AnimatedScoreBar';
import { ResilientCoverImage } from '../components/ResilientCoverImage';
import { ReviewScoreRing } from '../components/ReviewScoreRing';
import { ReviewStoreCard } from '../components/ReviewStoreCard';
import { VideoLightboxModal } from '../components/VideoLightboxModal';
import type { CineReviewCustomizer } from '../customizer';
import {
  extractReviewCategories,
  formatPublishedDate,
  getGridColumnsClass,
  getHeaderScrimBackground,
  getMotionTimings,
  getPosterGridColumnsClass,
  resolveAffiliateStoreLabel,
  resolveCineCustomizer,
  resolveThemeGradient,
} from '../utils';

type SortMode = 'top-rated' | 'newest' | 'video-first' | 'deals' | 'savings';
type QuickLayout = CineReviewCustomizer['storeLayout'];

export function HomeTemplate(props: ValdevraThemeTemplateProps) {
  const { entries, locale, onNavigate, sanitizeUrl, customizer } = props;
  const cfg = resolveCineCustomizer(customizer);
  const grad = resolveThemeGradient(cfg);
  const preset = getReviewNichePreset(cfg.reviewPreset);
  const timing = getMotionTimings(cfg.animationStyle);
  const slotCtx = buildThemeSlotContext(props);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedNiche, setSelectedNiche] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('top-rated');
  const [layoutOverride, setLayoutOverride] = useState<QuickLayout | null>(null);
  const [prevCfgLayout, setPrevCfgLayout] = useState<QuickLayout>(cfg.storeLayout);
  const [previewEntry, setPreviewEntry] = useState<ValdevraContentEntry | null>(null);

  if (cfg.storeLayout !== prevCfgLayout) {
    setPrevCfgLayout(cfg.storeLayout);
    setLayoutOverride(null);
  }

  const activeLayout: QuickLayout = layoutOverride ?? cfg.storeLayout;

  const publishedPosts = useMemo(
    () =>
      entries
        .filter((e) => e.typeId === 'post' && e.status === 'published')
        .sort((a, b) => {
          const da = new Date(a.publishedAt ?? a.updatedAt).getTime();
          const db = new Date(b.publishedAt ?? b.updatedAt).getTime();
          return db - da;
        }),
    [entries]
  );

  const enrichedPosts = useMemo(
    () =>
      publishedPosts.map((post) => {
        const localized = getLocalizedContent(post, locale);
        const review = resolveEntryReviewData(localized.fields, {
          niche: cfg.reviewPreset,
          articleFormat: cfg.defaultArticleFormat,
          videoPosition: cfg.defaultVideoPosition,
          reviewBoxPosition: cfg.defaultReviewBoxPosition,
        });
        const category =
          typeof localized.fields.category === 'string' && localized.fields.category.trim()
            ? localized.fields.category.trim()
            : getReviewNichePreset(review.niche).shortLabel;
        return { post, localized, review, category };
      }),
    [
      publishedPosts,
      locale,
      cfg.reviewPreset,
      cfg.defaultArticleFormat,
      cfg.defaultVideoPosition,
      cfg.defaultReviewBoxPosition,
    ]
  );

  const categories = useMemo(
    () => extractReviewCategories(publishedPosts, locale),
    [publishedPosts, locale]
  );

  const nicheCounts = useMemo(() => {
    const map = new Map<string, number>();
    let editorialCount = 0;
    for (const item of enrichedPosts) {
      if (item.review.hasExplicitNiche) {
        map.set(item.review.niche, (map.get(item.review.niche) ?? 0) + 1);
      } else {
        editorialCount += 1;
      }
    }
    return { map, editorialCount };
  }, [enrichedPosts]);

  const activeNichesInPosts = useMemo(
    () => REVIEW_NICHE_PRESETS.filter((p) => (nicheCounts.map.get(p.id) ?? 0) > 0),
    [nicheCounts]
  );

  // Flagship featured hero entry: prefer highest-scored review matching active reviewPreset
  const heroItem = useMemo(() => {
    const matchingNiche = enrichedPosts
      .filter((p) => p.review.hasExplicitNiche && p.review.niche === cfg.reviewPreset)
      .sort((a, b) => (b.review.score ?? -1) - (a.review.score ?? -1));
    if (matchingNiche.length > 0) return matchingNiche[0]!;
    const sorted = [...enrichedPosts].sort((a, b) => (b.review.score ?? -1) - (a.review.score ?? -1));
    return sorted[0] ?? null;
  }, [enrichedPosts, cfg.reviewPreset]);

  const filteredPosts = useMemo(() => {
    const list = enrichedPosts.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (selectedNiche === 'editorial') {
        if (item.review.hasExplicitNiche) return false;
      } else if (selectedNiche !== 'all') {
        if (!item.review.hasExplicitNiche || item.review.niche !== selectedNiche) return false;
      }
      if (sortMode === 'video-first' && !item.review.parsedVideo.valid) return false;
      if (sortMode === 'deals' && !item.review.affiliateUrl) return false;
      if (sortMode === 'savings') {
        const pct = computeDiscountPercentValue(
          item.review.affiliatePrice,
          item.review.affiliateOriginalPrice,
          item.review.affiliateDiscountLabel
        );
        if (pct <= 0) return false;
      }
      return true;
    });

    if (sortMode === 'savings') {
      return [...list].sort((a, b) => {
        const da = computeDiscountPercentValue(
          a.review.affiliatePrice,
          a.review.affiliateOriginalPrice,
          a.review.affiliateDiscountLabel
        );
        const db = computeDiscountPercentValue(
          b.review.affiliatePrice,
          b.review.affiliateOriginalPrice,
          b.review.affiliateDiscountLabel
        );
        return db - da || (b.review.score ?? -1) - (a.review.score ?? -1);
      });
    }
    if (sortMode === 'top-rated' || sortMode === 'video-first' || sortMode === 'deals') {
      return [...list].sort((a, b) => (b.review.score ?? -1) - (a.review.score ?? -1));
    }
    return list;
  }, [enrichedPosts, selectedCategory, selectedNiche, sortMode]);

  const videoShelfGroups = useMemo(() => {
    const map = new Map<string, ValdevraContentEntry[]>();
    for (const item of filteredPosts) {
      const label = item.review.hasExplicitNiche
        ? getReviewNichePreset(item.review.niche).label
        : 'Editorial & Guides';
      const arr = map.get(label) ?? [];
      arr.push(item.post);
      map.set(label, arr);
    }
    return Array.from(map.entries());
  }, [filteredPosts]);

  const storeHeading = cfg.storeHeadingText.trim() || preset.storeTitle;
  const storeSubtitle = cfg.storeSubtitleText.trim() || preset.storeSubtitle;
  const heroCover = heroItem
    ? resolveReviewCoverImage(heroItem.localized.fields, heroItem.review)
    : null;
  const heroHeaderHref =
    heroItem && cfg.showHeaderImageLink && heroItem.review.headerImageClickable
      ? sanitizeUrl(heroItem.review.headerImageLink)
      : '';
  const heroHasExternalLink = Boolean(heroHeaderHref && heroHeaderHref !== '#');

  return (
    <div className="space-y-12 pb-6">
      {/* ================================================================ */}
      {/* 1. CINEMATIC HERO FEATURE (Movie / Game Review Backdrop)         */}
      {/* ================================================================ */}
      {cfg.showHeroSection && heroItem ? (
        activeLayout === 'split-spotlight' ? (
          <section
            className="mx-auto px-4 sm:px-6 pt-8"
            style={{ maxWidth: 'var(--valdevra-container-max)' }}
          >
            <div
              className="grid grid-cols-1 lg:grid-cols-12 items-stretch overflow-hidden border"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                borderRadius: 'var(--valdevra-radius-card)',
              }}
            >
              <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <p className="text-xs font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
                    <span>Featured {getReviewNichePreset(heroItem.review.niche).itemNoun}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{heroItem.category}</span>
                    {heroItem.review.releaseYear ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{heroItem.review.releaseYear}</span>
                      </>
                    ) : null}
                  </p>
                  <h1
                    className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.1]"
                    style={{
                      fontFamily: 'var(--valdevra-font-display)',
                      color: 'var(--valdevra-text)',
                      textWrap: 'balance',
                    }}
                  >
                    {heroItem.localized.title}
                  </h1>
                  {typeof heroItem.localized.fields.excerpt === 'string' ? (
                    <p
                      className="text-sm sm:text-base leading-relaxed"
                      style={{ color: 'var(--valdevra-text-muted)' }}
                    >
                      {heroItem.localized.fields.excerpt}
                    </p>
                  ) : null}

                  {heroItem.review.aspects.length > 0 ? (
                    <div className="space-y-2.5 pt-2">
                      {heroItem.review.aspects.slice(0, 3).map((asp, idx) => (
                        <div key={asp.label} className="space-y-1">
                          <div className="flex justify-between text-xs">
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
                            index={idx}
                            size="sm"
                            animateOnMount
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {cfg.showAffiliateButtonOnHeader &&
                  heroItem.review.showHeaderAffiliateButton &&
                  heroItem.review.affiliateUrl ? (
                    <AffiliateCtaButton
                      review={heroItem.review}
                      cfg={cfg}
                      sanitizeUrl={sanitizeUrl}
                      size="md"
                      showPrice
                      fallbackLabel={getReviewNichePreset(heroItem.review.niche).defaultCtaText}
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onNavigate(heroItem.post.slug)}
                    className="inline-flex items-center gap-1.5 border px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      borderColor: 'var(--valdevra-border)',
                      color: 'var(--valdevra-text)',
                      borderRadius: 'var(--valdevra-radius-button)',
                    }}
                  >
                    <span>Read Full Review</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="relative lg:col-span-7 min-h-[300px] lg:min-h-[460px] overflow-hidden">
                {heroHasExternalLink ? (
                  <a
                    href={heroHeaderHref}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    aria-label={`Open featured partner offer for ${heroItem.localized.title}`}
                    className="group block h-full w-full"
                  >
                    <ResilientCoverImage
                      primaryUrl={heroCover?.primaryUrl}
                      fallbackUrl={heroCover?.fallbackUrl}
                      alt={heroItem.localized.title}
                      title={heroItem.localized.title}
                      gradientStart={grad.start}
                      gradientEnd={grad.end}
                      loading="eager"
                      className="h-full w-full lg:h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                  </a>
                ) : (
                  <ResilientCoverImage
                    primaryUrl={heroCover?.primaryUrl}
                    fallbackUrl={heroCover?.fallbackUrl}
                    alt={heroItem.localized.title}
                    title={heroItem.localized.title}
                    gradientStart={grad.start}
                    gradientEnd={grad.end}
                    loading="eager"
                    className="h-full w-full lg:h-full object-cover"
                  />
                )}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: getHeaderScrimBackground(cfg.headerImageOverlayStyle, 'card-image'),
                  }}
                />
                {cfg.showScoreCircleOnImages &&
                heroItem.review.showHeaderScoreCircle &&
                heroItem.review.score !== null ? (
                  <div
                    data-score-circle-position={cfg.scoreCirclePosition}
                    className={`absolute ${
                      cfg.scoreCirclePosition === 'bottom-right'
                        ? 'right-4 bottom-4 sm:right-5 sm:bottom-5 scale-[0.82] origin-bottom-right sm:scale-100'
                        : 'right-4 top-4 sm:right-5 sm:top-5 scale-[0.86] origin-top-right sm:scale-100'
                    } z-10`}
                  >
                    <ReviewScoreRing
                      score={heroItem.review.score}
                      scale={cfg.scoreScale}
                      size="lg"
                      gradientStart={grad.start}
                      gradientEnd={grad.end}
                      animationStyle={cfg.animationStyle}
                      showVerdictLabel
                      labelOverride={heroItem.review.verdictTitle}
                      onImage
                    />
                  </div>
                ) : null}
                {heroItem.review.parsedVideo.valid ? (
                  <button
                    type="button"
                    onClick={() => setPreviewEntry(heroItem.post)}
                    aria-label={`Quick preview video for ${heroItem.localized.title}`}
                    className={`absolute left-4 bottom-4 sm:left-5 sm:bottom-5 z-10 inline-flex items-center gap-1.5 bg-black/72 hover:bg-black/90 backdrop-blur-sm px-3.5 py-2 text-xs font-semibold text-white cursor-pointer min-w-0 ${
                      cfg.showScoreCircleOnImages &&
                      heroItem.review.showHeaderScoreCircle &&
                      heroItem.review.score !== null &&
                      cfg.scoreCirclePosition === 'bottom-right'
                        ? 'max-w-[calc(100%-136px)] sm:max-w-[calc(100%-160px)]'
                        : 'max-w-[calc(100%-32px)]'
                    }`}
                    style={{ borderRadius: 'var(--valdevra-radius-button)' }}
                  >
                    <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                    <span className="truncate">
                      Preview {heroItem.review.parsedVideo.platformLabel}
                      {cfg.showVideoDurationBadge && heroItem.review.videoDuration
                        ? ` · ${heroItem.review.videoDuration}`
                        : ''}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        ) : (
          <section
            aria-label="Featured review showcase"
            className="relative w-full overflow-hidden border-b"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="relative mx-auto w-full min-h-[460px] sm:min-h-[540px] lg:min-h-[580px] flex items-end">
              {/* Clickable or static backdrop image */}
              {heroHasExternalLink ? (
                <a
                  href={heroHeaderHref}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  aria-label={`Open featured partner offer for ${heroItem.localized.title}`}
                  className="group absolute inset-0 block"
                >
                  <ResilientCoverImage
                    primaryUrl={heroCover?.primaryUrl}
                    fallbackUrl={heroCover?.fallbackUrl}
                    alt={heroItem.localized.title}
                    title={heroItem.localized.title}
                    gradientStart={grad.start}
                    gradientEnd={grad.end}
                    loading="eager"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                  />
                </a>
              ) : (
                <div className="absolute inset-0">
                  <ResilientCoverImage
                    primaryUrl={heroCover?.primaryUrl}
                    fallbackUrl={heroCover?.fallbackUrl}
                    alt={heroItem.localized.title}
                    title={heroItem.localized.title}
                    gradientStart={grad.start}
                    gradientEnd={grad.end}
                    loading="eager"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              {/* Measured cinematic contrast scrims */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: getHeaderScrimBackground(cfg.headerImageOverlayStyle, 'hero-wide'),
                }}
              />

              {/* Subtle bottom gradient accent hairline */}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-80"
                style={{ backgroundImage: grad.css }}
              />

              {/* Top-right anchor when scoreCirclePosition === 'top-right' */}
              {cfg.scoreCirclePosition === 'top-right' &&
              cfg.showScoreCircleOnImages &&
              heroItem.review.showHeaderScoreCircle &&
              heroItem.review.score !== null ? (
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex justify-end px-4 sm:px-6 pt-6 sm:pt-8"
                  style={{ maxWidth: 'var(--valdevra-container-max)' }}
                >
                  <motion.div
                    data-score-circle-position="top-right"
                    initial={timing.enabled ? { opacity: 0, scale: 0.9 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: timing.duration, delay: 0.1, ease: timing.ease }}
                    className="pointer-events-auto flex flex-col items-end gap-2.5 shrink-0"
                  >
                    <ReviewScoreRing
                      score={heroItem.review.score}
                      scale={cfg.scoreScale}
                      size="xl"
                      gradientStart={grad.start}
                      gradientEnd={grad.end}
                      animationStyle={cfg.animationStyle}
                      showVerdictLabel
                      labelOverride={heroItem.review.verdictTitle}
                      onImage
                    />
                    {heroHasExternalLink ? (
                      <a
                        href={heroHeaderHref}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-white/90 hover:text-white underline-offset-4 hover:underline whitespace-nowrap"
                      >
                        <span>{resolveAffiliateStoreLabel(heroItem.review, cfg)}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </motion.div>
                </div>
              ) : null}

              <div
                className={`relative z-10 mx-auto w-full px-4 sm:px-6 pb-10 sm:pb-14 flex flex-col lg:flex-row lg:items-end justify-between gap-8 ${
                  cfg.scoreCirclePosition === 'top-right' &&
                  cfg.showScoreCircleOnImages &&
                  heroItem.review.showHeaderScoreCircle &&
                  heroItem.review.score !== null
                    ? 'pt-48 sm:pt-44 lg:pt-14'
                    : 'pt-10 sm:pt-14'
                }`}
                style={{ maxWidth: 'var(--valdevra-container-max)' }}
              >
                {/* Left: Dominant Editorial Headline + Summary + Actions */}
                <motion.div
                  initial={timing.enabled ? { opacity: 0, y: 16 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: timing.duration, ease: timing.ease }}
                  className="max-w-2xl space-y-4"
                >
                  <p className="text-xs sm:text-sm font-medium text-white/80">
                    <span>Editor&apos;s Pick</span>
                    <span aria-hidden="true"> · </span>
                    <span>{heroItem.category}</span>
                    {heroItem.review.releaseYear ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{heroItem.review.releaseYear}</span>
                      </>
                    ) : null}
                    {heroItem.review.parsedVideo.valid ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {heroItem.review.parsedVideo.platformLabel}{' '}
                          {heroItem.review.videoRole}
                        </span>
                      </>
                    ) : null}
                  </p>

                  <h1
                    className="text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.05] text-white"
                    style={{
                      fontFamily: 'var(--valdevra-font-display)',
                      textWrap: 'balance',
                    }}
                  >
                    {heroItem.localized.title}
                  </h1>

                  {typeof heroItem.localized.fields.excerpt === 'string' ? (
                    <p className="text-sm sm:text-base leading-relaxed text-white/82 max-w-xl">
                      {heroItem.localized.fields.excerpt}
                    </p>
                  ) : null}

                  {/* Aspect quick-peek animated bars */}
                  {heroItem.review.aspects.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 pt-1 max-w-lg">
                      {heroItem.review.aspects.slice(0, 3).map((asp, idx) => (
                        <div key={asp.label} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-white/85">
                            <span className="truncate">{asp.label}</span>
                            <span className="font-mono font-bold tabular-nums text-white">
                              {formatScoreForScale(asp.score, cfg.scoreScale)}
                            </span>
                          </div>
                          <AnimatedScoreBar
                            score={asp.score}
                            barStyle={cfg.scoreBarStyle}
                            animationStyle={cfg.animationStyle}
                            gradientStart={grad.start}
                            gradientEnd={grad.end}
                            index={idx}
                            size="xs"
                            onImage
                            animateOnMount
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(heroItem.post.slug)}
                      className="inline-flex items-center gap-2 border border-white/25 bg-white/12 backdrop-blur-md px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
                      style={{ borderRadius: 'var(--valdevra-radius-button)' }}
                    >
                      <span>Read Full Review</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {heroItem.review.parsedVideo.valid ? (
                      <button
                        type="button"
                        onClick={() => setPreviewEntry(heroItem.post)}
                        aria-label={`Quick preview video for ${heroItem.localized.title}`}
                        className="inline-flex items-center gap-1.5 border border-white/25 bg-black/50 backdrop-blur-md px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-black/75 whitespace-nowrap shrink-0 cursor-pointer"
                        style={{ borderRadius: 'var(--valdevra-radius-button)' }}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>
                          Watch Clip
                          {cfg.showVideoDurationBadge && heroItem.review.videoDuration
                            ? ` · ${heroItem.review.videoDuration}`
                            : ''}
                        </span>
                      </button>
                    ) : null}

                    {cfg.showAffiliateButtonOnHeader &&
                    heroItem.review.showHeaderAffiliateButton &&
                    heroItem.review.affiliateUrl ? (
                      <AffiliateCtaButton
                        review={heroItem.review}
                        cfg={cfg}
                        sanitizeUrl={sanitizeUrl}
                        size="md"
                        showPrice
                        onImage
                        fallbackLabel={getReviewNichePreset(heroItem.review.niche).defaultCtaText}
                      />
                    ) : null}
                  </div>
                </motion.div>

                {/* Right: Bottom-right anchor when scoreCirclePosition === 'bottom-right' */}
                {cfg.scoreCirclePosition === 'bottom-right' &&
                cfg.showScoreCircleOnImages &&
                heroItem.review.showHeaderScoreCircle &&
                heroItem.review.score !== null ? (
                  <motion.div
                    data-score-circle-position="bottom-right"
                    initial={timing.enabled ? { opacity: 0, scale: 0.9 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: timing.duration, delay: 0.1, ease: timing.ease }}
                    className="flex items-center lg:flex-col lg:items-end gap-4 shrink-0"
                  >
                    <ReviewScoreRing
                      score={heroItem.review.score}
                      scale={cfg.scoreScale}
                      size="xl"
                      gradientStart={grad.start}
                      gradientEnd={grad.end}
                      animationStyle={cfg.animationStyle}
                      showVerdictLabel
                      labelOverride={heroItem.review.verdictTitle}
                      onImage
                    />
                    {heroHasExternalLink ? (
                      <a
                        href={heroHeaderHref}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="inline-flex items-center gap-1 text-xs font-medium text-white/85 hover:text-white underline-offset-4 hover:underline whitespace-nowrap"
                      >
                        <span>{resolveAffiliateStoreLabel(heroItem.review, cfg)}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </motion.div>
                ) : null}
              </div>
            </div>
          </section>
        )
      ) : null}

      {/* ================================================================ */}
      {/* 2. STOREFRONT CATALOG & INTERACTIVE FILTER / LAYOUT BAR          */}
      {/* ================================================================ */}
      <section
        aria-label="Review catalog"
        className="mx-auto px-4 sm:px-6 space-y-6"
        style={{ maxWidth: 'var(--valdevra-container-max)' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
              {preset.label} · {filteredPosts.length}{' '}
              {filteredPosts.length === 1 ? 'review' : 'reviews'}
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              {storeHeading}
            </h2>
            <p className="text-sm max-w-2xl" style={{ color: 'var(--valdevra-text-muted)' }}>
              {storeSubtitle}
            </p>
          </div>

          {/* Interactive layout switcher */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Store display layout"
              className="inline-flex items-center gap-1 border p-1"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {(
                [
                  { id: 'cinema-showcase', label: 'Grid', icon: LayoutGrid },
                  { id: 'magazine-grid', label: 'Magazine', icon: Newspaper },
                  { id: 'poster-wall', label: 'Posters', icon: Film },
                  { id: 'video-shelf', label: 'Shelves', icon: Play },
                  { id: 'compact-store', label: 'Store', icon: List },
                  { id: 'split-spotlight', label: 'Split', icon: Columns2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isActive = activeLayout === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setLayoutOverride(id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      backgroundImage: isActive ? grad.css : undefined,
                      color: isActive ? '#FFFFFF' : 'var(--valdevra-text-muted)',
                      borderRadius: 'calc(var(--valdevra-radius-button) - 2px)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs">
              <SlidersHorizontal
                className="h-3.5 w-3.5"
                style={{ color: 'var(--valdevra-text-muted)' }}
                aria-hidden="true"
              />
              <span className="sr-only">Sort reviews</span>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="border px-3 py-2 text-xs font-medium"
                style={{
                  borderColor: 'var(--valdevra-border)',
                  backgroundColor: 'var(--valdevra-surface)',
                  color: 'var(--valdevra-text)',
                  borderRadius: 'var(--valdevra-radius-button)',
                  colorScheme: cfg.colorMode === 'studio-light' ? 'light' : 'dark',
                }}
              >
                <option value="top-rated" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Top Rated</option>
                <option value="newest" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Newest First</option>
                <option value="video-first" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>With Video Clip</option>
                <option value="deals" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Affiliate Deals</option>
                <option value="savings" style={{ backgroundColor: 'var(--valdevra-surface)', color: 'var(--valdevra-text)' }}>Biggest Savings</option>
              </select>
            </label>
          </div>
        </div>

        {/* Category & Niche Filter Buttons */}
        {cfg.showCategoryFilterBar && (categories.length > 1 || activeNichesInPosts.length > 1) ? (
          <div
            className="flex flex-wrap items-center gap-2 pb-2 border-b"
            style={{ borderColor: 'var(--valdevra-border)' }}
            role="group"
            aria-label="Filter reviews by category"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === 'all' && selectedNiche === 'all'}
              onClick={() => {
                setSelectedCategory('all');
                setSelectedNiche('all');
              }}
              className="px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border"
              style={{
                backgroundColor:
                  selectedCategory === 'all' && selectedNiche === 'all'
                    ? 'var(--valdevra-surface-muted)'
                    : 'transparent',
                borderColor:
                  selectedCategory === 'all' && selectedNiche === 'all'
                    ? 'var(--valdevra-accent)'
                    : 'transparent',
                color:
                  selectedCategory === 'all' && selectedNiche === 'all'
                    ? 'var(--valdevra-text)'
                    : 'var(--valdevra-text-muted)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              All ({enrichedPosts.length})
            </button>
            {activeNichesInPosts.map((nicheItem) => {
              const active = selectedNiche === nicheItem.id;
              const count = nicheCounts.map.get(nicheItem.id) ?? 0;
              return (
                <button
                  key={nicheItem.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedNiche(active ? 'all' : nicheItem.id);
                  }}
                  className="px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border"
                  style={{
                    backgroundColor: active ? 'var(--valdevra-surface-muted)' : 'transparent',
                    borderColor: active ? 'var(--valdevra-accent)' : 'transparent',
                    color: active ? 'var(--valdevra-text)' : 'var(--valdevra-text-muted)',
                    borderRadius: 'var(--valdevra-radius-button)',
                  }}
                >
                  {nicheItem.shortLabel} ({count})
                </button>
              );
            })}
            {nicheCounts.editorialCount > 0 ? (
              <button
                type="button"
                aria-pressed={selectedNiche === 'editorial'}
                onClick={() => {
                  setSelectedCategory('all');
                  setSelectedNiche(selectedNiche === 'editorial' ? 'all' : 'editorial');
                }}
                className="px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border"
                style={{
                  backgroundColor:
                    selectedNiche === 'editorial' ? 'var(--valdevra-surface-muted)' : 'transparent',
                  borderColor:
                    selectedNiche === 'editorial' ? 'var(--valdevra-accent)' : 'transparent',
                  color:
                    selectedNiche === 'editorial'
                      ? 'var(--valdevra-text)'
                      : 'var(--valdevra-text-muted)',
                  borderRadius: 'var(--valdevra-radius-button)',
                }}
              >
                Editorial ({nicheCounts.editorialCount})
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Layout Output */}
        {filteredPosts.length === 0 ? (
          <div
            className="border p-12 text-center space-y-3"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
              borderRadius: 'var(--valdevra-radius-card)',
            }}
          >
            <p className="text-sm font-medium" style={{ color: 'var(--valdevra-text)' }}>
              No reviews match this filter yet.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedNiche('all');
                setSortMode('top-rated');
              }}
              className="px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              style={{
                backgroundImage: grad.css,
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : activeLayout === 'poster-wall' ? (
          <div className={`grid gap-5 ${getPosterGridColumnsClass(cfg.gridColumns)}`}>
            {filteredPosts.map((item, idx) => (
              <ReviewStoreCard
                key={item.post.id}
                entry={item.post}
                locale={locale}
                cfg={cfg}
                onNavigate={onNavigate}
                sanitizeUrl={sanitizeUrl}
                onQuickPreviewVideo={setPreviewEntry}
                variant="poster"
                index={idx}
              />
            ))}
          </div>
        ) : activeLayout === 'compact-store' ? (
          <div className="space-y-3">
            {filteredPosts.map((item, idx) => (
              <ReviewStoreCard
                key={item.post.id}
                entry={item.post}
                locale={locale}
                cfg={cfg}
                onNavigate={onNavigate}
                sanitizeUrl={sanitizeUrl}
                onQuickPreviewVideo={setPreviewEntry}
                variant="compact"
                index={idx}
              />
            ))}
          </div>
        ) : activeLayout === 'video-shelf' ? (
          <div className="space-y-10">
            {videoShelfGroups.map(([groupLabel, groupEntries]) => (
              <div key={groupLabel} className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h3
                    className="text-lg font-bold tracking-tight"
                    style={{
                      fontFamily: 'var(--valdevra-font-display)',
                      color: 'var(--valdevra-text)',
                    }}
                  >
                    {groupLabel}
                  </h3>
                  <span
                    className="inline-flex items-center gap-1 text-xs"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    <span>{groupEntries.length}</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <div className="flex gap-5 overflow-x-auto pb-3 snap-x snap-mandatory">
                  {groupEntries.map((entryItem, idx) => (
                    <ReviewStoreCard
                      key={entryItem.id}
                      entry={entryItem}
                      locale={locale}
                      cfg={cfg}
                      onNavigate={onNavigate}
                      sanitizeUrl={sanitizeUrl}
                      onQuickPreviewVideo={setPreviewEntry}
                      variant="shelf"
                      index={idx}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : activeLayout === 'magazine-grid' ? (
          <div className="space-y-6">
            {filteredPosts[0] ? (
              <ReviewStoreCard
                key={filteredPosts[0].post.id}
                entry={filteredPosts[0].post}
                locale={locale}
                cfg={cfg}
                onNavigate={onNavigate}
                sanitizeUrl={sanitizeUrl}
                onQuickPreviewVideo={setPreviewEntry}
                variant="lead"
                index={0}
              />
            ) : null}
            {filteredPosts.length > 1 ? (
              <div className={`grid gap-6 ${getGridColumnsClass(cfg.gridColumns)}`}>
                {filteredPosts.slice(1).map((item, idx) => (
                  <ReviewStoreCard
                    key={item.post.id}
                    entry={item.post}
                    locale={locale}
                    cfg={cfg}
                    onNavigate={onNavigate}
                    sanitizeUrl={sanitizeUrl}
                    onQuickPreviewVideo={setPreviewEntry}
                    variant="grid"
                    index={idx + 1}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className={`grid gap-6 ${getGridColumnsClass(cfg.gridColumns)}`}>
            {filteredPosts.map((item, idx) => (
              <ReviewStoreCard
                key={item.post.id}
                entry={item.post}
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
        )}
      </section>

      {/* ================================================================ */}
      {/* 3. TOP-RATED VERDICT LEADERBOARD + MANDATORY SIDEBAR SLOT        */}
      {/* ================================================================ */}
      {enrichedPosts.length > 0 ? (
        <section
          aria-label="Top rated verdict leaderboard"
          className="mx-auto px-4 sm:px-6"
          style={{ maxWidth: 'var(--valdevra-container-max)' }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div
              className={`${cfg.showSidebar ? 'lg:col-span-8' : 'lg:col-span-12'} border overflow-hidden`}
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                borderRadius: 'var(--valdevra-radius-card)',
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b"
                style={{ borderColor: 'var(--valdevra-border)' }}
              >
                <div>
                  <h2
                    className="text-lg font-bold tracking-tight"
                    style={{
                      fontFamily: 'var(--valdevra-font-display)',
                      color: 'var(--valdevra-text)',
                    }}
                  >
                    Top-Rated Affiliate Picks
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                    Highest overall critic scores across reviewed clips and store offers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/archive/post')}
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline whitespace-nowrap cursor-pointer"
                  style={{ color: 'var(--valdevra-highlight-text)' }}
                >
                  <span>Full archive</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div>
                {[...enrichedPosts]
                  .filter((i) => i.review.score !== null)
                  .sort((a, b) => (b.review.score ?? 0) - (a.review.score ?? 0))
                  .slice(0, 5)
                  .map((item, rank) => {
                    const s = item.review.score ?? 0;
                    return (
                      <div
                        key={item.post.id}
                        className={`flex flex-col sm:flex-row sm:items-center gap-4 px-6 py-4 ${rank > 0 ? 'border-t' : ''}`}
                        style={{ borderColor: 'var(--valdevra-border)' }}
                      >
                        <span
                          className="font-mono text-sm font-bold tabular-nums w-6 shrink-0"
                          style={{ color: 'var(--valdevra-text-muted)' }}
                        >
                          0{rank + 1}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <button
                            type="button"
                            onClick={() => onNavigate(item.post.slug)}
                            className="block text-left text-sm sm:text-base font-bold hover:underline truncate w-full cursor-pointer"
                            style={{
                              fontFamily: 'var(--valdevra-font-display)',
                              color: 'var(--valdevra-text)',
                            }}
                          >
                            {item.localized.title}
                          </button>
                          <div className="flex items-center gap-3">
                            <AnimatedScoreBar
                              score={s}
                              barStyle={cfg.scoreBarStyle}
                              animationStyle={cfg.animationStyle}
                              gradientStart={grad.start}
                              gradientEnd={grad.end}
                              index={rank}
                              size="sm"
                              className="flex-1 max-w-[220px]"
                            />
                            <span
                              className="text-xs truncate"
                              style={{ color: 'var(--valdevra-text-muted)' }}
                            >
                              {item.category} · {formatPublishedDate(item.post.publishedAt)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <span
                            className="font-mono text-base font-bold tabular-nums"
                            style={{ color: 'var(--valdevra-text)' }}
                          >
                            {formatScoreForScale(s, cfg.scoreScale)}/{cfg.scoreScale}
                          </span>
                          {cfg.showAffiliateButtonOnCards && item.review.affiliateUrl ? (
                            <AffiliateCtaButton
                              review={item.review}
                              cfg={cfg}
                              sanitizeUrl={sanitizeUrl}
                              size="sm"
                              showPrice
                              fallbackLabel={getReviewNichePreset(item.review.niche).defaultCtaText}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigate(item.post.slug)}
                              className="border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer hover:underline"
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
                      </div>
                    );
                  })}
              </div>
            </div>

            {cfg.showSidebar ? (
              <aside className="lg:col-span-4 space-y-5">
                <ValdevraSlot
                  name="frontend.sidebar"
                  context={slotCtx}
                  className="space-y-4"
                />
                <div
                  className="border p-5 space-y-3"
                  style={{
                    borderColor: 'var(--valdevra-border)',
                    backgroundColor: 'var(--valdevra-surface)',
                    borderRadius: 'var(--valdevra-radius-card)',
                  }}
                >
                  <p className="text-xs font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
                    10 Review Niche Presets
                  </p>
                  <h3
                    className="text-base font-bold tracking-tight"
                    style={{
                      fontFamily: 'var(--valdevra-font-display)',
                      color: 'var(--valdevra-text)',
                    }}
                  >
                    Switchable Store Modes
                  </h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
                    {REVIEW_NICHE_PRESETS.map((n) => n.shortLabel).join(' · ')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin/themes/valdevra-cine-review')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--valdevra-highlight-text)' }}
                  >
                    <span>Customize theme settings</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </aside>
            ) : null}
          </div>
        </section>
      ) : null}
      <VideoLightboxModal
        entry={previewEntry}
        locale={locale}
        cfg={cfg}
        onClose={() => setPreviewEntry(null)}
        onNavigate={onNavigate}
        sanitizeUrl={sanitizeUrl}
      />
    </div>
  );
}
