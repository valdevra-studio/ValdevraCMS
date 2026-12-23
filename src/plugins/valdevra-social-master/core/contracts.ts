/**
 * Minimal shared domain contracts for the Valdevra Social Network ecosystem.
 * Specialist modules communicate exclusively through capability IDs, versioned
 * interface descriptors, and documented events — never through private imports.
 */

export const SOCIAL_CONTRACT_VERSION = '1.0.0' as const;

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

export type SocialEventName =
  | 'social.user.created'
  | 'social.profile.updated'
  | 'social.relationship.created'
  | 'social.relationship.removed'
  | 'social.post.published'
  | 'social.post.updated'
  | 'social.post.deleted'
  | 'social.comment.created'
  | 'social.reaction.toggled'
  | 'social.story.published'
  | 'social.message.created'
  | 'social.community.created'
  | 'social.community.joined'
  | 'social.event.published'
  | 'social.event.rsvp'
  | 'social.report.created'
  | 'social.moderation.resolved'
  | 'social.preset.applied';

export type DependencyClassification = 'platform' | 'domain' | 'optional' | 'peer' | 'external';

export type SocialModuleCategory =
  | 'Core & Identity'
  | 'Publishing & Feed'
  | 'Media & Stories'
  | 'Communication'
  | 'Communities & Discovery'
  | 'Privacy & Moderation'
  | 'Creators & Analytics';

export interface SocialModuleConfigField {
  key: string;
  label: string;
  type: 'boolean' | 'string' | 'number' | 'select';
  description: string;
  defaultValue: string | number | boolean;
  options?: Array<{ label: string; value: string }>;
}

export interface SocialModuleHealth {
  moduleId: string;
  status: 'healthy' | 'degraded' | 'offline';
  summary: string;
  checkedAt: string;
}

export interface SocialModuleManifest {
  id: string;
  name: string;
  version: string;
  contractVersion: string;
  category: SocialModuleCategory;
  description: string;
  mandatory: boolean;
  /** Mandatory domain dependencies that must be active before this module can activate. */
  dependencies: readonly string[];
  /** Optional specialist plugins that unlock extra UI or automation when installed. */
  optionalIntegrations: readonly string[];
  /** Peer modules exchanging events through documented contracts without hard coupling. */
  peerIntegrations: readonly string[];
  /** External providers (e.g., transcoding, push, SMTP) — always optional. */
  externalProviders: readonly string[];
  /** Public capabilities exposed when active. */
  providesCapabilities: readonly SocialCapabilityId[];
  /** Public UI component identifiers exposed to the theme layer. */
  providesComponents: readonly string[];
  permissions: readonly string[];
  /** Namespaced storage collections owned strictly by this specialist plugin. */
  ownedTables: readonly string[];
  eventsEmitted: readonly SocialEventName[];
  eventsConsumed: readonly SocialEventName[];
  independenceSummary: string;
  configSchema: readonly SocialModuleConfigField[];
  defaultConfig: Record<string, string | number | boolean>;
  defaultEnabled: boolean;
}

export interface SocialModuleStateRecord {
  moduleId: string;
  active: boolean;
  version: string;
  config: Record<string, string | number | boolean>;
  updatedAt: string;
}

export interface SocialModuleConfigEntry {
  id: string;
  name: string;
  version: string;
  category: SocialModuleCategory;
  description: string;
  active: boolean;
  mandatory: boolean;
  providesCapabilities: readonly SocialCapabilityId[];
  configSchema: readonly SocialModuleConfigField[];
  defaultConfig: Record<string, string | number | boolean>;
  config: Record<string, string | number | boolean>;
  updatedAt: string;
}

export interface SocialCapabilityRecord {
  id: SocialCapabilityId;
  version: string;
  providerModuleId: string;
  providerName: string;
  available: boolean;
  requiredPermissions: readonly string[];
  optionalIntegrations: readonly string[];
}

export interface SocialComponentRecord {
  id: string;
  providerModuleId: string;
  version: string;
  requiredCapabilities: readonly SocialCapabilityId[];
  available: boolean;
}

export type SocialVisibility = 'public' | 'followers' | 'community' | 'private';
export type SocialReactionType = 'like' | 'celebrate' | 'insightful' | 'support';
export type SocialPresenceStatus = 'online' | 'away' | 'offline';
export type SocialRsvpStatus = 'going' | 'interested' | 'declined';
export type SocialReportStatus = 'pending' | 'approved' | 'dismissed' | 'removed';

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
  presence: SocialPresenceStatus;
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
  updatedAt?: string;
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

export interface SocialAuditEntry {
  id: string;
  actorId: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface SocialPresetManifest {
  id:
    | 'general-social'
    | 'professional-network'
    | 'creator-influencer'
    | 'community-forum'
    | 'photography-visual'
    | 'video-entertainment'
    | 'education-learning'
    | 'local-neighborhood'
    | 'social-commerce'
    | 'private-membership';
  name: string;
  tagline: string;
  description: string;
  requiredModules: readonly string[];
  optionalModules: readonly string[];
  defaultFeedMode: 'chronological' | 'engagement-weighted' | 'following-first';
  defaultVisibility: SocialVisibility;
  registrationPolicy: 'open' | 'approval-required' | 'invite-only';
  accentColor: string;
  recommendedColorMode: 'snow' | 'slate' | 'midnight';
  navigationOrder: readonly string[];
  monetizationEnabled: boolean;
  highlights: readonly string[];
}

export interface SocialWizardState {
  completed: boolean;
  currentStep: number;
  selectedPresetId: SocialPresetManifest['id'];
  networkName: string;
  networkTagline: string;
  registrationPolicy: 'open' | 'approval-required' | 'invite-only';
  defaultVisibility: SocialVisibility;
  moderationMode: 'post-publish' | 'pre-review-flagged' | 'strict-pre-approval';
  selectedModuleIds: string[];
  approvedAt?: string;
}

export interface SocialPersistedData {
  version: number;
  activeUserId: string;
  profiles: SocialProfile[];
  /** Adjacency list: followerId -> array of followed profileIds */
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
  auditLog: SocialAuditEntry[];
  moduleStates: Record<string, SocialModuleStateRecord>;
  wizard: SocialWizardState;
  activePresetId: SocialPresetManifest['id'];
  lastSavedAt: string;
}

export interface SocialPublicMetrics {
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

export interface SocialDependencyPlan {
  requestedIds: string[];
  activationOrder: string[];
  alreadyActive: string[];
  toActivate: string[];
  requiredAdded: string[];
  optionalSuggestions: string[];
  missingIds: string[];
  conflicts: string[];
  circularPaths: string[][];
  permissionsRequested: string[];
  tablesOwned: string[];
  dataPreserved: boolean;
}
