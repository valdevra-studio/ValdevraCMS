import { useEffect, useRef } from 'react';
import { getSnapshotStudioSettings, isSnapshotStudioActive } from '@/src/core/componentSnapshots';
import {
  cancelSnapshotBatch,
  generateAllFeaturedSnapshots,
  subscribeSnapshotBatchRequest,
} from '@/src/core/snapshotTargets';
import { useValdevraStore } from '@/src/core/store';

/**
 * Headless controller mounted inside AdminShell.
 * - On initial mount (when Snapshot Studio is active and autoGenerateAllOnActivate is true),
 *   populates missing featured images for all catalog products and user-account themes & plugins.
 * - When Snapshot Studio transitions from inactive -> active with autoGenerateAllOnActivate enabled,
 *   triggers automatic generation with a completion toast.
 * - When Snapshot Studio is deactivated, cancels any active generation batch immediately.
 */
export function SnapshotStudioAutoRunner() {
  const { kernel, snapshot } = useValdevraStore();
  const prevActiveRef = useRef<boolean | null>(null);
  const prevAutoGenRef = useRef<boolean | null>(null);

  const active = isSnapshotStudioActive(snapshot);
  const autoGen = getSnapshotStudioSettings(kernel, snapshot).autoGenerateAllOnActivate;

  useEffect(() => {
    if (!kernel) return;

    const prevActive = prevActiveRef.current;
    const prevAutoGen = prevAutoGenRef.current;
    prevActiveRef.current = active;
    prevAutoGenRef.current = autoGen;

    if (!active) {
      cancelSnapshotBatch();
      return;
    }

    if (!autoGen) {
      return;
    }

    const justMounted = prevActive === null;
    const justActivated = prevActive === false && active;
    const justEnabledAutoGen = prevAutoGen === false && autoGen;

    if (justMounted || justActivated || justEnabledAutoGen) {
      const timer = window.setTimeout(() => {
        void generateAllFeaturedSnapshots(kernel, {
          onlyMissing: true,
          isAutoTrigger: true,
          quiet: justMounted,
          label: justActivated ? 'Activating Snapshot Studio' : 'Catalog & account items',
        });
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [kernel, active, autoGen]);

  useEffect(() => {
    if (!kernel) return;
    return subscribeSnapshotBatchRequest(({ onlyMissing }) => {
      void generateAllFeaturedSnapshots(kernel, {
        onlyMissing,
        isAutoTrigger: false,
        quiet: false,
        label: onlyMissing ? 'Missing featured images' : 'All catalog & account items',
      });
    });
  }, [kernel]);

  return null;
}
