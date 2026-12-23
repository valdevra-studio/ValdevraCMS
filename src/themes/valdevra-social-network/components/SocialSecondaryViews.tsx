import React, { useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  BarChart3,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Download,
  Edit3,
  EyeOff,
  Heart,
  Lightbulb,
  MapPin,
  MessageSquare,
  Palette,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type {
  SocialColorMode,
  SocialPost,
  SocialProfile,
  SocialRsvpStatus,
  SocialServiceContract,
  SocialSnapshotContract,
} from '../contracts';
import {
  SocialAvatar,
  SocialMediaFrame,
  formatRelativeTime,
  formatShortDate,
} from './SocialPrimitives';
import { SOCIAL_THEME_PRESETS, type SocialThemePreset } from '../presets';
import { SocialPostCard } from './SocialPostCard';

interface SharedViewProps {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
  onSelectProfile: (profileId: string) => void;
  onSelectHashtag: (tag: string) => void;
  onSelectCommunity: (communityId: string) => void;
}

export function DiscoverView({
  snap,
  service,
  onSelectProfile,
  onSelectHashtag,
  onSelectCommunity,
}: SharedViewProps) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const matchingProfiles = useMemo(
    () =>
      snap.profiles.filter(
        (p) =>
          !q ||
          p.displayName.toLowerCase().includes(q) ||
          p.handle.toLowerCase().includes(q) ||
          p.headline.toLowerCase().includes(q)
      ),
    [snap.profiles, q]
  );

  const matchingCommunities = useMemo(
    () =>
      snap.communities.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      ),
    [snap.communities, q]
  );

  const matchingPosts = useMemo(
    () =>
      snap.posts.filter(
        (p) =>
          !p.removed &&
          (!q ||
            p.body.toLowerCase().includes(q) ||
            p.hashtags.some((t) => t.includes(q.replace(/^#/, ''))))
      ),
    [snap.posts, q]
  );

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--sn-ink)]">Discover</h2>
        </div>
        <div className="relative">
          <Search
            className="absolute left-3 top-2.5 h-4 w-4 text-[var(--sn-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, #hashtags, posts, or communities..."
            className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] py-2 pl-9 pr-3 text-sm text-[var(--sn-ink)] focus:outline-2 focus:outline-[var(--sn-accent)]"
          />
        </div>
        {snap.metrics.topHashtags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="text-[var(--sn-muted)]">Trending:</span>
            {snap.metrics.topHashtags.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => onSelectHashtag(item.tag)}
                className="font-medium text-[var(--sn-accent)] hover:underline cursor-pointer tabular-nums"
              >
                #{item.tag} ({item.count})
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
          People ({matchingProfiles.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {matchingProfiles.map((profile) => {
            const isSelf = profile.id === snap.activeUserId;
            const following = service.isFollowing(profile.id);
            return (
              <div
                key={profile.id}
                className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <SocialAvatar src={profile.avatarUrl} name={profile.displayName} size="md" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectProfile(profile.id)}
                      className="flex items-center gap-1 text-sm font-semibold text-[var(--sn-ink)] hover:underline truncate cursor-pointer"
                    >
                      <span className="truncate">{profile.displayName}</span>
                      {profile.verified ? (
                        <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[var(--sn-accent)]" aria-hidden="true" />
                      ) : null}
                    </button>
                    <p className="text-xs text-[var(--sn-muted)] truncate">@{profile.handle}</p>
                    <p className="mt-1 text-xs text-[var(--sn-muted)] line-clamp-2">
                      {profile.headline}
                    </p>
                  </div>
                </div>
                {!isSelf ? (
                  <button
                    type="button"
                    onClick={() => void service.toggleFollow(profile.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold shrink-0 cursor-pointer ${
                      following
                        ? 'border border-[var(--sn-border)] text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)]'
                        : 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                    }`}
                  >
                    {following ? 'Following' : 'Follow'}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
          Communities ({matchingCommunities.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {matchingCommunities.map((comm) => (
            <button
              key={comm.id}
              type="button"
              onClick={() => onSelectCommunity(comm.id)}
              className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 text-left hover:border-[var(--sn-accent)]/60 cursor-pointer space-y-1.5"
            >
              <p className="text-sm font-semibold text-[var(--sn-ink)]">{comm.name}</p>
              <p className="text-xs text-[var(--sn-muted)] tabular-nums">
                {comm.category} · {comm.memberIds.length} members
              </p>
              <p className="text-xs text-[var(--sn-muted)] line-clamp-2">{comm.description}</p>
            </button>
          ))}
        </div>
      </section>

      {q ? (
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
            Matching Posts ({matchingPosts.length})
          </h3>
          <div className="space-y-3">
            {matchingPosts.slice(0, 5).map((post) => (
              <SocialPostCard
                key={post.id}
                post={post}
                author={snap.profiles.find((p) => p.id === post.authorId)}
                community={snap.communities.find((c) => c.id === post.communityId)}
                comments={snap.comments.filter((c) => c.postId === post.id)}
                profiles={snap.profiles}
                activeUserId={snap.activeUserId}
                service={service}
                canInteract
                canBookmark
                canModerate
                showPresence
                onSelectProfile={onSelectProfile}
                onSelectHashtag={onSelectHashtag}
                onSelectCommunity={onSelectCommunity}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function CommunitiesView({
  snap,
  service,
  selectedCommunityId,
  onSelectCommunity,
}: {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
  selectedCommunityId: string | null;
  onSelectCommunity: (id: string | null) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Design & Craft');
  const [description, setDescription] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await service.createCommunity({
      name,
      category,
      description,
      visibility: 'public',
    });
    if (res.ok) {
      setName('');
      setDescription('');
      setCreateOpen(false);
    }
  };

  const selected = selectedCommunityId
    ? snap.communities.find((c) => c.id === selectedCommunityId)
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-[var(--sn-ink)]">Communities</h2>
          <p className="text-xs text-[var(--sn-muted)]">
            {snap.communities.length} active spaces for focused discussion
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sn-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sn-accent-ink)] cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New Community</span>
        </button>
      </div>

      {selected ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => onSelectCommunity(null)}
            className="text-xs font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
          >
            Back to all communities
          </button>
          <div className="overflow-hidden rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)]">
            <SocialMediaFrame src={selected.coverUrl} alt={selected.name} aspectClass="aspect-[21/7]" className="rounded-none border-0" />
            <div className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs text-[var(--sn-muted)] capitalize">
                  {selected.category} · {selected.visibility} · {selected.memberIds.length} members
                </p>
                <h3 className="text-lg font-semibold text-[var(--sn-ink)]">{selected.name}</h3>
                <p className="text-sm text-[var(--sn-muted)] max-w-xl">{selected.description}</p>
              </div>
              <button
                type="button"
                onClick={() => void service.toggleJoinCommunity(selected.id)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                  selected.memberIds.includes(snap.activeUserId)
                    ? 'border border-[var(--sn-border)] text-[var(--sn-ink)]'
                    : 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                }`}
              >
                {selected.memberIds.includes(snap.activeUserId) ? 'Joined' : 'Join Community'}
              </button>
            </div>
          </div>
          <div className="space-y-3">
            {snap.posts
              .filter((p) => !p.removed && p.communityId === selected.id)
              .map((post) => (
                <SocialPostCard
                  key={post.id}
                  post={post}
                  author={snap.profiles.find((p) => p.id === post.authorId)}
                  community={selected}
                  comments={snap.comments.filter((c) => c.postId === post.id)}
                  profiles={snap.profiles}
                  activeUserId={snap.activeUserId}
                  service={service}
                  canInteract
                  canBookmark
                  canModerate
                  showPresence
                  onSelectProfile={() => {}}
                  onSelectHashtag={() => {}}
                  onSelectCommunity={onSelectCommunity}
                />
              ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {snap.communities.map((comm) => {
            const joined = comm.memberIds.includes(snap.activeUserId);
            return (
              <div
                key={comm.id}
                className="overflow-hidden rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectCommunity(comm.id)}
                  className="text-left cursor-pointer"
                >
                  <SocialMediaFrame
                    src={comm.coverUrl}
                    alt={comm.name}
                    aspectClass="aspect-[16/8]"
                    className="rounded-none border-0"
                  />
                </button>
                <div className="p-4 flex flex-1 flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs text-[var(--sn-muted)] capitalize tabular-nums">
                      {comm.category} · {comm.memberIds.length} members
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectCommunity(comm.id)}
                      className="text-sm font-semibold text-[var(--sn-ink)] hover:underline text-left cursor-pointer"
                    >
                      {comm.name}
                    </button>
                    <p className="text-xs text-[var(--sn-muted)] line-clamp-2">
                      {comm.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--sn-border)]">
                    <button
                      type="button"
                      onClick={() => onSelectCommunity(comm.id)}
                      className="text-xs font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                    >
                      View feed
                    </button>
                    <button
                      type="button"
                      onClick={() => void service.toggleJoinCommunity(comm.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                        joined
                          ? 'border border-[var(--sn-border)] text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)]'
                          : 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                      }`}
                    >
                      {joined ? 'Joined' : 'Join'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {createOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create community"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4 text-[var(--sn-ink)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Create a community</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1 text-[var(--sn-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Name</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Editorial Systems"
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Category</span>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Description</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What brings members together here?"
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-medium text-[var(--sn-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--sn-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--sn-accent-ink)] cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export function EventsView({
  snap,
  service,
}: {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('Online Livestream');
  const [description, setDescription] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await service.createEvent({
      title,
      description,
      location,
      isOnline: location.toLowerCase().includes('online'),
      startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    });
    if (res.ok) {
      setTitle('');
      setDescription('');
      setCreateOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-[var(--sn-ink)]">Events</h2>
          <p className="text-xs text-[var(--sn-muted)]">
            {snap.events.length} upcoming live sessions and meetups
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sn-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sn-accent-ink)] cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Host Event</span>
        </button>
      </div>

      <div className="space-y-4">
        {snap.events.map((evt) => {
          const myRsvp = evt.rsvps[snap.activeUserId];
          const goingCount = Object.values(evt.rsvps).filter((v) => v === 'going').length;
          return (
            <article
              key={evt.id}
              className="overflow-hidden rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)]"
            >
              <SocialMediaFrame
                src={evt.coverUrl}
                alt={evt.title}
                aspectClass="aspect-[21/7]"
                className="rounded-none border-0"
              />
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--sn-muted)]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatShortDate(evt.startsAt)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {evt.location}
                  </span>
                  <span className="tabular-nums">{goingCount} going</span>
                </div>
                <h3 className="text-base font-semibold text-[var(--sn-ink)]">{evt.title}</h3>
                <p className="text-sm text-[var(--sn-muted)]">{evt.description}</p>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--sn-border)]">
                  {(['going', 'interested', 'declined'] as SocialRsvpStatus[]).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => void service.setEventRsvp(evt.id, status)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                        myRsvp === status
                          ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                          : 'border border-[var(--sn-border)] text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {createOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Host event"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4 text-[var(--sn-ink)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Host an event</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1 text-[var(--sn-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Event title</span>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Open Design Critique"
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Location or stream URL</span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Description</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-medium text-[var(--sn-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--sn-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--sn-accent-ink)] cursor-pointer"
              >
                Publish Event
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export function MessagesView({
  snap,
  service,
  activeConversationId,
  onSelectConversation,
}: {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [msgError, setMsgError] = useState<string | null>(null);
  const profileMap = new Map(snap.profiles.map((p) => [p.id, p]));
  const currentId = activeConversationId ?? snap.conversations[0]?.id ?? null;
  const currentConv = snap.conversations.find((c) => c.id === currentId);
  const thread = snap.messages.filter((m) => m.conversationId === currentId);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentId || !draft.trim()) return;
    setMsgError(null);
    const res = await service.sendMessage(currentId, draft.trim());
    if (!res.ok) {
      setMsgError(res.error ?? 'Could not deliver message.');
      return;
    }
    setDraft('');
  };

  return (
    <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] overflow-hidden grid grid-cols-1 md:grid-cols-[240px_1fr] min-h-[460px]">
      <aside className="border-b md:border-b-0 md:border-r border-[var(--sn-border)] p-3 space-y-1.5">
        <div className="flex items-center gap-2 px-2 pb-2 border-b border-[var(--sn-border)]">
          <MessageSquare className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--sn-ink)]">Messages</h2>
        </div>
        {snap.conversations.map((conv) => {
          const peerId = conv.participantIds.find((id) => id !== snap.activeUserId) ?? conv.participantIds[0];
          const peer = profileMap.get(peerId);
          const label = conv.isGroup ? conv.title ?? 'Group thread' : peer?.displayName ?? 'Member';
          const lastMsg = [...snap.messages]
            .filter((m) => m.conversationId === conv.id)
            .slice(-1)[0];
          const isSelected = conv.id === currentId;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => {
                onSelectConversation(conv.id);
                void service.markConversationRead(conv.id);
              }}
              className={`w-full rounded-lg p-2.5 text-left flex items-center gap-2.5 cursor-pointer ${
                isSelected
                  ? 'bg-[var(--sn-surface-muted)] text-[var(--sn-ink)]'
                  : 'hover:bg-[var(--sn-bg)] text-[var(--sn-ink)]'
              }`}
            >
              <SocialAvatar
                src={conv.isGroup ? undefined : peer?.avatarUrl}
                name={label}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{label}</p>
                <p className="truncate text-[11px] text-[var(--sn-muted)]">
                  {lastMsg?.body ?? 'No messages yet'}
                </p>
              </div>
            </button>
          );
        })}
      </aside>

      <div className="flex flex-col justify-between min-h-[360px]">
        {currentConv ? (
          <>
            <div className="border-b border-[var(--sn-border)] px-4 py-3">
              <p className="text-sm font-semibold text-[var(--sn-ink)]">
                {currentConv.isGroup
                  ? currentConv.title ?? 'Group thread'
                  : profileMap.get(
                      currentConv.participantIds.find((id) => id !== snap.activeUserId) ?? ''
                    )?.displayName ?? 'Conversation'}
              </p>
              <p className="text-xs text-[var(--sn-muted)] tabular-nums">
                {currentConv.participantIds.length} participants
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[360px]">
              {thread.map((msg) => {
                const mine = msg.senderId === snap.activeUserId;
                const sender = profileMap.get(msg.senderId);
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-xl px-3.5 py-2 text-sm ${
                        mine
                          ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                          : 'bg-[var(--sn-surface-muted)] text-[var(--sn-ink)]'
                      }`}
                    >
                      {!mine && currentConv.isGroup ? (
                        <p className="mb-0.5 text-[11px] font-semibold opacity-80">
                          {sender?.displayName ?? 'Member'}
                        </p>
                      ) : null}
                      <p>{msg.body}</p>
                    </div>
                    <span className="mt-1 text-[11px] text-[var(--sn-muted)] tabular-nums">
                      {formatRelativeTime(msg.createdAt)}
                      {mine && msg.readBy.length > 1 ? ' · Read' : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSend}
              className="border-t border-[var(--sn-border)] p-3 space-y-2"
            >
              {msgError ? (
                <p role="alert" className="text-xs text-[var(--sn-danger)]">
                  {msgError}
                </p>
              ) : null}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Write a direct message"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="min-w-0 flex-1 rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)] focus:outline-2 focus:outline-[var(--sn-accent)]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sn-accent)] px-3.5 py-2 text-sm font-semibold text-[var(--sn-accent-ink)] disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-[var(--sn-muted)]">
            Select a conversation to begin messaging.
          </div>
        )}
      </div>
    </div>
  );
}

export function NotificationsView({
  snap,
  service,
}: {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
}) {
  const profileMap = new Map(snap.profiles.map((p) => [p.id, p]));
  return (
    <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--sn-border)] p-4">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--sn-ink)]">Notifications</h2>
        </div>
        {snap.unreadNotificationsCount > 0 ? (
          <button
            type="button"
            onClick={() => void service.markAllNotificationsRead()}
            className="text-xs font-semibold text-[var(--sn-accent)] hover:underline cursor-pointer"
          >
            Mark all read
          </button>
        ) : null}
      </div>
      <div className="divide-y divide-[var(--sn-border)]">
        {snap.notifications.map((n) => {
          const actor = profileMap.get(n.actorId);
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => void service.markNotificationRead(n.id)}
              className={`w-full flex items-start gap-3 p-4 text-left hover:bg-[var(--sn-bg)] cursor-pointer ${
                n.read ? 'opacity-75' : ''
              }`}
            >
              <SocialAvatar
                src={actor?.avatarUrl}
                name={actor?.displayName ?? 'Member'}
                size="sm"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm text-[var(--sn-ink)]">
                  <span className="font-semibold">{actor?.displayName ?? 'Member'}</span>{' '}
                  {n.summary}
                </p>
                <p className="text-xs text-[var(--sn-muted)] tabular-nums">
                  {formatRelativeTime(n.createdAt)}
                </p>
              </div>
              {!n.read ? (
                <span className="mt-1.5 h-2 w-2 rounded-full bg-[var(--sn-accent)] shrink-0" aria-label="Unread" />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ProfileView({
  profile,
  snap,
  service,
  posts,
  onStartMessage,
  onSelectProfile,
  onSelectHashtag,
  onSelectCommunity,
}: {
  profile: SocialProfile;
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
  posts: SocialPost[];
  onStartMessage: (profileId: string) => void;
  onSelectProfile: (profileId: string) => void;
  onSelectHashtag: (tag: string) => void;
  onSelectCommunity: (communityId: string) => void;
}) {
  const [tab, setTab] = useState<'posts' | 'saved'>('posts');
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [headline, setHeadline] = useState(profile.headline);
  const [bio, setBio] = useState(profile.bio);

  const isSelf = profile.id === snap.activeUserId;
  const following = service.isFollowing(profile.id);
  const blocked = service.isBlocked(profile.id);
  const muted = service.isMuted(profile.id);

  const shownPosts =
    tab === 'saved'
      ? snap.posts.filter((p) => !p.removed && p.bookmarks.includes(snap.activeUserId))
      : posts.filter((p) => !p.removed && p.authorId === profile.id);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await service.updateProfile(profile.id, { displayName, headline, bio });
    setEditOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)]">
        <SocialMediaFrame
          src={profile.coverUrl}
          alt={`${profile.displayName} cover`}
          aspectClass="aspect-[21/7]"
          className="rounded-none border-0"
        />
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-12">
            <div className="rounded-full bg-[var(--sn-surface)] p-1">
              <SocialAvatar src={profile.avatarUrl} name={profile.displayName} size="xl" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isSelf ? (
                <button
                  type="button"
                  onClick={() => {
                    setDisplayName(profile.displayName);
                    setHeadline(profile.headline);
                    setBio(profile.bio);
                    setEditOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Profile</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void service.toggleFollow(profile.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      following
                        ? 'border border-[var(--sn-border)] text-[var(--sn-ink)]'
                        : 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                    }`}
                  >
                    {following ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartMessage(profile.id)}
                    className="rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-medium text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
                  >
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void service.toggleMute(profile.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--sn-border)] px-2.5 py-1.5 text-xs text-[var(--sn-muted)] hover:text-[var(--sn-ink)] cursor-pointer"
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{muted ? 'Unmute' : 'Mute'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void service.toggleBlock(profile.id)}
                    className="rounded-lg border border-[var(--sn-border)] px-2.5 py-1.5 text-xs text-[var(--sn-danger)] hover:bg-red-500/10 cursor-pointer"
                  >
                    {blocked ? 'Unblock' : 'Block'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-xl font-bold text-[var(--sn-ink)]">{profile.displayName}</h2>
              {profile.verified ? (
                <BadgeCheck className="h-4 w-4 text-[var(--sn-accent)]" aria-label="Verified" />
              ) : null}
            </div>
            <p className="text-xs text-[var(--sn-muted)]">
              @{profile.handle} · {profile.location}
            </p>
            <p className="text-sm font-medium text-[var(--sn-ink)]">{profile.headline}</p>
            <p className="text-sm leading-relaxed text-[var(--sn-muted)] max-w-2xl">{profile.bio}</p>
            <div className="flex items-center gap-4 pt-1 text-xs text-[var(--sn-muted)] tabular-nums">
              <span>
                <strong className="font-semibold text-[var(--sn-ink)]">
                  {profile.followersCount}
                </strong>{' '}
                followers
              </span>
              <span>
                <strong className="font-semibold text-[var(--sn-ink)]">
                  {profile.followingCount}
                </strong>{' '}
                following
              </span>
            </div>
          </div>

          <div className="flex items-center gap-5 border-t border-[var(--sn-border)] pt-3 text-sm">
            <button
              type="button"
              onClick={() => setTab('posts')}
              className={`font-semibold pb-1 cursor-pointer ${
                tab === 'posts'
                  ? 'text-[var(--sn-accent)] border-b-2 border-[var(--sn-accent)]'
                  : 'text-[var(--sn-muted)]'
              }`}
            >
              Posts
            </button>
            {isSelf ? (
              <button
                type="button"
                onClick={() => setTab('saved')}
                className={`font-semibold pb-1 cursor-pointer ${
                  tab === 'saved'
                    ? 'text-[var(--sn-accent)] border-b-2 border-[var(--sn-accent)]'
                    : 'text-[var(--sn-muted)]'
                }`}
              >
                Saved ({snap.metrics.bookmarksCount})
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {shownPosts.length > 0 ? (
          shownPosts.map((post) => (
            <SocialPostCard
              key={post.id}
              post={post}
              author={snap.profiles.find((p) => p.id === post.authorId)}
              community={snap.communities.find((c) => c.id === post.communityId)}
              comments={snap.comments.filter((c) => c.postId === post.id)}
              profiles={snap.profiles}
              activeUserId={snap.activeUserId}
              service={service}
              canInteract
              canBookmark
              canModerate
              showPresence
              onSelectProfile={onSelectProfile}
              onSelectHashtag={onSelectHashtag}
              onSelectCommunity={onSelectCommunity}
            />
          ))
        ) : (
          <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-8 text-center text-sm text-[var(--sn-muted)]">
            {tab === 'saved' ? 'No bookmarked posts yet.' : 'No posts published yet.'}
          </div>
        )}
      </div>

      {editOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4 text-[var(--sn-ink)]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Edit profile</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEditOpen(false)}
                className="rounded-md p-1 text-[var(--sn-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Display name</span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Headline</span>
              <input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[var(--sn-muted)]">
              <span>Bio</span>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-medium text-[var(--sn-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--sn-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--sn-accent-ink)] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export function InsightsView({ snap }: { snap: SocialSnapshotContract }) {
  const creatorCfg = snap.moduleConfigs?.find((m) => m.id === 'social-creators')?.config;
  const showReactionBreakdown = creatorCfg?.showReactionBreakdown !== false;
  const showTopPostCard = creatorCfg?.showTopPostCard !== false;
  const maxVal = Math.max(1, ...snap.metrics.engagementByDay.map((d) => d.interactions));
  const activePosts = snap.posts.filter((p) => !p.removed);

  const reactionTotals = activePosts.reduce(
    (acc, post) => {
      acc.like += post.reactions.like.length;
      acc.celebrate += post.reactions.celebrate.length;
      acc.insightful += post.reactions.insightful.length;
      acc.support += post.reactions.support.length;
      return acc;
    },
    { like: 0, celebrate: 0, insightful: 0, support: 0 }
  );
  const totalReactions = Math.max(
    1,
    reactionTotals.like + reactionTotals.celebrate + reactionTotals.insightful + reactionTotals.support
  );

  const topPost = [...activePosts].sort((a, b) => {
    const score = (p: SocialPost) =>
      p.reactions.like.length +
      p.reactions.celebrate.length +
      p.reactions.insightful.length +
      p.reactions.support.length +
      p.reposts.length * 2 +
      p.shareCount;
    return score(b) - score(a);
  })[0];
  const topAuthor = topPost ? snap.profiles.find((p) => p.id === topPost.authorId) : undefined;
  const topScore = topPost
    ? topPost.reactions.like.length +
      topPost.reactions.celebrate.length +
      topPost.reactions.insightful.length +
      topPost.reactions.support.length
    : 0;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-1">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--sn-ink)]">Creator Insights</h2>
        </div>
        <p className="text-xs text-[var(--sn-muted)]">
          Live engagement metrics derived from network activity, reactions, and community participation.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Published Posts', value: snap.metrics.postsCount },
          { label: 'Reactions', value: snap.metrics.reactionsCount },
          { label: 'Comments', value: snap.metrics.commentsCount },
          { label: 'Followers', value: snap.metrics.followersCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4"
          >
            <p className="text-xs text-[var(--sn-muted)]">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-[var(--sn-ink)] tabular-nums">
              {stat.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {showReactionBreakdown || showTopPostCard ? (
        <div
          className={`grid grid-cols-1 gap-4 ${
            showReactionBreakdown && showTopPostCard ? 'md:grid-cols-2' : ''
          }`}
        >
          {showReactionBreakdown ? (
            <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[var(--sn-ink)]">Reaction Breakdown</h3>
              <div className="space-y-3">
                {([
                  { label: 'Like', count: reactionTotals.like, Icon: Heart },
                  { label: 'Celebrate', count: reactionTotals.celebrate, Icon: Sparkles },
                  { label: 'Insightful', count: reactionTotals.insightful, Icon: Lightbulb },
                  { label: 'Support', count: reactionTotals.support, Icon: Award },
                ] as const).map(({ label, count, Icon }) => {
                  const pct = Math.round((count / totalReactions) * 100);
                  return (
                    <div key={label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sn-ink)]">
                          <Icon className="h-3.5 w-3.5 text-[var(--sn-accent)]" aria-hidden="true" />
                          {label}
                        </span>
                        <span className="text-[var(--sn-muted)] tabular-nums">
                          {count} · {pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--sn-surface-muted)]">
                        <div
                          className="h-full rounded-full bg-[var(--sn-accent)] transition-all"
                          style={{ width: `${Math.max(count > 0 ? 6 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {showTopPostCard ? (
            <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--sn-ink)]">Top Performing Post</h3>
                {topPost ? (
                  <div className="space-y-2 rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] p-3.5">
                    <p className="text-xs font-semibold text-[var(--sn-ink)]">
                      {topAuthor?.displayName ?? 'Member'} · @{topAuthor?.handle ?? 'member'}
                    </p>
                    <p className="line-clamp-3 text-xs leading-relaxed text-[var(--sn-muted)]">
                      {topPost.body}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--sn-accent)] tabular-nums">
                      {topScore} {topScore === 1 ? 'reaction' : 'reactions'} · {topPost.reposts.length}{' '}
                      {topPost.reposts.length === 1 ? 'repost' : 'reposts'} · {topPost.shareCount}{' '}
                      {topPost.shareCount === 1 ? 'share' : 'shares'}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--sn-muted)]">
                    Publish a post to start tracking top performance.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-[var(--sn-border)] pt-3 text-center">
                <div>
                  <p className="text-lg font-bold text-[var(--sn-ink)] tabular-nums">
                    {snap.metrics.communitiesJoined}
                  </p>
                  <p className="text-[11px] text-[var(--sn-muted)]">Communities</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-[var(--sn-ink)] tabular-nums">
                    {snap.metrics.eventsAttending}
                  </p>
                  <p className="text-[11px] text-[var(--sn-muted)]">Events RSVP</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-[var(--sn-ink)] tabular-nums">
                    {snap.metrics.bookmarksCount}
                  </p>
                  <p className="text-[11px] text-[var(--sn-muted)]">Saved</p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[var(--sn-ink)]">7-Day Interactions</h3>
        <div className="grid grid-cols-7 gap-2 items-end h-36">
          {snap.metrics.engagementByDay.map((point) => {
            const pct = Math.max(8, Math.round((point.interactions / maxVal) * 100));
            return (
              <div key={point.day} className="flex flex-col items-center gap-2 h-full justify-end">
                <span className="text-[11px] font-medium text-[var(--sn-muted)] tabular-nums">
                  {point.interactions}
                </span>
                <div
                  className="w-full max-w-[36px] rounded-t-md bg-[var(--sn-accent)]/85 transition-all"
                  style={{ height: `${pct}%` }}
                />
                <span className="text-[11px] text-[var(--sn-muted)]">{point.day}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SettingsPrivacyView({
  snap,
  service,
  colorMode,
  accentColor,
  compactCards,
  showRightRail,
  onSelectPreset,
  onCompactCardsChange,
  onShowRightRailChange,
  canModerate,
}: {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
  colorMode: SocialColorMode;
  accentColor: string;
  compactCards: boolean;
  showRightRail: boolean;
  onSelectPreset: (preset: SocialThemePreset) => void;
  onCompactCardsChange: (compact: boolean) => void;
  onShowRightRailChange: (show: boolean) => void;
  canModerate: boolean;
}) {
  const me = service.getActiveProfile();
  const [exported, setExported] = useState(false);

  const handleExport = () => {
    const json = service.exportMemberDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `social-data-${me.handle}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--sn-ink)]">Theme Presets</h2>
          </div>
          <p className="text-xs text-[var(--sn-muted)]">
            Choose from 8 curated light and dark palettes. Your selection is saved automatically.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SOCIAL_THEME_PRESETS.map((preset) => {
            const active =
              colorMode === preset.colorMode &&
              accentColor.toLowerCase() === preset.accentColor.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
                  active
                    ? 'border-[var(--sn-accent)] bg-[var(--sn-surface-muted)]/70'
                    : 'border-[var(--sn-border)] bg-[var(--sn-bg)] hover:border-[var(--sn-accent)]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {preset.previewColors.map((hex, i) => (
                      <span
                        key={`${preset.id}-${i}`}
                        className="h-4 w-4 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-medium text-[var(--sn-muted)]">
                    {active ? 'Active' : preset.isDark ? 'Dark' : 'Light'}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[var(--sn-ink)]">{preset.name}</p>
                  <p className="text-xs text-[var(--sn-muted)]">{preset.tagline}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[var(--sn-border)] pt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium text-[var(--sn-ink)]">Feed card density</p>
              <p className="text-xs text-[var(--sn-muted)]">Switch between relaxed and compact vertical rhythm.</p>
            </div>
            <div className="inline-flex rounded-lg border border-[var(--sn-border)] p-0.5">
              <button
                type="button"
                onClick={() => onCompactCardsChange(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  !compactCards
                    ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                    : 'text-[var(--sn-muted)]'
                }`}
              >
                Comfortable
              </button>
              <button
                type="button"
                onClick={() => onCompactCardsChange(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  compactCards
                    ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                    : 'text-[var(--sn-muted)]'
                }`}
              >
                Compact
              </button>
            </div>
          </div>
          <label className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium text-[var(--sn-ink)]">Show right discovery rail</p>
              <p className="text-xs text-[var(--sn-muted)]">Display trending topics, people to follow, and events on desktop.</p>
            </div>
            <input
              type="checkbox"
              checked={showRightRail}
              onChange={(e) => onShowRightRailChange(e.target.checked)}
              className="h-4 w-4 accent-[var(--sn-accent)]"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--sn-ink)]">Privacy & Safety</h2>
        </div>
        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-4">
            <span className="text-[var(--sn-ink)]">Show online presence</span>
            <input
              type="checkbox"
              checked={me.privacy.showOnlineStatus}
              onChange={(e) =>
                void service.updateProfile(me.id, {
                  privacy: { ...me.privacy, showOnlineStatus: e.target.checked },
                })
              }
              className="h-4 w-4 accent-[var(--sn-accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span className="text-[var(--sn-ink)]">Allow direct messages from</span>
            <select
              value={me.privacy.allowDirectMessages}
              onChange={(e) =>
                void service.updateProfile(me.id, {
                  privacy: {
                    ...me.privacy,
                    allowDirectMessages: e.target.value as SocialProfile['privacy']['allowDirectMessages'],
                  },
                })
              }
              className="rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-2.5 py-1.5 text-xs text-[var(--sn-ink)]"
            >
              <option value="everyone">Everyone</option>
              <option value="followers">Followers only</option>
              <option value="nobody">Nobody</option>
            </select>
          </label>
          <div className="pt-3 border-t border-[var(--sn-border)] flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[var(--sn-ink)]">Export your social data</p>
              <p className="text-xs text-[var(--sn-muted)]">Download a portable JSON archive of your profile and posts.</p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer shrink-0"
            >
              {exported ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{exported ? 'Exported' : 'Export JSON'}</span>
            </button>
          </div>
        </div>
      </div>

      {canModerate ? (
        <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--sn-ink)]">Moderation Queue</h2>
            <span className="text-xs text-[var(--sn-muted)] tabular-nums">
              {snap.pendingReportsCount} pending
            </span>
          </div>
          {snap.reports.length === 0 ? (
            <p className="text-xs text-[var(--sn-muted)]">No reports in queue.</p>
          ) : (
            <div className="space-y-2.5">
              {snap.reports.map((report) => (
                <div
                  key={report.id}
                  className="rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-[var(--sn-ink)]">
                      {report.reason} · <span className="capitalize">{report.status}</span>
                    </p>
                    <p className="text-xs text-[var(--sn-muted)]">
                      {report.targetType}:{report.targetId}
                    </p>
                  </div>
                  {report.status === 'pending' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void service.resolveReport(report.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void service.resolveReport(report.id, 'removed')}
                        className="inline-flex items-center gap-1 rounded-md border border-red-500/40 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
