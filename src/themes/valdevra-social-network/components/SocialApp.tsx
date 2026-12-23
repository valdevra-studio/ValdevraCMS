import React, { useEffect, useMemo, useRef, useState } from 'react';
import { navigateValdevra } from '@cmsvaldevra/sdk';
import {
  BadgeCheck,
  BarChart3,
  Bell,
  Calendar,
  Check,
  Compass,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Palette,
  Plus,
  Settings,
  Star,
  TrendingUp,
  Users,
  X,
} from '@/src/valdevra/iconsReact';
import { filterSocialPosts } from '../contracts';
import type { SocialNetworkCustomizer } from '../customizer';
import {
  SOCIAL_LAYOUT_TEMPLATES,
  SOCIAL_THEME_PRESETS,
  readStoredSocialAppearance,
  writeStoredSocialAppearance,
  type SocialLayoutTemplate,
  type SocialThemePreset,
} from '../presets';
import {
  SocialAvatar,
  SocialMediaFrame,
  RichSocialText,
  formatRelativeTime,
  formatShortDate,
  getSocialPaletteVars,
} from './SocialPrimitives';
import { SocialTemplateWireframe } from './SocialTemplateWireframe';
import { useSocialBridge } from './useSocialBridge';
import { SocialStoriesBar } from './SocialStoriesBar';
import { SocialPostComposer } from './SocialPostComposer';
import { SocialPostCard } from './SocialPostCard';
import {
  CommunitiesView,
  DiscoverView,
  EventsView,
  InsightsView,
  MessagesView,
  NotificationsView,
  ProfileView,
} from './SocialSecondaryViews';
import { SocialSettingsWorkspace } from './SocialSettingsWorkspace';

type SocialViewId =
  | 'feed'
  | 'discover'
  | 'communities'
  | 'events'
  | 'messages'
  | 'notifications'
  | 'bookmarks'
  | 'insights'
  | 'profile'
  | 'settings';

interface SocialAppProps {
  config: SocialNetworkCustomizer;
}

