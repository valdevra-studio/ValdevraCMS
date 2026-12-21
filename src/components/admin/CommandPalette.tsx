import React, { useState } from 'react';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { Command, FileText, Search, ArrowRight } from 'lucide-react';
import { useValdevraStore } from '@/src/core/store';

export function CommandPalette() {
  const router = useValdevraRouter();
  const { kernel, snapshot, commandPaletteOpen, setCommandPaletteOpen } = useValdevraStore();
  const [query, setQuery] = useState('');

  const closePalette = () => {
    setQuery('');
    setCommandPaletteOpen(false);
  };

  if (!commandPaletteOpen || !snapshot || !kernel) {
    return null;
  }

  const q = query.trim().toLowerCase();

  const commands = snapshot.commands.filter(
    (cmd) =>
      (!cmd.permission || kernel.can(cmd.permission)) &&
      (!q ||
        cmd.label.toLowerCase().includes(q) ||
        (cmd.group ?? '').toLowerCase().includes(q))
  );

  const matchingEntries = snapshot.entries
    .filter(
      (entry) =>
        !q ||
        entry.title.toLowerCase().includes(q) ||
        entry.slug.toLowerCase().includes(q)
    )
    .slice(0, 6);

  const executeCommand = async (action: () => void | Promise<void>) => {
    closePalette();
    try {
      await Promise.resolve(action());
    } catch (err) {
      kernel.notify({
        title: 'Command execution failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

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
            autoFocus
            aria-label="Search commands or content"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, route, or entry title..."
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

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
          <div className="p-2">
            <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
              SDK Commands ({commands.length})
            </p>
            {commands.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-slate-500">No matching commands.</p>
            ) : (
              commands.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => void executeCommand(cmd.action)}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Command className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{cmd.label}</span>
                  </span>
                  <span className="text-xs text-slate-400">{cmd.group ?? 'Command'}</span>
                </button>
              ))
            )}
          </div>

          <div className="p-2">
            <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
              Content Entries
            </p>
            {matchingEntries.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-slate-500">No matching entries.</p>
            ) : (
              matchingEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    closePalette();
                    router.push(cmsRoutes.contentEntry(entry.id));
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{entry.title}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-400 shrink-0">
                    Edit
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
