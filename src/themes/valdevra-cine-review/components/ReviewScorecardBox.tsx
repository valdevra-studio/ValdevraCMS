import React from 'react';
import { motion } from '@/src/valdevra/motionReact';
import { ArrowUpRight, Check, Minus } from '@/src/valdevra/iconsReact';
import {
  formatScoreForScale,
  getReviewNichePreset,
  getScoreVerdictLabel,
  type ResolvedReviewData,
  type ValdevraAnimationStyle,
} from '@cmsvaldevra/sdk';
import type { CineReviewCustomizer } from '../customizer';
import {
  getMotionTimings,
  resolveAffiliateButtonColors,
  resolveAffiliateStoreLabel,
  resolveThemeGradient,
} from '../utils';
import { AffiliateCtaButton } from './AffiliateCtaButton';
import { AnimatedScoreBar } from './AnimatedScoreBar';
import { ReviewScoreRing } from './ReviewScoreRing';

interface ReviewScorecardBoxProps {
  title: string;
  review: ResolvedReviewData;
  cfg: CineReviewCustomizer;
  sanitizeUrl: (url: string) => string;
  compact?: boolean;
  showCompareAnchor?: boolean;
  detailsOnly?: boolean;
  showDisclosureInCompact?: boolean;
}

export function ReviewScorecardBox({
  title,
  review,
  cfg,
  sanitizeUrl,
  compact = false,
  showCompareAnchor = true,
  detailsOnly = false,
  showDisclosureInCompact = false,
}: ReviewScorecardBoxProps) {
  if (!review.enabled) return null;

  const btnColors = resolveAffiliateButtonColors(review, cfg);
  const btnStyleMode =
    review.affiliateButtonStyle === 'inherit'
      ? cfg.affiliateButtonStyle
      : review.affiliateButtonStyle;
  const isLightMode = cfg.colorMode === 'studio-light';
  const storeLabel = resolveAffiliateStoreLabel(review, cfg);

  const preset = getReviewNichePreset(review.niche);
  const grad = resolveThemeGradient(cfg);
  const animMode: ValdevraAnimationStyle =
    review.animationStyle === 'inherit' ? cfg.animationStyle : review.animationStyle;
  const timing = getMotionTimings(animMode);
  const verdictHeading = cfg.verdictHeadingText.trim() || preset.verdictHeading;
  const barStyle = cfg.scoreBarStyle;

  const renderAnimatedBar = (scoreVal: number, index: number) => (
    <AnimatedScoreBar
      score={scoreVal}
      barStyle={barStyle}
      animationStyle={animMode}
      gradientStart={grad.start}
      gradientEnd={grad.end}
      index={index}
      size={compact ? 'sm' : 'md'}
    />
  );

  if (compact) {
    return (
      <aside
        aria-label="Review summary"
        className="overflow-hidden border"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div
          className="h-1 w-full"
          style={{ backgroundImage: `linear-gradient(90deg, ${grad.start} 0%, ${grad.end} 100%)` }}
        />
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                {cfg.verdictHeadingText.trim() || `${preset.label} Verdict`}
              </p>
              <h3
                className="mt-0.5 text-base font-bold tracking-tight line-clamp-2"
                style={{
                  fontFamily: 'var(--valdevra-font-display)',
                  color: 'var(--valdevra-text)',
                }}
              >
                {review.verdictTitle || title}
              </h3>
            </div>
            {review.score !== null ? (
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="md"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={animMode}
              />
            ) : null}
          </div>

          {review.aspects.length > 0 ? (
            <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
              {review.aspects.slice(0, 5).map((aspect, idx) => (
                <div key={`${aspect.label}-${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate" style={{ color: 'var(--valdevra-text)' }}>
                      {aspect.label}
                    </span>
                    <span
                      className="font-mono font-semibold tabular-nums shrink-0"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      {formatScoreForScale(aspect.score, cfg.scoreScale)}
                    </span>
                  </div>
                  {renderAnimatedBar(aspect.score, idx)}
                </div>
              ))}
            </div>
          ) : null}

          {review.affiliateUrl ? (
            <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--valdevra-border)' }}>
              <AffiliateCtaButton
                review={review}
                cfg={cfg}
                sanitizeUrl={sanitizeUrl}
                size="md"
                showStoreName
                showPrice
                showCoupon
                fullWidth
                fallbackLabel={preset.defaultCtaText}
              />
              {showCompareAnchor && review.affiliateOffers.length > 0 ? (
                <a
                  href="#compare-store-prices"
                  className="block text-center text-[11px] font-medium hover:underline"
                  style={{ color: 'var(--valdevra-highlight-text)' }}
                >
                  Compare {review.affiliateOffers.length}{' '}
                  {review.affiliateOffers.length === 1 ? 'store price' : 'store prices'} below
                </a>
              ) : null}
              {showDisclosureInCompact && cfg.affiliateDisclosureText ? (
                <p
                  className="text-[11px] leading-snug pt-1"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {cfg.affiliateDisclosureText}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </aside>
    );
  }

  return (
    <motion.section
      id="review-verdict"
      aria-label={verdictHeading}
      initial={timing.enabled ? { opacity: 1, y: Math.min(8, timing.offsetY) } : false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: timing.duration, ease: timing.ease }}
      className="overflow-hidden border"
      style={{
        borderColor: 'var(--valdevra-border)',
        backgroundColor: 'var(--valdevra-surface)',
        borderRadius: 'var(--valdevra-radius-card)',
      }}
    >
      {/* Top gradient bar */}
      <div
        className="h-1.5 w-full"
        style={{ backgroundImage: `linear-gradient(90deg, ${grad.start} 0%, ${grad.end} 100%)` }}
      />

      <div className="p-6 sm:p-8 space-y-8">
        {/* Verdict Header: Title + Summary + Large Animated Circle Gradient Note */}
        {!detailsOnly ? (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium" style={{ color: 'var(--valdevra-text-muted)' }}>
              <span>{preset.label}</span>
              <span aria-hidden="true"> · </span>
              <span>{verdictHeading}</span>
              {review.badgeLabel ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span style={{ color: 'var(--valdevra-highlight-text)' }}>
                    {review.badgeLabel}
                  </span>
                </>
              ) : null}
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
                textWrap: 'balance',
              }}
            >
              {title}
            </h2>
            {review.verdictSummary ? (
              <p
                className="text-sm sm:text-base leading-relaxed"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                {review.verdictSummary}
              </p>
            ) : null}
          </div>

          {review.score !== null ? (
            <div className="flex items-center gap-4 self-start md:self-center shrink-0">
              <div className="hidden sm:block text-right">
                <p
                  className="text-sm font-bold"
                  style={{
                    fontFamily: 'var(--valdevra-font-display)',
                    color: 'var(--valdevra-text)',
                  }}
                >
                  {review.verdictTitle || getScoreVerdictLabel(review.score)}
                </p>
                <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                  {review.autoScore && review.aspects.length > 0
                    ? `Avg. of ${review.aspects.length} criteria`
                    : 'Editorial score'}
                </p>
              </div>
              <ReviewScoreRing
                score={review.score}
                scale={cfg.scoreScale}
                size="xl"
                gradientStart={grad.start}
                gradientEnd={grad.end}
                animationStyle={animMode}
              />
            </div>
          ) : null}
        </div>
        ) : null}

        {/* Animated Gradient Line Criteria Breakdown */}
        {!detailsOnly && review.aspects.length > 0 ? (
          <div className="space-y-4 pt-6 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
            <div className="flex items-center justify-between gap-4">
              <h3
                className="text-sm font-semibold"
                style={{
                  fontFamily: 'var(--valdevra-font-display)',
                  color: 'var(--valdevra-text)',
                }}
              >
                Score Breakdown
              </h3>
              <span
                className="font-mono text-xs tabular-nums"
                style={{ color: 'var(--valdevra-text-muted)' }}
              >
                Scale 0–{cfg.scoreScale}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
              {review.aspects.map((aspect, idx) => (
                <div key={`${aspect.label}-${idx}`} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      className="text-sm font-medium truncate"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      {aspect.label}
                    </span>
                    <span
                      className="font-mono text-sm font-bold tabular-nums shrink-0"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      {formatScoreForScale(aspect.score, cfg.scoreScale)}
                      <span
                        className="text-[11px] font-normal"
                        style={{ color: 'var(--valdevra-text-muted)' }}
                      >
                        /{cfg.scoreScale}
                      </span>
                    </span>
                  </div>
                  {renderAnimatedBar(aspect.score, idx)}
                  {aspect.note ? (
                    <p className="text-xs leading-snug" style={{ color: 'var(--valdevra-text-muted)' }}>
                      {aspect.note}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Pros & Cons 2-Column Clean Hairline Grid */}
        {cfg.showProsCons && (review.pros.length > 0 || review.cons.length > 0) ? (
          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-8 ${detailsOnly ? '' : 'pt-6 border-t'}`}
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            {review.pros.length > 0 ? (
              <div className="space-y-3">
                <h3
                  className="text-sm font-semibold"
                  style={{
                    fontFamily: 'var(--valdevra-font-display)',
                    color: 'var(--valdevra-positive)',
                  }}
                >
                  {cfg.prosHeadingText}
                </h3>
                <ul className="space-y-2.5">
                  {review.pros.map((item, idx) => (
                    <motion.li
                      key={`pro-${idx}`}
                      initial={timing.enabled ? { opacity: 1, x: -4 } : false}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{
                        duration: timing.enabled ? 0.3 : 0,
                        delay: timing.enabled ? idx * 0.04 : 0,
                      }}
                      className="flex items-start gap-2.5 text-sm leading-relaxed"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      <Check
                        className="mt-1 h-4 w-4 shrink-0"
                        style={{ color: 'var(--valdevra-positive)' }}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </motion.li>
                  ))}
                </ul>
              </div>
            ) : null}

            {review.cons.length > 0 ? (
              <div className="space-y-3">
                <h3
                  className="text-sm font-semibold"
                  style={{
                    fontFamily: 'var(--valdevra-font-display)',
                    color: 'var(--valdevra-negative)',
                  }}
                >
                  {cfg.consHeadingText}
                </h3>
                <ul className="space-y-2.5">
                  {review.cons.map((item, idx) => (
                    <motion.li
                      key={`con-${idx}`}
                      initial={timing.enabled ? { opacity: 1, x: -4 } : false}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{
                        duration: timing.enabled ? 0.3 : 0,
                        delay: timing.enabled ? idx * 0.04 : 0,
                      }}
                      className="flex items-start gap-2.5 text-sm leading-relaxed"
                      style={{ color: 'var(--valdevra-text)' }}
                    >
                      <Minus
                        className="mt-1 h-4 w-4 shrink-0"
                        style={{ color: 'var(--valdevra-negative)' }}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </motion.li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Quick Specs Strip */}
        {cfg.showSpecsTable && review.specs.length > 0 ? (
          <div className="space-y-3 pt-6 border-t" style={{ borderColor: 'var(--valdevra-border)' }}>
            <h3
              className="text-sm font-semibold"
              style={{
                fontFamily: 'var(--valdevra-font-display)',
                color: 'var(--valdevra-text)',
              }}
            >
              {cfg.specsSectionTitle}
            </h3>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 text-xs">
              {review.specs.map((spec, idx) => (
                <div key={`${spec.label}-${idx}`} className="space-y-0.5 min-w-0">
                  <dt style={{ color: 'var(--valdevra-text-muted)' }}>{spec.label}</dt>
                  <dd
                    className="font-mono font-medium truncate"
                    style={{ color: 'var(--valdevra-text)' }}
                  >
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}

        {/* Multi-Merchant Price Comparison Table (Pro) */}
        {review.affiliateOffers.length > 0 ? (
          <div
            id="compare-store-prices"
            className="space-y-3 pt-6 border-t"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3
                className="text-sm font-semibold"
                style={{
                  fontFamily: 'var(--valdevra-font-display)',
                  color: 'var(--valdevra-text)',
                }}
              >
                Compare Prices Across Retailers
              </h3>
              <span className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                {review.affiliateOffers.length}{' '}
                {review.affiliateOffers.length === 1 ? 'verified store' : 'verified stores'}
              </span>
            </div>
            <div
              className="border overflow-hidden"
              style={{
                borderColor: 'var(--valdevra-border)',
                borderRadius: 'calc(var(--valdevra-radius-card) - 4px)',
              }}
            >
              {review.affiliateOffers.map((offer, idx) => {
                const safeHref = sanitizeUrl(offer.url);
                const btnLabel = offer.label || `Visit ${offer.store}`;
                return (
                  <div
                    key={`${offer.store}-${idx}`}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 ${idx > 0 ? 'border-t' : ''}`}
                    style={{
                      borderColor: 'var(--valdevra-border)',
                      backgroundColor: offer.highlight
                        ? 'var(--valdevra-surface-muted)'
                        : 'transparent',
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className="text-sm font-semibold truncate"
                        style={{ color: 'var(--valdevra-text)' }}
                      >
                        <span>{offer.store}</span>
                        {offer.highlight ? (
                          <>
                            <span
                              aria-hidden="true"
                              className="mx-1.5 font-normal"
                              style={{ color: 'var(--valdevra-text-muted)' }}
                            >
                              ·
                            </span>
                            <span
                              className="text-xs font-semibold"
                              style={{ color: 'var(--valdevra-highlight-text)' }}
                            >
                              Best Price
                            </span>
                          </>
                        ) : null}
                      </p>
                      {offer.discountLabel ? (
                        <p
                          className="font-mono text-[11px] font-medium"
                          style={{ color: 'var(--valdevra-highlight-text)' }}
                        >
                          {offer.discountLabel}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="flex items-baseline gap-2">
                        {offer.price ? (
                          <span
                            className="font-mono text-base font-bold tabular-nums"
                            style={{ color: 'var(--valdevra-text)' }}
                          >
                            {offer.price}
                          </span>
                        ) : null}
                        {offer.originalPrice ? (
                          <span
                            className="font-mono text-xs line-through tabular-nums"
                            style={{ color: 'var(--valdevra-text-muted)' }}
                          >
                            {offer.originalPrice}
                          </span>
                        ) : null}
                      </div>

                      {safeHref && safeHref !== '#' ? (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer sponsored"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0"
                          style={
                            offer.highlight
                              ? btnStyleMode === 'solid'
                                ? {
                                    backgroundColor: btnColors.start,
                                    color: btnColors.text,
                                    borderRadius: 'var(--valdevra-radius-button)',
                                  }
                                : btnStyleMode === 'outline-glow'
                                  ? {
                                      backgroundColor: isLightMode
                                        ? 'var(--valdevra-surface)'
                                        : 'rgba(9, 11, 17, 0.72)',
                                      border: `1.5px solid ${btnColors.start}`,
                                      color: btnColors.hasCustomTextColor
                                        ? btnColors.text
                                        : isLightMode
                                          ? 'var(--valdevra-highlight-text)'
                                          : '#FFFFFF',
                                      boxShadow: `0 0 14px ${btnColors.start}38`,
                                      borderRadius: 'var(--valdevra-radius-button)',
                                    }
                                  : {
                                      backgroundImage: `linear-gradient(135deg, ${btnColors.start} 0%, ${btnColors.end} 100%)`,
                                      color: btnColors.text,
                                      borderRadius: 'var(--valdevra-radius-button)',
                                    }
                              : {
                                  border: '1px solid var(--valdevra-border)',
                                  color: 'var(--valdevra-text)',
                                  borderRadius: 'var(--valdevra-radius-button)',
                                }
                          }
                        >
                          <span>{btnLabel}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Affiliate Action Footer */}
        {review.affiliateUrl ? (
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t"
            style={{ borderColor: 'var(--valdevra-border)' }}
          >
            <div className="space-y-1">
              <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
                {storeLabel}
              </p>
              <div className="flex flex-wrap items-baseline gap-2.5">
                {review.affiliatePrice ? (
                  <span
                    className="font-mono text-2xl font-bold tabular-nums"
                    style={{ color: 'var(--valdevra-text)' }}
                  >
                    {review.affiliatePrice}
                  </span>
                ) : null}
                {review.affiliateOriginalPrice ? (
                  <span
                    className="font-mono text-sm line-through tabular-nums"
                    style={{ color: 'var(--valdevra-text-muted)' }}
                  >
                    {review.affiliateOriginalPrice}
                  </span>
                ) : null}
                {review.affiliateDiscountLabel ? (
                  <span
                    className="font-mono text-xs font-semibold"
                    style={{ color: 'var(--valdevra-highlight-text)' }}
                  >
                    {review.affiliateDiscountLabel}
                  </span>
                ) : null}
              </div>
              {cfg.affiliateDisclosureText ? (
                <p
                  className="text-[11px] max-w-md leading-snug pt-0.5"
                  style={{ color: 'var(--valdevra-text-muted)' }}
                >
                  {cfg.affiliateDisclosureText}
                </p>
              ) : null}
            </div>

            <AffiliateCtaButton
              review={review}
              cfg={cfg}
              sanitizeUrl={sanitizeUrl}
              size="lg"
              showPrice={false}
              showCoupon
              fallbackLabel={preset.defaultCtaText}
            />
          </div>
        ) : null}
      </div>
    </motion.section>
  );
}
