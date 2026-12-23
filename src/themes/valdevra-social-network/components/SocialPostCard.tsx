import React, { useState } from 'react';
import {
  BadgeCheck,
  Heart,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import type {
  SocialComment,
  SocialCommunity,
  SocialPost,
  SocialProfile,
  SocialReactionType,
  SocialServiceContract,
} from '../contracts';
import {
  RichSocialText,
  SocialAvatar,
  SocialMediaFrame,
  formatRelativeTime,
} from './SocialPrimitives';

interface SocialPostCardProps {
  post: SocialPost;
  author?: SocialProfile;
  community?: SocialCommunity;
  comments: SocialComment[];
  profiles: SocialProfile[];
  activeUserId: string;
  service: SocialServiceContract;
  compact?: boolean;
  variant?: 'card' | 'magazine' | 'timeline' | 'forum';
  showVerifiedBadges?: boolean;
  showPostTimestamps?: boolean;
  canInteract: boolean;
  canBookmark: boolean;
  canModerate: boolean;
  showPresence: boolean;
  onSelectProfile: (profileId: string) => void;
  onSelectHashtag: (tag: string) => void;
  onSelectCommunity: (communityId: string) => void;
}

const REACTION_META: Array<{
  type: SocialReactionType;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'like', label: 'Like', Icon: Heart },
  { type: 'celebrate', label: 'Celebrate', Icon: Sparkles },
  { type: 'insightful', label: 'Insightful', Icon: Lightbulb },
];

