import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ExternalLink,
  Globe,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Rows3,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import {
  buildProjectPublicUrl,
  defaultBlueprintRegistry,
  type ValdevraProject,
} from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { StudioAuthPanel } from '../StudioAuthPanel';

interface ProjectsStudioViewProps {
  mode?: 'projects' | 'domains';
}

type ViewMode = 'grid' | 'list' | 'compact';

export function ProjectsStudioView({ mode = 'projects' }: ProjectsStudioViewProps) {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'archived'>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'created'>('recent');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [domainStrategyFilter, setDomainStrategyFilter] = useState<'all' | 'root' | 'subdomain' | 'path' | 'custom'>('all');
  const [rootModalTarget, setRootModalTarget] = useState<ValdevraProject | null>(null);
  const [deleteModalTarget, setDeleteModalTarget] = useState<ValdevraProject | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteRetentionPolicy, setDeleteRetentionPolicy] = useState<'archive-backup' | 'purge'>('archive-backup');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!rootModalTarget && !deleteModalTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRootModalTarget(null);
        setDeleteModalTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rootModalTarget, deleteModalTarget]);

  const projects = useMemo(() => snapshot?.projects ?? [], [snapshot?.projects]);
  const rootProjectId = snapshot?.rootProjectId ?? 'project-default';
  const primaryRootDomain = snapshot?.primaryRootDomain ?? 'domain.com';

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const p of projects) set.add(p.category || 'General');
    return Array.from(set);
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (favoritesOnly && !p.favorite) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        if (q) {
          return (
            p.name.toLowerCase().includes(q) ||
            p.slug.toLowerCase().includes(q) ||
            p.primaryDomain.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isRootProject !== b.isRootProject) return a.isRootProject ? -1 : 1;
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
        return (b.lastAccessedAt ?? b.updatedAt).localeCompare(a.lastAccessedAt ?? a.updatedAt);
      });
  }, [categoryFilter, favoritesOnly, projects, search, sortBy, statusFilter]);

  const allDomainRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = projects.flatMap((project) =>
      project.domains.map((dom) => ({ project, dom }))
    );
    return rows.filter(({ project, dom }) => {
      if (domainStrategyFilter !== 'all' && dom.strategy !== domainStrategyFilter) return false;
      if (q) {
        return (
          dom.hostname.toLowerCase().includes(q) ||
          (dom.pathPrefix ?? '').toLowerCase().includes(q) ||
          project.name.toLowerCase().includes(q) ||
          project.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [domainStrategyFilter, projects, search]);

  if (!kernel || !snapshot) return null;

  const rootProject = projects.find((p) => p.id === rootProjectId) ?? projects.find((p) => p.isRootProject);
  const canManageRoot = kernel.can('settings:write') || kernel.can('auth:manage');
  const totalDomains = projects.reduce((acc, p) => acc + p.domains.length, 0);

  const handleConfirmSetRoot = async () => {
    if (!rootModalTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await kernel.setRootProject(rootModalTarget.id);
      if (!res.ok) {
        setActionError(res.error ?? 'Failed to reassign Root Project.');
      } else {
        setRootModalTarget(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await kernel.deleteProject(deleteModalTarget.id, {
        retentionPolicy: deleteRetentionPolicy,
      });
      if (!res.ok) {
        setActionError(res.error ?? 'Failed to delete project.');
      } else {
        setDeleteModalTarget(null);
        setDeleteConfirmText('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest opacity-60">
            {mode === 'domains' ? 'Domain & Root Routing' : 'Valdevra Studio'}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {mode === 'domains' ? 'Domains & Root Assignment' : 'Projects'}
          </h1>
          <p className="mt-1 text-sm opacity-75">
            {mode === 'domains'
              ? 'Manage which project owns the public root domain and inspect path, subdomain, and custom domain mappings.'
              : 'Each project owns an isolated CMS workspace, theme, plugins, content, media, menus, and deployment pipeline.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push(cmsRoutes.projectNew())}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Create Project
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <p className="text-[11px] font-medium opacity-65">Total Projects</p>
          <p className="mt-1 text-2xl font-bold">{projects.length}</p>
        </div>
        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <p className="text-[11px] font-medium opacity-65">Active Root Project</p>
          <p className="mt-1 truncate text-sm font-bold text-emerald-700">
            {rootProject?.name ?? 'Default Project'}
          </p>
        </div>
        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <p className="text-[11px] font-medium opacity-65">Domain Mappings</p>
          <p className="mt-1 text-2xl font-bold">{totalDomains}</p>
        </div>
        <div
          className="rounded-xl border p-4"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <p className="text-[11px] font-medium opacity-65">Reserved Studio Paths</p>
          <p className="mt-1 font-mono text-xs font-semibold opacity-80">/admin · /api</p>
        </div>
      </div>

      {/* Server Authentication */}
      <StudioAuthPanel compact />

      {/* Root Protection Banner */}
      {rootProject ? (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <div className="text-xs">
              <p className="font-bold">
                {rootProject.name} serves {primaryRootDomain}/
              </p>
              <p className="mt-0.5 text-emerald-900/80 dark:text-emerald-200/80">
                The active Root Project is protected from deletion and archiving. To replace it, select{' '}
                <span className="font-semibold">Set as Root Project</span> on any other active project.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.project(rootProject.id))}
            className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer shrink-0"
          >
            Open Root Studio
          </button>
        </div>
      ) : null}

      {/* Toolbar */}
      <div
        className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        style={{
          borderColor: 'var(--dash-border, #e2e8f0)',
          backgroundColor: 'var(--dash-surface-bg, #ffffff)',
        }}
      >
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              aria-label="Filter projects by name, slug, or domain"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name, slug, or domain..."
              className="w-full rounded-lg border py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30"
              style={{
                borderColor: 'var(--dash-border, #cbd5e1)',
                backgroundColor: 'var(--dash-card-bg, #f8fafc)',
              }}
            />
          </div>
          {mode === 'domains' ? (
            <select
              aria-label="Filter by domain strategy"
              value={domainStrategyFilter}
              onChange={(e) => setDomainStrategyFilter(e.target.value as 'all' | 'root' | 'subdomain' | 'path' | 'custom')}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                borderColor: 'var(--dash-border, #cbd5e1)',
                backgroundColor: 'var(--dash-card-bg, #f8fafc)',
              }}
            >
              <option value="all">All strategies</option>
              <option value="root">Root</option>
              <option value="subdomain">Subdomain</option>
              <option value="path">Path</option>
              <option value="custom">Custom</option>
            </select>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setFavoritesOnly((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  favoritesOnly ? 'border-amber-300 bg-amber-50 text-amber-800' : 'opacity-75 hover:opacity-100'
                }`}
                style={!favoritesOnly ? { borderColor: 'var(--dash-border, #cbd5e1)' } : undefined}
              >
                <Star className="h-3 w-3" fill={favoritesOnly ? 'currentColor' : 'none'} />
                Favorites
              </button>
              <select
                aria-label="Filter by project status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'paused' | 'archived')}
                className="rounded-lg border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: 'var(--dash-border, #cbd5e1)',
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                }}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="archived">Archived</option>
              </select>
              <select
                aria-label="Filter by project category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: 'var(--dash-border, #cbd5e1)',
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                }}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All categories' : cat}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort projects"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'name' | 'created')}
                className="rounded-lg border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: 'var(--dash-border, #cbd5e1)',
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                }}
              >
                <option value="recent">Sort: Recent</option>
                <option value="name">Sort: Name</option>
                <option value="created">Sort: Created</option>
              </select>
            </>
          )}
        </div>

        {mode !== 'domains' ? (
          <div className="flex items-center gap-1 rounded-lg border p-0.5" style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}>
            {([
              { id: 'grid', icon: LayoutGrid, label: 'Grid' },
              { id: 'list', icon: List, label: 'List' },
              { id: 'compact', icon: Rows3, label: 'Compact' },
            ] as const).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                title={label}
                aria-label={`${label} view`}
                className={`rounded-md p-1.5 cursor-pointer ${
                  viewMode === id ? 'bg-slate-900 text-white' : 'opacity-65 hover:opacity-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Central Domain Registry Table when mode === 'domains' */}
      {mode === 'domains' ? (
        <div
          className="overflow-x-auto rounded-xl border"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <table className="w-full text-left text-xs">
            <thead className="border-b uppercase tracking-wider text-[10px] opacity-65" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <tr>
                <th className="px-4 py-2.5">Domain / Path</th>
                <th className="px-4 py-2.5">Project</th>
                <th className="px-4 py-2.5">Strategy</th>
                <th className="px-4 py-2.5">Ownership</th>
                <th className="px-4 py-2.5">SSL</th>
                <th className="px-4 py-2.5">DNS Provider</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {allDomainRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center opacity-60">
                    No matching domain mappings.
                  </td>
                </tr>
              ) : (
                allDomainRows.map(({ project, dom }) => (
                  <tr key={`${project.id}:${dom.id}`}>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {dom.hostname}{dom.pathPrefix ?? ''}
                      {dom.isRootMapping ? (
                        <span className="ml-2 inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <Lock className="h-2.5 w-2.5" />
                          Root
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-medium">{project.name}</td>
                    <td className="px-4 py-3 capitalize">{dom.strategy}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          dom.verified
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {dom.verified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize">{dom.sslStatus}</td>
                    <td className="px-4 py-3">
                      {dom.dnsProvider === 'manual' ? 'Manual DNS' : `${dom.dnsProvider} (Unconfigured)`}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!project.isRootProject && project.status === 'active' && canManageRoot ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setRootModalTarget(project);
                            }}
                            className="rounded border border-emerald-300 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950/60 cursor-pointer"
                          >
                            Set Root
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => router.push(cmsRoutes.projectSection(project.id, 'domains'))}
                          className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          Manage
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-xl border p-10 text-center space-y-2"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <Layers className="mx-auto h-6 w-6 opacity-40" />
          <p className="text-sm font-semibold">No matching projects</p>
          <p className="text-xs opacity-65">Adjust your filters or create a new isolated project.</p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => {
            const bucket = snapshot.projectData?.[project.id];
            const publicUrl = buildProjectPublicUrl(project, primaryRootDomain);
            const bp = defaultBlueprintRegistry.get(project.blueprintId);
            return (
              <article
                key={project.id}
                className="flex flex-col justify-between rounded-xl border p-4 transition hover:border-indigo-400/70"
                style={{
                  borderColor: 'var(--dash-border, #e2e8f0)',
                  backgroundColor: 'var(--dash-surface-bg, #ffffff)',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-base font-bold">{project.name}</h3>
                        {project.isRootProject ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                            <Lock className="h-2.5 w-2.5" />
                            Root
                          </span>
                        ) : null}
                        {project.status === 'paused' ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                            Paused
                          </span>
                        ) : null}
                        {project.status === 'archived' ? (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            Archived
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] opacity-65">{publicUrl}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={project.favorite ? 'Remove favorite' : 'Mark favorite'}
                      onClick={() => void kernel.updateProject(project.id, { favorite: !project.favorite })}
                      className="rounded p-1 hover:bg-slate-100 cursor-pointer"
                    >
                      <Star
                        className={`h-4 w-4 ${project.favorite ? 'text-amber-500' : 'opacity-35'}`}
                        fill={project.favorite ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  <p className="line-clamp-2 text-xs opacity-75">{project.description}</p>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border p-2 text-center text-[11px]" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
                    <div>
                      <span className="block font-bold">{bucket?.entries.length ?? 0}</span>
                      <span className="opacity-60">Entries</span>
                    </div>
                    <div>
                      <span className="block font-bold">{bucket?.enabledPlugins.length ?? 0}</span>
                      <span className="opacity-60">Plugins</span>
                    </div>
                    <div>
                      <span className="block font-bold">{project.domains.length}</span>
                      <span className="opacity-60">Domains</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] opacity-70">
                    <span>Blueprint: {bp?.name ?? project.blueprintId}</span>
                    <span>Hosting: {project.hostingProvider}</span>
                    <span>Theme: {bucket?.activeThemeId ?? 'valdevra-core-theme'}</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
                  <button
                    type="button"
                    onClick={() => router.push(cmsRoutes.project(project.id))}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Open Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(resolveProjectPreviewHref(project))}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:opacity-90 cursor-pointer"
                    style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                  >
                    <ExternalLink className="h-3 w-3" />
                    Preview
                  </button>
                  {!project.isRootProject && project.status === 'active' && canManageRoot ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActionError(null);
                        setRootModalTarget(project);
                      }}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      Set as Root
                    </button>
                  ) : null}
                  {!project.isRootProject ? (
                    <button
                      type="button"
                      aria-label={project.status === 'archived' ? `Restore ${project.name}` : `Archive ${project.name}`}
                      title={project.status === 'archived' ? 'Restore project' : 'Archive project'}
                      onClick={() => void kernel.archiveProject(project.id)}
                      className="ml-auto rounded-lg p-1.5 opacity-65 hover:bg-slate-100 hover:opacity-100 cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label={
                      project.isRootProject
                        ? `${project.name} is protected as the active Root Project`
                        : `Delete ${project.name}`
                    }
                    title={
                      project.isRootProject
                        ? 'Protected active Root Project — replace root before deleting'
                        : 'Delete project'
                    }
                    onClick={() => {
                      setActionError(null);
                      setDeleteConfirmText('');
                      setDeleteModalTarget(project);
                    }}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      project.isRootProject
                        ? 'ml-auto opacity-55 hover:bg-slate-100 text-emerald-700'
                        : 'text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    {project.isRootProject ? <Lock className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          className="overflow-x-auto rounded-xl border"
          style={{
            borderColor: 'var(--dash-border, #e2e8f0)',
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          }}
        >
          <table className="w-full text-left text-xs">
            <thead className="border-b uppercase tracking-wider text-[10px] opacity-65" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
              <tr>
                <th className="px-4 py-2.5">Project</th>
                <th className="px-4 py-2.5">Routing</th>
                <th className="px-4 py-2.5">Status</th>
                {viewMode === 'list' ? <th className="px-4 py-2.5">Theme</th> : null}
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((project) => {
                const bucket = snapshot.projectData?.[project.id];
                const publicUrl = buildProjectPublicUrl(project, primaryRootDomain);
                return (
                  <tr key={project.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={project.favorite ? `Remove ${project.name} from favorites` : `Mark ${project.name} as favorite`}
                          onClick={() => void kernel.updateProject(project.id, { favorite: !project.favorite })}
                          className="rounded p-0.5 hover:bg-slate-100 cursor-pointer"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${project.favorite ? 'text-amber-500' : 'opacity-30'}`}
                            fill={project.favorite ? 'currentColor' : 'none'}
                          />
                        </button>
                        <span className="font-semibold">{project.name}</span>
                        {project.isRootProject ? (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                            Root
                          </span>
                        ) : null}
                      </div>
                      <span className="font-mono text-[10px] opacity-60 pl-5">{project.slug}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">{publicUrl}</td>
                    <td className="px-4 py-3 capitalize">{project.status}</td>
                    {viewMode === 'list' ? (
                      <td className="px-4 py-3">{bucket?.activeThemeId ?? 'valdevra-core-theme'}</td>
                    ) : null}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {!project.isRootProject && project.status === 'active' && canManageRoot ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setRootModalTarget(project);
                            }}
                            className="rounded border border-emerald-300 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                          >
                            Set Root
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => router.push(resolveProjectPreviewHref(project))}
                          aria-label={`Preview ${project.name}`}
                          title="Preview"
                          className="rounded border px-2 py-1 text-[11px] font-medium hover:opacity-90 cursor-pointer"
                          style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                        {!project.isRootProject ? (
                          <>
                            <button
                              type="button"
                              aria-label={project.status === 'archived' ? `Restore ${project.name}` : `Archive ${project.name}`}
                              title={project.status === 'archived' ? 'Restore project' : 'Archive project'}
                              onClick={() => void kernel.archiveProject(project.id)}
                              className="rounded p-1.5 opacity-65 hover:bg-slate-100 hover:opacity-100 cursor-pointer"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${project.name}`}
                              title="Delete project"
                              onClick={() => {
                                setActionError(null);
                                setDeleteConfirmText('');
                                setDeleteModalTarget(project);
                              }}
                              className="rounded p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => router.push(cmsRoutes.project(project.id))}
                          className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Set as Root Project Modal */}
      {rootModalTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="set-root-modal-title"
            className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl space-y-4"
            style={{
              borderColor: 'var(--dash-border, #e2e8f0)',
              backgroundColor: 'var(--dash-surface-bg, #ffffff)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-emerald-600" />
                <h2 id="set-root-modal-title" className="text-lg font-bold">Set as Root Project</h2>
              </div>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setRootModalTarget(null)}
                className="rounded p-1 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed opacity-80">
              This will atomically reassign <span className="font-mono font-semibold">{primaryRootDomain}/</span> from{' '}
              <strong>{rootProject?.name}</strong> to <strong>{rootModalTarget.name}</strong>.
              The previous Root Project stays completely intact as a regular unprotected project at{' '}
              <span className="font-mono">/{rootProject?.slug}</span>.
            </p>
            <ul className="space-y-2 rounded-xl border p-3 text-xs" style={{ borderColor: 'var(--dash-border, #e2e8f0)', backgroundColor: 'var(--dash-card-bg, #f8fafc)' }}>
              {[
                'Target project is active and ready to serve root traffic',
                'Reserved routes (/admin, /api) remain locked to Valdevra Studio',
                'All content, media, themes, and plugins on both projects stay preserved',
                'Audit record will be appended automatically',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {actionError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {actionError}
              </p>
            ) : null}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRootModalTarget(null)}
                className="rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSetRoot()}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Reassigning...' : 'Confirm Root Assignment'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Protected Delete Modal */}
      {deleteModalTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-project-modal-title"
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl space-y-4"
            style={{
              borderColor: 'var(--dash-border, #e2e8f0)',
              backgroundColor: 'var(--dash-surface-bg, #ffffff)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
                <h2 id="delete-project-modal-title" className="text-lg font-bold">
                  {deleteModalTarget.isRootProject ? 'Deletion Blocked' : 'Delete Project'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setDeleteModalTarget(null)}
                className="rounded p-1 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deleteModalTarget.isRootProject ? (
              <>
                <p className="text-xs leading-relaxed">
                  <strong>{deleteModalTarget.name}</strong> is the active protected Root Project serving{' '}
                  <span className="font-mono">{primaryRootDomain}/</span>. Studio rules require another active
                  project to be assigned to the root domain before this project can be removed.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteModalTarget(null)}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Understood
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs leading-relaxed opacity-80">
                  Deleting <strong>{deleteModalTarget.name}</strong> removes its live isolated content,
                  media, menus, deployments, and cache namespace. Choose a retention policy and type{' '}
                  <span className="font-mono font-bold">{deleteModalTarget.slug}</span> to confirm.
                </p>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold">Data retention policy</span>
                  <select
                    aria-label="Deletion data retention policy"
                    value={deleteRetentionPolicy}
                    onChange={(e) =>
                      setDeleteRetentionPolicy(
                        e.target.value === 'purge' ? 'purge' : 'archive-backup'
                      )
                    }
                    className="w-full rounded-lg border px-2.5 py-2 text-xs"
                    style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                  >
                    <option value="archive-backup">Archive final backup before deleting live resources</option>
                    <option value="purge">Purge all project data and backups permanently</option>
                  </select>
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={deleteModalTarget.slug}
                  className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                  style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                />
                {actionError ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {actionError}
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteModalTarget(null)}
                    className="rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    style={{ borderColor: 'var(--dash-border, #cbd5e1)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy || deleteConfirmText.trim() !== deleteModalTarget.slug}
                    onClick={() => void handleConfirmDelete()}
                    className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
                  >
                    {busy ? 'Deleting...' : 'Delete Project'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
