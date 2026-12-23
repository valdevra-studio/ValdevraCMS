import React, { useState } from 'react';
import { ImageOff } from '@/src/valdevra/iconsReact';
import type { SocialColorMode } from '../contracts';
import type { SocialNetworkCustomizer } from '../customizer';
import { socialNetworkCustomizerDefaults } from '../customizer';
import { isSocialColorMode, isSocialLayoutTemplateId } from '../presets';

export const VERIFIED_MEDIA_PRESETS: Array<{ label: string; url: string }> = [
  { label: 'Editorial Studio', url: '/assets/images/social_cover_studio.jpg' },
  { label: 'Concrete Architecture', url: '/assets/images/media_architecture_concrete.jpg' },
  { label: 'Typography Craft', url: '/assets/images/media_typography_craft.jpg' },
  { label: 'Cinema Rig', url: '/assets/images/review_camera_cinema_rig.jpg' },
  { label: 'Studio Headphones', url: '/assets/images/review_audio_studio_headphones.jpg' },
  { label: 'Hero Studio', url: '/assets/images/hero_editorial_studio.jpg' },
];

export function resolveSocialCustomizer(raw?: Record<string, unknown>): SocialNetworkCustomizer {
  const d = socialNetworkCustomizerDefaults;
  const str = (v: unknown, fallback: string, min = 1) =>
    typeof v === 'string' && v.trim().length >= min ? v.trim() : fallback;
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

  const mode = raw?.colorMode;
  const feed = raw?.defaultFeedTab;
  const contentFilter = raw?.defaultContentFilter;
  const cardRadius = raw?.cardRadius;
  const fontScale = raw?.fontScale;
  const storyRingStyle = raw?.storyRingStyle;
  const containerMaxWidth = raw?.containerMaxWidth;

  return {
    networkBrandName: str(raw?.networkBrandName, d.networkBrandName),
    networkTagline: typeof raw?.networkTagline === 'string' ? raw.networkTagline : d.networkTagline,
    showVerifiedBadges: bool(raw?.showVerifiedBadges, d.showVerifiedBadges),
    showActiveModulesCount: bool(raw?.showActiveModulesCount, d.showActiveModulesCount),
    stickyTopBar: bool(raw?.stickyTopBar, d.stickyTopBar),

    colorMode: isSocialColorMode(mode) ? mode : d.colorMode,
    accentColor: str(raw?.accentColor, d.accentColor, 4),
    cardRadius:
      cardRadius === 'crisp' || cardRadius === 'rounded' || cardRadius === 'soft'
        ? cardRadius
        : d.cardRadius,
    fontScale:
      fontScale === 'compact' || fontScale === 'default' || fontScale === 'comfortable'
        ? fontScale
        : d.fontScale,
    compactCards: bool(raw?.compactCards, d.compactCards),

    defaultFeedTab:
      feed === 'home' || feed === 'following' || feed === 'latest' ? feed : d.defaultFeedTab,
    defaultContentFilter:
      contentFilter === 'all' || contentFilter === 'media' || contentFilter === 'polls'
        ? contentFilter
        : d.defaultContentFilter,
    showStories: bool(raw?.showStories, d.showStories),
    storyRingStyle:
      storyRingStyle === 'accent' || storyRingStyle === 'subtle' || storyRingStyle === 'dashed'
        ? storyRingStyle
        : d.storyRingStyle,
    showPostTimestamps: bool(raw?.showPostTimestamps, d.showPostTimestamps),
    enableKeyboardShortcuts: bool(raw?.enableKeyboardShortcuts, d.enableKeyboardShortcuts),

    layoutTemplate: isSocialLayoutTemplateId(raw?.layoutTemplate)
      ? raw.layoutTemplate
      : d.layoutTemplate,
    showRightRail: bool(raw?.showRightRail, d.showRightRail),
    containerMaxWidth:
      containerMaxWidth === '1160px' ||
      containerMaxWidth === '1240px' ||
      containerMaxWidth === '1360px'
        ? containerMaxWidth
        : d.containerMaxWidth,
    showTrendingPanel: bool(raw?.showTrendingPanel, d.showTrendingPanel),
    showPeopleToFollow: bool(raw?.showPeopleToFollow, d.showPeopleToFollow),
    showUpcomingEvents: bool(raw?.showUpcomingEvents, d.showUpcomingEvents),
    mobileNavLabels: bool(raw?.mobileNavLabels, d.mobileNavLabels),

    composerPlaceholder:
      typeof raw?.composerPlaceholder === 'string' && raw.composerPlaceholder.trim().length > 0
        ? raw.composerPlaceholder
        : d.composerPlaceholder,
    showCharCounter: bool(raw?.showCharCounter, d.showCharCounter),
    showTopicChips: bool(raw?.showTopicChips, d.showTopicChips),
    showAltTextField: bool(raw?.showAltTextField, d.showAltTextField),
    enablePollsInFeed: bool(raw?.enablePollsInFeed, d.enablePollsInFeed),
  };
}

