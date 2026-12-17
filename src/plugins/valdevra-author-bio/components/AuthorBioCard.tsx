import React from 'react';
import type { ValdevraSlotComponentProps } from '@cmsvaldevra/sdk';
import type { AuthorBioSettings } from '../settings';

const AUTHOR_DIRECTORY: Record<string, { name: string; role: string }> = {
  'user-superadmin': { name: 'Elena Vance', role: 'Editor-in-Chief' },
  'user-editor': { name: 'Marcus Thorne', role: 'Senior Editor' },
  'user-viewer': { name: 'Sora Lindqvist', role: 'Contributing Reviewer' },
};

export function resolveAuthorBioName(authorId: string): { name: string; role: string } {
  return AUTHOR_DIRECTORY[authorId] ?? { name: 'Editorial Team', role: 'Staff Contributor' };
}

export function createAuthorBioSlot(getSettings: () => AuthorBioSettings) {
  return function AuthorBioCardSlot({ context }: ValdevraSlotComponentProps) {
    const cfg = getSettings();
    if (!context.entry) return null;
    if (context.entry.typeId === 'page' && !cfg.showOnPages) return null;
    const author = resolveAuthorBioName(context.entry.authorId);
    return (
      <div
        className="border p-5 flex flex-wrap items-center justify-between gap-4 text-xs"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <div>
          <p style={{ color: 'var(--valdevra-text-muted)' }}>{cfg.labelPrefix}</p>
          <p className="text-sm font-semibold mt-0.5">{author.name}</p>
        </div>
        {cfg.showRoleBadge ? (
          <span
            className="font-mono text-[11px] uppercase tracking-wider px-2.5 py-1 border"
            style={{
              borderColor: 'var(--valdevra-border)',
              color: 'var(--valdevra-text-muted)',
              borderRadius: 'var(--valdevra-radius-button)',
            }}
          >
            {author.role}
          </span>
        ) : null}
      </div>
    );
  };
}
