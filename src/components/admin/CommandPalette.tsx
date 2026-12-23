import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Command,
  FileText,
  Globe,
  Layers,
  LayoutDashboard,
  Palette,
  Plus,
  Puzzle,
  Search,
} from '@/src/valdevra/iconsReact';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

interface PaletteItem {
  id: string;
  section: string;
  label: string;
  hint: string;
  icon: 'command' | 'project' | 'root-project' | 'create' | 'entry' | 'dash-theme' | 'theme' | 'plugin';
  run: () => void | Promise<void>;
}

export function CommandPalette() {
  const router = useValdevraRouter();
  const { kernel, snapshot, activeProjectId, commandPaletteOpen, setCommandPaletteOpen } = useValdevraStore();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const closePalette = () => {
    setQuery('');
    setActiveIndex(0);
    setCommandPaletteOpen(false);
  };

  const items = useMemo<PaletteItem[]>(() => {
    if (!snapshot || !kernel) return [];
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    const targetProjectId = activeProjectId ?? snapshot.rootProjectId ?? 'project-default';
    const projects = snapshot.projects ?? [];

    // Studio & Project quick navigation
    const projectActions: PaletteItem[] = [
      {
        id: 'nav:projects',
        section: 'Projects & Studio',
        label: 'All Projects',
        hint: `${projects.length} projects`,
        icon: 'project',
        run: () => router.push(cmsRoutes.projects()),
      },
      {
        id: 'nav:project-new',
        section: 'Projects & Studio',
        label: 'Create New Project',
        hint: '7-step wizard',
        icon: 'create',
        run: () => router.push(cmsRoutes.projectNew()),
      },
      ...projects.map<PaletteItem>((proj) => ({
        id: `project:${proj.id}`,
        section: 'Projects & Studio',
        label: proj.name,
        hint: proj.isRootProject ? 'Root Project · Open' : `${proj.domainStrategy} · Open`,
        icon: proj.isRootProject ? 'root-project' : 'project',
        run: () => router.push(cmsRoutes.project(proj.id)),
      })),
    ];
    for (const item of projectActions) {
      if (
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q)
      ) {
        list.push(item);
      }
    }

    const commands = snapshot.commands.filter(
      (cmd) =>
        (!cmd.permission || kernel.can(cmd.permission)) &&
        (!q ||
          cmd.label.toLowerCase().includes(q) ||
          (cmd.group ?? '').toLowerCase().includes(q))
    );
    for (const cmd of commands) {
      list.push({
        id: `cmd:${cmd.id}`,
        section: 'SDK Commands',
        label: cmd.label,
        hint: cmd.group ?? 'Command',
        icon: 'command',
        run: cmd.action,
      });
    }

    const entries = snapshot.entries
      .filter(
        (entry) =>
          !q ||
          entry.title.toLowerCase().includes(q) ||
          entry.slug.toLowerCase().includes(q) ||
          entry.typeId.toLowerCase().includes(q)
      )
      .slice(0, 6);
    for (const entry of entries) {
      list.push({
        id: `entry:${entry.id}`,
        section: 'Content Entries',
        label: entry.title,
        hint: `${entry.status} · Edit`,
        icon: 'entry',
        run: () => router.push(cmsRoutes.projectContentEntry(targetProjectId, entry.id)),
      });
    }

    if (q) {
      const dashThemes = kernel
        .getAllDashboardThemes()
        .filter(
          (t) =>
            t.manifest.name.toLowerCase().includes(q) ||
            t.manifest.id.toLowerCase().includes(q) ||
            t.manifest.navStyle.toLowerCase().includes(q)
        )
        .slice(0, 4);
      for (const dt of dashThemes) {
        list.push({
          id: `dash-theme:${dt.manifest.id}`,
          section: 'Dashboard Themes',
          label: dt.manifest.name,
          hint: `${dt.manifest.navStyle} · ${dt.manifest.appearance}`,
          icon: 'dash-theme',
          run: () =>
            router.push(cmsRoutes.dashboardThemeSettings(dt.manifest.id, 'themes')),
        });
      }

      const siteThemes = kernel
        .getAllThemes()
        .filter(
          (t) =>
            t.manifest.name.toLowerCase().includes(q) ||
            t.manifest.id.toLowerCase().includes(q)
        )
        .slice(0, 4);
      for (const t of siteThemes) {
        list.push({
          id: `theme:${t.manifest.id}`,
          section: 'Website Themes',
          label: t.manifest.name,
          hint: `v${t.manifest.version} · Theme`,
          icon: 'theme',
          run: () =>
            router.push(
              activeProjectId
                ? cmsRoutes.projectThemeSettings(activeProjectId, t.manifest.id)
                : cmsRoutes.themeSettings(t.manifest.id)
            ),
        });
      }

      const plugins = kernel
        .getAllPlugins()
        .filter(
          (p) =>
            p.manifest.name.toLowerCase().includes(q) ||
            p.manifest.id.toLowerCase().includes(q)
        )
        .slice(0, 5);
      for (const p of plugins) {
        list.push({
          id: `plugin:${p.manifest.id}`,
          section: 'Plugins',
          label: p.manifest.name,
          hint: snapshot.enabledPlugins.includes(p.manifest.id) ? 'Active · Settings' : 'Inactive',
          icon: 'plugin',
          run: () =>
            router.push(
              activeProjectId
                ? cmsRoutes.projectPluginSettings(activeProjectId, p.manifest.id)
                : cmsRoutes.pluginSettings(p.manifest.id)
            ),
        });
      }
    }

    return list;
  }, [kernel, snapshot, activeProjectId, query, router]);

  if (!commandPaletteOpen || !snapshot || !kernel) {
    return null;
  }

  const safeActiveIndex = items.length === 0 ? -1 : Math.min(activeIndex, items.length - 1);

  const executeItem = async (item: PaletteItem) => {
    closePalette();
    try {
      await Promise.resolve(item.run());
    } catch (err) {
      kernel.notify({
        title: 'Command execution failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  const renderIcon = (icon: PaletteItem['icon']) => {
    switch (icon) {
      case 'root-project':
        return <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />;
      case 'project':
        return <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-500" aria-hidden="true" />;
      case 'create':
        return <Plus className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />;
      case 'entry':
        return <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />;
      case 'dash-theme':
        return <LayoutDashboard className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />;
      case 'theme':
        return <Palette className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />;
      case 'plugin':
        return <Puzzle className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />;
      default:
        return <Command className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />;
    }
  };

  // Group items while preserving flat index for keyboard navigation
  const sections: { name: string; entries: { item: PaletteItem; flatIndex: number }[] }[] = [];
  items.forEach((item, flatIndex) => {
    const existing = sections.find((s) => s.name === item.section);
    if (existing) {
      existing.entries.push({ item, flatIndex });
    } else {
      sections.push({ name: item.section, entries: [{ item, flatIndex }] });
    }
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-3 sm:px-4 pt-6 sm:pt-20 pb-4 backdrop-blur-[2px]"
      onClick={closePalette}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          closePalette();
        } else if (e.key === 'ArrowDown' && items.length > 0) {
          e.preventDefault();
          setActiveIndex((cur) => (cur + 1) % items.length);
        } else if (e.key === 'ArrowUp' && items.length > 0) {
          e.preventDefault();
          setActiveIndex((cur) => (cur - 1 + items.length) % items.length);
        } else if (e.key === 'Enter' && safeActiveIndex >= 0 && items[safeActiveIndex]) {
          e.preventDefault();
          void executeItem(items[safeActiveIndex]);
        }
      }}
    >
      <div
        className="flex max-h-[calc(100dvh-3rem)] sm:max-h-[calc(100dvh-7rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3 border-b border-slate-200 px-3.5 sm:px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="valdevra-command-listbox"
            aria-activedescendant={
              safeActiveIndex >= 0 && items[safeActiveIndex]
                ? `cmd-opt-${items[safeActiveIndex].id}`
                : undefined
            }
            autoFocus
            aria-label="Search projects, commands, content, themes, or plugins"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search projects, commands, content, themes, or plugins..."
            className="w-full min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={closePalette}
            className="shrink-0 rounded border border-slate-200 px-2 py-1 font-mono text-[11px] text-slate-500 hover:bg-slate-100"
          >
            ESC
          </button>
        </div>

        <div
          id="valdevra-command-listbox"
          role="listbox"
          aria-label="Search results"
          className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100"
        >
          {sections.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              No matching commands, entries, themes, or plugins.
            </p>
          ) : (
            sections.map((section) => (
              <div key={section.name} className="p-2">
                <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
                  {section.name} ({section.entries.length})
                </p>
                {section.entries.map(({ item, flatIndex }) => {
                  const isHighlighted = flatIndex === safeActiveIndex;
                  return (
                    <button
                      key={item.id}
                      id={`cmd-opt-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                      onClick={() => void executeItem(item)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                        isHighlighted
                          ? 'bg-slate-100 text-slate-950 font-medium'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {renderIcon(item.icon)}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 shrink-0">
                        <span>{item.hint}</span>
                        <ArrowRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <span>Use ↑/↓ to navigate, Enter to run, Esc to close</span>
          <span className="font-mono tabular-nums">{items.length} results</span>
        </div>
      </div>
    </div>
  );
}