export function getSocialPaletteVars(
  mode: SocialColorMode,
  accentOverride?: string
): React.CSSProperties {
  if (mode === 'midnight') {
    return {
      '--sn-bg': '#0A0D12',
      '--sn-surface': '#11161D',
      '--sn-surface-muted': '#18202B',
      '--sn-ink': '#F8FAFC',
      '--sn-muted': '#94A3B8',
      '--sn-border': '#1F2937',
      '--sn-accent': accentOverride || '#60A5FA',
      '--sn-accent-ink': '#0A0D12',
      '--sn-danger': '#F87171',
      '--sn-success': '#34D399',
    } as React.CSSProperties;
  }
  if (mode === 'slate') {
    return {
      '--sn-bg': '#11161F',
      '--sn-surface': '#18202C',
      '--sn-surface-muted': '#222D3D',
      '--sn-ink': '#F1F5F9',
      '--sn-muted': '#9FB0C7',
      '--sn-border': '#293548',
      '--sn-accent': accentOverride || '#38BDF8',
      '--sn-accent-ink': '#0B1220',
      '--sn-danger': '#F87171',
      '--sn-success': '#34D399',
    } as React.CSSProperties;
  }
  if (mode === 'graphite') {
    return {
      '--sn-bg': '#141416',
      '--sn-surface': '#1C1C20',
      '--sn-surface-muted': '#26262C',
      '--sn-ink': '#F4F4F5',
      '--sn-muted': '#A1A1AA',
      '--sn-border': '#2A2A30',
      '--sn-accent': accentOverride || '#F59E0B',
      '--sn-accent-ink': '#141416',
      '--sn-danger': '#F87171',
      '--sn-success': '#34D399',
    } as React.CSSProperties;
  }
  if (mode === 'paper') {
    return {
      '--sn-bg': '#FBF8F3',
      '--sn-surface': '#FFFDF9',
      '--sn-surface-muted': '#F2ECE1',
      '--sn-ink': '#1C1917',
      '--sn-muted': '#57534E',
      '--sn-border': '#E8E0D2',
      '--sn-accent': accentOverride || '#9A3412',
      '--sn-accent-ink': '#FFFFFF',
      '--sn-danger': '#B91C1C',
      '--sn-success': '#047857',
    } as React.CSSProperties;
  }
  if (mode === 'sage') {
    return {
      '--sn-bg': '#F4F7F5',
      '--sn-surface': '#FFFFFF',
      '--sn-surface-muted': '#E7EFEA',
      '--sn-ink': '#111816',
      '--sn-muted': '#4A5D54',
      '--sn-border': '#DCE5DF',
      '--sn-accent': accentOverride || '#047857',
      '--sn-accent-ink': '#FFFFFF',
      '--sn-danger': '#DC2626',
      '--sn-success': '#047857',
    } as React.CSSProperties;
  }
  if (mode === 'plum') {
    return {
      '--sn-bg': '#F7F5FA',
      '--sn-surface': '#FFFFFF',
      '--sn-surface-muted': '#EDE8F4',
      '--sn-ink': '#181422',
      '--sn-muted': '#564D6B',
      '--sn-border': '#E4DFEE',
      '--sn-accent': accentOverride || '#6D28D9',
      '--sn-accent-ink': '#FFFFFF',
      '--sn-danger': '#DC2626',
      '--sn-success': '#059669',
    } as React.CSSProperties;
  }
  return {
    '--sn-bg': '#F6F7F9',
    '--sn-surface': '#FFFFFF',
    '--sn-surface-muted': '#EFF2F6',
    '--sn-ink': '#111827',
    '--sn-muted': '#4B5563',
    '--sn-border': '#E2E6ED',
    '--sn-accent': accentOverride || '#0F52BA',
    '--sn-accent-ink': '#FFFFFF',
    '--sn-danger': '#DC2626',
    '--sn-success': '#059669',
  } as React.CSSProperties;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.max(1, Math.floor(diffMs / 60_000));
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'M';
}

