import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import type { SocialMasterSettings } from '../settings';
import {
  type SocialCapabilityId,
  type SocialCapabilityRecord,
  type SocialCommunity,
  type SocialComponentRecord,
  type SocialDependencyPlan,
  type SocialEvent,
  type SocialEventName,
  type SocialModuleConfigEntry,
  type SocialModuleHealth,
  type SocialModuleStateRecord,
  type SocialPersistedData,
  type SocialPost,
  type SocialPresetManifest,
  type SocialProfile,
  type SocialPublicMetrics,
  type SocialReactionType,
  type SocialReport,
  type SocialReportStatus,
  type SocialRsvpStatus,
  type SocialVisibility,
  type SocialWizardState,
} from './contracts';
import { SOCIAL_MODULES_CATALOG, getSocialModuleById } from '../modules/catalog';
import {
  buildCapabilityRegistry,
  buildComponentRegistry,
  buildInstallationPlan,
  buildPresetSwitchPreview,
  getActiveDependents,
} from './dependencyResolver';
import { SOCIAL_NETWORK_PRESETS, getSocialPresetById } from './presets';
import { buildDefaultModuleStates, createSocialSeedData } from './seed';

const STORAGE_KEY = 'social_network_state_v1';

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_]{2,32})/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9._]{2,32})/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

export interface SocialControllerSnapshot extends SocialPersistedData {
  capabilities: SocialCapabilityRecord[];
  components: SocialComponentRecord[];
  moduleConfigs: SocialModuleConfigEntry[];
  activeModuleIds: string[];
  activeModuleCount: number;
  totalModuleCount: number;
  unreadNotificationsCount: number;
  pendingReportsCount: number;
  metrics: SocialPublicMetrics;
  hydrated: boolean;
}

export class SocialMasterController {
  private data: SocialPersistedData;
  private listeners = new Set<() => void>();
  private eventLog: Array<{ event: SocialEventName; payload: unknown; at: string }> = [];
  private hydrated = false;
  private cachedSnapshot: SocialControllerSnapshot | null = null;
  private api: ValdevraPluginAPI;
  private getSettings: () => SocialMasterSettings;

  constructor(api: ValdevraPluginAPI, getSettings: () => SocialMasterSettings) {
    this.api = api;
    this.getSettings = getSettings;
    this.data = createSocialSeedData();
  }

  public async hydrate(): Promise<void> {
    try {
      const saved = await this.api.storage.get<SocialPersistedData>(STORAGE_KEY);
      if (saved && saved.version === 1 && Array.isArray(saved.profiles) && saved.profiles.length > 0) {
        const defaults = buildDefaultModuleStates();
        const mergedModuleStates: Record<string, SocialModuleStateRecord> = { ...defaults };
        for (const [id, rec] of Object.entries(saved.moduleStates ?? {})) {
          const def = defaults[id];
          mergedModuleStates[id] = {
            ...rec,
            config: { ...(def?.config ?? {}), ...(rec.config ?? {}) },
          };
        }
        this.data = {
          ...createSocialSeedData(),
          ...saved,
          moduleStates: mergedModuleStates,
        };
      }
    } catch {
      // Fallback cleanly to deterministic seed data
    } finally {
      this.hydrated = true;
      this.invalidate();
      this.emitChange();
    }
  }

