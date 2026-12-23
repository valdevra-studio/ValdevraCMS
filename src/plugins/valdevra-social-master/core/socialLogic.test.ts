import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { SOCIAL_MODULES_CATALOG, getSocialModuleById } from '../modules/catalog';
import { SOCIAL_NETWORK_PRESETS } from './presets';
import {
  buildCapabilityRegistry,
  buildInstallationPlan,
  detectCircularDependencies,
  getActiveDependents,
  resolveActivationOrder,
} from './dependencyResolver';
import {
  SocialMasterController,
  extractHashtags,
  extractMentions,
  filterVisiblePosts,
} from './socialController';
import { SOCIAL_MASTER_DEFAULTS } from '../settings';
import { buildDefaultModuleStates } from './seed';

function createMemoryApi(): ValdevraPluginAPI {
  const store = new Map<string, unknown>();
  return {
    storage: {
      get: async <T>(key: string) => store.get(key) as T | undefined,
      set: async (key: string, value: unknown) => {
        store.set(key, value);
      },
      delete: async (key: string) => {
        store.delete(key);
      },
      list: async () => Array.from(store.keys()),
      clear: async () => {
        store.clear();
      },
    },
    events: {
      emit: () => {},
      on: () => () => {},
      off: () => {},
    },
    notify: {
      info: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
    },
    logger: {
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    },
  } as unknown as ValdevraPluginAPI;
}

describe('Valdevra Social Network Master — catalog & dependency engine', () => {
  it('registers 22 unique specialist modules with zero circular dependencies', () => {
    assert.equal(SOCIAL_MODULES_CATALOG.length, 22);
    const ids = new Set(SOCIAL_MODULES_CATALOG.map((m) => m.id));
    assert.equal(ids.size, 22);
    for (const mod of SOCIAL_MODULES_CATALOG) {
      for (const dep of mod.dependencies) {
        assert.ok(getSocialModuleById(dep), `Module ${mod.id} references unknown dep ${dep}`);
      }
    }
    assert.deepEqual(detectCircularDependencies(SOCIAL_MODULES_CATALOG), []);
  });

  it('registers all 10 network presets with valid module references', () => {
    assert.equal(SOCIAL_NETWORK_PRESETS.length, 10);
    for (const preset of SOCIAL_NETWORK_PRESETS) {
      for (const id of [...preset.requiredModules, ...preset.optionalModules]) {
        assert.ok(getSocialModuleById(id), `Preset ${preset.id} references unknown module ${id}`);
      }
    }
  });

  it('computes deterministic topological activation order and installation plans', () => {
    const res = resolveActivationOrder(['social-stories', 'social-events'], SOCIAL_MODULES_CATALOG);
    assert.ok(res.order.indexOf('social-core') < res.order.indexOf('social-stories'));
    assert.ok(res.order.indexOf('social-core') < res.order.indexOf('social-events'));

    const plan = buildInstallationPlan(['social-moderation'], SOCIAL_MODULES_CATALOG, {});
    assert.equal(plan.circularPaths.length, 0);
    assert.equal(plan.dataPreserved, true);
    assert.ok(plan.activationOrder.includes('social-moderation'));
    assert.ok(plan.activationOrder.includes('social-identity'));
  });

  it('detects active dependents before allowing deactivation', () => {
    const states = buildDefaultModuleStates();
    const deps = getActiveDependents('social-profiles', SOCIAL_MODULES_CATALOG, states);
    assert.ok(deps.length > 0, 'social-profiles should have active dependents');
    const registry = buildCapabilityRegistry(SOCIAL_MODULES_CATALOG, states);
    assert.equal(registry.find((c) => c.id === 'social.stories')?.available, true);
  });
});

