import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  FolderPlus,
  Loader2,
  Maximize2,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import {
  autoCaptureComponentFeaturedImage,
  getSnapshotActionVisibility,
  hasLiveSnapshotProvider,
  removeComponentSnapshot,
  saveSnapshotToMediaLibrary,
  type ComponentSnapshotInput,
  type ComponentSnapshotRecord,
  type SnapshotActionVisibility,
} from '@/src/core/componentSnapshots';
import type { ValdevraKernel } from '@/src/core/kernel';
import { useValdevraStore } from '@/src/core/store';

interface FeaturedImageBannerProps {
  kernel: ValdevraKernel;
  input: ComponentSnapshotInput;
  snapshotRecord?: ComponentSnapshotRecord;
  /** Optional miniature preview rendered when no snapshot has been captured yet. */
  fallback?: React.ReactNode;
  /** Compact height variant for cards that already show rich descriptions. */
  compact?: boolean;
  /** Toggle whether clicking the image opens the lightbox modal. */
  showSourceBadge?: boolean;
}

const SOURCE_LABELS: Record<ComponentSnapshotRecord['source'], string> = {
  'auto-ui': 'Auto UI',
  'settings-bg': 'Settings UI',
  'live-dom': 'Real UI',
};

export function FeaturedImageBanner({
  kernel,
  input,
  snapshotRecord,
  fallback,
  compact = false,
  showSourceBadge = true,
}: FeaturedImageBannerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { snapshot } = useValdevraStore();
  const [capturing, setCapturing] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showLiveFallback, setShowLiveFallback] = useState(false);

  const visibility = getSnapshotActionVisibility(kernel, snapshot);

  // When the plugin is deactivated (or featured images disabled in settings),
  // hide all featured screenshot UI, controls, and badges completely.
  if (!visibility.active || !visibility.showFeaturedImages) {
    return fallback ? <>{fallback}</> : null;
  }

  const handleCapture = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (capturing) return;
    setCapturing(true);
    try {
      await autoCaptureComponentFeaturedImage(kernel, input, {
        element: hasLiveSnapshotProvider()
          ? null
          : showLiveFallback || !snapshotRecord
            ? hostRef.current
            : null,
      });
      setShowLiveFallback(false);
    } finally {
      setCapturing(false);
    }
  };

  const hasImage = Boolean(snapshotRecord) && !showLiveFallback;
  const effectiveShowBadge = showSourceBadge && visibility.showSourceBadge;
  const hasTopRightActions =
    visibility.showCaptureButtons || (Boolean(snapshotRecord) && visibility.showInspectButton);

  return (
    <>
      <div
        ref={hostRef}
        className={`group relative w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50 ${
          compact ? 'aspect-[16/8]' : 'aspect-[16/9]'
        }`}
      >
        {hasImage && snapshotRecord ? (
          <img
            src={snapshotRecord.dataUrl}
            alt={`${input.title} featured screenshot`}
            className="h-full w-full object-cover object-top"
          />
        ) : fallback ? (
          <div className="h-full w-full overflow-hidden">{fallback}</div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 px-3 text-center">
            <Camera className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span className="text-[11px] font-medium text-slate-500">
              No featured screenshot yet
            </span>
          </div>
        )}

        {/* Top-left subtle label */}
        {hasImage && snapshotRecord && effectiveShowBadge ? (
          <div
            data-snapshot-ignore="true"
            className="pointer-events-none absolute left-2 top-2 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white backdrop-blur-xs"
          >
            {SOURCE_LABELS[snapshotRecord.source]}
          </div>
        ) : null}

        {/* Action controls (excluded from live DOM snapshots) */}
        {hasTopRightActions ? (
          <div
            data-snapshot-ignore="true"
            className={`absolute right-2 top-2 flex items-center gap-1 transition-opacity ${
              hasImage ? 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100' : 'opacity-95'
            }`}
          >
            {visibility.showCaptureButtons ? (
              <button
                type="button"
                disabled={capturing}
                aria-label={
                  hasImage
                    ? `Re-capture screenshot for ${input.title}`
                    : `Capture screenshot for ${input.title}`
                }
                title={
                  hasImage
                    ? 'Re-capture featured screenshot'
                    : 'Capture UI screenshot as featured image'
                }
                onClick={(e) => void handleCapture(e)}
                className="inline-flex items-center gap-1 rounded bg-slate-950/80 px-2 py-1 text-[10px] font-semibold text-white shadow-xs backdrop-blur-xs hover:bg-slate-900 disabled:opacity-60 cursor-pointer"
              >
                {capturing ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{capturing ? 'Capturing...' : hasImage ? 'Update' : 'Capture'}</span>
              </button>
            ) : null}

            {snapshotRecord && visibility.showInspectButton ? (
              <button
                type="button"
                aria-label={`Inspect featured screenshot for ${input.title}`}
                title="Inspect full featured image"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(true);
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded bg-slate-950/80 text-white shadow-xs backdrop-blur-xs hover:bg-slate-900 cursor-pointer"
              >
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Toggle live preview vs featured screenshot when a fallback exists */}
        {snapshotRecord && fallback && visibility.showLivePreviewToggle ? (
          <button
            type="button"
            data-snapshot-ignore="true"
            onClick={(e) => {
              e.stopPropagation();
              setShowLiveFallback((prev) => !prev);
            }}
            className="absolute bottom-2 right-2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-white cursor-pointer"
          >
            {showLiveFallback ? 'Show Featured' : 'Live Preview'}
          </button>
        ) : null}
      </div>

      {lightboxOpen && snapshotRecord ? (
        <FeaturedImageModal
          kernel={kernel}
          input={input}
          record={snapshotRecord}
          visibility={visibility}
          onClose={() => setLightboxOpen(false)}
          onRecapture={async () => {
            await handleCapture();
          }}
        />
      ) : null}
    </>
  );
}

interface FeaturedImageModalProps {
  kernel: ValdevraKernel;
  input: ComponentSnapshotInput;
  record: ComponentSnapshotRecord;
  visibility?: SnapshotActionVisibility;
  onClose: () => void;
  onRecapture: () => Promise<void>;
}

export function FeaturedImageModal({
  kernel,
  input,
  record,
  visibility,
  onClose,
  onRecapture,
}: FeaturedImageModalProps) {
  const effectiveVisibility = visibility ?? getSnapshotActionVisibility(kernel);
  const [busy, setBusy] = useState<'recapture' | 'media' | null>(null);
  const [mediaSaved, setMediaSaved] = useState(Boolean(record.mediaId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const canWriteMedia = kernel.can('media:write');
  const sizeKb = (record.sizeBytes / 1024).toFixed(1);
  const ext = record.mimeType === 'image/webp' ? 'webp' : 'png';

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = record.dataUrl;
    a.download = `${record.kind}-${record.id.replace(/[^a-zA-Z0-9_-]/g, '-')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveToMedia = async () => {
    setBusy('media');
    setError(null);
    try {
      const res = await saveSnapshotToMediaLibrary(kernel, record);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setMediaSaved(true);
      kernel.notify({
        title: 'Saved to Media Library',
        description: `${record.title} featured screenshot is now available in Media Library.`,
        variant: 'success',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="featured-snapshot-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="featured-snapshot-modal-title"
              className="truncate text-sm font-semibold text-slate-900"
            >
              {record.title} — Featured Screenshot
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
              {SOURCE_LABELS[record.source]} · {record.width}×{record.height} · {sizeKb} KB ·{' '}
              {record.mimeType.replace('image/', '').toUpperCase()}
              {record.themeLabel ? ` · ${record.themeLabel}` : ''}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close featured image preview"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-slate-100 p-4">
          <img
            src={record.dataUrl}
            alt={`${input.title} full featured screenshot`}
            className="w-full rounded-lg border border-slate-200 bg-white shadow-sm"
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="mx-5 mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3.5">
          <span className="text-[11px] text-slate-500">
            Captured {new Date(record.capturedAt).toLocaleString()}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {effectiveVisibility.showCaptureButtons ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy('recapture');
                  try {
                    await onRecapture();
                  } finally {
                    setBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {busy === 'recapture' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Re-capture
              </button>
            ) : null}

            {effectiveVisibility.showDownloadButton ? (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download
              </button>
            ) : null}

            {effectiveVisibility.showSaveToMediaButton ? (
              <button
                type="button"
                disabled={!canWriteMedia || busy !== null}
                onClick={() => void handleSaveToMedia()}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {busy === 'media' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : mediaSaved ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {mediaSaved ? 'Update in Media' : 'Save to Media'}
              </button>
            ) : null}

            {effectiveVisibility.showRemoveButtons ? (
              <button
                type="button"
                aria-label={`Remove featured screenshot for ${record.title}`}
                onClick={() => {
                  removeComponentSnapshot(record.kind, record.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
