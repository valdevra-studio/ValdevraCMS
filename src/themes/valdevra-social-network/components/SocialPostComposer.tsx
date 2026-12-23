import React, { useState } from 'react';
import { BarChart3, Globe, Image, Lock, Users, X } from '@/src/valdevra/iconsReact';
import type {
  SocialCommunity,
  SocialProfile,
  SocialServiceContract,
  SocialVisibility,
} from '../contracts';
import { SocialAvatar, VERIFIED_MEDIA_PRESETS } from './SocialPrimitives';

interface SocialPostComposerProps {
  activeProfile: SocialProfile;
  communities: SocialCommunity[];
  service: SocialServiceContract;
  canAttachMedia: boolean;
  canUseCommunities: boolean;
  defaultCommunityId?: string;
  placeholder?: string;
  maxLength?: number;
  showCharCounter?: boolean;
  showTopicChips?: boolean;
  showAltTextField?: boolean;
  allowPolls?: boolean;
  onPublished?: () => void;
}

const DEFAULT_MAX_POST_LENGTH = 2000;
const QUICK_HASHTAGS = ['designsystems', 'architecture', 'editorial', 'photography'];

export function SocialPostComposer({
  activeProfile,
  communities,
  service,
  canAttachMedia,
  canUseCommunities,
  defaultCommunityId,
  placeholder = 'Share an update, link, or question with #hashtags...',
  maxLength = DEFAULT_MAX_POST_LENGTH,
  showCharCounter = true,
  showTopicChips = true,
  showAltTextField = true,
  allowPolls = true,
  onPublished,
}: SocialPostComposerProps) {
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<SocialVisibility>('public');
  const [communityId, setCommunityId] = useState(defaultCommunityId ?? '');
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaAlt, setMediaAlt] = useState('');
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveMax = Math.max(100, maxLength || DEFAULT_MAX_POST_LENGTH);
  const charCount = body.length;
  const overLimit = charCount > effectiveMax;
  const nearLimit = charCount > Math.round(effectiveMax * 0.875);

  const handleInsertTag = (tag: string) => {
    const token = `#${tag}`;
    if (body.toLowerCase().includes(token.toLowerCase())) return;
    setBody((prev) => (prev.trim().length === 0 ? `${token} ` : `${prev.trimEnd()} ${token}`));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (overLimit) {
      setError(`Posts must be ${effectiveMax.toLocaleString()} characters or fewer.`);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await service.publishPost({
        body,
        visibility,
        communityId: communityId || undefined,
        mediaUrl: mediaUrl || undefined,
        mediaAlt: mediaUrl && mediaAlt.trim() ? mediaAlt.trim() : undefined,
        pollQuestion: pollOpen ? pollQuestion : undefined,
        pollOptions: pollOpen ? [pollOpt1, pollOpt2] : undefined,
      });
      if (!result.ok) {
        setError(result.error ?? 'Could not publish post.');
        return;
      }
      setBody('');
      setMediaUrl('');
      setMediaAlt('');
      setMediaOpen(false);
      setPollOpen(false);
      setPollQuestion('');
      setPollOpt1('');
      setPollOpt2('');
      onPublished?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 space-y-3"
    >
      <div className="flex items-start gap-3">
        <SocialAvatar src={activeProfile.avatarUrl} name={activeProfile.displayName} size="md" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <textarea
            aria-label="Compose a new post"
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={placeholder}
            className="w-full resize-none rounded-lg border border-transparent bg-[var(--sn-surface-muted)] px-3 py-2 text-sm text-[var(--sn-ink)] placeholder:text-[var(--sn-muted)] focus:border-[var(--sn-accent)] focus:bg-[var(--sn-surface)] focus:outline-none"
          />

          {showTopicChips ? (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--sn-muted)]">
              <span className="shrink-0">Add topic:</span>
              {QUICK_HASHTAGS.map((tag) => {
                const active = body.toLowerCase().includes(`#${tag}`);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleInsertTag(tag)}
                    className={`font-medium transition-colors cursor-pointer ${
                      active
                        ? 'text-[var(--sn-accent)]'
                        : 'text-[var(--sn-muted)] hover:text-[var(--sn-accent)]'
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          ) : null}

          {mediaUrl ? (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-lg border border-[var(--sn-border)]">
                <img
                  src={mediaUrl}
                  alt={mediaAlt || 'Selected post attachment'}
                  referrerPolicy="no-referrer"
                  className="aspect-[16/9] w-full object-cover"
                />
                <button
                  type="button"
                  aria-label="Remove attachment"
                  onClick={() => {
                    setMediaUrl('');
                    setMediaAlt('');
                  }}
                  className="absolute right-2 top-2 rounded-full bg-black/70 p-1 text-white hover:bg-black cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {showAltTextField ? (
                <input
                  type="text"
                  aria-label="Media alt text"
                  value={mediaAlt}
                  onChange={(e) => setMediaAlt(e.target.value)}
                  placeholder="Describe this image for accessibility (alt text)"
                  className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-2.5 py-1.5 text-xs text-[var(--sn-ink)] placeholder:text-[var(--sn-muted)] focus:border-[var(--sn-accent)] focus:outline-none"
                />
              ) : null}
            </div>
          ) : null}

          {mediaOpen && canAttachMedia ? (
            <div className="rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] p-2.5 space-y-2">
              <p className="text-xs font-medium text-[var(--sn-muted)]">Choose studio media</p>
              <div className="grid grid-cols-3 gap-2">
                {VERIFIED_MEDIA_PRESETS.map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => {
                      setMediaUrl(item.url);
                      setMediaAlt(item.label);
                      setMediaOpen(false);
                    }}
                    className="overflow-hidden rounded-md border border-[var(--sn-border)] hover:border-[var(--sn-accent)] cursor-pointer"
                  >
                    <img
                      src={item.url}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {pollOpen ? (
            <div className="rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--sn-muted)]">Poll options</p>
                <button
                  type="button"
                  onClick={() => setPollOpen(false)}
                  className="text-xs text-[var(--sn-muted)] hover:text-[var(--sn-ink)] cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Ask a question..."
                className="w-full rounded-md border border-[var(--sn-border)] bg-[var(--sn-surface)] px-2.5 py-1.5 text-xs text-[var(--sn-ink)]"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={pollOpt1}
                  onChange={(e) => setPollOpt1(e.target.value)}
                  placeholder="Option 1"
                  className="w-full rounded-md border border-[var(--sn-border)] bg-[var(--sn-surface)] px-2.5 py-1.5 text-xs text-[var(--sn-ink)]"
                />
                <input
                  type="text"
                  value={pollOpt2}
                  onChange={(e) => setPollOpt2(e.target.value)}
                  placeholder="Option 2"
                  className="w-full rounded-md border border-[var(--sn-border)] bg-[var(--sn-surface)] px-2.5 py-1.5 text-xs text-[var(--sn-ink)]"
                />
              </div>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-xs text-[var(--sn-danger)]">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-[var(--sn-border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {canAttachMedia ? (
            <button
              type="button"
              onClick={() => setMediaOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] cursor-pointer whitespace-nowrap"
            >
              <Image className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Media</span>
            </button>
          ) : null}
          {allowPolls ? (
            <button
              type="button"
              onClick={() => setPollOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Poll</span>
            </button>
          ) : null}
          <label className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs text-[var(--sn-muted)]">
            {visibility === 'private' ? (
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : visibility === 'followers' ? (
              <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <select
              aria-label="Post visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as SocialVisibility)}
              className="bg-transparent text-xs font-medium text-[var(--sn-ink)] focus:outline-none cursor-pointer"
            >
              <option value="public">Public</option>
              <option value="followers">Followers</option>
              <option value="private">Private</option>
            </select>
          </label>
          {canUseCommunities && communities.length > 0 ? (
            <select
              aria-label="Post community"
              value={communityId}
              onChange={(e) => setCommunityId(e.target.value)}
              className="max-w-[160px] rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-2 py-1 text-xs text-[var(--sn-ink)] focus:outline-none cursor-pointer truncate"
            >
              <option value="">General feed</option>
              {communities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-3 sm:shrink-0">
          {showCharCounter ? (
            <span
              aria-live="polite"
              className={`text-[11px] font-medium tabular-nums whitespace-nowrap ${
                overLimit
                  ? 'text-[var(--sn-danger)]'
                  : nearLimit
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--sn-muted)]'
              }`}
            >
              {charCount.toLocaleString()} / {effectiveMax.toLocaleString()}
            </span>
          ) : null}
          <button
            type="submit"
            disabled={!body.trim() || submitting || overLimit}
            className="rounded-lg bg-[var(--sn-accent)] px-4 py-1.5 text-sm font-semibold text-[var(--sn-accent-ink)] hover:opacity-90 disabled:bg-[var(--sn-surface-muted)] disabled:text-[var(--sn-muted)] disabled:opacity-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting ? 'Publishing...' : 'Publish'}
          </button>
        </div>
      </div>
    </form>
  );
}
