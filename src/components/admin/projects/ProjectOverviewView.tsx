import React from 'react';
import {
  Activity,
  ArrowRight,
  Database,
  ExternalLink,
  Files,
  Globe,
  Image as ImageIcon,
  Lock,
  Navigation,
  Palette,
  Puzzle,
  Server,
  Settings,
  Users,
} from '@/src/valdevra/iconsReact';
import {
  buildProjectPublicUrl,
  defaultBlueprintRegistry,
} from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

interface ProjectOverviewViewProps {
  projectId: string;
}

export function ProjectOverviewView({ projectId }: ProjectOverviewViewProps) {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  if (!kernel || !snapshot) return null;

  const project = (snapshot.projects ?? []).find((p) => p.id === projectId);
  if (!project) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 space-y-3">
        <h1 className="text-lg font-bold">Project Not Found</h1>
        <p className="text-xs text-slate-600">
          No project with identifier <code className="font-mono">{projectId}</code> exists.
        </p>
        <button
          type="button"
          onClick={() => router.push(cmsRoutes.projects())}
          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Back to Projects
        </button>
      </div>
    );
  }

  const bucket = snapshot.projectData?.[project.id];
  const primaryRootDomain = snapshot.primaryRootDomain ?? 'domain.com';
  const publicUrl = buildProjectPublicUrl(project, primaryRootDomain);
  const blueprint = defaultBlueprintRegistry.get(project.blueprintId);
  const deployments = snapshot.projectDeployments?.[project.id] ?? [];
  const members = (snapshot.projectMembers ?? []).filter((m) => m.projectId === project.id);

  const quickModules = [
    { label: 'Content Studio', desc: `${bucket?.entries.length ?? 0} entries`, icon: Files, href: cmsRoutes.projectContent(project.id) },
    { label: 'Media Library', desc: `${bucket?.media.length ?? 0} assets`, icon: ImageIcon, href: cmsRoutes.projectMedia(project.id) },
    { label: 'Navigation Menus', desc: `${bucket?.menus.length ?? 0} menus`, icon: Navigation, href: cmsRoutes.projectMenus(project.id) },
    { label: 'Themes', desc: bucket?.activeThemeId ?? 'valdevra-core-theme', icon: Palette, href: cmsRoutes.projectThemes(project.id) },
    { label: 'Plugins', desc: `${bucket?.enabledPlugins.length ?? 0} enabled`, icon: Puzzle, href: cmsRoutes.projectPlugins(project.id) },
    { label: 'MULTI-DATABASE', desc: 'Providers, routing & backups', icon: Database, href: cmsRoutes.projectDatabases(project.id) },
    { label: 'Domains & DNS', desc: `${project.domains.length} mapped`, icon: Globe, href: cmsRoutes.projectSection(project.id, 'domains') },
    { label: 'Deployments', desc: `${deployments.length} releases`, icon: Server, href: cmsRoutes.projectSection(project.id, 'deployments') },
    { label: 'Backups', desc: 'Isolated snapshots', icon: Database, href: cmsRoutes.projectSection(project.id, 'backups') },
    { label: 'Users & Roles', desc: `${members.length} members`, icon: Users, href: cmsRoutes.projectSection(project.id, 'users') },
    { label: 'Settings', desc: 'Config & root routing', icon: Settings, href: cmsRoutes.projectSection(project.id, 'settings') },
  ];

  return (
    <div className="space-y-6">
      <section
        className="rounded-2xl border p-5 sm:p-6"
        style={{
          borderColor: 'var(--dash-border, #e2e8f0)',
          backgroundColor: 'var(--dash-surface-bg, #ffffff)',
        }}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {project.isRootProject ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  <Lock className="h-3 w-3" />
                  Protected Root Project
                </span>
              ) : (
                <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                  {project.domainStrategy} Project
                </span>
              )}
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                {project.status}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
            <p className="max-w-2xl text-xs opacity-75">{project.description}</p>
            <div className="flex flex-wrap gap-4 text-xs pt-1">
              <span>
                <span className="opacity-60">Public URL: </span>
                <span className="font-mono font-semibold">{publicUrl}</span>
              </span>
              <span>
                <span className="opacity-60">Blueprint: </span>
                <span className="font-medium">{blueprint?.name ?? project.blueprintId}</span>
              </span>
              <span>
                <span className="opacity-60">Isolation: </span>
                <span className="font-medium">{project.isolationStrategy}</span>
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => router.push(resolveProjectPreviewHref(project))}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
              style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Live Site
            </button>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectContent(project.id))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Open Content Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.href}
              type="button"
              onClick={() => router.push(mod.href)}
              className="flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition hover:border-indigo-400/70 cursor-pointer"
              style={{
                borderColor: 'var(--dash-border, #e2e8f0)',
                backgroundColor: 'var(--dash-surface-bg, #ffffff)',
              }}
            >
              <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 w-full">
                <p className="truncate text-xs font-bold">{mod.label}</p>
                <p className="mt-0.5 truncate text-[11px] opacity-65">{mod.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Environments & Latest Deployments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Environments</h2>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectSection(project.id, 'environments'))}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Configure
            </button>
          </div>
          <div className="space-y-2">
            {project.environments.map((env) => (
              <div
                key={env.name}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: 'var(--dash-border, #e2e8f0)',
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                }}
              >
                <div className="min-w-0">
                  <p className="font-semibold capitalize">{env.name}</p>
                  <p className="truncate font-mono text-[10px] opacity-65">{env.domain}</p>
                </div>
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                  {env.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 opacity-70" />
              <h2 className="text-sm font-bold">Recent Deployments</h2>
            </div>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projectSection(project.id, 'deployments'))}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              Deploy
            </button>
          </div>
          {deployments.length === 0 ? (
            <p className="text-xs opacity-65">No deployments recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {deployments.slice(0, 4).map((dep) => (
                <div
                  key={dep.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
                >
                  <div>
                    <p className="font-semibold">
                      v{dep.version} · <span className="capitalize">{dep.environment}</span>
                    </p>
                    <p className="font-mono text-[10px] opacity-60">
                      {dep.provider} · {new Date(dep.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                    {dep.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
