import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  Palette,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type {
  SocialProfile,
  SocialServiceContract,
  SocialSnapshotContract,
} from '../contracts';
import type { SocialNetworkCustomizer } from '../customizer';
import {
  SOCIAL_LAYOUT_TEMPLATES,
  SOCIAL_THEME_PRESETS,
  type SocialLayoutTemplate,
  type SocialThemePreset,
} from '../presets';
import { SocialTemplateWireframe } from './SocialTemplateWireframe';

type ThemeSettingsTabId =
  | 'theme:brand'
  | 'theme:feed'
  | 'theme:layout'
  | 'theme:composer'
  | 'theme:privacy';

interface SocialSettingsWorkspaceProps {
  snap: SocialSnapshotContract;
  service: SocialServiceContract;
  themeSettings: SocialNetworkCustomizer;
  onUpdateThemeSettings: (patch: Partial<SocialNetworkCustomizer>) => void;
  onSelectPreset: (preset: SocialThemePreset) => void;
  onSelectTemplate: (template: SocialLayoutTemplate) => void;
  canModerate: boolean;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3.5 py-2.5 cursor-pointer">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[var(--sn-ink)]">{label}</p>
        <p className="text-xs text-[var(--sn-muted)]">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-[var(--sn-accent)]"
      />
    </label>
  );
}