  public async shutdown(): Promise<void> {
    this.listeners.clear();
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private invalidate(): void {
    this.cachedSnapshot = null;
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private async persist(): Promise<void> {
    this.data = {
      ...this.data,
      lastSavedAt: new Date().toISOString(),
    };
    this.invalidate();
    this.emitChange();
    try {
      await this.api.storage.set(STORAGE_KEY, this.data);
    } catch {
      // Storage quota or unavailable in isolated tests
    }
  }

  private emitEvent(event: SocialEventName, payload: unknown): void {
    this.eventLog.unshift({ event, payload, at: new Date().toISOString() });
    if (this.eventLog.length > 80) this.eventLog.length = 80;
    try {
      this.api.events.emit(event, payload);
    } catch {
      // Safe fallback
    }
  }

  private appendAudit(action: string, target: string): void {
    this.data = {
      ...this.data,
      auditLog: [
        {
          id: createId('aud'),
          actorId: this.data.activeUserId,
          action,
          target,
          timestamp: new Date().toISOString(),
        },
        ...this.data.auditLog.slice(0, 119),
      ],
    };
  }

  private computeMetrics(): SocialPublicMetrics {
    const visiblePosts = this.data.posts.filter((p) => !p.removed);
    const activeProfile = this.data.profiles.find((p) => p.id === this.data.activeUserId);
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);

    let reactionsCount = 0;
    let bookmarksCount = 0;
    let publishedToday = 0;
    const tagCounts = new Map<string, number>();

    for (const p of visiblePosts) {
      reactionsCount +=
        p.reactions.like.length +
        p.reactions.celebrate.length +
        p.reactions.insightful.length +
        p.reactions.support.length;
      bookmarksCount += p.bookmarks.length;
      if (new Date(p.createdAt).getTime() >= dayStart.getTime()) {
        publishedToday += 1;
      }
      for (const tag of p.hashtags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    const topHashtags = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const engagementByDay = days.map((day, idx) => {
      const bucketPosts = visiblePosts.filter((p) => new Date(p.createdAt).getDay() === idx);
      const interactions = bucketPosts.reduce(
        (sum, p) =>
          sum +
          p.reactions.like.length +
          p.reactions.celebrate.length +
          p.reactions.insightful.length +
          p.reactions.support.length +
          p.reposts.length +
          this.data.comments.filter((c) => c.postId === p.id).length,
        0
      );
      return { day, posts: bucketPosts.length, interactions };
    });

    return {
      postsCount: visiblePosts.length,
      publishedToday,
      reactionsCount,
      commentsCount: this.data.comments.length,
      bookmarksCount,
      followersCount: activeProfile?.followersCount ?? 0,
      communitiesJoined: this.data.communities.filter((c) =>
        c.memberIds.includes(this.data.activeUserId)
      ).length,
      eventsAttending: this.data.events.filter(
        (e) => e.rsvps[this.data.activeUserId] === 'going'
      ).length,
      pendingReports: this.data.reports.filter((r) => r.status === 'pending').length,
      topHashtags,
      engagementByDay,
    };
  }

  public getSnapshot = (): SocialControllerSnapshot => {
    if (this.cachedSnapshot) return this.cachedSnapshot;
    const capabilities = buildCapabilityRegistry(SOCIAL_MODULES_CATALOG, this.data.moduleStates);
    const components = buildComponentRegistry(SOCIAL_MODULES_CATALOG, this.data.moduleStates);
    const activeModuleIds = SOCIAL_MODULES_CATALOG.filter(
      (m) => this.data.moduleStates[m.id]?.active
    ).map((m) => m.id);
    const unreadNotificationsCount = this.data.notifications.filter(
      (n) => n.recipientId === this.data.activeUserId && !n.read
    ).length;
    const pendingReportsCount = this.data.reports.filter((r) => r.status === 'pending').length;

    const moduleConfigs: SocialModuleConfigEntry[] = SOCIAL_MODULES_CATALOG.map((mod) => {
      const state = this.data.moduleStates[mod.id];
      return {
        id: mod.id,
        name: mod.name,
        version: mod.version,
        category: mod.category,
        description: mod.description,
        active: Boolean(state?.active),
        mandatory: mod.mandatory,
        providesCapabilities: mod.providesCapabilities,
        configSchema: mod.configSchema,
        defaultConfig: { ...mod.defaultConfig },
        config: { ...mod.defaultConfig, ...(state?.config ?? {}) },
        updatedAt: state?.updatedAt ?? this.data.lastSavedAt,
      };
    });

    this.cachedSnapshot = {
      ...this.data,
      capabilities,
      components,
      moduleConfigs,
      activeModuleIds,
      activeModuleCount: activeModuleIds.length,
      totalModuleCount: SOCIAL_MODULES_CATALOG.length,
      unreadNotificationsCount,
      pendingReportsCount,
      metrics: this.computeMetrics(),
      hydrated: this.hydrated,
    };
    return this.cachedSnapshot;
  };

  public getSettingsSnapshot(): SocialMasterSettings {
    return this.getSettings();
  }

  public getRecentEvents(): Array<{ event: SocialEventName; payload: unknown; at: string }> {
    return [...this.eventLog];
  }

  public hasCapability(capabilityId: SocialCapabilityId): boolean {
    const snap = this.getSnapshot();
    return snap.capabilities.some((c) => c.id === capabilityId && c.available);
  }

  public isModuleActive(moduleId: string): boolean {
    return Boolean(this.data.moduleStates[moduleId]?.active);
  }

  public getHealthChecks(): SocialModuleHealth[] {
    const now = new Date().toISOString();
    return SOCIAL_MODULES_CATALOG.map((mod) => {
      const state = this.data.moduleStates[mod.id];
      if (!state?.active) {
        return {
          moduleId: mod.id,
          status: 'offline',
          summary: 'Disabled — stored data preserved safely.',
          checkedAt: now,
        };
      }
      const missingDep = mod.dependencies.find((d) => !this.data.moduleStates[d]?.active);
      if (missingDep) {
        return {
          moduleId: mod.id,
          status: 'degraded',
          summary: `Missing active dependency: ${missingDep}`,
          checkedAt: now,
        };
      }
      return {
        moduleId: mod.id,
        status: 'healthy',
        summary: `Exposes ${mod.providesCapabilities.join(', ')}`,
        checkedAt: now,
      };
    });
  }

  // ── Module Lifecycle & Orchestration ─────────────────────────────────────

  public previewModuleActivation(requestedIds: string[]): SocialDependencyPlan {
    return buildInstallationPlan(requestedIds, SOCIAL_MODULES_CATALOG, this.data.moduleStates);
  }

  public getActiveModuleDependents(moduleId: string): string[] {
    return getActiveDependents(moduleId, SOCIAL_MODULES_CATALOG, this.data.moduleStates);
  }

  public async activateModule(moduleId: string): Promise<{ ok: boolean; activated: string[]; reason?: string }> {
    const mod = getSocialModuleById(moduleId);
    if (!mod) return { ok: false, activated: [], reason: `Unknown module "${moduleId}".` };
    const plan = buildInstallationPlan([moduleId], SOCIAL_MODULES_CATALOG, this.data.moduleStates);
    if (plan.conflicts.length > 0) {
      return { ok: false, activated: [], reason: plan.conflicts.join('; ') };
    }
    const now = new Date().toISOString();
    const nextStates: Record<string, SocialModuleStateRecord> = { ...this.data.moduleStates };
    for (const id of plan.toActivate) {
      const target = getSocialModuleById(id);
      if (!target) continue;
      nextStates[id] = {
        moduleId: id,
        active: true,
        version: target.version,
        config: nextStates[id]?.config ?? { ...target.defaultConfig },
        updatedAt: now,
      };
    }
    this.data = { ...this.data, moduleStates: nextStates };
    this.appendAudit('module.activated', plan.toActivate.join(', ') || moduleId);
    await this.persist();
    return { ok: true, activated: plan.toActivate };
  }

  public async deactivateModule(
    moduleId: string,
    options?: { cascade?: boolean }
  ): Promise<{ ok: boolean; deactivated: string[]; dependents: string[]; reason?: string }> {
    const mod = getSocialModuleById(moduleId);
    if (!mod) return { ok: false, deactivated: [], dependents: [], reason: `Unknown module "${moduleId}".` };
    if (mod.mandatory) {
      return { ok: false, deactivated: [], dependents: [], reason: `${mod.name} is mandatory core infrastructure.` };
    }
    const dependents = getActiveDependents(moduleId, SOCIAL_MODULES_CATALOG, this.data.moduleStates);
    if (dependents.length > 0 && !options?.cascade) {
      return {
        ok: false,
        deactivated: [],
        dependents,
        reason: `Active modules depend on ${mod.name}: ${dependents.join(', ')}`,
      };
    }

    const toDisable = new Set<string>([moduleId]);
    if (options?.cascade) {
      const queue = [...dependents];
      while (queue.length > 0) {
        const current = queue.shift()!;
        if (toDisable.has(current)) continue;
        toDisable.add(current);
        for (const nextDep of getActiveDependents(current, SOCIAL_MODULES_CATALOG, this.data.moduleStates)) {
          queue.push(nextDep);
        }
      }
    }

    const now = new Date().toISOString();
    const nextStates: Record<string, SocialModuleStateRecord> = { ...this.data.moduleStates };
    for (const id of toDisable) {
      const existing = nextStates[id];
      if (!existing) continue;
      nextStates[id] = { ...existing, active: false, updatedAt: now };
    }
    this.data = { ...this.data, moduleStates: nextStates };
    this.appendAudit('module.deactivated', Array.from(toDisable).join(', '));
    await this.persist();
    return { ok: true, deactivated: Array.from(toDisable), dependents: [] };
  }

  public async updateModuleConfig(
    moduleId: string,
    patch: Record<string, string | number | boolean>
  ): Promise<void> {
    const existing = this.data.moduleStates[moduleId];
    const manifest = getSocialModuleById(moduleId);
    if (!existing || !manifest) return;
    this.data = {
      ...this.data,
      moduleStates: {
        ...this.data.moduleStates,
        [moduleId]: {
          ...existing,
          config: { ...manifest.defaultConfig, ...existing.config, ...patch },
          updatedAt: new Date().toISOString(),
        },
      },
    };
    this.appendAudit('module.configured', moduleId);
    await this.persist();
  }

  public async resetModuleConfig(moduleId: string): Promise<void> {
    const existing = this.data.moduleStates[moduleId];
    const manifest = getSocialModuleById(moduleId);
    if (!existing || !manifest) return;
    this.data = {
      ...this.data,
      moduleStates: {
        ...this.data.moduleStates,
        [moduleId]: {
          ...existing,
          config: { ...manifest.defaultConfig },
          updatedAt: new Date().toISOString(),
        },
      },
    };
    this.appendAudit('module.config_reset', moduleId);
    await this.persist();
  }

  // ── Presets & Setup Wizard ───────────────────────────────────────────────

  public previewPresetSwitch(presetId: SocialPresetManifest['id']) {
    const preset = getSocialPresetById(presetId) ?? SOCIAL_NETWORK_PRESETS[0]!;
    return buildPresetSwitchPreview(preset, SOCIAL_MODULES_CATALOG, this.data.moduleStates);
  }

  public async applyPreset(
    presetId: SocialPresetManifest['id'],
    options?: { disableUnusedOptional?: boolean }
  ): Promise<{ ok: boolean; activated: string[]; deactivated: string[] }> {
    const preset = getSocialPresetById(presetId);
    if (!preset) return { ok: false, activated: [], deactivated: [] };
    const preview = buildPresetSwitchPreview(preset, SOCIAL_MODULES_CATALOG, this.data.moduleStates);
    const now = new Date().toISOString();
    const nextStates: Record<string, SocialModuleStateRecord> = { ...this.data.moduleStates };
    const activated: string[] = [];
    const deactivated: string[] = [];

    for (const id of preview.plan.activationOrder) {
      const mod = getSocialModuleById(id);
      if (!mod) continue;
      if (!nextStates[id]?.active) {
        activated.push(id);
      }
      nextStates[id] = {
        moduleId: id,
        active: true,
        version: mod.version,
        config: nextStates[id]?.config ?? { ...mod.defaultConfig },
        updatedAt: now,
      };
    }

    if (options?.disableUnusedOptional) {
      for (const id of preview.currentlyActiveOutsidePreset) {
        if (nextStates[id]?.active) {
          nextStates[id] = { ...nextStates[id]!, active: false, updatedAt: now };
          deactivated.push(id);
        }
      }
    }

    this.data = {
      ...this.data,
      activePresetId: preset.id,
      moduleStates: nextStates,
      wizard: {
        ...this.data.wizard,
        selectedPresetId: preset.id,
        registrationPolicy: preset.registrationPolicy,
        defaultVisibility: preset.defaultVisibility,
      },
    };
    this.appendAudit('preset.applied', preset.id);
    this.emitEvent('social.preset.applied', { presetId: preset.id, activated, deactivated });
    await this.persist();
    return { ok: true, activated, deactivated };
  }

  public async updateWizardState(patch: Partial<SocialWizardState>): Promise<void> {
    this.data = {
      ...this.data,
      wizard: { ...this.data.wizard, ...patch },
    };
    await this.persist();
  }

  public async completeWizard(): Promise<{ ok: boolean; presetId: SocialPresetManifest['id'] }> {
    const w = this.data.wizard;
    const plan = buildInstallationPlan(w.selectedModuleIds, SOCIAL_MODULES_CATALOG, this.data.moduleStates);
    const now = new Date().toISOString();
    const nextStates: Record<string, SocialModuleStateRecord> = { ...this.data.moduleStates };
    for (const mod of SOCIAL_MODULES_CATALOG) {
      const shouldEnable = mod.mandatory || plan.activationOrder.includes(mod.id);
      nextStates[mod.id] = {
        moduleId: mod.id,
        active: shouldEnable,
        version: mod.version,
        config: nextStates[mod.id]?.config ?? { ...mod.defaultConfig },
        updatedAt: now,
      };
    }
    this.data = {
      ...this.data,
      activePresetId: w.selectedPresetId,
      moduleStates: nextStates,
      wizard: { ...w, completed: true, approvedAt: now },
    };
    this.appendAudit('wizard.completed', w.selectedPresetId);
    await this.persist();
    return { ok: true, presetId: w.selectedPresetId };
  }

  // ── Profile & Graph Actions ──────────────────────────────────────────────

  public getProfile(profileId: string): SocialProfile | undefined {
    return this.data.profiles.find((p) => p.id === profileId);
  }

  public getActiveProfile(): SocialProfile {
    return (
      this.data.profiles.find((p) => p.id === this.data.activeUserId) ?? this.data.profiles[0]!
    );
  }

  public async updateProfile(
    profileId: string,
    patch: Partial<Pick<SocialProfile, 'displayName' | 'headline' | 'bio' | 'location' | 'website' | 'privacy'>>
  ): Promise<void> {
    this.data = {
      ...this.data,
      profiles: this.data.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              ...patch,
              privacy: patch.privacy ? { ...p.privacy, ...patch.privacy } : p.privacy,
            }
          : p
      ),
    };
    this.emitEvent('social.profile.updated', { profileId });
    await this.persist();
  }

  public isFollowing(targetId: string, actorId = this.data.activeUserId): boolean {
    return (this.data.following[actorId] ?? []).includes(targetId);
  }

  public async toggleFollow(targetId: string): Promise<boolean> {
    const actorId = this.data.activeUserId;
    if (actorId === targetId) return false;
    const current = this.data.following[actorId] ?? [];
    const already = current.includes(targetId);
    const nextList = already ? current.filter((id) => id !== targetId) : [...current, targetId];
    const delta = already ? -1 : 1;

    const notifications = [...this.data.notifications];
    if (!already && this.hasCapability('social.notifications')) {
      const actor = this.getActiveProfile();
      notifications.unshift({
        id: createId('notif'),
        recipientId: targetId,
        actorId,
        type: 'follow',
        summary: `${actor.displayName} started following you.`,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    this.data = {
      ...this.data,
      following: { ...this.data.following, [actorId]: nextList },
      profiles: this.data.profiles.map((p) => {
        if (p.id === targetId) return { ...p, followersCount: Math.max(0, p.followersCount + delta) };
        if (p.id === actorId) return { ...p, followingCount: nextList.length };
        return p;
      }),
      notifications,
    };
    this.emitEvent(
      already ? 'social.relationship.removed' : 'social.relationship.created',
      { actorId, targetId }
    );
    await this.persist();
    return !already;
  }

  public isBlocked(targetId: string, actorId = this.data.activeUserId): boolean {
    return (this.data.blockedIds[actorId] ?? []).includes(targetId);
  }

  public isMuted(targetId: string, actorId = this.data.activeUserId): boolean {
    return (this.data.mutedIds[actorId] ?? []).includes(targetId);
  }

  public async toggleBlock(targetId: string): Promise<boolean> {
    const actorId = this.data.activeUserId;
    if (actorId === targetId) return false;
    const current = this.data.blockedIds[actorId] ?? [];
    const already = current.includes(targetId);
    const next = already ? current.filter((id) => id !== targetId) : [...current, targetId];
    const nextFollowing = already
      ? this.data.following[actorId] ?? []
      : (this.data.following[actorId] ?? []).filter((id) => id !== targetId);

    this.data = {
      ...this.data,
      blockedIds: { ...this.data.blockedIds, [actorId]: next },
      following: { ...this.data.following, [actorId]: nextFollowing },
    };
    this.appendAudit(already ? 'member.unblocked' : 'member.blocked', targetId);
    await this.persist();
    return !already;
  }

  public async toggleMute(targetId: string): Promise<boolean> {
    const actorId = this.data.activeUserId;
    if (actorId === targetId) return false;
    const current = this.data.mutedIds[actorId] ?? [];
    const already = current.includes(targetId);
    const next = already ? current.filter((id) => id !== targetId) : [...current, targetId];
    this.data = {
      ...this.data,
      mutedIds: { ...this.data.mutedIds, [actorId]: next },
    };
    await this.persist();
    return !already;
  }

  // ── Publishing, Feed & Interactions ──────────────────────────────────────

  public async publishPost(input: {
    body: string;
    visibility?: SocialVisibility;
    communityId?: string;
    mediaUrl?: string;
    mediaAlt?: string;
    pollQuestion?: string;
    pollOptions?: string[];
  }): Promise<{ ok: boolean; post?: SocialPost; error?: string }> {
    const trimmed = input.body.trim();
    if (!trimmed) return { ok: false, error: 'Write something before publishing.' };
    if (trimmed.length > 2000) return { ok: false, error: 'Posts must be 2,000 characters or fewer.' };

    const cleanOptions = (input.pollOptions ?? []).map((o) => o.trim()).filter(Boolean);
    const post: SocialPost = {
      id: createId('post'),
      authorId: this.data.activeUserId,
      communityId: input.communityId || undefined,
      body: trimmed,
      mediaUrl: input.mediaUrl?.trim() || undefined,
      mediaAlt: input.mediaAlt?.trim() || (input.mediaUrl ? 'Attached post media' : undefined),
      mediaKind: input.mediaUrl?.trim() ? 'image' : undefined,
      poll:
        input.pollQuestion?.trim() && cleanOptions.length >= 2
          ? {
              question: input.pollQuestion.trim(),
              options: cleanOptions.slice(0, 4).map((label, idx) => ({
                id: `opt-${idx + 1}`,
                label,
                voterIds: [],
              })),
            }
          : undefined,
      hashtags: extractHashtags(trimmed),
      mentions: extractMentions(trimmed),
      visibility: input.visibility ?? this.getSettings().defaultPostVisibility ?? 'public',
      createdAt: new Date().toISOString(),
      reactions: { like: [], celebrate: [], insightful: [], support: [] },
      reposts: [],
      bookmarks: [],
      shareCount: 0,
    };

    this.data = {
      ...this.data,
      posts: [post, ...this.data.posts],
    };
    this.emitEvent('social.post.published', { postId: post.id, authorId: post.authorId });
    await this.persist();
    return { ok: true, post };
  }

  public async deletePost(postId: string): Promise<void> {
    this.data = {
      ...this.data,
      posts: this.data.posts.filter((p) => p.id !== postId),
      comments: this.data.comments.filter((c) => c.postId !== postId),
    };
    this.emitEvent('social.post.deleted', { postId });
    await this.persist();
  }

  public async toggleReaction(postId: string, reaction: SocialReactionType): Promise<void> {
    const actorId = this.data.activeUserId;
    let targetAuthor: string | undefined;
    const posts = this.data.posts.map((p) => {
      if (p.id !== postId) return p;
      targetAuthor = p.authorId;
      const list = p.reactions[reaction] ?? [];
      const exists = list.includes(actorId);
      return {
        ...p,
        reactions: {
          ...p.reactions,
          [reaction]: exists ? list.filter((id) => id !== actorId) : [...list, actorId],
        },
      };
    });

    const notifications = [...this.data.notifications];
    if (targetAuthor && targetAuthor !== actorId && this.hasCapability('social.notifications')) {
      const actor = this.getActiveProfile();
      notifications.unshift({
        id: createId('notif'),
        recipientId: targetAuthor,
        actorId,
        type: 'like',
        summary: `${actor.displayName} reacted (${reaction}) to your post.`,
        targetId: postId,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    this.data = { ...this.data, posts, notifications };
    this.emitEvent('social.reaction.toggled', { postId, reaction, actorId });
    await this.persist();
  }

  public async toggleRepost(postId: string): Promise<void> {
    const actorId = this.data.activeUserId;
    this.data = {
      ...this.data,
      posts: this.data.posts.map((p) => {
        if (p.id !== postId) return p;
        const exists = p.reposts.includes(actorId);
        return {
          ...p,
          reposts: exists ? p.reposts.filter((id) => id !== actorId) : [...p.reposts, actorId],
        };
      }),
    };
    await this.persist();
  }

  public async toggleBookmark(postId: string): Promise<void> {
    const actorId = this.data.activeUserId;
    this.data = {
      ...this.data,
      posts: this.data.posts.map((p) => {
        if (p.id !== postId) return p;
        const exists = p.bookmarks.includes(actorId);
        return {
          ...p,
          bookmarks: exists ? p.bookmarks.filter((id) => id !== actorId) : [...p.bookmarks, actorId],
        };
      }),
    };
    await this.persist();
  }

  public async votePoll(postId: string, optionId: string): Promise<void> {
    const actorId = this.data.activeUserId;
    this.data = {
      ...this.data,
      posts: this.data.posts.map((p) => {
        if (p.id !== postId || !p.poll) return p;
        return {
          ...p,
          poll: {
            ...p.poll,
            options: p.poll.options.map((opt) => {
              const cleaned = opt.voterIds.filter((id) => id !== actorId);
              return opt.id === optionId ? { ...opt, voterIds: [...cleaned, actorId] } : { ...opt, voterIds: cleaned };
            }),
          },
        };
      }),
    };
    await this.persist();
  }

  public async addComment(postId: string, body: string, parentId?: string): Promise<void> {
    const trimmed = body.trim();
    if (!trimmed) return;
    const actorId = this.data.activeUserId;
    const comment = {
      id: createId('cmt'),
      postId,
      authorId: actorId,
      parentId,
      body: trimmed,
      createdAt: new Date().toISOString(),
      likes: [],
    };
    const post = this.data.posts.find((p) => p.id === postId);
    const notifications = [...this.data.notifications];
    if (post && post.authorId !== actorId && this.hasCapability('social.notifications')) {
      const actor = this.getActiveProfile();
      notifications.unshift({
        id: createId('notif'),
        recipientId: post.authorId,
        actorId,
        type: 'comment',
        summary: `${actor.displayName} commented on your post.`,
        targetId: postId,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    this.data = {
      ...this.data,
      comments: [...this.data.comments, comment],
      notifications,
    };
    this.emitEvent('social.comment.created', { postId, commentId: comment.id });
    await this.persist();
  }

  public async recordShare(postId: string): Promise<void> {
    this.data = {
      ...this.data,
      posts: this.data.posts.map((p) =>
        p.id === postId ? { ...p, shareCount: p.shareCount + 1 } : p
      ),
    };
    await this.persist();
  }

  // ── Stories ──────────────────────────────────────────────────────────────

  public async publishStory(caption: string, mediaUrl: string): Promise<void> {
    const trimmed = caption.trim();
    if (!trimmed) return;
    const now = Date.now();
    this.data = {
      ...this.data,
      stories: [
        {
          id: createId('story'),
          authorId: this.data.activeUserId,
          mediaUrl: mediaUrl || '/assets/images/social_cover_studio.jpg',
          caption: trimmed,
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 86_400_000).toISOString(),
          viewerIds: [],
          reactions: [],
          visibility: 'public',
        },
        ...this.data.stories,
      ],
    };
    this.emitEvent('social.story.published', { authorId: this.data.activeUserId });
    await this.persist();
  }

  public async markStoryViewed(storyId: string): Promise<void> {
    const actorId = this.data.activeUserId;
    this.data = {
      ...this.data,
      stories: this.data.stories.map((s) =>
        s.id === storyId && !s.viewerIds.includes(actorId)
          ? { ...s, viewerIds: [...s.viewerIds, actorId] }
          : s
      ),
    };
    await this.persist();
  }

  // ── Direct & Group Messaging ─────────────────────────────────────────────

  public async sendMessage(conversationId: string, body: string): Promise<{ ok: boolean; error?: string }> {
    const trimmed = body.trim();
    if (!trimmed) return { ok: false, error: 'Message cannot be empty.' };
    const conv = this.data.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, error: 'Conversation not found.' };

    const actorId = this.data.activeUserId;
    const blockedOther = conv.participantIds.find(
      (id) => id !== actorId && this.isBlocked(id, actorId)
    );
    if (!conv.isGroup && blockedOther) {
      return { ok: false, error: 'Unblock this member before sending messages.' };
    }

    const now = new Date().toISOString();
    const message = {
      id: createId('msg'),
      conversationId,
      senderId: actorId,
      body: trimmed,
      createdAt: now,
      readBy: [actorId],
    };

    this.data = {
      ...this.data,
      messages: [...this.data.messages, message],
      conversations: this.data.conversations.map((c) =>
        c.id === conversationId ? { ...c, updatedAt: now } : c
      ),
    };
    this.emitEvent('social.message.created', { conversationId, messageId: message.id });
    await this.persist();
    return { ok: true };
  }

  public async startDirectConversation(targetId: string): Promise<string> {
    const actorId = this.data.activeUserId;
    const existing = this.data.conversations.find(
      (c) => !c.isGroup && c.participantIds.includes(actorId) && c.participantIds.includes(targetId)
    );
    if (existing) return existing.id;
    const id = createId('conv');
    this.data = {
      ...this.data,
      conversations: [
        {
          id,
          isGroup: false,
          participantIds: [actorId, targetId],
          updatedAt: new Date().toISOString(),
        },
        ...this.data.conversations,
      ],
    };
    await this.persist();
    return id;
  }

  public async markConversationRead(conversationId: string): Promise<void> {
    const actorId = this.data.activeUserId;
    let changed = false;
    const messages = this.data.messages.map((m) => {
      if (m.conversationId === conversationId && !m.readBy.includes(actorId)) {
        changed = true;
        return { ...m, readBy: [...m.readBy, actorId] };
      }
      return m;
    });
    if (!changed) return;
    this.data = { ...this.data, messages };
    await this.persist();
  }

  // ── Communities ──────────────────────────────────────────────────────────

  public async toggleJoinCommunity(communityId: string): Promise<boolean> {
    const actorId = this.data.activeUserId;
    let joined = false;
    this.data = {
      ...this.data,
      communities: this.data.communities.map((c) => {
        if (c.id !== communityId) return c;
        const member = c.memberIds.includes(actorId);
        joined = !member;
        return {
          ...c,
          memberIds: member
            ? c.memberIds.filter((id) => id !== actorId)
            : [...c.memberIds, actorId],
        };
      }),
    };
    if (joined) this.emitEvent('social.community.joined', { communityId, actorId });
    await this.persist();
    return joined;
  }

  public async createCommunity(input: {
    name: string;
    category: string;
    description: string;
    visibility: 'public' | 'private' | 'restricted';
  }): Promise<{ ok: boolean; community?: SocialCommunity; error?: string }> {
    const name = input.name.trim();
    if (!name) return { ok: false, error: 'Community name is required.' };
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || createId('comm');
    const community: SocialCommunity = {
      id: createId('comm'),
      slug,
      name,
      category: input.category.trim() || 'General',
      description: input.description.trim() || 'Member-led discussion group.',
      coverUrl: '/assets/images/media_architecture_concrete.jpg',
      visibility: input.visibility,
      rules: ['Be respectful and stay on topic.'],
      memberIds: [this.data.activeUserId],
      moderatorIds: [this.data.activeUserId],
      createdAt: new Date().toISOString(),
    };
    this.data = {
      ...this.data,
      communities: [community, ...this.data.communities],
    };
    this.emitEvent('social.community.created', { communityId: community.id });
    await this.persist();
    return { ok: true, community };
  }

  // ── Events ───────────────────────────────────────────────────────────────

  public async setEventRsvp(eventId: string, status: SocialRsvpStatus): Promise<void> {
    const actorId = this.data.activeUserId;
    this.data = {
      ...this.data,
      events: this.data.events.map((e) =>
        e.id === eventId ? { ...e, rsvps: { ...e.rsvps, [actorId]: status } } : e
      ),
    };
    this.emitEvent('social.event.rsvp', { eventId, actorId, status });
    await this.persist();
  }

  public async createEvent(input: {
    title: string;
    description: string;
    location: string;
    isOnline: boolean;
    startsAt: string;
    communityId?: string;
  }): Promise<{ ok: boolean; event?: SocialEvent; error?: string }> {
    const title = input.title.trim();
    if (!title) return { ok: false, error: 'Event title is required.' };
    const event: SocialEvent = {
      id: createId('evt'),
      title,
      description: input.description.trim() || 'Community gathering.',
      location: input.location.trim() || (input.isOnline ? 'Online Stream' : 'TBD'),
      isOnline: input.isOnline,
      startsAt: input.startsAt || new Date(Date.now() + 7 * 86_400_000).toISOString(),
      communityId: input.communityId || undefined,
      hostId: this.data.activeUserId,
      coverUrl: '/assets/images/hero_editorial_studio.jpg',
      rsvps: { [this.data.activeUserId]: 'going' },
      createdAt: new Date().toISOString(),
    };
    this.data = {
      ...this.data,
      events: [event, ...this.data.events],
    };
    this.emitEvent('social.event.published', { eventId: event.id });
    await this.persist();
    return { ok: true, event };
  }

  // ── Notifications ────────────────────────────────────────────────────────

  public async markNotificationRead(notificationId: string): Promise<void> {
    this.data = {
      ...this.data,
      notifications: this.data.notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    };
    await this.persist();
  }

  public async markAllNotificationsRead(): Promise<void> {
    const actorId = this.data.activeUserId;
    this.data = {
      ...this.data,
      notifications: this.data.notifications.map((n) =>
        n.recipientId === actorId ? { ...n, read: true } : n
      ),
    };
    await this.persist();
  }

  // ── Reporting, Moderation & Compliance ───────────────────────────────────

  public async submitReport(input: {
    targetType: 'post' | 'comment' | 'profile';
    targetId: string;
    reason: string;
    details?: string;
  }): Promise<SocialReport> {
    const report: SocialReport = {
      id: createId('rep'),
      reporterId: this.data.activeUserId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason.trim() || 'Community guideline review',
      details: input.details?.trim() ?? '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.data = {
      ...this.data,
      reports: [report, ...this.data.reports],
      posts:
        input.targetType === 'post'
          ? this.data.posts.map((p) => (p.id === input.targetId ? { ...p, flagged: true } : p))
          : this.data.posts,
    };
    this.emitEvent('social.report.created', { reportId: report.id, targetId: report.targetId });
    await this.persist();
    return report;
  }

  public async resolveReport(
    reportId: string,
    decision: Exclude<SocialReportStatus, 'pending'>,
    note?: string
  ): Promise<void> {
    const report = this.data.reports.find((r) => r.id === reportId);
    if (!report) return;
    const now = new Date().toISOString();

    this.data = {
      ...this.data,
      reports: this.data.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: decision,
              resolvedAt: now,
              resolvedBy: this.data.activeUserId,
              resolutionNote: note?.trim() || undefined,
            }
          : r
      ),
      posts:
        report.targetType === 'post'
          ? this.data.posts.map((p) => {
              if (p.id !== report.targetId) return p;
              if (decision === 'removed') return { ...p, removed: true, flagged: true };
              return { ...p, flagged: false };
            })
          : this.data.posts,
    };
    this.appendAudit(`moderation.${decision}`, `${report.targetType}:${report.targetId}`);
    this.emitEvent('social.moderation.resolved', { reportId, decision });
    await this.persist();
  }

  public exportMemberDataJson(): string {
    const userId = this.data.activeUserId;
    const payload = {
      exportedAt: new Date().toISOString(),
      network: this.getSettings().networkName,
      profile: this.getActiveProfile(),
      following: this.data.following[userId] ?? [],
      posts: this.data.posts.filter((p) => p.authorId === userId),
      comments: this.data.comments.filter((c) => c.authorId === userId),
      communities: this.data.communities.filter((c) => c.memberIds.includes(userId)),
      notifications: this.data.notifications.filter((n) => n.recipientId === userId),
    };
    return JSON.stringify(payload, null, 2);
  }
}

export function filterVisiblePosts(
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
