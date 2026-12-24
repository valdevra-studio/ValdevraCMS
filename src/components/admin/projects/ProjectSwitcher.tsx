import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Globe,
  Layers,
  LayoutGrid,
  Plus,
  Search,
  Star,
} from '@/src/valdevra/iconsReact';
import { buildProjectPublicUrl, type ValdevraProject } from '@valdevra-cms/projects';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

interface ProjectSwitcherProps {
  currentProjectId: string | null;
}

export function ProjectSwitcher({ currentProjectId }: ProjectSwitcherProps) {
  const router = useValdevraRouter();
  const { snapshot } = useValdevraStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const projects: ValdevraProject[] = useMemo(() => snapshot?.projects ?? [], [snapshot?.projects]);
  const primaryRootDomain = snapshot?.primaryRootDomain ?? 'domain.com';

  const currentProject = useMemo(
    () => (currentProjectId ? projects.find((p) => p.id === currentProjectId) ?? null : null),
    [currentProjectId, projects]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (favoritesOnly && !p.favorite) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.primaryDomain.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (a.isRootProject !== b.isRootProject) return a.isRootProject ? -1 : 1;
      if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
      return (b.lastAccessedAt ?? '').localeCompare(a.lastAccessedAt ?? '');
    });
  }, [favoritesOnly, projects, query]);

  const goTo = (href: string) => {
    setOpen(false);
    setQuery('');
    router.push(href);
  };

  return (
    <div ref={containerRef} className="relative min-w-0 max-w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="project-switcher-trigger"
        className="flex h-8 w-full max-w-[180px] sm:max-w-[240px] items-center gap-1.5 sm:gap-2 overflow-hidden rounded-lg border px-2 sm:px-2.5 text-xs font-medium transition hover:opacity-95 cursor-pointer"
        style={{
          backgroundColor: 'var(--dash-surface-bg, #ffffff)',
          borderColor: 'var(--dash-border, #e2e8f0)',
          color: 'var(--dash-text, #0f172a)',
        }}
      >
        {currentProject ? (
          currentProject.isRootProject ? (
            <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          )
        ) : (
          <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        )}
        <span className="truncate font-semibold">
          {currentProject ? currentProject.name : 'Valdevra Studio'}
        </span>
        {currentProject?.isRootProject ? (
          <span className="hidden sm:inline-flex shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-800">
            Root
          </span>
        ) : null}
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Switch project or Studio context"
          className="absolute left-0 top-full z-50 mt-1.5 w-[min(320px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border shadow-xl"
          style={{
            backgroundColor: 'var(--dash-surface-bg, #ffffff)',
            borderColor: 'var(--dash-border, #e2e8f0)',
            color: 'var(--dash-text, #0f172a)',
          }}
        >
          <div className="border-b p-2" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 opacity-50" />
              <input
                type="text"
                aria-label="Search projects"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects..."
                autoFocus
                className="w-full rounded-lg border py-1.5 pl-8 pr-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/30"
                style={{
                  backgroundColor: 'var(--dash-card-bg, #f8fafc)',
                  borderColor: 'var(--dash-border, #e2e8f0)',
                  color: 'var(--dash-text, #0f172a)',
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 px-0.5 pt-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider opacity-55">
                {currentProject ? `Studio → ${currentProject.slug}` : 'Platform Studio'}
              </span>
              <button
                type="button"
                onClick={() => setFavoritesOnly((v) => !v)}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                  favoritesOnly ? 'bg-amber-100 text-amber-800' : 'opacity-65 hover:opacity-100'
                }`}
              >
                <Star className="h-2.5 w-2.5" fill={favoritesOnly ? 'currentColor' : 'none'} />
                Favorites
              </button>
            </div>
          </div>

          <div className="border-b p-1.5" style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}>
            <button
              type="button"
              onClick={() => goTo(cmsRoutes.admin())}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <LayoutGrid className="h-3.5 w-3.5 text-slate-500" />
                <span>
                  <span className="block font-semibold">Valdevra Studio (Global)</span>
                  <span className="block text-[10px] opacity-65">Projects, domains, catalogs & platform</span>
                </span>
              </span>
              {!currentProjectId ? <Check className="h-3.5 w-3.5 text-indigo-600" /> : null}
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs opacity-60">
                {favoritesOnly && !query.trim()
                  ? 'No favorite projects yet.'
                  : query.trim()
                    ? `No projects match "${query.trim()}".`
                    : 'No projects available.'}
              </p>
            ) : (
              filtered.map((project) => {
                const isActive = project.id === currentProjectId;
                const urlLabel = buildProjectPublicUrl(project, primaryRootDomain);
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => goTo(cmsRoutes.project(project.id))}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                      isActive ? 'bg-indigo-50 dark:bg-indigo-950/50' : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          project.status === 'archived'
                            ? 'bg-slate-400'
                            : project.health === 'healthy'
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold">{project.name}</span>
                          {project.favorite ? (
                            <Star className="h-3 w-3 shrink-0 text-amber-500" />
                          ) : null}
                          {project.isRootProject ? (
                            <span className="shrink-0 rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                              Root
                            </span>
                          ) : null}
                        </div>
                        <span className="block truncate font-mono text-[10px] opacity-60">
                          {urlLabel}
                        </span>
                      </div>
                    </div>
                    {isActive ? <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" /> : null}
                  </button>
                );
              })
            )}
          </div>

          <div
            className="flex items-center gap-1.5 border-t p-2"
            style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
          >
            <button
              type="button"
              onClick={() => goTo(cmsRoutes.projects())}
              className="flex-1 rounded-lg border px-2.5 py-1.5 text-center text-xs font-medium hover:opacity-90 cursor-pointer"
              style={{ borderColor: 'var(--dash-border, #e2e8f0)' }}
            >
              All Projects
            </button>
            <button
              type="button"
              onClick={() => goTo(cmsRoutes.projectNew())}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Project
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
