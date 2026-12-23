/**
 * Public service contract mirror consumed by the Valdevra Social Network theme.
 * Zero imports from sibling plugins — binds solely through the `social-master:core` service ID.
 */

export const SOCIAL_MASTER_SERVICE_ID = 'social-master:core' as const;

export type SocialCapabilityId =
  | 'social.identity'
  | 'social.profiles'
  | 'social.graph'
  | 'social.publishing'
  | 'social.feed'
  | 'social.interactions'
  | 'social.bookmarks'
  | 'social.hashtags'
  | 'social.media'
  | 'social.stories'
  | 'social.video'
  | 'social.messaging'
  | 'social.presence'
  | 'social.notifications'
  | 'social.communities'
  | 'social.events'
  | 'social.search'
  | 'social.privacy'
  | 'social.safety'
  | 'social.moderation'
  | 'social.creators'
  | 'social.analytics';

export type SocialVisibility = 'public' | 'followers' | 'community' | 'private';
export type SocialReactionType = 'like' | 'celebrate' | 'insightful' | 'support';
export type SocialRsvpStatus = 'going' | 'interested' | 'declined';
export type SocialReportStatus = 'pending' | 'approved' | 'dismissed' | 'removed';
export type SocialColorMode =
  | 'snow'
  | 'paper'
  | 'sage'
  | 'plum'
  | 'slate'
  | 'midnight'
  | 'graphite';

export interface SocialCapabilityRecord {
  id: SocialCapabilityId;
  version: string;
  providerModuleId: string;
  providerName: string;
  available: boolean;
}

export interface SocialModuleConfigField {
  key: string;
  label: string;
  type: 'boolean' | 'string' | 'number' | 'select';
  description: string;
  defaultValue: string | number | boolean;
  options?: Array<{ label: string; value: string }>;
}

export interface SocialModuleConfigEntry {
  id: string;
  name: string;
  version: string;
  category: string;
  description: string;
  active: boolean;
  mandatory: boolean;
  providesCapabilities: readonly SocialCapabilityId[];
  configSchema: readonly SocialModuleConfigField[];
  defaultConfig: Record<string, string | number | boolean>;
  config: Record<string, string | number | boolean>;
  updatedAt: string;
}

export interface SocialProfile {
  id: string;
  handle: string;
  displayName: string;
  headline: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl: string;
  coverUrl: string;
  verified: boolean;
  role: 'member' | 'creator' | 'moderator' | 'admin';
  accountType: 'personal' | 'creator' | 'organization';
  presence: 'online' | 'away' | 'offline';
  joinedAt: string;
  followersCount: number;
  followingCount: number;
  privacy: {
    profileVisibility: 'public' | 'followers' | 'private';
    allowDirectMessages: 'everyone' | 'followers' | 'nobody';
    showOnlineStatus: boolean;
    showFollowingList: boolean;
  };
}

export interface SocialComment {
  id: string;
  postId: string;
  authorId: string;
  parentId?: string;
  body: string;
  createdAt: string;
  likes: string[];
}

export interface SocialPollOption {
  id: string;
  label: string;
  voterIds: string[];
}

export interface SocialPost {
  id: string;
  authorId: string;
  communityId?: string;
  body: string;
  mediaUrl?: string;
  mediaAlt?: string;
  mediaKind?: 'image' | 'video' | 'link';
  linkCard?: {
    title: string;
    domain: string;
    url: string;
    excerpt: string;
  };
  poll?: {
    question: string;
    options: SocialPollOption[];
  };
  hashtags: string[];
  mentions: string[];
  visibility: SocialVisibility;
  createdAt: string;
  reactions: Record<SocialReactionType, string[]>;
  reposts: string[];
  bookmarks: string[];
  shareCount: number;
  flagged?: boolean;
  removed?: boolean;
}

export interface SocialStory {
  id: string;
  authorId: string;
  mediaUrl: string;
  caption: string;
  createdAt: string;
  expiresAt: string;
  viewerIds: string[];
  reactions: string[];
  visibility: 'public' | 'followers';
}

