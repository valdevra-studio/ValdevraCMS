import React, { useState } from 'react';
import type { ValdevraBlockEditorProps, ValdevraBlockRenderProps, ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import type { NewsletterSettings } from '../settings';

export async function saveNewsletterSubscriber(api: ValdevraPluginAPI, email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  const existing = (await api.storage.get<string[]>('subscribers')) ?? [];
  if (!existing.includes(normalized)) {
    await api.storage.set('subscribers', [...existing, normalized], 1);
  }
}

export function NewsletterEditor({ block, onChange }: ValdevraBlockEditorProps) {
  const title = typeof block.data.title === 'string' ? block.data.title : 'Subscribe to Updates';
  return (
    <input
      type="text"
      aria-label="Newsletter block headline"
      value={title}
      onChange={(e) => onChange({ ...block.data, title: e.target.value })}
      className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
    />
  );
}

export function createNewsletterRender(
  api: ValdevraPluginAPI,
  getSettings?: () => NewsletterSettings
) {
  return function NewsletterRender({ block }: ValdevraBlockRenderProps) {
    const [email, setEmail] = useState('');
    const [done, setDone] = useState(false);
    const cfg = getSettings?.();
    const title =
      typeof block.data.title === 'string' && block.data.title.trim()
        ? block.data.title
        : cfg?.headline || 'Subscribe to Updates';
    const buttonLabel = cfg?.buttonLabel?.trim() || 'Subscribe';
    return (
      <div
        className="my-6 border p-6 space-y-3"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <h3 className="text-base font-bold">{title}</h3>
        {done ? (
          <p className="text-xs font-medium">Subscribed! Thank you for joining.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!email.trim()) return;
              await saveNewsletterSubscriber(api, email);
              setDone(true);
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="email"
              required
              aria-label="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="flex-1 min-w-[200px] border px-3 py-2 text-xs placeholder:opacity-60"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-bg)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {buttonLabel}
            </button>
          </form>
        )}
      </div>
    );
  };
}

export function createNewsletterAfterContentSlot(
  api: ValdevraPluginAPI,
  getSettings: () => NewsletterSettings
) {
  return function NewsletterAfterContentSlot() {
    const [email, setEmail] = useState('');
    const [saved, setSaved] = useState(false);
    const cfg = getSettings();
    if (!cfg.showAfterContent) return null;
    return (
      <div
        className="border p-6 space-y-3"
        style={{
          borderColor: 'var(--valdevra-border)',
          backgroundColor: 'var(--valdevra-surface)',
          color: 'var(--valdevra-text)',
          borderRadius: 'var(--valdevra-radius-card)',
        }}
      >
        <h3 className="text-base font-bold">{cfg.headline}</h3>
        {cfg.description ? (
          <p className="text-xs" style={{ color: 'var(--valdevra-text-muted)' }}>
            {cfg.description}
          </p>
        ) : null}
        {saved ? (
          <p className="text-xs font-semibold">Subscription recorded.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!email.trim()) return;
              await saveNewsletterSubscriber(api, email);
              setSaved(true);
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="email"
              required
              aria-label="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="reader@domain.com"
              className="flex-1 min-w-[200px] border px-3 py-2 text-xs placeholder:opacity-60"
              style={{
                borderColor: 'var(--valdevra-border)',
                backgroundColor: 'var(--valdevra-bg)',
                color: 'var(--valdevra-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              {cfg.buttonLabel}
            </button>
          </form>
        )}
      </div>
    );
  };
}
