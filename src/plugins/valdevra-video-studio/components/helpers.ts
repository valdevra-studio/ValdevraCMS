import {
  resolveReviewCoverImage,
  type ParsedSocialVideo,
  type ResolvedReviewData,
} from '@cmsvaldevra/sdk';
import type { VideoStudioSettings } from '../settings';

const NATIVE_VIDEO_THEME_IDS = new Set<string>(['valdevra-cine-review']);

export function shouldYieldVideoSlot(
  themeId: string | undefined,
  avoidThemeDuplication: boolean
): boolean {
  if (!avoidThemeDuplication || !themeId) return false;
  return NATIVE_VIDEO_THEME_IDS.has(themeId);
}

export function resolveVideoSlotTarget(
  settingPlacement: VideoStudioSettings['placement'],
  entryVideoPosition: ResolvedReviewData['videoPosition']
): 'top' | 'bottom' | 'sidebar' | 'none' {
  if (entryVideoPosition === 'none' || entryVideoPosition === 'manual') {
    if (settingPlacement === 'auto') return 'none';
  }
  if (settingPlacement === 'top') return 'top';
  if (settingPlacement === 'bottom') return 'bottom';
  if (settingPlacement === 'sidebar') return 'sidebar';
  // auto mode maps entry's Review Studio videoPosition
  if (entryVideoPosition === 'after-image' || entryVideoPosition === 'replace-image') {
    return 'top';
  }
  return 'bottom';
}

export function resolveSafePosterUrls(
  fields: Record<string, unknown> | undefined,
  review: ResolvedReviewData,
  mode: VideoStudioSettings['coverSourceMode']
): { primary: string; fallback: string } {
  const defaultImg =
    fields && typeof fields.featuredImage === 'string' ? fields.featuredImage.trim() : '';
  const videoAuto = review.parsedVideo.autoThumbnailUrl ?? '';
  const videoFallback = review.parsedVideo.fallbackThumbnailUrl ?? '';

  if (mode === 'video-thumbnail') {
    return {
      primary: videoAuto || videoFallback || defaultImg,
      fallback: videoFallback || defaultImg,
    };
  }
  if (mode === 'entry-cover') {
    return {
      primary: defaultImg || videoAuto || videoFallback,
      fallback: videoFallback || '',
    };
  }
  const cover = resolveReviewCoverImage(fields, review);
  return {
    primary: cover.primaryUrl || videoAuto || videoFallback,
    fallback: cover.fallbackUrl || videoFallback || defaultImg,
  };
}

export function isSafeHttpVideoHref(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getAspectRatioClass(ratio: VideoStudioSettings['aspectRatio']): string {
  if (ratio === '21:9') return 'aspect-[21/9]';
  if (ratio === '4:3') return 'aspect-[4/3]';
  return 'aspect-video';
}

export function pickPlayIconColor(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#FFFFFF';
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return lum > 0.35 ? '#0F172A' : '#FFFFFF';
}

export function formatPlatformSummary(video: ParsedSocialVideo, role?: string, duration?: string): string {
  const parts = [video.platformLabel];
  if (role && role.trim()) parts.push(role.trim());
  if (duration && duration.trim()) parts.push(duration.trim());
  return parts.join(' · ');
}
