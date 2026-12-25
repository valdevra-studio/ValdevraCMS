import React, { useSyncExternalStore } from 'react';
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  Layers,
  LayoutDashboard,
  MessageSquare,
  ShieldCheck,
  Users,
} from '@/src/valdevra/iconsReact';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import {
  resolveScopedDashboardPath,
  resolveScopedPluginPath,
} from '@/src/valdevra/navigationScope';
import {
  SOCIAL_MASTER_PLUGIN_ID,
  SOCIAL_MASTER_VERSION,
  valdevraSocialMasterManifest,
} from './manifest';
import {
  SOCIAL_MASTER_DEFAULTS,
  socialMasterSettingsConfig,
  type SocialMasterSettings,
} from './settings';
import { SocialMasterController } from './core/socialController';
import { SOCIAL_NETWORK_PRESETS } from './core/presets';
import {
  SocialMasterDashboardWidget,
  SocialMasterWorkspace,
} from './components/SocialMasterWorkspace';

export {
  SOCIAL_MASTER_PLUGIN_ID,
  SOCIAL_MASTER_VERSION,
  SOCIAL_MASTER_DEFAULTS,
  valdevraSocialMasterManifest,
  socialMasterSettingsConfig,
  SocialMasterController,
};
export { SOCIAL_MODULES_CATALOG, getSocialModuleById, getSocialModuleCategories } from './modules/catalog';
export { SOCIAL_NETWORK_PRESETS, getSocialPresetById } from './core/presets';
export type { SocialMasterSettings };

const controllerMap = new WeakMap<object, SocialMasterController>();

function resolveController(
  api: ValdevraPluginAPI,
  getSettings: () => SocialMasterSettings
): SocialMasterController {
  let ctrl = controllerMap.get(api);
  if (!ctrl) {
    ctrl = new SocialMasterController(api, getSettings);
    controllerMap.set(api, ctrl);
  }
  return ctrl;
}

function SocialPublicHubRoute({ controller }: { controller: SocialMasterController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const preset = SOCIAL_NETWORK_PRESETS.find((p) => p.id === snap.activePresetId);
  const recentPosts = snap.posts.filter((p) => !p.removed).slice(0, 4);

  return (
    <main className="min-h-screen bg-[#F7F8FA] text-[#111827]">
      <div className="mx-auto max-w-4xl px-6 py-12 space-y-10">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-widest text-slate-500">
              {preset?.name ?? 'General Social Network'} · {snap.activeModuleCount} Active Modules
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              {snap.wizard.networkName || 'Valdevra Commons'}
            </h1>
            <p className="max-w-xl text-sm text-slate-600">
              {snap.wizard.networkTagline ||
                'Independent social network powered by the Valdevra Social Network Master plugin.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateValdevra(resolveScopedDashboardPath())}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => navigateValdevra('/?previewTheme=valdevra-social-network')}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <span>Open Social Theme</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                navigateValdevra(
                  resolveScopedPluginPath(SOCIAL_MASTER_PLUGIN_ID, 'social-master-workspace', '/admin/social-master')
                )
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>Admin Console</span>
            </button>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Published Posts</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {snap.metrics.postsCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Communities</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {snap.communities.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Upcoming Events</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {snap.events.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Capabilities Live</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {snap.capabilities.filter((c) => c.available).length}
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Community Dispatches</h2>
            <button
              type="button"
              onClick={() => navigateValdevra('/?previewTheme=valdevra-social-network')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap cursor-pointer"
            >
              <span>Enter full feed</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-3">
            {recentPosts.map((post) => {
              const author = snap.profiles.find((p) => p.id === post.authorId);
              const totalReactions = Object.values(post.reactions).reduce(
                (acc, list) => acc + list.length,
                0
              );
              const commentCount = snap.comments.filter((c) => c.postId === post.id).length;
              return (
                <article
                  key={post.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">
                      {author?.displayName ?? 'Member'} · @{author?.handle ?? 'member'}
                    </span>
                    <span className="capitalize">{post.visibility}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-700">{post.body}</p>
                  <div className="flex items-center gap-5 pt-1 text-xs text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {totalReactions} reactions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      {commentCount} comments
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Contract v1.0.0 · Data preservation enabled
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {snap.events.length} scheduled events
          </span>
        </footer>
      </div>
    </main>
  );
}

export const valdevraSocialMasterPlugin = defineValdevraPlugin<SocialMasterSettings>({
  manifest: valdevraSocialMasterManifest,
  settings: socialMasterSettingsConfig,
  onActivate: async (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    await controller.hydrate();
  },
  onDeactivate: async (api) => {
    const controller = controllerMap.get(api);
    if (controller) {
      await controller.shutdown();
    }
  },
  services: (api, ctx) => ({
    'social-master:core': resolveController(api, ctx.getSettings),
  }),
  adminRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'social-master-workspace',
        path: '/admin/social-master',
        title: 'Social Network Master',
        priority: 10,
        Component: () => <SocialMasterWorkspace controller={controller} />,
      },
    ];
  },
  publicRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'social-network-public-hub',
        path: '/social',
        title: 'Social Network',
        priority: 10,
        Component: () => <SocialPublicHubRoute controller={controller} />,
      },
    ];
  },
  adminMenus: [
    {
      id: 'social-network-master',
      label: 'Social Network',
      path: '/admin/social-master',
      group: 'Extensions',
      icon: 'Users',
      order: 12,
    },
  ],
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'admin.dashboard.widgets',
        priority: 9,
        Component: () => <SocialMasterDashboardWidget controller={controller} />,
      },
    ];
  },
  commands: () => [
    {
      id: 'open-social-network-master',
      label: 'Open Social Network Master Console',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath(SOCIAL_MASTER_PLUGIN_ID, 'social-master-workspace', '/admin/social-master')
        ),
    },
    {
      id: 'preview-social-network-theme',
      label: 'Preview Valdevra Social Network Theme',
      group: 'Extensions',
      action: () => navigateValdevra('/?previewTheme=valdevra-social-network'),
    },
  ],
});

export default valdevraSocialMasterPlugin;
