import React from 'react';
import {
  ArrowRight,
  Bot,
  Code2,
  ExternalLink,
  Globe,
  Layers,
  LayoutDashboard,
  Package,
  Palette,
  Plus,
  Puzzle,
  Settings,
  Sparkles,
} from '@/src/valdevra/iconsReact';
import { buildProjectPublicUrl } from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

export function StudioHomeWorkspace() {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  if (!kernel || !snapshot) return null;

  const projects = snapshot.projects ?? [];
  const rootProject =
    projects.find((p) => p.id === snapshot.rootProjectId) ??
    projects.find((p) => p.isRootProject) ??
    projects[0];
  const rootBucket = rootProject ? snapshot.projectData?.[rootProject.id] : undefined;
  const primaryRootDomain = snapshot.primaryRootDomain ?? 'domain.com';

  const catalogPlugins = kernel.getPluginCatalog().length;
  const catalogThemes = kernel.getThemeCatalog().length;
  const dashboardThemes = kernel.getDashboardThemeCatalog().length;
  const enabledPlugins = snapshot.enabledPlugins.length;

  const quickEntries = [
    {
      label: 'Developer Workspace',
      desc: '11-tool grid scoped to your active project',
      icon: Code2,
      accent: '#06b6d4',
      href: '/admin/workspace',
    },
    {
      label: 'AI Builder',
      desc: 'Prompt composer, templates, and preview inspector',
      icon: Sparkles,
      accent: '#8b5cf6',
      href: '/admin/ai-builder',
    },
    {
      label: 'Agent & Workflows',
      desc: 'Coordinate installed AI agent and workflow plugins',
      icon: Bot,
      accent: '#10b981',
      href: '/admin/agent-studio',
    },
    {
      label: 'Plugin Catalog',
      desc: `${catalogPlugins} independent plugins available`,
      icon: Puzzle,
      accent: '#38bdf8',
      href: cmsRoutes.catalog('plugins'),
    },
    {
      label: 'Package Registry',
      desc: 'Reusable modules and project registries',
      icon: Package,
      accent: '#f59e0b',
      href: snapshot.enabledPlugins.includes('valdevra-packages-registry')
        ? '/admin/packages-registry'
        : cmsRoutes.catalog('plugins'),
    },
    {
      label: 'Dashboard Themes',
      desc: `${dashboardThemes} Studio administration themes`,
      icon: LayoutDashboard,
      accent: '#06b6d4',
      href: cmsRoutes.dashboardThemes(),
    },
    {
      label: 'Website Themes',
      desc: `${catalogThemes} frontend CMS themes`,
      icon: Palette,
      accent: '#8b5cf6',
      href: cmsRoutes.catalog('themes'),
    },
    {
      label: 'Studio Settings',
      desc: 'Appearance, governance, RBAC, and backups',
      icon: Settings,
      accent: '#94a3b8',
      href: cmsRoutes.settings(),
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}>
            Valdevra Studio · AI Web Builder Pro
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight" style={{ color: 'var(--dash-text)' }}>
            Studio Home
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--dash-text-muted)' }}>
            Build isolated projects, launch developer tooling, and manage extensions from one unified workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => router.push('/admin/ai-builder')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
            style={{ backgroundColor: 'var(--dash-accent)', color: 'var(--dash-accent-text)' }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI Builder
          </button>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.projectNew())}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--dash-surface)',
              borderColor: 'var(--dash-border-strong)',
              color: 'var(--dash-text)',
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Create Project
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Projects', value: projects.length, sub: `${projects.filter((p) => p.status === 'active').length} active` },
          { label: 'Active Plugins', value: enabledPlugins, sub: `${catalogPlugins} in catalog` },
          { label: 'Website Themes', value: catalogThemes, sub: 'CMS frontend contract' },
          { label: 'Studio Themes', value: dashboardThemes, sub: 'Admin contract' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
          >
            <p className="text-xs" style={{ color: 'var(--dash-text-muted)' }}>
              {stat.label}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums" style={{ color: 'var(--dash-text)' }}>
              {stat.value}
            </p>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
              {stat.sub}
            </p>
          </div>
        ))}
      </div>

      {/* Primary Workspaces & Catalogs Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--dash-text-muted)' }}>
            Workspaces & Catalogs
          </h2>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.dashboardTheme('appearance'))}
            className="text-xs font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
          >
            Customize Theme
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {quickEntries.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => router.push(item.href)}
                className="group flex flex-col justify-between rounded-xl border p-3.5 sm:p-4 text-left transition-colors hover:brightness-105 cursor-pointer"
                style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
              >
                <div>
                  <span
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: `${item.accent}1f`,
                      borderColor: `${item.accent}40`,
                      color: item.accent,
                    }}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-sm font-semibold leading-snug" style={{ color: 'var(--dash-text)' }}>
                    {item.label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--dash-text-muted)' }}>
                    {item.desc}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}>
                  Open
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Root Project + Recent Projects */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {rootProject ? (
          <section
            className="rounded-xl border p-5 space-y-3 lg:col-span-1"
            style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: 'var(--awbp-emerald-text, #34d399)' }}
              >
                <Globe className="h-3 w-3" aria-hidden="true" />
                Root Project
              </span>
              <span className="font-mono text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
                {primaryRootDomain}
              </span>
            </div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--dash-text)' }}>
              {rootProject.name}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--dash-text-muted)' }}>
              {rootBucket?.entries.length ?? 0} entries · {rootBucket?.enabledPlugins.length ?? 0} active plugins · theme{' '}
              <span className="font-mono">{rootBucket?.activeThemeId ?? 'valdevra-core-theme'}</span>.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.project(rootProject.id))}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--dash-accent)', color: 'var(--dash-accent-text)' }}
              >
                Open Studio
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => router.push(resolveProjectPreviewHref(rootProject))}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
                style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Live Site
              </button>
            </div>
          </section>
        ) : null}

        <section
          className="rounded-xl border p-5 space-y-3 lg:col-span-2"
          style={{ backgroundColor: 'var(--dash-surface)', borderColor: 'var(--dash-border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--dash-text)' }}>
              <Layers className="h-4 w-4" style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }} aria-hidden="true" />
              Recent Projects
            </h2>
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.projects())}
              className="text-xs font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--awbp-cyan-text, var(--dash-accent))' }}
            >
              Manage All
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--dash-border)' }}>
            {projects.slice(0, 5).map((p) => {
              const bucket = snapshot.projectData?.[p.id];
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  style={{ borderColor: 'var(--dash-border)' }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium" style={{ color: 'var(--dash-text)' }}>
                      {p.name}
                    </p>
                    <p className="truncate font-mono text-[11px]" style={{ color: 'var(--dash-text-muted)' }}>
                      {buildProjectPublicUrl(p, primaryRootDomain)} · {bucket?.entries.length ?? 0} entries
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(cmsRoutes.project(p.id))}
                    className="rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer"
                    style={{ borderColor: 'var(--dash-border-strong)', color: 'var(--dash-text)' }}
                  >
                    Open Project
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
