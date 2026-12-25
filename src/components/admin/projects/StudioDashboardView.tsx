import React from 'react';
import {
  Activity,
  ArrowRight,
  ExternalLink,
  Globe,
  Layers,
  Lock,
  Package,
  Plus,
  Puzzle,
  Server,
  ShieldCheck,
  Users,
} from '@/src/valdevra/iconsReact';
import {
  buildProjectPublicUrl,
  defaultBlueprintRegistry,
} from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { AI_WEB_BUILDER_PRO_THEME_ID } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/manifest';
import { StudioHomeWorkspace } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/components/StudioHomeWorkspace';

export function StudioDashboardView() {
  const router = useValdevraRouter();
  const { kernel, snapshot, previewDashboardThemeId } = useValdevraStore();
  if (!kernel || !snapshot) return null;

  const effectiveDashId = snapshot.safeMode
    ? 'dashboard-classic-cms'
    : (previewDashboardThemeId ?? snapshot.activeDashboardThemeId);
  if (effectiveDashId === AI_WEB_BUILDER_PRO_THEME_ID) {
    return <StudioHomeWorkspace />;
  }

  const projects = snapshot.projects ?? [];
  const rootProject =
    projects.find((p) => p.id === snapshot.rootProjectId) ??
    projects.find((p) => p.isRootProject) ??
    projects[0];
  const rootBucket = rootProject ? snapshot.projectData?.[rootProject.id] : undefined;
  const primaryRootDomain = snapshot.primaryRootDomain ?? 'domain.com';

  const totalDomains = projects.reduce((acc, p) => acc + p.domains.length, 0);
  const blueprintCount = defaultBlueprintRegistry.list().length;
  const activeCount = projects.filter((p) => p.status === 'active').length;
  const catalogPlugins = kernel.getPluginCatalog().length;
  const catalogThemes = kernel.getThemeCatalog().length;
  const recentAudit = (snapshot.projectAuditLog ?? []).slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest opacity-60">
            Valdevra Studio Control Center
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Platform Overview</h1>
          <p className="mt-1 text-sm opacity-75">
            Central studio for managing isolated projects, root-domain routing, catalogs, and infrastructure.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.projects())}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
            style={{
              borderColor: 'var(--dash-border, #cbd5e1)',
              backgroundColor: 'var(--dash-surface-bg, #ffffff)',
            }}
          >
            <Layers className="h-3.5 w-3.5" />
            Manage Projects
          </button>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.projectNew())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Project
          </button>
        </div>
      </div>

      {/* Active Root Project Hero Card */}
      {rootProject ? (
        <section
          className="rounded-2xl border p-5 sm:p-6"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  <Globe className="h-3 w-3" />
                  Active Root Project
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                  <Lock className="h-3 w-3" />
                  Protected
                </span>
              </div>
              <h2 className="text-xl font-bold tracking-tight">{rootProject.name}</h2>
              <p className="max-w-2xl text-xs opacity-75">
                Owns the public root domain <span className="font-mono font-semibold">{primaryRootDomain}/</span>.
                All pages, posts, media, navigation, themes, and plugins execute strictly inside this project context.
              </p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <div>
                  <span className="opacity-60">URL: </span>
                  <span className="font-mono font-semibold">/</span>
                </div>
                <div>
                  <span className="opacity-60">Theme: </span>
                  <span className="font-medium">{rootBucket?.activeThemeId ?? 'valdevra-core-theme'}</span>
                </div>
                <div>
                  <span className="opacity-60">Plugins: </span>
                  <span className="font-medium">{rootBucket?.enabledPlugins.length ?? 0} active</span>
                </div>
                <div>
                  <span className="opacity-60">Entries: </span>
                  <span className="font-medium">{rootBucket?.entries.length ?? 0}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => router.push('/')}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Live Site
              </button>
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.project(rootProject.id))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Open Project Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Platform KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between text-xs opacity-65">
            <span>Projects</span>
            <Layers className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{projects.length}</p>
          <p className="mt-0.5 text-[11px] opacity-65">{activeCount} active</p>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between text-xs opacity-65">
            <span>Mapped Domains</span>
            <Globe className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{totalDomains}</p>
          <p className="mt-0.5 text-[11px] opacity-65">Root & custom routing</p>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between text-xs opacity-65">
            <span>Global Catalog</span>
            <Puzzle className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{catalogPlugins + catalogThemes}</p>
          <p className="mt-0.5 text-[11px] opacity-65">
            {catalogPlugins} plugins · {catalogThemes} themes
          </p>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="flex items-center justify-between text-xs opacity-65">
            <span>Blueprints</span>
            <Package className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{blueprintCount}</p>
          <p className="mt-0.5 text-[11px] opacity-65">{snapshot.users.length} platform users</p>
        </div>
      </div>

      {/* Projects Fleet & Recent Audit Activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section
          className="rounded-xl border p-4 lg:col-span-2"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold">Projects</h3>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projects())}
              className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {projects.slice(0, 6).map((project) => {
              const bucket = snapshot.projectData?.[project.id];
              const url = buildProjectPublicUrl(project, primaryRootDomain);
              return (
                <div
                  key={project.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold">{project.name}</span>
                      {project.isRootProject ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                          Root
                        </span>
                      ) : (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium uppercase text-slate-600">
                          {project.domainStrategy}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] opacity-65">
                      {url} · {bucket?.entries.length ?? 0} entries · {bucket?.enabledPlugins.length ?? 0} plugins
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => router.push(cmsRoutes.projectContent(project.id))}
                      className="rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:opacity-90 cursor-pointer"
                      style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                    >
                      Content
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push(cmsRoutes.project(project.id))}
                      className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <div className="mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 opacity-70" />
            <h3 className="text-sm font-bold">Recent Audit Activity</h3>
          </div>
          {recentAudit.length === 0 ? (
            <p className="text-xs opacity-65">No studio audit events recorded yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {recentAudit.map((ev) => (
                <li key={ev.id} className="text-xs">
                  <p className="font-medium leading-snug">{ev.summary}</p>
                  <p className="mt-0.5 font-mono text-[10px] opacity-55">
                    {ev.action} · {new Date(ev.timestamp).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Studio Quick Links */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Domains & Routing',
            desc: 'Root assignment & custom domains',
            icon: Globe,
            href: cmsRoutes.domains(),
          },
          {
            label: 'Global Catalog',
            desc: 'Themes, plugins & extensions',
            icon: Puzzle,
            href: cmsRoutes.catalog('plugins'),
          },
          {
            label: 'Users & Permissions',
            desc: 'Platform roles & access governance',
            icon: Users,
            href: cmsRoutes.users(),
          },
          {
            label: 'System Health',
            desc: 'Runtime diagnostics & compliance',
            icon: ShieldCheck,
            href: cmsRoutes.health(),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.href}
              type="button"
              onClick={() => router.push(item.href)}
              className="flex items-start gap-3 rounded-xl border p-4 text-left transition hover:border-indigo-400/70 cursor-pointer"
              style={{
                borderColor: 'var(--dash-border, #e2e8f0)',
                backgroundColor: 'var(--dash-surface-bg, #ffffff)',
              }}
            >
              <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold">{item.label}</p>
                <p className="mt-0.5 text-[11px] opacity-65">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs"
        style={{
          borderColor: 'var(--dash-border, #e2e8f0)',
          backgroundColor: 'var(--dash-card-bg, #f8fafc)',
        }}
      >
        <div className="flex items-center gap-2 opacity-75">
          <Server className="h-3.5 w-3.5" />
          <span>
            Studio Admin routes (<code className="font-mono">/admin/*</code>) and Platform APIs (
            <code className="font-mono">/api/*</code>) are strictly reserved and isolated from all project frontends. External DNS APIs, hosting runners, and TLS probes remain manual/unconfigured until provider credentials are supplied.
          </span>
        </div>
        <button
          type="button"
          onClick={() => router.push(cmsRoutes.settings())}
          className="font-semibold text-indigo-600 hover:underline cursor-pointer"
        >
          Platform Settings
        </button>
      </div>
    </div>
  );
}
