import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy } from '@/src/valdevra/iconsReact';
import type { ResolvedReviewData } from '@cmsvaldevra/sdk';
import type { CineReviewCustomizer } from '../customizer';
import {
  isDarkHexColor,
  resolveAffiliateButtonColors,
  resolveAffiliateButtonLabel,
  resolveAffiliateStoreLabel,
} from '../utils';

interface AffiliateCtaButtonProps {
  review: ResolvedReviewData;
  cfg: CineReviewCustomizer;
  sanitizeUrl: (url: string) => string;
  size?: 'sm' | 'md' | 'lg';
  showPrice?: boolean;
  showCoupon?: boolean;
  showStoreName?: boolean;
  fullWidth?: boolean;
  onImage?: boolean;
  fallbackLabel?: string;
}

export function AffiliateCtaButton({
  review,
  cfg,
  sanitizeUrl,
  size = 'md',
  showPrice = true,
  showCoupon = false,
  showStoreName = false,
  fullWidth = false,
  onImage = false,
  fallbackLabel,
}: AffiliateCtaButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const safeHref = review.affiliateUrl ? sanitizeUrl(review.affiliateUrl) : '';
  if (!safeHref || safeHref === '#') return null;

  const {
    start,
    end,
    text: textColor,
    hasCustomTextColor,
  } = resolveAffiliateButtonColors(review, cfg);
  const styleMode =
    review.affiliateButtonStyle === 'inherit'
      ? cfg.affiliateButtonStyle
      : review.affiliateButtonStyle;

  const buttonLabel = resolveAffiliateButtonLabel(review, cfg, fallbackLabel);
  const storeName = resolveAffiliateStoreLabel(review, cfg);

  const sizeClass =
    size === 'sm'
      ? 'px-3 py-2 text-xs gap-1.5'
      : size === 'lg'
        ? 'px-5 py-2.5 sm:px-6 sm:py-3 text-sm gap-2'
        : 'px-3 py-2 sm:px-4.5 sm:py-2.5 text-xs sm:text-sm gap-1.5 sm:gap-2';

  const isLightMode = cfg.colorMode === 'studio-light';
  const outlineTextColor = hasCustomTextColor
    ? textColor
    : onImage
      ? '#FFFFFF'
      : isLightMode
        ? 'var(--valdevra-highlight-text)'
        : '#FFFFFF';

  const needsLightOnImageBackdrop =
    styleMode === 'outline-glow' && onImage && hasCustomTextColor && isDarkHexColor(textColor);

  const buttonStyle: React.CSSProperties =
    styleMode === 'solid'
      ? {
          backgroundColor: start,
          color: textColor,
          borderRadius: 'var(--valdevra-radius-button)',
        }
      : styleMode === 'outline-glow'
        ? {
            backgroundColor: onImage
              ? needsLightOnImageBackdrop
                ? 'rgba(255, 255, 255, 0.94)'
                : 'rgba(9, 11, 17, 0.78)'
              : isLightMode
                ? 'var(--valdevra-surface)'
                : 'rgba(9, 11, 17, 0.72)',
            backdropFilter: onImage ? 'blur(8px)' : undefined,
            color: outlineTextColor,
            border: `1.5px solid ${start}`,
            boxShadow: `0 0 18px ${start}38`,
            borderRadius: 'var(--valdevra-radius-button)',
          }
        : {
            backgroundImage: `linear-gradient(135deg, ${start} 0%, ${end} 100%)`,
            color: textColor,
            boxShadow: `0 6px 20px ${start}38`,
            borderRadius: 'var(--valdevra-radius-button)',
          };

  const handleCopyCoupon = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const code = review.affiliateCouponCode;
    if (!code) return;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className={`inline-flex flex-col gap-1.5 max-w-full min-w-0 ${fullWidth ? 'w-full' : ''}`}>
      {showStoreName && storeName ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
          <span style={{ color: 'var(--valdevra-text-muted)' }}>{storeName}</span>
          {showPrice && review.affiliatePrice ? (
            <>
              <span aria-hidden="true" style={{ color: 'var(--valdevra-text-muted)' }}>
                ·
              </span>
              <span
                className="font-mono font-bold tabular-nums"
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
              {review.affiliateDiscountLabel ? (
                <span
                  className="font-mono text-[11px] font-semibold"
                  style={{ color: 'var(--valdevra-highlight-text)' }}
                >
                  {review.affiliateDiscountLabel}
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      <div className={`flex flex-wrap items-center gap-2 max-w-full min-w-0 ${fullWidth ? 'w-full' : ''}`}>
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={(e) => e.stopPropagation()}
          className={`valdevra-cta-sheen inline-flex items-center justify-center font-semibold tracking-tight transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 whitespace-nowrap max-w-full min-w-0 ${sizeClass} ${fullWidth ? 'w-full' : ''}`}
          style={buttonStyle}
        >
          <span className="truncate min-w-0 max-w-[220px]">{buttonLabel}</span>
          {!showStoreName && showPrice && review.affiliatePrice ? (
            <span className="font-mono tabular-nums opacity-95 shrink-0">· {review.affiliatePrice}</span>
          ) : null}
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>

        {showCoupon && review.affiliateCouponCode ? (
          <button
            type="button"
            onClick={(e) => void handleCopyCoupon(e)}
            aria-label={copied ? `Copied promo code ${review.affiliateCouponCode}` : `Copy promo code ${review.affiliateCouponCode}`}
            className="inline-flex items-center gap-1.5 border px-2.5 py-2 font-mono text-xs font-medium transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface-muted)',
              color: 'var(--valdevra-text)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
            title="Copy affiliate promo code"
          >
            <span>{copied ? 'Copied!' : review.affiliateCouponCode}</span>
            {copied ? (
              <Check className="h-3 w-3" style={{ color: 'var(--valdevra-positive)' }} aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3 opacity-70" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}
