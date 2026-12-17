import React from 'react';
import { getLocalizedContent, type ValdevraSlotComponentProps } from '@cmsvaldevra/sdk';
import type { TocSettings } from '../settings';

export function createTocSidebarWidget(getSettings: () => TocSettings) {
  return function TocSidebarWidget({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (!context.entry) return null;
    const localized = getLocalizedContent(context.entry, context.locale ?? 'en');
    const headings = localized.blocks.filter((b) => {
      if (b.type !== 'heading') return false;
      const text = typeof b.data.text === 'string' ? b.data.text.trim() : '';
      if (!text) return false;
      if (cfg.includeSubheadings) return true;
      const level = typeof b.data.level === 'number' ? b.data.level : 2;
      return level <= 2;
    });
    if (headings.length < Math.max(1, cfg.minHeadings || 1)) return null;
    return (
      <nav
        aria-label={cfg.headingTitle || 'On This Page'}
        className="border p-5 space-y-2.5"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <h3
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: 'var(--valdevra-text-muted)' }}
        >
          {cfg.headingTitle || 'On This Page'}
        </h3>
        <ul className="space-y-1.5 text-xs">
          {headings.map((h) => {
            const level = typeof h.data.level === 'number' ? h.data.level : 2;
            const targetId = `valdevra-h-${h.id}`;
            const indentClass = level === 3 ? 'pl-3' : level >= 4 ? 'pl-6' : '';
            const label = String(h.data.text ?? 'Section');
            return (
              <li key={h.id} className={`truncate ${indentClass}`}>
                <a
                  href={`#${targetId}`}
                  onClick={(e) => {
                    if (typeof document === 'undefined') return;
                    const el = document.getElementById(targetId);
                    if (el) {
                      e.preventDefault();
                      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }}
                  className="hover:underline underline-offset-2 transition-opacity hover:opacity-100 opacity-85"
                  style={{ color: 'var(--valdevra-text)' }}
                >
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  };
}
