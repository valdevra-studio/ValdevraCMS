import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Film,
  Maximize2,
  Minimize2,
  Play,
  Sparkles,
  X,
} from '@/src/valdevra/iconsReact';
import {
  buildAutoplayEmbedUrl,
  getLocalizedContent,
  parseSocialVideoUrl,
  resolveEntryReviewData,
  type ParsedSocialVideo,
  type ValdevraBlockEditorProps,
  type ValdevraBlockRenderProps,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { VideoStudioSettings } from '../settings';
import {
  formatPlatformSummary,
  getAspectRatioClass,
  isSafeHttpVideoHref,
  pickPlayIconColor,
  resolveSafePosterUrls,
  resolveVideoSlotTarget,
  shouldYieldVideoSlot,
} from './helpers';

interface LightboxProps {
  open: boolean;
  onClose: () => void;
  video: ParsedSocialVideo;
  title: string;
  subtitle: string;
  posterUrl?: string;
}

function VideoCinemaLightbox({
  open,
  onClose,
  video,
  title,
  subtitle,
  posterUrl,
}: LightboxProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !video.valid || !video.embedUrl) return null;
  const playSrc = buildAutoplayEmbedUrl(video) ?? video.embedUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Video player'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 text-white">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-white/65 truncate">
              {subtitle}
            </p>
            <h3 className="text-sm sm:text-base font-semibold truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video lightbox"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-black shadow-2xl">
          {video.isDirectVideo ? (
            <video
              src={video.embedUrl}
              poster={posterUrl || undefined}
              controls
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <iframe
              src={playSrc}
              title={title || `${video.platformLabel} video`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>
      </div>
    </div>
  );
}

interface PlayerSurfaceProps {
  video: ParsedSocialVideo;
  title: string;
  role: string;
  duration: string;
  posterPrimary: string;
  posterFallback: string;
  aspectRatio: VideoStudioSettings['aspectRatio'];
  cfg: VideoStudioSettings;
}

function VideoStudioPlayer({
  video,
  title,
  role,
  duration,
  posterPrimary,
  posterFallback,
  aspectRatio,
  cfg,
}: PlayerSurfaceProps) {
  const [playedUrl, setPlayedUrl] = useState<string | null>(null);
  const [theater, setTheater] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [failedPosters, setFailedPosters] = useState<string[]>([]);

  const playing = !cfg.liteFacade || playedUrl === video.originalUrl;
  const posterSrc =
    posterPrimary && !failedPosters.includes(posterPrimary)
      ? posterPrimary
      : posterFallback && !failedPosters.includes(posterFallback)
        ? posterFallback
        : '';

  if (!video.valid || !video.embedUrl) return null;

  const eyebrowParts: string[] = [];
  if (cfg.sectionHeading.trim()) eyebrowParts.push(cfg.sectionHeading.trim());
  if (cfg.showPlatformBadge) {
    eyebrowParts.push(video.platformLabel);
    if (role.trim()) eyebrowParts.push(role.trim());
  }
  if (cfg.showDurationBadge && duration.trim()) eyebrowParts.push(duration.trim());

  const playSrc = playing && cfg.liteFacade
    ? (buildAutoplayEmbedUrl(video) ?? video.embedUrl)
    : video.embedUrl;
  const playIconColor = pickPlayIconColor(cfg.playButtonColor);
  const ratioClass = theater ? 'aspect-[21/9]' : getAspectRatioClass(aspectRatio);
  const canOpenExternal = cfg.showOpenExternalLink && isSafeHttpVideoHref(video.originalUrl);

  return (
    <section
      data-plugin-widget="valdevra-video-player"
      data-theater={theater ? 'true' : 'false'}
      aria-label={title || 'Featured Video'}
      className={
        theater
          ? 'space-y-3 w-full border p-3.5 sm:p-5 transition-all duration-200'
          : 'space-y-2.5 w-full transition-all duration-200'
      }
      style={
        theater
          ? {
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
              borderRadius: 'var(--valdevra-radius-card)',
            }
          : undefined
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          {eyebrowParts.length > 0 ? (
            <p
              className="text-[11px] font-medium truncate"
              style={{ color: 'var(--valdevra-text-muted)' }}
            >
              <span className="font-semibold" style={{ color: cfg.playButtonColor }}>
                {eyebrowParts[0]}
              </span>
              {eyebrowParts.length > 1 ? ` · ${eyebrowParts.slice(1).join(' · ')}` : ''}
            </p>
          ) : null}
          {title ? (
            <h3
              className="text-base sm:text-lg font-bold tracking-tight truncate"
              style={{ color: 'var(--valdevra-text)', fontFamily: 'var(--valdevra-font-heading)' }}
            >
              {title}
            </h3>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
          {cfg.showTheaterToggle ? (
            <button
              type="button"
              onClick={() => setTheater((v) => !v)}
              aria-pressed={theater}
              className="inline-flex items-center gap-1.5 border px-2.5 py-1 font-medium cursor-pointer transition-opacity hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {theater ? (
                <Minimize2 className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
              )}
              {theater ? 'Standard' : 'Theater'}
            </button>
          ) : null}

          {cfg.enableLightbox ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="inline-flex items-center gap-1.5 border px-2.5 py-1 font-medium cursor-pointer transition-opacity hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              <Film className="h-3 w-3" aria-hidden="true" />
              Lightbox
            </button>
          ) : null}

          {canOpenExternal ? (
            <a
              href={video.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 border px-2.5 py-1 font-medium transition-opacity hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-surface)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Open on {video.platformLabel}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>

      <div
        className={`relative ${ratioClass} w-full overflow-hidden border bg-slate-950`}
        style={{
          borderColor: 'var(--valdevra-border)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        {playing ? (
          video.isDirectVideo ? (
            <video
              src={video.embedUrl}
              poster={posterSrc || undefined}
              controls
              autoPlay={cfg.liteFacade}
              playsInline
              className="h-full w-full object-contain bg-black"
            />
          ) : (
            <iframe
              src={playSrc}
              title={title || `${video.platformLabel} video`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )
        ) : (
          <button
            type="button"
            onClick={() => setPlayedUrl(video.originalUrl)}
            aria-label={`Play ${title || role || video.platformLabel} video`}
            className="group relative flex h-full w-full items-center justify-center text-left cursor-pointer"
          >
            {posterSrc ? (
              <img
                src={posterSrc}
                alt={title || `${video.platformLabel} cover`}
                onError={() => {
                  setFailedPosters((prev) => (prev.includes(posterSrc) ? prev : [...prev, posterSrc]));
                }}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${cfg.playButtonColor} 35%, #0f172a), #020617 75%)`,
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15" />

            <div className="relative z-10 flex flex-col items-center gap-2.5 px-4 text-center">
              <span
                className="flex h-16 w-16 items-center justify-center rounded-full shadow-xl transition-transform duration-200 group-hover:scale-110"
                style={{ backgroundColor: cfg.playButtonColor, color: playIconColor }}
              >
                <Play className="h-6 w-6 fill-current translate-x-0.5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs">
                Play {role || video.platformLabel}
                {cfg.showDurationBadge && duration ? ` · ${duration}` : ''}
              </span>
            </div>

            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-3 px-4 py-3 text-[11px] text-white/85">
              <span className="truncate font-medium">
                {title || `${video.platformLabel} Official Clip`}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-white/70 shrink-0">
                Click to stream
              </span>
            </div>
          </button>
        )}
      </div>

      <VideoCinemaLightbox
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        video={video}
        title={title}
        subtitle={formatPlatformSummary(video, role, duration)}
        posterUrl={posterSrc}
      />
    </section>
  );
}

function resolveEntryVideoSlot(
  context: ValdevraSlotComponentProps['context'],
  cfg: VideoStudioSettings
) {
  if (!context.entry) return null;
  if (context.entry.typeId === 'page' && !cfg.showOnPages) return null;
  if (shouldYieldVideoSlot(context.themeId, cfg.avoidThemeDuplication)) return null;

  const localized = getLocalizedContent(context.entry, context.locale ?? 'en');
  const review = resolveEntryReviewData(localized.fields);
  if (!review.parsedVideo.valid || !review.parsedVideo.embedUrl) return null;

  const posters = resolveSafePosterUrls(localized.fields, review, cfg.coverSourceMode);
  const title = review.videoTitle || `${localized.title} — ${review.videoRole}`;
  return { review, posters, title };
}

export function createVideoBeforeSlot(getSettings: () => VideoStudioSettings) {
  return function VideoBeforeSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const data = resolveEntryVideoSlot(context, cfg);
    if (!data) return null;
    if (resolveVideoSlotTarget(cfg.placement, data.review.videoPosition) !== 'top') return null;

    return (
      <VideoStudioPlayer
        video={data.review.parsedVideo}
        title={data.title}
        role={data.review.videoRole}
        duration={data.review.videoDuration}
        posterPrimary={data.posters.primary}
        posterFallback={data.posters.fallback}
        aspectRatio={cfg.aspectRatio}
        cfg={cfg}
      />
    );
  };
}

export function createVideoAfterSlot(getSettings: () => VideoStudioSettings) {
  return function VideoAfterSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const data = resolveEntryVideoSlot(context, cfg);
    if (!data) return null;
    if (resolveVideoSlotTarget(cfg.placement, data.review.videoPosition) !== 'bottom') return null;

    return (
      <VideoStudioPlayer
        video={data.review.parsedVideo}
        title={data.title}
        role={data.review.videoRole}
        duration={data.review.videoDuration}
        posterPrimary={data.posters.primary}
        posterFallback={data.posters.fallback}
        aspectRatio={cfg.aspectRatio}
        cfg={cfg}
      />
    );
  };
}

export function createVideoSidebarSlot(getSettings: () => VideoStudioSettings) {
  return function VideoSidebarSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const data = resolveEntryVideoSlot(context, cfg);
    const [failedPosters, setFailedPosters] = useState<string[]>([]);

    if (!data) return null;
    const isPrimary = resolveVideoSlotTarget(cfg.placement, data.review.videoPosition) === 'sidebar';
    if (!isPrimary && !cfg.showSidebarThumbnail) return null;

    const { review, title, posters } = data;
    const posterSrc =
      posters.primary && !failedPosters.includes(posters.primary)
        ? posters.primary
        : posters.fallback && !failedPosters.includes(posters.fallback)
          ? posters.fallback
          : '';
    const playIconColor = pickPlayIconColor(cfg.playButtonColor);

    return (
      <aside
        data-plugin-widget="valdevra-video-sidebar"
        aria-label="Featured Video Clip"
        className="border overflow-hidden"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Watch ${title}`}
          className="group relative block aspect-video w-full overflow-hidden bg-slate-950 cursor-pointer"
        >
          {posterSrc ? (
            <img
              src={posterSrc}
              alt={title}
              onError={() => {
                setFailedPosters((prev) => (prev.includes(posterSrc) ? prev : [...prev, posterSrc]));
              }}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : null}
          <div className="absolute inset-0 bg-black/35 group-hover:bg-black/25 transition-colors flex items-center justify-center">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-full shadow-lg"
              style={{ backgroundColor: cfg.playButtonColor, color: playIconColor }}
            >
              <Play className="h-4 w-4 fill-current translate-x-0.5" aria-hidden="true" />
            </span>
          </div>
          {cfg.showDurationBadge && review.videoDuration ? (
            <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-white">
              {review.videoDuration}
            </span>
          ) : null}
        </button>
        <div className="p-3 space-y-1">
          {cfg.showPlatformBadge ? (
            <p
              className="text-[10px] font-semibold uppercase tracking-wider truncate"
              style={{ color: cfg.playButtonColor }}
            >
              {review.parsedVideo.platformLabel} · {review.videoRole}
            </p>
          ) : null}
          <p className="text-xs font-semibold leading-snug line-clamp-2">{title}</p>
        </div>

        <VideoCinemaLightbox
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          video={review.parsedVideo}
          title={title}
          subtitle={formatPlatformSummary(review.parsedVideo, review.videoRole, review.videoDuration)}
          posterUrl={posterSrc}
        />
      </aside>
    );
  };
}

/* -------------------------------------------------------------------------- */
/* Standalone Inline Block: video-showcase                                    */
/* -------------------------------------------------------------------------- */

export function VideoShowcaseBlockEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const data = block.data;
  const url = typeof data.url === 'string' ? data.url : '';
  const title = typeof data.title === 'string' ? data.title : '';
  const role = typeof data.role === 'string' ? data.role : 'Official Video';
  const duration = typeof data.duration === 'string' ? data.duration : '';
  const posterUrl = typeof data.posterUrl === 'string' ? data.posterUrl : '';
  const coverMode = data.coverMode === 'auto-from-video' ? 'auto-from-video' : 'custom';
  const aspectRatio = (
    data.aspectRatio === '21:9' || data.aspectRatio === '4:3' ? data.aspectRatio : '16:9'
  ) as VideoStudioSettings['aspectRatio'];

  const parsed = parseSocialVideoUrl(url);

  return (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
          <Film className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
          Video Showcase Block
        </span>
        {parsed.valid ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Detected: {parsed.platformLabel}
          </span>
        ) : url.trim() ? (
          <span className="text-[11px] font-medium text-amber-700">
            Paste a valid YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or MP4/WebM URL
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium text-slate-600">Official Video URL</span>
          <input
            type="url"
            value={url}
            placeholder="https://www.youtube.com/watch?v=..."
            onChange={(e) => onChange({ ...data, url: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Aspect Ratio</span>
          <select
            value={aspectRatio}
            onChange={(e) => onChange({ ...data, aspectRatio: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            <option value="16:9">16:9 Widescreen</option>
            <option value="21:9">21:9 Cinema</option>
            <option value="4:3">4:3 Classic</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Video Title</span>
          <input
            type="text"
            value={title}
            placeholder="Hands-On Review & Walkthrough"
            onChange={(e) => onChange({ ...data, title: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Clip Role</span>
          <input
            type="text"
            value={role}
            placeholder="Gameplay Review / Trailer"
            onChange={(e) => onChange({ ...data, role: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Duration</span>
          <input
            type="text"
            value={duration}
            placeholder="12:40"
            onChange={(e) => onChange({ ...data, duration: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
        <label className="sm:col-span-2 space-y-1">
          <span className="font-medium text-slate-600">Custom Cover Poster URL (optional)</span>
          <input
            type="text"
            value={posterUrl}
            placeholder={parsed.autoThumbnailUrl || 'https://... or /assets/images/...'}
            onChange={(e) => onChange({ ...data, posterUrl: e.target.value, coverMode: 'custom' })}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
        <button
          type="button"
          disabled={!parsed.autoThumbnailUrl}
          onClick={() =>
            onChange({
              ...data,
              coverMode: 'auto-from-video',
              posterUrl: parsed.autoThumbnailUrl ?? '',
            })
          }
          className="inline-flex items-center justify-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45 cursor-pointer"
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          {coverMode === 'auto-from-video' ? 'Using Auto Poster' : 'Auto-Load Thumbnail'}
        </button>
      </div>
    </div>
  );
}

export function createVideoShowcaseBlockRender(getSettings: () => VideoStudioSettings) {
  return function VideoShowcaseBlockRender({ block }: ValdevraBlockRenderProps) {
    const data = block.data;
    const cfg = getSettings();
    const url = typeof data.url === 'string' ? data.url : '';
    const parsed = parseSocialVideoUrl(url);
    if (!parsed.valid || !parsed.embedUrl) {
      return (
        <div
          className="border p-4 text-xs"
          style={{
            borderColor: 'var(--valdevra-border)',
            backgroundColor: 'var(--valdevra-surface)',
            color: 'var(--valdevra-text-muted)',
            borderRadius: 'var(--valdevra-radius-card)',
          }}
        >
          Video Showcase: paste an official YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch, or direct MP4/WebM URL.
        </div>
      );
    }

    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const role = typeof data.role === 'string' && data.role.trim() ? data.role.trim() : 'Official Video';
    const duration = typeof data.duration === 'string' ? data.duration.trim() : '';
    const customPoster = typeof data.posterUrl === 'string' ? data.posterUrl.trim() : '';
    const ratio = (
      data.aspectRatio === '21:9' || data.aspectRatio === '4:3'
        ? data.aspectRatio
        : cfg.aspectRatio
    ) as VideoStudioSettings['aspectRatio'];

    const primary =
      data.coverMode === 'auto-from-video'
        ? (parsed.autoThumbnailUrl || customPoster || parsed.fallbackThumbnailUrl || '')
        : (customPoster || parsed.autoThumbnailUrl || parsed.fallbackThumbnailUrl || '');
    const fallback = parsed.fallbackThumbnailUrl || customPoster || '';

    return (
      <VideoStudioPlayer
        video={parsed}
        title={title}
        role={role}
        duration={duration}
        posterPrimary={primary}
        posterFallback={fallback}
        aspectRatio={ratio}
        cfg={cfg}
      />
    );
  };
}