export function SocialAvatar({
  src,
  name,
  size = 'md',
  presence,
  showPresence = false,
}: {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  presence?: 'online' | 'away' | 'offline';
  showPresence?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
        ? 'h-8 w-8 text-xs'
        : size === 'lg'
          ? 'h-12 w-12 text-sm'
          : size === 'xl'
            ? 'h-20 w-20 text-xl'
            : 'h-10 w-10 text-xs';

  const presenceDot =
    presence === 'online'
      ? 'bg-emerald-500'
      : presence === 'away'
        ? 'bg-amber-400'
        : 'bg-slate-400';

  return (
    <span className={`relative inline-flex shrink-0 ${sizeClass}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${sizeClass} rounded-full object-cover border border-[var(--sn-border)] bg-[var(--sn-surface-muted)]`}
        />
      ) : (
        <span
          aria-label={name}
          className={`${sizeClass} inline-flex items-center justify-center rounded-full border border-[var(--sn-border)] bg-[var(--sn-surface-muted)] font-semibold text-[var(--sn-ink)]`}
        >
          {getInitials(name)}
        </span>
      )}
      {showPresence && presence ? (
        <span
          aria-label={`Status: ${presence}`}
          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--sn-surface)] ${presenceDot}`}
        />
      ) : null}
    </span>
  );
}

export function SocialMediaFrame({
  src,
  alt,
  aspectClass = 'aspect-[16/9]',
  className = '',
}: {
  src?: string;
  alt: string;
  aspectClass?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${aspectClass} ${className} flex flex-col items-center justify-center gap-1.5 rounded-lg border border-[var(--sn-border)] bg-[var(--sn-surface-muted)] text-[var(--sn-muted)]`}
      >
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        <span className="text-xs">{alt || 'Media unavailable'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${aspectClass} ${className} w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-surface-muted)] object-cover`}
    />
  );
}

/** Safe inline renderer highlighting #hashtags and @mentions without raw HTML injection. */
export function RichSocialText({
  text,
  onHashtagClick,
}: {
  text: string;
  onHashtagClick?: (tag: string) => void;
}) {
  const tokens = text.split(/(#[a-zA-Z0-9_]{2,32}|@[a-zA-Z0-9._]{2,32})/g);
  return (
    <>
      {tokens.map((token, idx) => {
        if (token.startsWith('#') && token.length > 2) {
          const clean = token.slice(1).toLowerCase();
          return (
            <button
              key={`${token}-${idx}`}
              type="button"
              onClick={() => onHashtagClick?.(clean)}
              className="font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
            >
              {token}
            </button>
          );
        }
        if (token.startsWith('@') && token.length > 2) {
          return (
            <span key={`${token}-${idx}`} className="font-medium text-[var(--sn-accent)]">
              {token}
            </span>
          );
        }
        return <React.Fragment key={idx}>{token}</React.Fragment>;
      })}
    </>
  );
}
