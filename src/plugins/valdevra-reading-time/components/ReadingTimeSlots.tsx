import React, { useEffect, useState } from 'react';
import {
  extractPlainTextFromBlocks,
  getLocalizedContent,
  type ValdevraBlockInstance,
  type ValdevraContentEntry,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { ReadingTimeSettings } from '../settings';

export function estimateWords(
  entry?: { title?: string; blocks?: { type?: string; data: Record<string, unknown> }[] } | ValdevraContentEntry,
  locale?: string
): number {
  if (!entry) return 0;
  let title = entry.title ?? '';
  let blocks = entry.blocks ?? [];
  if (locale && 'i18n' in entry && entry.i18n) {
    const localized = getLocalizedContent(entry as ValdevraContentEntry, locale);
    title = localized.title;
    blocks = localized.blocks;
  }
  const normalizedBlocks = blocks.map(
    (b, idx) =>
      ({
        id: 'id' in b && typeof b.id === 'string' ? b.id : `b-${idx}`,
        type: b.type ?? 'paragraph',
        data: b.data,
      }) as ValdevraBlockInstance
  );
  const plainBody = extractPlainTextFromBlocks(normalizedBlocks);
  const combined = `${title} ${plainBody}`.replace(/<[^>]+>/g, ' ').trim();
  if (!combined) return 0;
  return combined.split(/\s+/).filter(Boolean).length;
}

function ReadingProgressBar({ heightPx }: { heightPx: number }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const clampedHeight = Math.min(6, Math.max(2, heightPx || 3));

  return (
    <div
      aria-hidden="true"
      data-plugin-widget="valdevra-reading-progress"
      className="fixed top-0 left-0 right-0 z-40 pointer-events-none"
      style={{ height: `${clampedHeight}px`, backgroundColor: 'transparent' }}
    >
      <div
        className="h-full transition-[width] duration-150 ease-out"
        style={{
          width: `${progress}%`,
          backgroundColor: 'var(--valdevra-accent)',
        }}
      />
    </div>
  );
}

export function createReadingTimeEditorToolbarSlot(getSettings: () => ReadingTimeSettings) {
  return function ReadingTimeEditorToolbar({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    const words = estimateWords(context.entry, context.locale);
    const wpm = Math.max(100, cfg.wordsPerMinute || 220);
    const mins = Math.max(1, Math.ceil(words / wpm));
    return (
      <span className="font-mono text-xs text-slate-600 px-2">
        {mins} min read{cfg.showWordCount ? ` · ${words} words` : ''}
      </span>
    );
  };
}

export function createReadingTimeBeforeContentSlot(getSettings: () => ReadingTimeSettings) {
  return function ReadingTimeBeforeContent({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (!context.entry) return null;
    if (context.entry.typeId === 'page' && !cfg.displayOnPages) return null;
    const words = estimateWords(context.entry, context.locale);
    const wpm = Math.max(100, cfg.wordsPerMinute || 220);
    const mins = Math.max(1, Math.ceil(words / wpm));
    return (
      <>
        {cfg.showProgressBar ? (
          <ReadingProgressBar heightPx={cfg.progressBarHeightPx ?? 3} />
        ) : null}
        <div
          className="border-b pb-3 text-xs font-mono"
          style={{
            borderColor: 'var(--valdevra-border)',
            color: 'var(--valdevra-text-muted)',
          }}
        >
          Estimated reading time: {mins} min{cfg.showWordCount ? ` (${words} words)` : ''}
        </div>
      </>
    );
  };
}