export function SocialSettingsWorkspace({
  snap,
  service,
  themeSettings,
  onUpdateThemeSettings,
  onSelectPreset,
  onSelectTemplate,
  canModerate,
}: SocialSettingsWorkspaceProps) {
  const me = service.getActiveProfile();
  const [activeTab, setActiveTab] = useState<ThemeSettingsTabId>('theme:brand');
  const [exported, setExported] = useState(false);

  const privacyCfg = useMemo(
    () => snap.moduleConfigs?.find((m) => m.id === 'social-privacy' && m.active)?.config,
    [snap.moduleConfigs]
  );
  const allowDataExport = privacyCfg?.allowDataExport !== false;

  const themeTabs: Array<{
    id: ThemeSettingsTabId;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'theme:brand', label: 'Presets & Brand', Icon: Palette },
    { id: 'theme:feed', label: 'Feed & Stories', Icon: Sparkles },
    { id: 'theme:layout', label: 'Layout & Rails', Icon: SlidersHorizontal },
    { id: 'theme:composer', label: 'Composer & Reading', Icon: Type },
    { id: 'theme:privacy', label: 'Privacy & Safety', Icon: ShieldCheck },
  ];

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
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-4 space-y-1">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
          <h1 className="text-base font-semibold text-[var(--sn-ink)]">App Settings</h1>
        </div>
        <p className="text-xs text-[var(--sn-muted)]">
          Personalize your appearance, feed experience, layout, composer, and privacy preferences.
        </p>
      </div>

      {/* Horizontal Theme Tab Bar */}
      <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-2.5">
        <div
          role="tablist"
          aria-label="App settings tabs"
          className="flex flex-wrap items-center gap-1.5"
        >
          {themeTabs.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--sn-accent)] text-[var(--sn-accent-ink)]'
                    : 'text-[var(--sn-muted)] hover:bg-[var(--sn-surface-muted)] hover:text-[var(--sn-ink)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Theme Tab 1: Presets & Brand */}
      {activeTab === 'theme:brand' ? (
        <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-6">
          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--sn-ink)]">
                Layout Templates ({SOCIAL_LAYOUT_TEMPLATES.length})
              </h2>
              <p className="text-xs text-[var(--sn-muted)]">
                Switch the complete layout structure — columns, navigation chrome, hero banner, and card style — independently from colors.
              </p>
            </div>
            <div className="space-y-2.5">
              {SOCIAL_LAYOUT_TEMPLATES.map((tpl) => {
                const active = (themeSettings.layoutTemplate ?? 'classic-commons') === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onSelectTemplate(tpl)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer grid grid-cols-1 sm:grid-cols-[170px_minmax(0,1fr)_auto] gap-3.5 items-center ${
                      active
                        ? 'border-[var(--sn-accent)] bg-[var(--sn-surface-muted)]/60'
                        : 'border-[var(--sn-border)] bg-[var(--sn-bg)] hover:border-[var(--sn-accent)]/50'
                    }`}
                  >
                    <SocialTemplateWireframe
                      templateId={tpl.id}
                      accentHex={themeSettings.accentColor}
                      active={active}
                      className="text-[var(--sn-ink)]"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-[var(--sn-ink)]">{tpl.name}</p>
                      <p className="text-xs font-medium text-[var(--sn-muted)]">
                        {tpl.structureLabel}
                      </p>
                      <p className="text-xs text-[var(--sn-muted)] leading-relaxed">
                        {tpl.description}
                      </p>
                      <p className="text-[11px] text-[var(--sn-muted)]">
                        Best for: {tpl.bestFor}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        active ? 'text-[var(--sn-accent)]' : 'text-[var(--sn-muted)]'
                      }`}
                    >
                      {active ? 'Active' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--sn-border)] pt-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--sn-ink)]">
                Color Palettes ({SOCIAL_THEME_PRESETS.length})
              </h2>
              <p className="text-xs text-[var(--sn-muted)]">
                Combine any light or dark palette with any layout template above.
              </p>
            </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SOCIAL_THEME_PRESETS.map((preset) => {
              const active =
                themeSettings.colorMode === preset.colorMode &&
                themeSettings.accentColor.toLowerCase() === preset.accentColor.toLowerCase();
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
          </div>

          <div className="border-t border-[var(--sn-border)] pt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Network brand name</span>
              <input
                type="text"
                value={themeSettings.networkBrandName}
                onChange={(e) => onUpdateThemeSettings({ networkBrandName: e.target.value })}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Custom accent hex</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Pick accent color"
                  value={themeSettings.accentColor}
                  onChange={(e) => onUpdateThemeSettings({ accentColor: e.target.value })}
                  className="h-9 w-11 rounded border border-[var(--sn-border)] bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={themeSettings.accentColor}
                  onChange={(e) => onUpdateThemeSettings({ accentColor: e.target.value })}
                  className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 font-mono text-xs text-[var(--sn-ink)]"
                />
              </div>
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Network tagline</span>
              <input
                type="text"
                value={themeSettings.networkTagline}
                onChange={(e) => onUpdateThemeSettings({ networkTagline: e.target.value })}
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Card corner radius</span>
              <select
                value={themeSettings.cardRadius}
                onChange={(e) =>
                  onUpdateThemeSettings({
                    cardRadius: e.target.value as SocialNetworkCustomizer['cardRadius'],
                  })
                }
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              >
                <option value="crisp">Crisp</option>
                <option value="rounded">Rounded</option>
                <option value="soft">Soft</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Text readability scale</span>
              <select
                value={themeSettings.fontScale}
                onChange={(e) =>
                  onUpdateThemeSettings({
                    fontScale: e.target.value as SocialNetworkCustomizer['fontScale'],
                  })
                }
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              >
                <option value="compact">Compact</option>
                <option value="default">Default</option>
                <option value="comfortable">Comfortable</option>
              </select>
            </label>
          </div>

          <div className="space-y-2.5 border-t border-[var(--sn-border)] pt-4">
            <ToggleRow
              label="Compact feed cards"
              description="Tighter vertical rhythm across posts in the timeline."
              checked={themeSettings.compactCards}
              onChange={(compactCards) => onUpdateThemeSettings({ compactCards })}
            />
            <ToggleRow
              label="Sticky top navigation bar"
              description="Keep the top bar pinned while scrolling the stream."
              checked={themeSettings.stickyTopBar}
              onChange={(stickyTopBar) => onUpdateThemeSettings({ stickyTopBar })}
            />
            <ToggleRow
              label="Show verified member badges"
              description="Display checkmarks next to verified creators and editors."
              checked={themeSettings.showVerifiedBadges}
              onChange={(showVerifiedBadges) => onUpdateThemeSettings({ showVerifiedBadges })}
            />
            <ToggleRow
              label="Show active modules count"
              description="Display the active plugin counter in the left rail footer."
              checked={themeSettings.showActiveModulesCount}
              onChange={(showActiveModulesCount) => onUpdateThemeSettings({ showActiveModulesCount })}
            />
          </div>
        </div>
      ) : null}

      {/* Theme Tab 2: Feed & Stories */}
      {activeTab === 'theme:feed' ? (
        <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-[var(--sn-ink)]">Feed & Stories</h2>
            <p className="text-xs text-[var(--sn-muted)]">
              Control default timeline sorting, format filters, story rings, and shortcuts.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Default feed tab</span>
              <select
                value={themeSettings.defaultFeedTab}
                onChange={(e) =>
                  onUpdateThemeSettings({
                    defaultFeedTab: e.target.value as SocialNetworkCustomizer['defaultFeedTab'],
                  })
                }
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              >
                <option value="home">For You</option>
                <option value="following">Following</option>
                <option value="latest">Latest</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Default format filter</span>
              <select
                value={themeSettings.defaultContentFilter}
                onChange={(e) =>
                  onUpdateThemeSettings({
                    defaultContentFilter: e.target.value as SocialNetworkCustomizer['defaultContentFilter'],
                  })
                }
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              >
                <option value="all">All Posts</option>
                <option value="media">Media Only</option>
                <option value="polls">Polls Only</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--sn-ink)]">Story ring style</span>
              <select
                value={themeSettings.storyRingStyle}
                onChange={(e) =>
                  onUpdateThemeSettings({
                    storyRingStyle: e.target.value as SocialNetworkCustomizer['storyRingStyle'],
                  })
                }
                className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
              >
                <option value="accent">Accent</option>
                <option value="subtle">Subtle</option>
                <option value="dashed">Dashed</option>
              </select>
            </label>
          </div>
          <div className="space-y-2.5 pt-2">
            <ToggleRow
              label="Show 24-hour stories strip"
              description="Display ephemeral stories at the top of the Home feed when enabled."
              checked={themeSettings.showStories}
              onChange={(showStories) => onUpdateThemeSettings({ showStories })}
            />
            <ToggleRow
              label="Show relative timestamps"
              description="Render publish age like 38m or 2h on post headers."
              checked={themeSettings.showPostTimestamps}
              onChange={(showPostTimestamps) => onUpdateThemeSettings({ showPostTimestamps })}
            />
            <ToggleRow
              label="Enable keyboard shortcuts"
              description="Press N to open the composer and Esc to close popovers or modals."
              checked={themeSettings.enableKeyboardShortcuts}
              onChange={(enableKeyboardShortcuts) => onUpdateThemeSettings({ enableKeyboardShortcuts })}
            />
          </div>
        </div>
      ) : null}

      {/* Theme Tab 3: Layout & Rails */}
      {activeTab === 'theme:layout' ? (
        <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-[var(--sn-ink)]">Layout & Rails</h2>
            <p className="text-xs text-[var(--sn-muted)]">
              Configure desktop container width, right rail modules, and mobile navigation labels.
            </p>
          </div>
          <label className="block space-y-1 max-w-xs">
            <span className="text-xs font-semibold text-[var(--sn-ink)]">Container max width</span>
            <select
              value={themeSettings.containerMaxWidth}
              onChange={(e) =>
                onUpdateThemeSettings({
                  containerMaxWidth: e.target.value as SocialNetworkCustomizer['containerMaxWidth'],
                })
              }
              className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
            >
              <option value="1160px">Narrow (1160px)</option>
              <option value="1240px">Standard (1240px)</option>
              <option value="1360px">Wide (1360px)</option>
            </select>
          </label>
          <div className="space-y-2.5 pt-2">
            <ToggleRow
              label="Show right discovery rail"
              description="Display the third sidebar column on desktop viewports."
              checked={themeSettings.showRightRail}
              onChange={(showRightRail) => onUpdateThemeSettings({ showRightRail })}
            />
            <ToggleRow
              label="Show Trending Topics card"
              description="Display top #hashtags in the right rail."
              checked={themeSettings.showTrendingPanel}
              onChange={(showTrendingPanel) => onUpdateThemeSettings({ showTrendingPanel })}
            />
            <ToggleRow
              label="Show People to Follow card"
              description="Display suggested creators and members in the right rail."
              checked={themeSettings.showPeopleToFollow}
              onChange={(showPeopleToFollow) => onUpdateThemeSettings({ showPeopleToFollow })}
            />
            <ToggleRow
              label="Show Upcoming Events card"
              description="Display upcoming RSVP events in the right rail."
              checked={themeSettings.showUpcomingEvents}
              onChange={(showUpcomingEvents) => onUpdateThemeSettings({ showUpcomingEvents })}
            />
            <ToggleRow
              label="Mobile bottom nav labels"
              description="Show concise text labels underneath bottom bar icons on mobile."
              checked={themeSettings.mobileNavLabels}
              onChange={(mobileNavLabels) => onUpdateThemeSettings({ mobileNavLabels })}
            />
          </div>
        </div>
      ) : null}

      {/* Theme Tab 4: Composer & Reading */}
      {activeTab === 'theme:composer' ? (
        <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-[var(--sn-ink)]">Composer & Reading</h2>
            <p className="text-xs text-[var(--sn-muted)]">
              Fine-tune the post composer toolbar, character counter, topic suggestions, and polls.
            </p>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--sn-ink)]">Composer placeholder</span>
            <input
              type="text"
              value={themeSettings.composerPlaceholder}
              onChange={(e) => onUpdateThemeSettings({ composerPlaceholder: e.target.value })}
              className="w-full rounded-lg border border-[var(--sn-border)] bg-[var(--sn-bg)] px-3 py-2 text-sm text-[var(--sn-ink)]"
            />
          </label>
          <div className="space-y-2.5 pt-2">
            <ToggleRow
              label="Show live character counter"
              description="Display remaining character budget beside the Publish button."
              checked={themeSettings.showCharCounter}
              onChange={(showCharCounter) => onUpdateThemeSettings({ showCharCounter })}
            />
            <ToggleRow
              label="Show quick topic chips"
              description="Display clickable #hashtag chips below the composer box."
              checked={themeSettings.showTopicChips}
              onChange={(showTopicChips) => onUpdateThemeSettings({ showTopicChips })}
            />
            <ToggleRow
              label="Show media alt-text input"
              description="Encourage accessible descriptions whenever images are attached."
              checked={themeSettings.showAltTextField}
              onChange={(showAltTextField) => onUpdateThemeSettings({ showAltTextField })}
            />
            <ToggleRow
              label="Enable polls in composer"
              description="Allow members to attach voting polls directly from the feed."
              checked={themeSettings.enablePollsInFeed}
              onChange={(enablePollsInFeed) => onUpdateThemeSettings({ enablePollsInFeed })}
            />
          </div>
        </div>
      ) : null}

      {/* Theme Tab 5: Privacy & Safety */}
      {activeTab === 'theme:privacy' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--sn-border)] bg-[var(--sn-surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--sn-accent)]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--sn-ink)]">Privacy & Safety</h2>
            </div>
            <div className="space-y-3 text-sm">
              <ToggleRow
                label="Show online presence"
                description="Let other members see when you are online or away."
                checked={me.privacy.showOnlineStatus}
                onChange={(checked) =>
                  void service.updateProfile(me.id, {
                    privacy: { ...me.privacy, showOnlineStatus: checked },
                  })
                }
              />
              <label className="flex items-center justify-between gap-4 px-1">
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
              {allowDataExport ? (
                <div className="pt-3 border-t border-[var(--sn-border)] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[var(--sn-ink)]">Export your social data</p>
                    <p className="text-xs text-[var(--sn-muted)]">
                      Download a portable JSON archive of your profile and posts.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sn-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sn-ink)] hover:bg-[var(--sn-surface-muted)] cursor-pointer shrink-0"
                  >
                    {exported ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exported ? 'Exported' : 'Export JSON'}</span>
                  </button>
                </div>
              ) : null}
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
      ) : null}
    </div>
  );
}