export function SocialApp({ config }: SocialAppProps) {
  const { service, snap, hasCap } = useSocialBridge();
  const initialAppearance = useMemo(() => readStoredSocialAppearance(), []);
  const [themeSettings, setThemeSettings] = useState<SocialNetworkCustomizer>(() => ({
    ...config,
    ...((initialAppearance?.overrides ?? {}) as Partial<SocialNetworkCustomizer>),
    layoutTemplate: initialAppearance?.layoutTemplate ?? config.layoutTemplate,
    colorMode: initialAppearance?.colorMode ?? config.colorMode,
    accentColor: initialAppearance?.accentColor ?? config.accentColor,
    compactCards: initialAppearance?.compactCards ?? config.compactCards,
    showRightRail: initialAppearance?.showRightRail ?? config.showRightRail,
  }));

  const [view, setView] = useState<SocialViewId>('feed');
  const [feedTab, setFeedTab] = useState<'home' | 'following' | 'latest'>(
    themeSettings.defaultFeedTab
  );
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [composerModalOpen, setComposerModalOpen] = useState(false);
  const [presetPopoverOpen, setPresetPopoverOpen] = useState(false);
  const [contentFilter, setContentFilter] = useState<'all' | 'media' | 'polls'>(
    themeSettings.defaultContentFilter
  );
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const persistThemeSettings = (next: SocialNetworkCustomizer, presetId?: string) => {
    const serializableOverrides: Record<string, string | boolean> = {};
    for (const [key, value] of Object.entries(next)) {
      if (typeof value === 'string' || typeof value === 'boolean') {
        serializableOverrides[key] = value;
      }
    }
    writeStoredSocialAppearance({
      presetId,
      layoutTemplate: next.layoutTemplate,
      colorMode: next.colorMode,
      accentColor: next.accentColor,
      compactCards: next.compactCards,
      showRightRail: next.showRightRail,
      overrides: serializableOverrides,
    });
  };

  const updateThemeSettings = (patch: Partial<SocialNetworkCustomizer>) => {
    setThemeSettings((prev) => {
      const next = { ...prev, ...patch };
      persistThemeSettings(next);
      return next;
    });
    if (patch.defaultFeedTab) setFeedTab(patch.defaultFeedTab);
    if (patch.defaultContentFilter) setContentFilter(patch.defaultContentFilter);
  };

  const applyPreset = (preset: SocialThemePreset) => {
    setThemeSettings((prev) => {
      const next: SocialNetworkCustomizer = {
        ...prev,
        colorMode: preset.colorMode,
        accentColor: preset.accentColor,
      };
      persistThemeSettings(next, preset.id);
      return next;
    });
  };

  const applyTemplate = (tpl: SocialLayoutTemplate) => {
    setThemeSettings((prev) => {
      const next: SocialNetworkCustomizer = {
        ...prev,
        layoutTemplate: tpl.id,
        containerMaxWidth: tpl.defaultContainerWidth,
        showRightRail: tpl.defaultShowRightRail,
        compactCards: tpl.defaultCompactCards,
        showStories: tpl.defaultShowStories,
      };
      persistThemeSettings(next);
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!themeSettings.enableKeyboardShortcuts) return;
      if (e.key === 'Escape') {
        setComposerModalOpen(false);
        setPresetPopoverOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setComposerModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [themeSettings.enableKeyboardShortcuts]);

  useEffect(() => {
    if (!presetPopoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPresetPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [presetPopoverOpen]);

  const paletteStyle = useMemo(
    () => getSocialPaletteVars(themeSettings.colorMode, themeSettings.accentColor),
    [themeSettings.colorMode, themeSettings.accentColor]
  );

  // Graceful fallback when Social Network Master plugin is deactivated
  if (!service || !snap) {
    return (
      <div
        data-social-theme={themeSettings.colorMode}
        style={paletteStyle}
        className="min-h-[80vh] bg-[var(--sn-bg)] text-[var(--sn-ink)] flex items-center justify-center px-6 py-16"
      >
        <div className="max-w-lg w-full rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-8 text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface-muted)]">
            <Layers className="h-5 w-5 text-[var(--sn-accent)]" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight">
              Social Network Master plugin is inactive
            </h1>
            <p className="text-sm leading-relaxed text-[var(--sn-muted)]">
              The Valdevra Social Network theme stays safely online and preserves your data, while
              dynamic feeds, messaging, communities, and events require the Social Network Master
              plugin to be enabled.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigateValdevra('/admin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sn-border)] px-4 py-2 text-sm font-medium text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => navigateValdevra('/admin/catalog/master-plugins')}
              className="rounded-lg bg-[var(--sn-accent)] px-4 py-2 text-sm font-semibold text-[var(--sn-accent-ink)] cursor-pointer"
            >
              Open Master Plugins
            </button>
            <button
              type="button"
              onClick={() => navigateValdevra('/admin/social-master')}
              className="rounded-lg border border-[var(--sn-border)] px-4 py-2 text-sm font-medium text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer"
            >
              Social Master Console
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeProfile = service.getActiveProfile();
  const getModuleCfg = (moduleId: string): Record<string, string | number | boolean> =>
    snap.moduleConfigs?.find((m) => m.id === moduleId && m.active)?.config ?? {};
  const publishingCfg = getModuleCfg('social-publishing');
  const hashtagsCfg = getModuleCfg('social-hashtags');
  const mediaCfg = getModuleCfg('social-media');

  const maxPostLength =
    typeof publishingCfg.maxPostLength === 'number' ? publishingCfg.maxPostLength : 2000;
  const allowPollsFromPlugin =
    typeof publishingCfg.allowPolls === 'boolean' ? publishingCfg.allowPolls : true;
  const allowPollsInComposer = themeSettings.enablePollsInFeed && allowPollsFromPlugin;
  const trendingLimit =
    typeof hashtagsCfg.trendingLimit === 'number'
      ? Math.max(1, Math.min(12, hashtagsCfg.trendingLimit))
      : 5;
  const showAltTextField =
    themeSettings.showAltTextField || Boolean(mediaCfg.requireAltText);

  const canStories = hasCap('social.stories') && themeSettings.showStories;
  const canSearch = hasCap('social.search');
  const canCommunities = hasCap('social.communities');
  const canEvents = hasCap('social.events');
  const canMessaging = hasCap('social.messaging');
  const canNotifications = hasCap('social.notifications');
  const canBookmarks = hasCap('social.bookmarks');
  const canMedia = hasCap('social.media');
  const canInteract = hasCap('social.interactions');
  const canCreators = hasCap('social.creators') || hasCap('social.analytics');
  const canModerate = hasCap('social.moderation');
  const canPresence = hasCap('social.presence');

  const followingIds = snap.following[snap.activeUserId] ?? [];
  const blockedIds = snap.blockedIds[snap.activeUserId] ?? [];
  const mutedIds = snap.mutedIds[snap.activeUserId] ?? [];

  const baseFeedPosts = filterSocialPosts(snap.posts, {
    actorId: snap.activeUserId,
    followingIds,
    blockedIds,
    mutedIds,
    feedMode: view === 'bookmarks' ? 'bookmarks' : feedTab,
    hashtag: activeHashtag ?? undefined,
    sortPolicy: feedTab === 'latest' ? 'chronological' : 'following-first',
  });

  const feedPosts =
    view === 'bookmarks' || contentFilter === 'all'
      ? baseFeedPosts
      : contentFilter === 'media'
        ? baseFeedPosts.filter((p) => Boolean(p.mediaUrl))
        : baseFeedPosts.filter((p) => Boolean(p.poll));

  const handleSelectProfile = (profileId: string) => {
    setSelectedProfileId(profileId);
    setView('profile');
  };

  const handleSelectHashtag = (tag: string) => {
    setActiveHashtag(tag);
    setView('feed');
  };

  const handleSelectCommunity = (communityId: string) => {
    setSelectedCommunityId(communityId);
    setView('communities');
  };

  const handleStartMessage = async (targetId: string) => {
    const convId = await service.startDirectConversation(targetId);
    setActiveConversationId(convId);
    setView('messages');
  };

  const primaryTopLinks: Array<{ id: SocialViewId; label: string; enabled: boolean }> = [
    { id: 'feed', label: 'Feed', enabled: true },
    { id: 'discover', label: 'Discover', enabled: canSearch },
    { id: 'communities', label: 'Communities', enabled: canCommunities },
    { id: 'events', label: 'Events', enabled: canEvents },
    { id: 'messages', label: 'Messages', enabled: canMessaging },
  ];

  const visibleTopLinks = primaryTopLinks.filter((l) => l.enabled).slice(0, 5);

  const sidebarItems: Array<{
    id: SocialViewId;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    enabled: boolean;
  }> = [
    { id: 'feed', label: 'Home Feed', Icon: TrendingUp, enabled: true },
    { id: 'discover', label: 'Discover', Icon: Compass, enabled: canSearch },
    { id: 'communities', label: 'Communities', Icon: Users, enabled: canCommunities },
    { id: 'events', label: 'Events', Icon: Calendar, enabled: canEvents },
    { id: 'messages', label: 'Messages', Icon: MessageSquare, enabled: canMessaging },
    {
      id: 'notifications',
      label: 'Notifications',
      Icon: Bell,
      badge: snap.unreadNotificationsCount,
      enabled: canNotifications,
    },
    { id: 'bookmarks', label: 'Saved', Icon: Star, enabled: canBookmarks },
    { id: 'insights', label: 'Insights', Icon: BarChart3, enabled: canCreators },
    { id: 'settings', label: 'Settings', Icon: Settings, enabled: true },
  ];

  const visibleSidebarItems = sidebarItems.filter((item) => item.enabled);

  const suggestedProfiles = snap.profiles.filter(
    (p) => p.id !== snap.activeUserId && !blockedIds.includes(p.id)
  );

  const activeProfileTarget =
    (selectedProfileId ? snap.profiles.find((p) => p.id === selectedProfileId) : null) ??
    activeProfile;

  const layoutTemplate = themeSettings.layoutTemplate ?? 'classic-commons';
  const isMagazine = layoutTemplate === 'bento-magazine';
  const isTimeline = layoutTemplate === 'micro-timeline';
  const isForum = layoutTemplate === 'forum-workspace';
  const isShowcase = layoutTemplate === 'media-showcase';
  const showFullLeftRail = layoutTemplate === 'classic-commons' || isForum;
  const showIconDock = isShowcase;
  const showRightRailEffective = themeSettings.showRightRail && (layoutTemplate === 'classic-commons' || isForum);
  const postCardVariant =
    isMagazine || isShowcase
      ? 'magazine'
      : isTimeline
        ? 'timeline'
        : isForum
          ? 'forum'
          : 'card';

  const heroPost =
    isShowcase && view === 'feed' ? feedPosts.find((p) => Boolean(p.mediaUrl)) ?? null : null;
  const gridFeedPosts = heroPost ? feedPosts.filter((p) => p.id !== heroPost.id) : feedPosts;

  const brandName = themeSettings.networkBrandName || snap.wizard.networkName || 'Valdevra Commons';
  const maxWidthClass =
    isTimeline
      ? view === 'feed' || view === 'bookmarks'
        ? 'max-w-[700px]'
        : 'max-w-[860px]'
      : themeSettings.containerMaxWidth === '1160px'
        ? 'max-w-[1160px]'
        : themeSettings.containerMaxWidth === '1360px'
          ? 'max-w-[1360px]'
          : 'max-w-[1240px]';
  const fontScaleClass =
    themeSettings.fontScale === 'compact'
      ? 'text-[13.5px]'
      : themeSettings.fontScale === 'comfortable'
        ? 'text-[15.5px]'
        : 'text-sm';

  const shellGridClass = showIconDock
    ? 'grid-cols-1 lg:grid-cols-[72px_minmax(0,1fr)]'
    : showFullLeftRail
      ? showRightRailEffective
        ? isForum
          ? 'grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_280px]'
          : 'grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_280px]'
        : isForum
          ? 'grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)]'
          : 'grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)]'
      : 'grid-cols-1';

  return (
    <div
      data-social-theme={themeSettings.colorMode}
      data-color-mode={themeSettings.colorMode}
      data-layout-template={layoutTemplate}
      data-card-radius={themeSettings.cardRadius}
      data-story-ring={themeSettings.storyRingStyle}
      style={paletteStyle}
      className={`min-h-screen bg-[var(--sn-bg)] text-[var(--sn-ink)] pb-20 lg:pb-10 overflow-x-clip ${fontScaleClass}`}
    >
      {/* Top Bar Contract: Single row, 3 clean zones */}
      <header
        className={`${themeSettings.stickyTopBar ? 'sticky top-0' : 'relative'} z-30 border-b border-[var(--sn-border)] bg-[var(--sn-surface)]/95 backdrop-blur-md`}
      >
        <div className={`mx-auto flex h-16 ${maxWidthClass} items-center justify-between gap-6 px-4 sm:px-6`}>
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveHashtag(null);
              setView('feed');
            }}
            className="text-lg font-bold tracking-tight text-[var(--sn-ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {brandName}
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav aria-label="Primary social navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {visibleTopLinks.map((link) => {
              const active = view === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => {
                    if (link.id === 'communities') setSelectedCommunityId(null);
                    setView(link.id);
                  }}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--sn-accent)] font-semibold'
                      : 'text-[var(--sn-muted)] hover:text-[var(--sn-ink)]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Dashboard link, preset picker, and primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Back to Dashboard"
              onClick={() => navigateValdevra('/admin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sn-border)] px-2.5 py-2 text-xs font-medium text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>

            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                aria-label="Choose theme preset"
                aria-expanded={presetPopoverOpen}
                onClick={() => setPresetPopoverOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sn-border)] p-2 text-[var(--sn-muted)] hover:text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer shrink-0"
              >
                <Palette className="h-4 w-4" aria-hidden="true" />
              </button>
              {presetPopoverOpen ? (
                <div
                  role="dialog"
                  aria-label="Layout templates and color presets"
                  className="fixed inset-x-4 top-[72px] z-50 rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-3 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
                >
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-[var(--sn-ink)]">
                      Layout Templates ({SOCIAL_LAYOUT_TEMPLATES.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPresetPopoverOpen(false);
                        setView('settings');
                      }}
                      className="text-[11px] font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                    >
                      All Settings
                    </button>
                  </div>
                  <div className="space-y-1 mb-3 border-b border-[var(--sn-border)] pb-2.5">
                    {SOCIAL_LAYOUT_TEMPLATES.map((tpl) => {
                      const active = layoutTemplate === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            applyTemplate(tpl);
                            setPresetPopoverOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--sn-surface-muted)] text-[var(--sn-ink)]'
                              : 'hover:bg-[var(--sn-surface-muted)]/60 text-[var(--sn-ink)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative h-[37px] w-[52px] shrink-0 overflow-hidden rounded">
                              <div className="w-[104px] origin-top-left scale-50">
                                <SocialTemplateWireframe
                                  templateId={tpl.id}
                                  accentHex={themeSettings.accentColor}
                                  active={active}
                                />
                              </div>
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold">{tpl.name}</p>
                              <p className="truncate text-[10px] text-[var(--sn-muted)]">
                                {tpl.tagline}
                              </p>
                            </div>
                          </div>
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sn-accent)]" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mb-1.5 px-1">
                    <span className="text-[11px] font-semibold text-[var(--sn-muted)]">
                      Color Palettes ({SOCIAL_THEME_PRESETS.length})
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-[38vh] sm:max-h-[260px] overflow-y-auto">
                    {SOCIAL_THEME_PRESETS.map((preset) => {
                      const active =
                        themeSettings.colorMode === preset.colorMode &&
                        themeSettings.accentColor.toLowerCase() === preset.accentColor.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            applyPreset(preset);
                            setPresetPopoverOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--sn-surface-muted)] text-[var(--sn-ink)]'
                              : 'hover:bg-[var(--sn-surface-muted)]/60 text-[var(--sn-ink)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="flex shrink-0 items-center -space-x-1" aria-hidden="true">
                              {preset.previewColors.map((hex, i) => (
                                <span
                                  key={`${preset.id}-dot-${i}`}
                                  className="h-3 w-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span className="truncate text-xs font-medium">{preset.name}</span>
                          </div>
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sn-accent)]" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setComposerModalOpen(true)}
              title="New Post (N)"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sn-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--sn-accent-ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Post</span>
            </button>
          </div>
        </div>
      </header>

      {/* Inline Navigation Bar for Magazine & Micro-Timeline templates */}
      {!showFullLeftRail && !showIconDock ? (
        <div className="border-b border-[var(--sn-border)] bg-[var(--sn-surface)]/70">
          <div className={`mx-auto ${maxWidthClass} px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3`}>
            <button
              type="button"
              onClick={() => handleSelectProfile(activeProfile.id)}
              className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
            >
              <SocialAvatar
                src={activeProfile.avatarUrl}
                name={activeProfile.displayName}
                size="sm"
                presence="online"
                showPresence={canPresence}
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--sn-ink)]">
                  {activeProfile.displayName}
                </p>
                <p className="truncate text-[11px] text-[var(--sn-muted)]">
                  {isMagazine ? themeSettings.networkTagline : `@${activeProfile.handle}`}
                </p>
              </div>
            </button>
            <div className="flex flex-wrap items-center gap-1 text-xs">
              {visibleSidebarItems
                .filter((i) => ['notifications', 'bookmarks', 'insights', 'settings'].includes(i.id))
                .map(({ id, label, Icon, badge }) => {
                  const active = view === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-label={label}
                      onClick={() => setView(id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                          : 'text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className={isTimeline ? 'hidden sm:inline' : ''}>{label}</span>
                      {badge && badge > 0 ? <span className="tabular-nums font-semibold">{badge}</span> : null}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Dynamic Layout Shell */}
      <div className={`mx-auto ${maxWidthClass} px-4 sm:px-6 pt-6 grid gap-6 ${shellGridClass}`}>
        {/* Compact Icon Dock (Split Showcase Studio) */}
        {showIconDock ? (
          <aside
            aria-label="Studio navigation dock"
            className="hidden lg:flex flex-col items-center gap-2 sticky top-22 self-start rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] py-3 px-2"
          >
            <button
              type="button"
              title={activeProfile.displayName}
              aria-label={`View ${activeProfile.displayName} profile`}
              onClick={() => handleSelectProfile(activeProfile.id)}
              className="mb-2 cursor-pointer"
            >
              <SocialAvatar
                src={activeProfile.avatarUrl}
                name={activeProfile.displayName}
                size="sm"
                presence="online"
                showPresence={canPresence}
              />
            </button>
            {visibleSidebarItems.map(({ id, label, Icon, badge }) => {
              const active = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => {
                    if (id === 'communities') setSelectedCommunityId(null);
                    setView(id);
                  }}
                  className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                      : 'text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {badge && badge > 0 ? (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
            <button
              type="button"
              title="Back to Dashboard"
              aria-label="Back to Dashboard"
              onClick={() => navigateValdevra('/admin')}
              className="mt-2 flex h-10 w-10 items-center justify-center rounded-lg border-t border-[var(--sn-border)] text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] cursor-pointer"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            </button>
          </aside>
        ) : null}

        {/* Left Navigation Rail (Classic Commons & Structured Forum Hub) */}
        {showFullLeftRail ? (
          <aside className="hidden lg:flex flex-col gap-5 sticky top-22 self-start">
            <button
              type="button"
              onClick={() => handleSelectProfile(activeProfile.id)}
              className="w-full rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-3.5 text-left flex items-center gap-3 hover:border-[var(--sn-accent)]/50 cursor-pointer"
            >
              <SocialAvatar
                src={activeProfile.avatarUrl}
                name={activeProfile.displayName}
                size="md"
                presence="online"
                showPresence={canPresence}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--sn-ink)]">
                  {activeProfile.displayName}
                </p>
                <p className="truncate text-xs text-[var(--sn-muted)]">@{activeProfile.handle}</p>
              </div>
            </button>

            <nav aria-label="Workspace sections" className="space-y-1">
              {visibleSidebarItems.map(({ id, label, Icon, badge }) => {
                const active = view === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (id === 'communities') setSelectedCommunityId(null);
                      setView(id);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sn-surface)] border border-[var(--sn-border)] text-[var(--sn-accent)] font-semibold'
                        : 'text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </span>
                    {badge && badge > 0 ? (
                      <span className="text-xs font-semibold tabular-nums text-[var(--sn-accent)]">
                        {badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {isForum && snap.communities.length > 0 ? (
              <div className="border-t border-[var(--sn-border)] pt-4 space-y-2">
                <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
                  Channels ({snap.communities.length})
                </p>
                <div className="space-y-0.5">
                  {snap.communities.slice(0, 5).map((comm) => (
                    <button
                      key={comm.id}
                      type="button"
                      onClick={() => handleSelectCommunity(comm.id)}
                      className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)] cursor-pointer text-left"
                    >
                      <span className="truncate"># {comm.name}</span>
                      <span className="text-[10px] tabular-nums shrink-0">{comm.memberIds.length}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="border-t border-[var(--sn-border)] pt-4 px-2 space-y-2.5 text-xs text-[var(--sn-muted)]">
              {themeSettings.showActiveModulesCount ? (
                <p className="tabular-nums">
                  {snap.activeModuleCount} of {snap.totalModuleCount} modules active
                </p>
              ) : null}
              <div className="flex flex-col items-start gap-2">
                <button
                  type="button"
                  onClick={() => navigateValdevra('/admin')}
                  className="inline-flex items-center gap-1.5 font-medium text-[var(--sn-ink)] hover:text-[var(--sn-accent)] cursor-pointer"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateValdevra('/admin/social-master')}
                  className="font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                >
                  Manage in Social Master
                </button>
              </div>
            </div>
          </aside>
        ) : null}

        {/* Center Stream / Active View */}
        <section className="min-w-0 space-y-4">
          {view === 'feed' || view === 'bookmarks' ? (
            <>
              {canStories && view === 'feed' ? (
                <SocialStoriesBar
                  stories={snap.stories}
                  profiles={snap.profiles}
                  activeUserId={snap.activeUserId}
                  service={service}
                />
              ) : null}

              {view === 'feed' ? (
                <SocialPostComposer
                  activeProfile={activeProfile}
                  communities={snap.communities}
                  service={service}
                  canAttachMedia={canMedia}
                  canUseCommunities={canCommunities}
                  placeholder={themeSettings.composerPlaceholder}
                  maxLength={maxPostLength}
                  showCharCounter={themeSettings.showCharCounter}
                  showTopicChips={themeSettings.showTopicChips}
                  showAltTextField={showAltTextField}
                  allowPolls={allowPollsInComposer}
                />
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sn-border)] pb-2.5">
                {view === 'bookmarks' ? (
                  <h2 className="text-sm font-semibold text-[var(--sn-ink)]">
                    Saved Posts ({feedPosts.length})
                  </h2>
                ) : (
                  <div className="flex items-center gap-5 text-sm">
                    {([
                      { id: 'home', label: 'For You' },
                      { id: 'following', label: 'Following' },
                      { id: 'latest', label: 'Latest' },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFeedTab(tab.id)}
                        className={`pb-1 font-semibold whitespace-nowrap cursor-pointer ${
                          feedTab === tab.id
                            ? 'text-[var(--sn-accent)] border-b-2 border-[var(--sn-accent)]'
                            : 'text-[var(--sn-muted)] hover:text-[var(--sn-ink)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-3 text-xs">
                  {view === 'feed' ? (
                    <div className="flex items-center gap-2.5" role="group" aria-label="Filter stream by format">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'media', label: 'Media' },
                        { id: 'polls', label: 'Polls' },
                      ] as const).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setContentFilter(f.id)}
                          className={`font-medium whitespace-nowrap cursor-pointer ${
                            contentFilter === f.id
                              ? 'text-[var(--sn-accent)] font-semibold'
                              : 'text-[var(--sn-muted)] hover:text-[var(--sn-ink)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {activeHashtag ? (
                    <button
                      type="button"
                      onClick={() => setActiveHashtag(null)}
                      className="inline-flex items-center gap-1 font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                    >
                      <span>#{activeHashtag}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Featured Split Hero Banner (Split Showcase Studio template) */}
              {heroPost ? (() => {
                const hAuthor = snap.profiles.find((p) => p.id === heroPost.authorId);
                const hComm = snap.communities.find((c) => c.id === heroPost.communityId);
                return (
                  <article className="overflow-hidden rounded-2xl border border-[var(--sn-border)] bg-[var(--sn-surface)] grid grid-cols-1 md:grid-cols-[1.25fr_1fr]">
                    {heroPost.mediaUrl ? (
                      <SocialMediaFrame
                        src={heroPost.mediaUrl}
                        alt={heroPost.mediaAlt ?? 'Featured post media'}
                        aspectClass="aspect-[16/10] md:aspect-auto md:h-full"
                      />
                    ) : null}
                    <div className="p-6 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-[var(--sn-accent)]">
                          Featured Highlight{hComm ? ` · ${hComm.name}` : ''}
                        </p>
                        <div className="text-base leading-relaxed font-medium text-[var(--sn-ink)] line-clamp-5">
                          <RichSocialText text={heroPost.body} onHashtagClick={handleSelectHashtag} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-[var(--sn-border)] pt-3.5">
                        <button
                          type="button"
                          onClick={() => hAuthor && handleSelectProfile(hAuthor.id)}
                          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
                        >
                          <SocialAvatar
                            src={hAuthor?.avatarUrl}
                            name={hAuthor?.displayName ?? 'Member'}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--sn-ink)]">
                              {hAuthor?.displayName ?? 'Member'}
                            </p>
                            {themeSettings.showPostTimestamps ? (
                              <p className="text-[11px] text-[var(--sn-muted)] tabular-nums">
                                {formatRelativeTime(heroPost.createdAt)}
                              </p>
                            ) : null}
                          </div>
                        </button>
                        <span className="text-xs text-[var(--sn-muted)] tabular-nums shrink-0">
                          {heroPost.reactions.like.length + heroPost.reactions.celebrate.length} reactions
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })() : null}

              {/* Forum Workspace Directory Strip */}
              {isForum && view === 'feed' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--sn-border)] bg-[var(--sn-surface)] px-4 py-2.5 text-xs text-[var(--sn-muted)]">
                  <span className="font-semibold text-[var(--sn-ink)]">
                    Discussion Directory · {feedPosts.length} threads
                  </span>
                  <span className="tabular-nums">
                    {snap.communities.length} channels · {snap.profiles.length} members
                  </span>
                </div>
              ) : null}

              <div
                className={
                  isMagazine || isShowcase
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-5'
                    : isTimeline
                      ? 'divide-y-0 border-t border-[var(--sn-border)]'
                      : isForum
                        ? 'space-y-2.5'
                        : 'space-y-4'
                }
              >
                {gridFeedPosts.length > 0 ? (
                  gridFeedPosts.map((post) => (
                    <SocialPostCard
                      key={post.id}
                      post={post}
                      author={snap.profiles.find((p) => p.id === post.authorId)}
                      community={snap.communities.find((c) => c.id === post.communityId)}
                      comments={snap.comments.filter((c) => c.postId === post.id)}
                      profiles={snap.profiles}
                      activeUserId={snap.activeUserId}
                      service={service}
                      compact={themeSettings.compactCards}
                      variant={postCardVariant}
                      showVerifiedBadges={themeSettings.showVerifiedBadges}
                      showPostTimestamps={themeSettings.showPostTimestamps}
                      canInteract={canInteract}
                      canBookmark={canBookmarks}
                      canModerate={canModerate}
                      showPresence={canPresence}
                      onSelectProfile={handleSelectProfile}
                      onSelectHashtag={handleSelectHashtag}
                      onSelectCommunity={handleSelectCommunity}
                    />
                  ))
                ) : !heroPost ? (
                  <div className="col-span-full rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-10 text-center space-y-2">
                    <p className="text-sm font-medium text-[var(--sn-ink)]">
                      {view === 'bookmarks'
                        ? 'No saved posts yet.'
                        : activeHashtag
                          ? `No posts tagged #${activeHashtag}.`
                          : 'Your stream is quiet right now.'}
                    </p>
                    <p className="text-xs text-[var(--sn-muted)]">
                      {view === 'bookmarks'
                        ? 'Click Save on any post to keep it here for later reading.'
                        : 'Publish an update above or follow more members.'}
                    </p>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {view === 'discover' ? (
            <DiscoverView
              snap={snap}
              service={service}
              onSelectProfile={handleSelectProfile}
              onSelectHashtag={handleSelectHashtag}
              onSelectCommunity={handleSelectCommunity}
            />
          ) : null}

          {view === 'communities' ? (
            <CommunitiesView
              snap={snap}
              service={service}
              selectedCommunityId={selectedCommunityId}
              onSelectCommunity={setSelectedCommunityId}
            />
          ) : null}

          {view === 'events' ? <EventsView snap={snap} service={service} /> : null}

          {view === 'messages' ? (
            <MessagesView
              snap={snap}
              service={service}
              activeConversationId={activeConversationId}
              onSelectConversation={setActiveConversationId}
            />
          ) : null}

          {view === 'notifications' ? (
            <NotificationsView snap={snap} service={service} />
          ) : null}

          {view === 'profile' ? (
            <ProfileView
              profile={activeProfileTarget}
              snap={snap}
              service={service}
              posts={snap.posts}
              onStartMessage={(id) => void handleStartMessage(id)}
              onSelectProfile={handleSelectProfile}
              onSelectHashtag={handleSelectHashtag}
              onSelectCommunity={handleSelectCommunity}
            />
          ) : null}

          {view === 'insights' ? <InsightsView snap={snap} /> : null}

          {view === 'settings' ? (
            <SocialSettingsWorkspace
              snap={snap}
              service={service}
              themeSettings={themeSettings}
              onUpdateThemeSettings={updateThemeSettings}
              onSelectPreset={applyPreset}
              onSelectTemplate={applyTemplate}
              canModerate={canModerate}
            />
          ) : null}
        </section>

        {/* Right Context Rail (Desktop) */}
        {showRightRailEffective ? (
          <aside className="hidden lg:flex flex-col gap-5 sticky top-22 self-start">
            {themeSettings.showTrendingPanel && snap.metrics.topHashtags.length > 0 ? (
              <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
                  Trending Topics
                </h3>
                <ul className="space-y-2.5">
                  {snap.metrics.topHashtags.slice(0, trendingLimit).map((item) => (
                    <li key={item.tag} className="flex items-center justify-between gap-2 text-sm">
                      <button
                        type="button"
                        onClick={() => handleSelectHashtag(item.tag)}
                        className="font-medium text-[var(--sn-ink)] hover:text-[var(--sn-accent)] cursor-pointer truncate"
                      >
                        #{item.tag}
                      </button>
                      <span className="text-xs text-[var(--sn-muted)] tabular-nums shrink-0">
                        {item.count} {item.count === 1 ? 'post' : 'posts'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {themeSettings.showPeopleToFollow ? (
              <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
                  People to Follow
                </h3>
                <ul className="space-y-3">
                  {suggestedProfiles.slice(0, 3).map((person) => {
                    const following = service.isFollowing(person.id);
                    return (
                      <li key={person.id} className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SocialAvatar src={person.avatarUrl} name={person.displayName} size="sm" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => handleSelectProfile(person.id)}
                              className="flex items-center gap-1 text-xs font-semibold text-[var(--sn-ink)] hover:underline truncate cursor-pointer"
                            >
                              <span className="truncate">{person.displayName}</span>
                              {themeSettings.showVerifiedBadges && person.verified ? (
                                <BadgeCheck className="h-3 w-3 shrink-0 text-[var(--sn-accent)]" aria-hidden="true" />
                              ) : null}
                            </button>
                            <p className="truncate text-[11px] text-[var(--sn-muted)]">
                              @{person.handle}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void service.toggleFollow(person.id)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer ${
                            following
                              ? 'border border-[var(--sn-border)] text-[var(--sn-muted)]'
                              : 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                          }`}
                        >
                          {following ? 'Following' : 'Follow'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {themeSettings.showUpcomingEvents && canEvents && snap.events.length > 0 ? (
              <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--sn-muted)]">
                    Upcoming Events
                  </h3>
                  <button
                    type="button"
                    onClick={() => setView('events')}
                    className="text-xs font-medium text-[var(--sn-accent)] hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                </div>
                <div className="space-y-2.5">
                  {snap.events.slice(0, 2).map((evt) => (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => setView('events')}
                      className="w-full text-left space-y-0.5 hover:opacity-80 cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[var(--sn-ink)]">{evt.title}</p>
                      <p className="text-[11px] text-[var(--sn-muted)] tabular-nums">
                        {formatShortDate(evt.startsAt)} · {evt.location}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden flex items-center justify-around border-t border-[var(--sn-border)] bg-[var(--sn-surface)]/98 backdrop-blur-md h-14 px-1"
      >
        {([
          { id: 'feed', label: 'Feed', Icon: TrendingUp, enabled: true },
          { id: 'discover', label: 'Discover', Icon: Compass, enabled: canSearch },
          { id: 'communities', label: 'Groups', Icon: Users, enabled: canCommunities },
          { id: 'messages', label: 'Chat', Icon: MessageSquare, enabled: canMessaging },
          { id: 'settings', label: 'More', Icon: Settings, enabled: true },
        ] as const)
          .filter((i) => i.enabled)
          .map(({ id, label, Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                onClick={() => setView(id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                  active ? 'text-[var(--sn-accent)] font-semibold' : 'text-[var(--sn-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {themeSettings.mobileNavLabels ? <span>{label}</span> : null}
              </button>
            );
          })}
      </nav>

      {/* New Post Modal */}
      {composerModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create new post"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-lg space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Close composer"
                onClick={() => setComposerModalOpen(false)}
                className="rounded-full bg-[var(--sn-surface)] p-1.5 text-[var(--sn-ink)] border border-[var(--sn-border)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <SocialPostComposer
              activeProfile={activeProfile}
              communities={snap.communities}
              service={service}
              canAttachMedia={canMedia}
              canUseCommunities={canCommunities}
              placeholder={themeSettings.composerPlaceholder}
              maxLength={maxPostLength}
              showCharCounter={themeSettings.showCharCounter}
              showTopicChips={themeSettings.showTopicChips}
              showAltTextField={showAltTextField}
              allowPolls={allowPollsInComposer}
              onPublished={() => {
                setComposerModalOpen(false);
                setView('feed');
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
