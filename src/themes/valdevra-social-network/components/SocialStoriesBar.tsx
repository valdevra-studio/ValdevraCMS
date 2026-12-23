import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Plus, X } from '@/src/valdevra/iconsReact';
import type { SocialProfile, SocialServiceContract, SocialStory } from '../contracts';
import {
  SocialAvatar,
  SocialMediaFrame,
  VERIFIED_MEDIA_PRESETS,
  formatRelativeTime,
} from './SocialPrimitives';

interface SocialStoriesBarProps {
  stories: SocialStory[];
  profiles: SocialProfile[];
  activeUserId: string;
  service: SocialServiceContract;
}

export function SocialStoriesBar({
  stories,
  profiles,
  activeUserId,
  service,
}: SocialStoriesBarProps) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [selectedMedia, setSelectedMedia] = useState(VERIFIED_MEDIA_PRESETS[0].url);

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const activeProfile = profileMap.get(activeUserId);

  const openStory = (idx: number) => {
    setViewerIndex(idx);
    const story = stories[idx];
    if (story && !story.viewerIds.includes(activeUserId)) {
      void service.markStoryViewed(story.id);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim()) return;
    await service.publishStory(caption.trim(), selectedMedia);
    setCaption('');
    setComposerOpen(false);
  };

  const viewing = viewerIndex !== null ? stories[viewerIndex] : null;
  const viewingAuthor = viewing ? profileMap.get(viewing.authorId) : null;

  return (
    <section
      aria-label="Stories"
      className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4"
    >
      <div className="flex items-center gap-4 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="group flex flex-col items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span className="relative flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-[var(--sn-accent)] p-[2px]">
            {activeProfile ? (
              <SocialAvatar src={activeProfile.avatarUrl} name={activeProfile.displayName} size="md" />
            ) : null}
            <span className="absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[var(--sn-accent)] text-[var(--sn-accent-ink)] ring-2 ring-[var(--sn-surface)]">
              <Plus className="h-3 w-3" aria-hidden="true" />
            </span>
          </span>
          <span className="max-w-[72px] truncate text-xs font-medium text-[var(--sn-ink)]">
            Your story
          </span>
        </button>

        {stories.map((story, idx) => {
          const author = profileMap.get(story.authorId);
          const viewed = story.viewerIds.includes(activeUserId);
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => openStory(idx)}
              className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span
                className={`rounded-full p-[2px] ${
                  viewed
                    ? 'bg-[var(--sn-border)]'
                    : 'bg-[var(--sn-accent)]'
                }`}
              >
                <span className="block rounded-full bg-[var(--sn-surface)] p-[2px]">
                  <SocialAvatar
                    src={author?.avatarUrl}
                    name={author?.displayName ?? 'Member'}
                    size="md"
                  />
                </span>
              </span>
              <span className="max-w-[72px] truncate text-xs text-[var(--sn-muted)]">
                {author?.displayName.split(' ')[0] ?? 'Member'}
              </span>
            </button>
          );
        })}
      </div>

      {viewing ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Story viewer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="relative w-full max-w-md overflow-hidden rounded-xl border border-white/15 bg-[#0F172A] text-white">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <SocialAvatar
                  src={viewingAuthor?.avatarUrl}
                  name={viewingAuthor?.displayName ?? 'Member'}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {viewingAuthor?.displayName ?? 'Member'}
                  </p>
                  <p className="text-xs text-slate-300 tabular-nums">
                    {formatRelativeTime(viewing.createdAt)} · {viewing.viewerIds.length} views
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close story"
                onClick={() => setViewerIndex(null)}
                className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <SocialMediaFrame
                src={viewing.mediaUrl}
                alt={viewing.caption}
                aspectClass="aspect-[4/3]"
              />
              <p className="text-sm leading-relaxed text-slate-100">{viewing.caption}</p>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {viewing.viewerIds.length} viewed
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={viewerIndex === 0}
                  onClick={() => viewerIndex !== null && openStory(Math.max(0, viewerIndex - 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-white disabled:opacity-35 hover:bg-white/10 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={viewerIndex !== null && viewerIndex >= stories.length - 1}
                  onClick={() =>
                    viewerIndex !== null &&
                    openStory(Math.min(stories.length - 1, viewerIndex + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-white disabled:opacity-35 hover:bg-white/10 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {composerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share a story"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handlePublish}
            className="w-full max-w-md rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4 text-[var(--sn-ink)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Share a 24-hour story</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setComposerOpen(false)}
                className="rounded-md p-1 text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-[var(--sn-muted)]">
              <span>Caption</span>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share a quick behind-the-scenes update..."
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)] focus:outline-2 focus:outline-[var(--sn-accent)]"
              />
            </label>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--sn-muted)]">Visual</p>
              <div className="grid grid-cols-3 gap-2">
                {VERIFIED_MEDIA_PRESETS.slice(0, 3).map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => setSelectedMedia(item.url)}
                    className={`overflow-hidden rounded-lg border text-left cursor-pointer ${
                      selectedMedia === item.url
                        ? 'border-[var(--sn-accent)] ring-2 ring-[var(--sn-accent)]/30'
                        : 'border-[var(--sn-border)]'
                    }`}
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
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sn-border)]">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-sm font-medium text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!caption.trim()}
                className="rounded-lg bg-[var(--sn-accent)] px-4 py-1.5 text-sm font-semibold text-[var(--sn-accent-ink)] disabled:opacity-40 cursor-pointer"
              >
                Publish Story
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