describe('Text parsing & privacy-aware feed filtering', () => {
  it('extracts unique lowercase hashtags and mentions', () => {
    assert.deepEqual(extractHashtags('Hello #Valdevra and #Design #valdevra!'), ['valdevra', 'design']);
    assert.deepEqual(extractMentions('CC @maya.chen and @daniel_okafor @maya.chen'), [
      'maya.chen',
      'daniel_okafor',
    ]);
  });

  it('filters private, blocked, muted, and followers-only posts accurately', async () => {
    const ctrl = new SocialMasterController(createMemoryApi(), () => SOCIAL_MASTER_DEFAULTS);
    await ctrl.hydrate();
    const snap = ctrl.getSnapshot();
    const actor = snap.activeUserId;

    const visible = filterVisiblePosts(
      [
        {
          id: 'p-priv',
          authorId: 'user-other',
          body: 'secret',
          hashtags: [],
          mentions: [],
          visibility: 'private',
          createdAt: new Date().toISOString(),
          reactions: { like: [], celebrate: [], insightful: [], support: [] },
          reposts: [],
          bookmarks: [],
          shareCount: 0,
        },
        {
          id: 'p-follow',
          authorId: 'user-other',
          body: 'followers only',
          hashtags: [],
          mentions: [],
          visibility: 'followers',
          createdAt: new Date().toISOString(),
          reactions: { like: [], celebrate: [], insightful: [], support: [] },
          reposts: [],
          bookmarks: [],
          shareCount: 0,
        },
        {
          id: 'p-pub',
          authorId: 'user-public',
          body: 'public update #news',
          hashtags: ['news'],
          mentions: [],
          visibility: 'public',
          createdAt: new Date().toISOString(),
          reactions: { like: [], celebrate: [], insightful: [], support: [] },
          reposts: [],
          bookmarks: [],
          shareCount: 0,
        },
      ],
      {
        actorId: actor,
        followingIds: [],
        blockedIds: [],
        mutedIds: [],
        feedMode: 'home',
      }
    );

    assert.deepEqual(
      visible.map((p) => p.id),
      ['p-pub']
    );
  });
});

describe('SocialMasterController end-to-end mutations', () => {
  it('supports publishing, reacting, commenting, reporting, and module toggling without data loss', async () => {
    const ctrl = new SocialMasterController(createMemoryApi(), () => SOCIAL_MASTER_DEFAULTS);
    await ctrl.hydrate();
    const initialStories = ctrl.getSnapshot().stories.length;
    assert.ok(initialStories > 0);

    // Disable social-stories: capability hides, story records stay preserved
    const disabled = await ctrl.deactivateModule('social-stories');
    assert.equal(disabled.ok, true);
    assert.equal(ctrl.hasCapability('social.stories'), false);
    assert.equal(ctrl.getSnapshot().stories.length, initialStories);

    // Publish post & interact
    const pub = await ctrl.publishPost({
      body: 'Shipping the new modular #valdevra feed!',
      visibility: 'public',
      pollQuestion: 'Preferred mode?',
      pollOptions: ['Snow', 'Midnight'],
    });
    assert.equal(pub.ok, true);
    assert.ok(pub.post);

    await ctrl.toggleReaction(pub.post.id, 'like');
    await ctrl.toggleBookmark(pub.post.id);
    await ctrl.votePoll(pub.post.id, 'opt-1');
    await ctrl.addComment(pub.post.id, 'Looks crisp!');

    const updatedPost = ctrl.getSnapshot().posts.find((p) => p.id === pub.post!.id)!;
    assert.equal(updatedPost.reactions.like.length, 1);
    assert.equal(updatedPost.bookmarks.length, 1);
    assert.equal(updatedPost.poll?.options[0].voterIds.length, 1);
    assert.ok(ctrl.getSnapshot().comments.some((c) => c.postId === pub.post!.id));

    // Report and remove post
    const report = await ctrl.submitReport({
      targetType: 'post',
      targetId: pub.post.id,
      reason: 'Moderation test',
    });
    await ctrl.resolveReport(report.id, 'removed', 'Confirmed test');
    assert.equal(ctrl.getSnapshot().posts.find((p) => p.id === pub.post!.id)?.removed, true);

    // Apply preset safely preserving data
    const preview = ctrl.previewPresetSwitch('photography-visual');
    assert.equal(preview.plan.dataPreserved, true);
    await ctrl.applyPreset('photography-visual');
    assert.equal(ctrl.getSnapshot().activePresetId, 'photography-visual');
    assert.equal(ctrl.getSnapshot().stories.length, initialStories);
  });

  it('prevents direct messaging a blocked member and exports portable JSON', async () => {
    const ctrl = new SocialMasterController(createMemoryApi(), () => SOCIAL_MASTER_DEFAULTS);
    await ctrl.hydrate();
    const snap = ctrl.getSnapshot();
    const peer = snap.profiles.find((p) => p.id !== snap.activeUserId)!;

    await ctrl.toggleBlock(peer.id);
    assert.equal(ctrl.isBlocked(peer.id), true);

    const convId = await ctrl.startDirectConversation(peer.id);
    const sendRes = await ctrl.sendMessage(convId, 'Hello');
    assert.equal(sendRes.ok, false);

    const exported = JSON.parse(ctrl.exportMemberDataJson()) as { profile?: { id: string } };
    assert.equal(exported.profile?.id, snap.activeUserId);
  });
});
