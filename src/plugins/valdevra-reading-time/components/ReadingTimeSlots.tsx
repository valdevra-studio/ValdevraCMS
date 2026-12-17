import React from 'react';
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
      <div
        className="border-b pb-3 text-xs font-mono"
        style={{
          borderColor: 'var(--valdevra-border)',
          color: 'var(--valdevra-text-muted)',
        }}
      >
        Estimated reading time: {mins} min{cfg.showWordCount ? ` (${words} words)` : ''}
      </div>
    );
  };
}
