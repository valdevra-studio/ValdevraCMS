import React, { useState } from 'react';
import { Camera, Loader2, Trash2 } from '@/src/valdevra/iconsReact';
import {
  autoCaptureComponentFeaturedImage,
  buildSnapshotKey,
  getAutoSaveSnapshotsToMediaPref,
  getSnapshotActionVisibility,
  isSnapshotOutdated,
  removeComponentSnapshot,
  setAutoSaveSnapshotsToMediaPref,
  type ComponentSnapshotInput,
  type ComponentSnapshotKind,
  type ComponentSnapshotRecord,
} from '@/src/core/componentSnapshots';
import type { ValdevraKernel } from '@/src/core/kernel';
import { useValdevraStore } from '@/src/core/store';

interface CatalogSnapshotBarProps {
  kernel: ValdevraKernel;
  kind: ComponentSnapshotKind;
  label: string;
  items: ComponentSnapshotInput[];
  snapshots: Record<string, ComponentSnapshotRecord>;
}

export function CatalogSnapshotBar({
  kernel,
  label,
  items,
  snapshots,
}: CatalogSnapshotBarProps) {
  const { snapshot } = useValdevraStore();
  const [autoMedia, setAutoMedia] = useState<boolean>(() => getAutoSaveSnapshotsToMediaPref());
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const visibility = getSnapshotActionVisibility(kernel, snapshot);
  if (!visibility.active || !visibility.showBatchToolbar) {
    return null;
  }

  const capturedCount = items.filter((item) => !isSnapshotOutdated(snapshots[buildSnapshotKey(item.kind, item.id)])).length;
  const missingItems = items.filter((item) => isSnapshotOutdated(snapshots[buildSnapshotKey(item.kind, item.id)]));
  const canWriteMedia = kernel.can('media:write');

  const runBatch = async (targets: ComponentSnapshotInput[]) => {
    if (running || targets.length === 0) return;
    setRunning(true);
    setProgress({ done: 0, total: targets.length });
    let captured = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i]!;
        const rec = await autoCaptureComponentFeaturedImage(kernel, target, {
          saveToMedia: autoMedia,
          quiet: true,
        });
        if (rec) captured += 1;
        setProgress({ done: i + 1, total: targets.length });
        // Yield to the browser so progress updates smoothly without blocking interaction.
        await new Promise((r) => window.setTimeout(r, 0));
      }
      kernel.notify({
        title: `Captured ${captured} featured screenshot${captured === 1 ? '' : 's'}`,
        description: autoMedia && canWriteMedia
          ? `Saved to ${label} and synced to Media Library.`
          : `Saved automatically as featured images for ${label}.`,
        variant: 'success',
      });
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-semibold text-slate-900 flex items-center gap-2">
          <Camera className="h-3.5 w-3.5 text-slate-600 shrink-0" aria-hidden="true" />
          <span>
            Featured Screenshots ·{' '}
            <span className="font-mono tabular-nums">
              {capturedCount} / {items.length}
            </span>{' '}
            captured
          </span>
        </p>
        <p className="text-[11px] text-slate-500">
          Saving or installing any {label.toLowerCase()} automatically captures its visual UI or background settings screenshot as its featured image.
        </p>
        {running && progress ? (
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-slate-900 transition-[width] duration-150"
                style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-slate-600 tabular-nums">
              {progress.done}/{progress.total}
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {canWriteMedia ? (
          <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoMedia}
              onChange={(e) => {
                const next = e.target.checked;
                setAutoMedia(next);
                setAutoSaveSnapshotsToMediaPref(next);
              }}
              className="h-3.5 w-3.5 rounded border-slate-300"
            />
            Sync to Media Library
          </label>
        ) : null}

        {visibility.showCaptureButtons && missingItems.length > 0 ? (
          <button
            type="button"
            disabled={running}
            onClick={() => void runBatch(missingItems)}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Capture Missing ({missingItems.length})
          </button>
        ) : null}

        {visibility.showCaptureButtons ? (
          <button
            type="button"
            disabled={running || items.length === 0}
            onClick={() => void runBatch(items)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Re-capture All
          </button>
        ) : null}

        {visibility.showRemoveButtons && capturedCount > 0 ? (
          confirmClear ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  for (const item of items) {
                    removeComponentSnapshot(item.kind, item.id);
                  }
                  setConfirmClear(false);
                  kernel.notify({ title: `Cleared ${label} featured screenshots`, variant: 'default' });
                }}
                className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={running}
              onClick={() => setConfirmClear(true)}
              aria-label={`Clear ${label} featured screenshots`}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}