export interface SocialMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  readBy: string[];
}

export interface SocialConversation {
  id: string;
  title?: string;
  isGroup: boolean;
  participantIds: string[];
  updatedAt: string;
}

export interface SocialCommunity {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  coverUrl: string;
  visibility: 'public' | 'private' | 'restricted';
  rules: string[];
  memberIds: string[];
  moderatorIds: string[];
  createdAt: string;
}

export interface SocialEvent {
  id: string;
  title: string;
  description: string;
  communityId?: string;
  hostId: string;
  location: string;
  isOnline: boolean;
  startsAt: string;
  coverUrl: string;
  rsvps: Record<string, SocialRsvpStatus>;
  createdAt: string;
}

export interface SocialNotification {
  id: string;
  recipientId: string;
  actorId: string;
  type: 'like' | 'comment' | 'follow' | 'mention' | 'message' | 'event' | 'community' | 'moderation';
  summary: string;
  targetId?: string;
  read: boolean;
  createdAt: string;
}

export interface SocialReport {
  id: string;
  reporterId: string;
  targetType: 'post' | 'comment' | 'profile';
  targetId: string;
  reason: string;
  details: string;
  status: SocialReportStatus;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}

export interface SocialMetrics {
  postsCount: number;
  publishedToday: number;
  reactionsCount: number;
  commentsCount: number;
  bookmarksCount: number;
  followersCount: number;
  communitiesJoined: number;
  eventsAttending: number;
  pendingReports: number;
  topHashtags: Array<{ tag: string; count: number }>;
  engagementByDay: Array<{ day: string; posts: number; interactions: number }>;
}

export interface SocialSnapshotContract {
  activeUserId: string;
  activePresetId: string;
  profiles: SocialProfile[];
  following: Record<string, string[]>;
  blockedIds: Record<string, string[]>;
  mutedIds: Record<string, string[]>;
  posts: SocialPost[];
  comments: SocialComment[];
  stories: SocialStory[];
  conversations: SocialConversation[];
  messages: SocialMessage[];
  communities: SocialCommunity[];
  events: SocialEvent[];
  notifications: SocialNotification[];
  reports: SocialReport[];
  capabilities: SocialCapabilityRecord[];
  moduleConfigs?: SocialModuleConfigEntry[];
  activeModuleIds: string[];
  activeModuleCount: number;
  totalModuleCount: number;
  unreadNotificationsCount: number;
  pendingReportsCount: number;
  metrics: SocialMetrics;
  wizard: {
    networkName: string;
    networkTagline: string;
  };
  hydrated: boolean;
}