export function SocialPostCard({
  post,
  author,
  community,
  comments,
  profiles,
  activeUserId,
  service,
  compact = false,
  variant = 'card',
  showVerifiedBadges = true,
  showPostTimestamps = true,
  canInteract,
  canBookmark,
  canModerate,
  showPresence,
  onSelectProfile,
  onSelectHashtag,
  onSelectCommunity,
}: SocialPostCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Off-topic or spam');

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const isOwner = post.authorId === activeUserId;
  const bookmarked = post.bookmarks.includes(activeUserId);
  const reposted = post.reposts.includes(activeUserId);

  const rootComments = comments.filter((c) => !c.parentId);
  const totalPollVotes = post.poll
    ? post.poll.options.reduce((sum, opt) => sum + opt.voterIds.length, 0)
    : 0;

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await service.addComment(post.id, commentText.trim(), replyTo ?? undefined);
    setCommentText('');
    setReplyTo(null);
    setCommentsOpen(true);
  };

  const handleShare = async () => {
    await service.recordShare(post.id);
    setShareFeedback(true);
    window.setTimeout(() => setShareFeedback(false), 1800);
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await service.submitReport({
      targetType: 'post',
      targetId: post.id,
      reason: reportReason,
    });
    setReportOpen(false);
  };

  const isMagazine = variant === 'magazine';
  const isTimeline = variant === 'timeline';
  const isForum = variant === 'forum';

  const articleClass = isTimeline
    ? 'py-5 px-1 bg-transparent border-b border-[var(--sn-border)] space-y-3'
    : isMagazine
      ? 'h-full flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)]'
      : isForum
        ? 'rounded-lg border border-[var(--sn-border)] bg-[var(--sn-surface)] px-4 py-3.5 space-y-2.5'
        : `rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] ${
            compact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-3.5'
          }`;

  return (
    <article
      data-post-id={post.id}
      data-card-variant={variant}
      className={articleClass}
    >
      {isMagazine && post.mediaUrl ? (
        <div className="overflow-hidden border-b border-[var(--sn-border)]">
          <SocialMediaFrame
            src={post.mediaUrl}
            alt={post.mediaAlt ?? 'Post media'}
            aspectClass="aspect-[16/9]"
          />
        </div>
      ) : null}

      <div className={isMagazine ? 'flex-1 flex flex-col gap-3 p-4' : isForum ? 'space-y-2' : 'space-y-3'}>
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => author && onSelectProfile(author.id)}
            className="shrink-0 cursor-pointer"
          >
            <SocialAvatar
              src={author?.avatarUrl}
              name={author?.displayName ?? 'Member'}
              size={isForum ? 'sm' : 'md'}
              presence={author?.presence}
              showPresence={showPresence && Boolean(author?.privacy.showOnlineStatus)}
            />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <button
                type="button"
                onClick={() => author && onSelectProfile(author.id)}
                className="truncate text-sm font-semibold text-[var(--sn-ink)] hover:underline cursor-pointer"
              >
                {author?.displayName ?? 'Member'}
              </button>
              {showVerifiedBadges && author?.verified ? (
                <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[var(--sn-accent)]" aria-label="Verified" />
              ) : null}
              <span className="text-xs text-[var(--sn-muted)]">
                @{author?.handle ?? 'member'}
              </span>
              {showPostTimestamps ? (
                <>
                  <span className="text-xs text-[var(--sn-muted)]" aria-hidden="true">·</span>
                  <time className="text-xs text-[var(--sn-muted)] tabular-nums" dateTime={post.createdAt}>
                    {formatRelativeTime(post.createdAt)}
                  </time>
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--sn-muted)]">
              <span className="capitalize">{post.visibility}</span>
              {community ? (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onSelectCommunity(community.id)}
                    className="font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                  >
                    {community.name}
                  </button>
                </>
              ) : null}
              {post.flagged ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">Under review</span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isOwner ? (
            <button
              type="button"
              aria-label="Delete post"
              title="Delete post"
              onClick={() => void service.deletePost(post.id)}
              className="rounded-md p-1.5 text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-danger)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : canModerate ? (
            <button
              type="button"
              aria-label="Report post"
              title="Report post"
              onClick={() => setReportOpen(true)}
              className="rounded-md p-1.5 text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-amber-600 cursor-pointer"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>

      <div className={`${isForum ? 'text-sm' : 'text-[15px]'} leading-relaxed text-[var(--sn-ink)] whitespace-pre-line`}>
        <RichSocialText text={post.body} onHashtagClick={onSelectHashtag} />
      </div>

      {!isMagazine && post.mediaUrl ? (
        <SocialMediaFrame
          src={post.mediaUrl}
          alt={post.mediaAlt ?? 'Post media'}
          aspectClass={isForum ? 'aspect-[21/9]' : 'aspect-[16/9]'}
        />
      ) : null}

      {post.linkCard ? (
        <div className="rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] p-3.5 space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--sn-muted)]">
            {post.linkCard.domain}
          </p>
          <p className="text-sm font-semibold text-[var(--sn-ink)]">{post.linkCard.title}</p>
          <p className="text-xs leading-relaxed text-[var(--sn-muted)]">{post.linkCard.excerpt}</p>
        </div>
      ) : null}

      {post.poll ? (
        <div className="rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] p-3.5 space-y-2.5">
          <p className="text-sm font-medium text-[var(--sn-ink)]">{post.poll.question}</p>
          <div className="space-y-2">
            {post.poll.options.map((opt) => {
              const voted = opt.voterIds.includes(activeUserId);
              const pct = totalPollVotes > 0 ? Math.round((opt.voterIds.length / totalPollVotes) * 100) : 0;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void service.votePoll(post.id, opt.id)}
                  className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${
                    voted
                      ? 'border-[var(--sn-accent)] text-[var(--sn-ink)] font-semibold'
                      : 'border-[var(--sn-border)] text-[var(--sn-ink)] hover:border-[var(--sn-accent)]/60'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 bg-[var(--sn-accent)]/15 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative flex items-center justify-between gap-2">
                    <span>{opt.label}</span>
                    <span className="tabular-nums text-[var(--sn-muted)]">{pct}%</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--sn-muted)] tabular-nums">{totalPollVotes} votes</p>
        </div>
      ) : null}

      </div>

      {canInteract ? (
        <footer className={`flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--sn-muted)] ${isMagazine ? 'mt-auto border-t border-[var(--sn-border)] px-4 py-2.5 bg-[var(--sn-bg)]/50' : 'border-t border-[var(--sn-border)] pt-3'}`}>
          <div className="flex flex-wrap items-center gap-1">
            {REACTION_META.map(({ type, label, Icon }) => {
              const list = post.reactions[type] ?? [];
              const active = list.includes(activeUserId);
              return (
                <button
                  key={type}
                  type="button"
                  aria-label={`${label} post`}
                  aria-pressed={active}
                  onClick={() => void service.toggleReaction(post.id, type)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-medium tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--sn-accent)]/12 text-[var(--sn-accent)]'
                      : 'hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{list.length}</span>
                </button>
              );
            })}

            <button
              type="button"
              aria-label="Toggle comments"
              onClick={() => setCommentsOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-medium tabular-nums hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{comments.length}</span>
            </button>

            <button
              type="button"
              aria-label="Repost"
              aria-pressed={reposted}
              onClick={() => void service.toggleRepost(post.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-medium tabular-nums cursor-pointer ${
                reposted
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  : 'hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{post.reposts.length}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Share post"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-medium tabular-nums hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{shareFeedback ? 'Shared' : post.shareCount}</span>
            </button>

            {canBookmark ? (
              <button
                type="button"
                aria-label={bookmarked ? 'Remove bookmark' : 'Save bookmark'}
                aria-pressed={bookmarked}
                onClick={() => void service.toggleBookmark(post.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-medium cursor-pointer ${
                  bookmarked
                    ? 'bg-[var(--sn-accent)]/12 text-[var(--sn-accent)]'
                    : 'hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)]'
                }`}
              >
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{bookmarked ? 'Saved' : 'Save'}</span>
              </button>
            ) : null}
          </div>
        </footer>
      ) : null}

      {commentsOpen ? (
        <div
          className={`space-y-3 border-t border-[var(--sn-border)] ${
            isMagazine ? 'px-4 py-3.5' : 'pt-3'
          }`}
        >
          {rootComments.length > 0 ? (
            <div className="space-y-2.5">
              {rootComments.map((comment) => {
                const cAuthor = profileMap.get(comment.authorId);
                const replies = comments.filter((r) => r.parentId === comment.id);
                return (
                  <div key={comment.id} className="space-y-2">
                    <div className="flex items-start gap-2.5">
                      <SocialAvatar
                        src={cAuthor?.avatarUrl}
                        name={cAuthor?.displayName ?? 'Member'}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 rounded-lg bg-[var(--sn-surface-muted)] px-3 py-2 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="font-semibold text-[var(--sn-ink)]">
                            {cAuthor?.displayName ?? 'Member'}
                          </span>
                          <span className="text-[var(--sn-muted)] tabular-nums">
                            {formatRelativeTime(comment.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--sn-ink)]">{comment.body}</p>
                        <button
                          type="button"
                          onClick={() => setReplyTo(comment.id)}
                          className="text-[11px] font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                        >
                          Reply
                        </button>
                      </div>
                    </div>

                    {replies.map((reply) => {
                      const rAuthor = profileMap.get(reply.authorId);
                      return (
                        <div key={reply.id} className="ml-9 flex items-start gap-2">
                          <SocialAvatar
                            src={rAuthor?.avatarUrl}
                            name={rAuthor?.displayName ?? 'Member'}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1 rounded-lg bg-[var(--sn-bg)] border border-[var(--sn-border)] px-3 py-1.5 space-y-0.5">
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <span className="font-semibold text-[var(--sn-ink)]">
                                {rAuthor?.displayName ?? 'Member'}
                              </span>
                              <span className="text-[var(--sn-muted)] tabular-nums">
                                {formatRelativeTime(reply.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--sn-ink)]">{reply.body}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[var(--sn-muted)]">No replies yet. Start the conversation.</p>
          )}

          <form onSubmit={handleComment} className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Write a comment"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={replyTo ? 'Write a reply...' : 'Add a comment...'}
              className="min-w-0 flex-1 rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-1.5 text-xs text-[var(--sn-ink)] focus:outline-2 focus:outline-[var(--sn-accent)]"
            />
            {replyTo ? (
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="text-xs text-[var(--sn-muted)] hover:text-[var(--sn-ink)] cursor-pointer"
              >
                Cancel
              </button>
            ) : null}
            <button
              type="submit"
              disabled={!commentText.trim()}
              aria-label="Post comment"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--sn-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sn-accent-ink)] disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Send className="h-3 w-3" aria-hidden="true" />
              <span>Reply</span>
            </button>
          </form>
        </div>
      ) : null}

      {reportOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report post"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleReport}
            className="w-full max-w-sm rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4 text-[var(--sn-ink)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Report post for review</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setReportOpen(false)}
                className="rounded-md p-1 text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block space-y-1.5 text-xs font-medium text-[var(--sn-muted)]">
              <span>Reason</span>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              >
                <option>Off-topic or spam</option>
                <option>Harassment or unsafe behavior</option>
                <option>Misinformation or unverified claim</option>
                <option>Duplicate content</option>
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-medium text-[var(--sn-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </article>
  );
}
