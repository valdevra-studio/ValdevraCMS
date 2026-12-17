import React, { useState } from 'react';
import {
  getLocalizedContent,
  type ValdevraPluginAPI,
  type ValdevraSlotComponentProps,
} from '@cmsvaldevra/sdk';
import type { SocialShareSettings } from '../settings';

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback inside restricted iframes
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

export function createSocialShareSlot(
  api: ValdevraPluginAPI,
  getSettings: () => SocialShareSettings
) {
  return function SocialShareToolbarSlot({ context }: ValdevraSlotComponentProps) {
    const [copied, setCopied] = useState(false);
    const cfg = getSettings();
    if (!context.entry) return null;
    if (!cfg.enableCopyLink && !cfg.enableXShare && !cfg.enableLinkedIn) return null;
    const localized = getLocalizedContent(context.entry, context.locale ?? 'en');
    const shareUrl =
      typeof window !== 'undefined' ? window.location.href : `https://valdevracms.local${context.pathname}`;
    const encodedUrl = encodeURIComponent(shareUrl);
    const encodedTitle = encodeURIComponent(localized.title);
    return (
      <div
        className="border p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <span className="font-semibold">{cfg.headingText}</span>
        <div className="flex flex-wrap items-center gap-2">
          {cfg.enableCopyLink ? (
            <button
              type="button"
              onClick={async () => {
                const ok = await copyTextSafely(shareUrl);
                if (ok) {
                  setCopied(true);
                  api.ui.notify({ title: 'Link copied to clipboard', variant: 'success' });
                  window.setTimeout(() => setCopied(false), 2000);
                } else {
                  api.ui.notify({
                    title: 'Copy unavailable in this browser context',
                    variant: 'warning',
                  });
                }
              }}
              className="border px-3 py-1.5 font-medium cursor-pointer transition-opacity hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {copied ? 'Copied!' : 'Copy Permalink'}
            </button>
          ) : null}
          {cfg.enableXShare ? (
            <a
              href={`https://x.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="border px-3 py-1.5 font-medium transition-opacity hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Share on X
            </a>
          ) : null}
          {cfg.enableLinkedIn ? (
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="border px-3 py-1.5 font-medium transition-opacity hover:opacity-85"
              style={{
                borderColor: 'var(--valdevra-border)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              LinkedIn
            </a>
          ) : null}
        </div>
      </div>
    );
  };
}