export interface SocialServiceContract {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => SocialSnapshotContract;
  hasCapability: (capabilityId: SocialCapabilityId) => boolean;
  getActiveProfile: () => SocialProfile;
  isFollowing: (targetId: string) => boolean;
  isBlocked: (targetId: string) => boolean;
  isMuted: (targetId: string) => boolean;
  toggleFollow: (targetId: string) => Promise<boolean>;
  toggleBlock: (targetId: string) => Promise<boolean>;
  toggleMute: (targetId: string) => Promise<boolean>;
  updateProfile: (
    profileId: string,
    patch: Partial<Pick<SocialProfile, 'displayName' | 'headline' | 'bio' | 'location' | 'website' | 'privacy'>>
  ) => Promise<void>;
  publishPost: (input: {
    body: string;
    visibility?: SocialVisibility;
    communityId?: string;
    mediaUrl?: string;
    mediaAlt?: string;
    pollQuestion?: string;
    pollOptions?: string[];
  }) => Promise<{ ok: boolean; error?: string }>;
  deletePost: (postId: string) => Promise<void>;
  toggleReaction: (postId: string, reaction: SocialReactionType) => Promise<void>;
  toggleRepost: (postId: string) => Promise<void>;
  toggleBookmark: (postId: string) => Promise<void>;
  votePoll: (postId: string, optionId: string) => Promise<void>;
  addComment: (postId: string, body: string, parentId?: string) => Promise<void>;
  recordShare: (postId: string) => Promise<void>;
  publishStory: (caption: string, mediaUrl: string) => Promise<void>;
  markStoryViewed: (storyId: string) => Promise<void>;
  sendMessage: (conversationId: string, body: string) => Promise<{ ok: boolean; error?: string }>;
  startDirectConversation: (targetId: string) => Promise<string>;
  markConversationRead: (conversationId: string) => Promise<void>;
  toggleJoinCommunity: (communityId: string) => Promise<boolean>;
  createCommunity: (input: {
    name: string;
    category: string;
    description: string;
    visibility: 'public' | 'private' | 'restricted';
  }) => Promise<{ ok: boolean; error?: string }>;
  setEventRsvp: (eventId: string, status: SocialRsvpStatus) => Promise<void>;
  createEvent: (input: {
    title: string;
    description: string;
    location: string;
    isOnline: boolean;
    startsAt: string;
    communityId?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  submitReport: (input: {
    targetType: 'post' | 'comment' | 'profile';
    targetId: string;
    reason: string;
    details?: string;
  }) => Promise<unknown>;
  resolveReport: (
    reportId: string,
    decision: Exclude<SocialReportStatus, 'pending'>,
    note?: string
  ) => Promise<void>;
  updateModuleConfig?: (
    moduleId: string,
    patch: Record<string, string | number | boolean>
  ) => Promise<void>;
  resetModuleConfig?: (moduleId: string) => Promise<void>;
  exportMemberDataJson: () => string;
}

export function filterSocialPosts(
  posts: readonly SocialPost[],
  options: {
    actorId: string;
    followingIds: readonly string[];
    blockedIds: readonly string[];
    mutedIds: readonly string[];
    feedMode: 'home' | 'following' | 'latest' | 'bookmarks' | 'community' | 'profile';
    communityId?: string;
    profileId?: string;
    hashtag?: string;
    searchQuery?: string;
    sortPolicy?: 'chronological' | 'engagement-weighted' | 'following-first';
  }
): SocialPost[] {
  const blockedSet = new Set(options.blockedIds);
  const mutedSet = new Set(options.mutedIds);
  const followingSet = new Set(options.followingIds);
  const q = options.searchQuery?.trim().toLowerCase() ?? '';
  const tag = options.hashtag?.trim().toLowerCase().replace(/^#/, '') ?? '';

  const filtered = posts.filter((post) => {
    if (post.removed) return false;
    if (blockedSet.has(post.authorId)) return false;
    if (options.feedMode !== 'profile' && mutedSet.has(post.authorId)) return false;
    if (post.visibility === 'private' && post.authorId !== options.actorId) return false;
    if (
      post.visibility === 'followers' &&
      post.authorId !== options.actorId &&
      !followingSet.has(post.authorId)
    ) {
      return false;
    }

    if (options.feedMode === 'following') {
      if (post.authorId !== options.actorId && !followingSet.has(post.authorId)) return false;
    } else if (options.feedMode === 'bookmarks') {
      if (!post.bookmarks.includes(options.actorId)) return false;
    } else if (options.feedMode === 'community' && options.communityId) {
      if (post.communityId !== options.communityId) return false;
    } else if (options.feedMode === 'profile' && options.profileId) {
      if (post.authorId !== options.profileId) return false;
    }

    if (tag && !post.hashtags.includes(tag)) return false;
    if (q) {
      const hay = `${post.body} ${post.hashtags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const score = (p: SocialPost) =>
    p.reactions.like.length +
    p.reactions.celebrate.length +
    p.reactions.insightful.length +
    p.reactions.support.length +
    p.reposts.length * 2 +
    p.shareCount;

  return [...filtered].sort((a, b) => {
    if (options.sortPolicy === 'engagement-weighted') {
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
    } else if (options.sortPolicy === 'following-first') {
      const aFollow = a.authorId === options.actorId || followingSet.has(a.authorId) ? 1 : 0;
      const bFollow = b.authorId === options.actorId || followingSet.has(b.authorId) ? 1 : 0;
      if (aFollow !== bFollow) return bFollow - aFollow;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}
