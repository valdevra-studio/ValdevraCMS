import React, { useEffect } from 'react';
import { useValdevraRouter, useValdevraSearch } from '@/src/core/navigation';
import { Copy, Edit3, ExternalLink, Layers, Plus, Search, Trash2 } from 'lucide-react';
import type {
  ValdevraContentEntry,
  ValdevraContentStatus,
} from '@cmsvaldevra/sdk';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { resolveCoreProSettings } from '@/src/modules/core-pro';

function buildNewEntryIds(prefix: string, blockType: string) {
  const stamp = Date.now().toString(36);
  const blockSuffix = Math.random().toString(36).slice(2, 6);
  const safePrefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
  return {
    slug: `${safePrefix}untitled-${stamp}`,
    blockId: `blk-${stamp}-${blockSuffix}-${blockType}`,
  };
}

export function ContentManagerView() {
  const router = useValdevraRouter();
  const navSearch = useValdevraSearch();
  const { kernel, snapshot } = useValdevraStore();
  const query = parseQueryString(navSearch);
  const selectedTypeId = query.type || 'all';
  const statusFilter = (
    query.status === 'published' ||
    query.status === 'draft' ||
    query.status === 'scheduled' ||
    query.status === 'archived'
      ? query.status
      : 'all'
  ) as ValdevraContentStatus | 'all';
  const search = query.q ?? '';

  const updateFilters = (next: {
    type?: string;
    status?: ValdevraContentStatus | 'all';
    q?: string;
  }) => {
    router.replace(
      cmsRoutes.content({
        type: next.type ?? selectedTypeId,
        status: next.status ?? statusFilter,
        q: next.q !== undefined ? next.q : search,
      })
    );
  };

  useEffect(() => {
    if (kernel) {
      void kernel.promoteDueScheduledEntries();
    }
  }, [kernel]);

  if (!kernel || !snapshot) return null;

  const canWrite = kernel.can('content:write');
  const canSchema = kernel.can('content:schema');

  const filteredEntries = snapshot.entries.filter((entry) => {
    if (selectedTypeId !== 'all' && entry.typeId !== selectedTypeId) return false;
    if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return entry.title.toLowerCase().includes(q) || entry.slug.toLowerCase().includes(q);
    }
    return true;
  });

  const coreProSettings = resolveCoreProSettings(snapshot.pluginSettings);
  const defaultStatus: ValdevraContentStatus =
    coreProSettings.defaultContentStatus === 'published' ? 'published' : 'draft';
  const defaultBlockType = coreProSettings.defaultBlockType;

  const handleCreateEntry = async (typeId: string) => {
    const ct = snapshot.contentTypes.find((c) => c.id === typeId) ?? snapshot.contentTypes[0];
    const prefix = ct?.slugPrefix ?? '/posts/';
    const registeredBlock = snapshot.blocks.find((b) => b.type === defaultBlockType);
    const initialBlockData = registeredBlock?.defaultData
      ? structuredClone(registeredBlock.defaultData)
      : defaultBlockType === 'heading'
        ? { level: 2, text: 'Section Heading' }
        : defaultBlockType === 'image'
          ? { url: '/assets/images/hero_editorial_studio.jpg', alt: '', caption: '' }
          : { text: 'Start writing...' };
    const { slug, blockId } = buildNewEntryIds(prefix, defaultBlockType);
    try {
      const created = await kernel.saveEntry(
        {
          typeId: ct?.id ?? 'post',
          title: `Untitled ${ct?.singularName ?? 'Entry'}`,
          slug,
          status: defaultStatus,
          fields: {},
          blocks: [
            {
              id: blockId,
              type: defaultBlockType,
              data: initialBlockData,
            },
          ],
        },
        'Initial entry created'
      );
      router.push(cmsRoutes.contentEntry(created.id, { from: 'content' }));
    } catch (err) {
      kernel.notify({
        title: 'Unable to create entry',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  const handleDuplicateEntry = async (entry: ValdevraContentEntry) => {
    const duplicated = await kernel.saveEntry(
      {
        typeId: entry.typeId,
        title: `${entry.title} (Copy)`,
        slug: `${entry.slug === '/' ? '/home' : entry.slug}-copy-${Date.now().toString(36).slice(-3)}`,
        status: 'draft',
        fields: structuredClone(entry.fields),
        blocks: structuredClone(entry.blocks),
        i18n: structuredClone(entry.i18n),
      },
      `Duplicated from "${entry.title}"`
    );
    kernel.notify({ title: `Duplicated "${entry.title}" as draft`, variant: 'success' });
    router.push(cmsRoutes.contentEntry(duplicated.id, { from: 'content' }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Content Engine</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage Pages, Articles, and dynamic custom schemas with editorial workflows and revisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSchema ? (
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.contentNewType())}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              New Content Type
            </button>
          ) : null}

          {canWrite ? (
            <button
              type="button"
              onClick={() =>
                void handleCreateEntry(selectedTypeId === 'all' ? 'post' : selectedTypeId)
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New{' '}
              {selectedTypeId === 'all'
                ? 'Entry'
                : (snapshot.contentTypes.find((c) => c.id === selectedTypeId)?.singularName ??
                  selectedTypeId)}
            </button>
          ) : null}
        </div>
      </div>

      {/* Type & Workflow Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 max-w-full">
            <button
              type="button"
              onClick={() => updateFilters({ type: 'all' })}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 sm:py-1 text-xs font-semibold cursor-pointer ${
                selectedTypeId === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All Types
            </button>
            {snapshot.contentTypes.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => updateFilters({ type: ct.id })}
                className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 sm:py-1 text-xs font-semibold cursor-pointer ${
                  selectedTypeId === ct.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {ct.name}
              </button>
            ))}
          </div>

          {selectedTypeId !== 'all' ? (
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <a
                href={`/archive/${selectedTypeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 sm:py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                View Archive
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              {canSchema && !['page', 'post'].includes(selectedTypeId) ? (
                <button
                  type="button"
                  onClick={() => {
                    void kernel.deleteCustomContentType(selectedTypeId);
                    updateFilters({ type: 'all' });
                    kernel.notify({ title: `Deleted custom type "${selectedTypeId}"` });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 sm:py-1 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete Type
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 max-w-full">
            {(['all', 'published', 'draft', 'scheduled', 'archived'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => updateFilters({ status })}
                className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 sm:py-1 text-xs font-medium capitalize cursor-pointer ${
                  statusFilter === status ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter entries"
            value={search}
            onChange={(e) => updateFilters({ q: e.target.value })}
            placeholder="Search title or slug..."
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Entries Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">No entries match your filter.</p>
            {canWrite ? (
              <button
                type="button"
                onClick={() =>
                  void handleCreateEntry(selectedTypeId === 'all' ? 'post' : selectedTypeId)
                }
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Create First{' '}
                {selectedTypeId === 'all'
                  ? 'Entry'
                  : (snapshot.contentTypes.find((c) => c.id === selectedTypeId)?.singularName ??
                    'Entry')}
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Mobile & Compact Tablet Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="p-4 space-y-3">
                  <div className="min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => router.push(cmsRoutes.contentEntry(entry.id, { from: 'content' }))}
                      className="block w-full text-left text-sm font-semibold text-slate-900 hover:underline break-words"
                    >
                      {entry.title}
                    </button>
                    <p className="font-mono text-xs text-slate-500 break-all">{entry.slug}</p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span>{entry.typeId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{entry.status}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{entry.revisions.length} rev</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${entry.title}`}
                      onClick={() => router.push(cmsRoutes.contentEntry(entry.id, { from: 'content' }))}
                      className="flex-1 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit Entry
                    </button>
                    {canWrite ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Duplicate ${entry.title}`}
                          onClick={() => void handleDuplicateEntry(entry)}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          title="Duplicate Entry"
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${entry.title}`}
                          onClick={() => void kernel.deleteEntry(entry.id)}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50"
                          title="Delete Entry"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block valdevra-table-scroll">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Slug</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Revisions</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() => router.push(cmsRoutes.contentEntry(entry.id, { from: 'content' }))}
                          className="text-left hover:underline"
                        >
                          {entry.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{entry.typeId}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 max-w-[240px] truncate">{entry.slug}</td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-700 whitespace-nowrap">{entry.status}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                        {entry.revisions.length}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Edit ${entry.title}`}
                            onClick={() => router.push(cmsRoutes.contentEntry(entry.id, { from: 'content' }))}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Edit3 className="h-3 w-3" aria-hidden="true" />
                            Edit
                          </button>
                          {canWrite ? (
                            <>
                              <button
                                type="button"
                                aria-label={`Duplicate ${entry.title}`}
                                onClick={() => void handleDuplicateEntry(entry)}
                                className="rounded border border-slate-300 p-1 text-slate-700 hover:bg-slate-100"
                                title="Duplicate Entry"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${entry.title}`}
                                onClick={() => void kernel.deleteEntry(entry.id)}
                                className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                                title="Delete Entry"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
