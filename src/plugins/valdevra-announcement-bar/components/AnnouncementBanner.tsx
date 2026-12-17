import React, { useState } from 'react';
import { navigateValdevra, type ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import type { AnnouncementBarSettings } from '../settings';

export function createAnnouncementBannerSlot(
  api: ValdevraPluginAPI,
  getSettings: () => AnnouncementBarSettings
) {
  return function AnnouncementBarSlot() {
    const [dismissed, setDismissed] = useState(false);
    const cfg = getSettings();
    if (!cfg?.message?.trim()) return null;
    if (dismissed && cfg.dismissible) return null;
    const safeHref = cfg.ctaHref ? api.security.sanitizeUrl(cfg.ctaHref) : '';
    const isInternal = safeHref.startsWith('/');
    return (
      <div
        role="region"
        aria-label="Site announcement"
        className="flex flex-wrap items-center justify-between gap-3 border px-4 py-2.5 text-xs"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface-muted)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-button)',
        }}
      >
        <span className="min-w-0 leading-relaxed">
          {cfg.message}{' '}
          {cfg.ctaLabel && safeHref && safeHref !== '#' ? (
            <a
              href={safeHref}
              target={isInternal ? undefined : '_blank'}
              rel={isInternal ? undefined : 'noopener noreferrer'}
              onClick={
                isInternal
                  ? (e) => {
                      e.preventDefault();
                      navigateValdevra(safeHref);
                    }
                  : undefined
              }
              className="font-semibold underline underline-offset-2 ml-1 whitespace-nowrap hover:opacity-85"
              style={{ color: 'var(--valdevra-highlight-text, var(--valdevra-accent))' }}
            >
              {cfg.ctaLabel}
            </a>
          ) : null}
        </span>
        {cfg.dismissible ? (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="font-semibold shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
            style={{ color: 'var(--valdevra-text-muted)' }}
          >
            Dismiss
          </button>
        ) : null}
      </div>
    );
  };
}
