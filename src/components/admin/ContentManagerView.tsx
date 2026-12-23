import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  Layers,
  Plus,
  Search,
  Trash2,
  X,
} from '@/src/valdevra/iconsReact';
import type {
  ValdevraContentEntry,
  ValdevraContentStatus,
} from '@cmsvaldevra/sdk';
import { useValdevraRouter, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { resolveCoreProSettings } from '@/src/modules/core-pro';

type SortField = 'updated-desc' | 'title-asc' | 'title-desc' | 'revisions-desc' | 'status-asc';

interface ConfirmTarget {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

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
  const { kernel, snapshot, activeProjectId } = useValdevraStore();
  const projectId = activeProjectId ?? snapshot?.rootProjectId ?? null;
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

  const [sortBy, setSortBy] = useState<SortField>('updated-desc');
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const updateFilters = (next: {
    type?: string;
    status?: ValdevraContentStatus | 'all';
    q?: string;
  }) => {
    setPage(1);
    setSelectedIds([]);
    const filters = {
      type: next.type ?? selectedTypeId,
      status: next.status ?? statusFilter,
      q: next.q !== undefined ? next.q : search,
    };
    router.replace(
      projectId ? cmsRoutes.projectContent(projectId, filters) : cmsRoutes.content(filters)
    );
  };

  useEffect(() => {
    if (kernel) {
      void kernel.promoteDueScheduledEntries();
    }
  }, [kernel]);

  useEffect(() => {
    if (!confirmTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) setConfirmTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmTarget, busyAction]);

  const filteredAndSortedEntries = useMemo(() => {
    if (!snapshot) return [];
    const filtered = snapshot.entries.filter((entry) => {
      if (selectedTypeId !== 'all' && entry.typeId !== selectedTypeId) return false;
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return entry.title.toLowerCase().includes(q) || entry.slug.toLowerCase().includes(q);
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'title-asc':
          return a.title.localeCompare(b.title);
        case 'title-desc':
          return b.title.localeCompare(a.title);
        case 'revisions-desc':
          return b.revisions.length - a.revisions.length;
        case 'status-asc':
          return a.status.localeCompare(b.status);
        case 'updated-desc':
        default:
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      }
    });
  }, [snapshot, selectedTypeId, statusFilter, search, sortBy]);

  if (!kernel || !snapshot) return null;

  const canWrite = kernel.can('content:write');
  const canSchema = kernel.can('content:schema');

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageEntries = filteredAndSortedEntries.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const visibleSelectedSet = new Set(selectedIds);
  const allPageSelected =
    pageEntries.length > 0 && pageEntries.every((e) => visibleSelectedSet.has(e.id));

  const toggleSelectAllOnPage = () => {
    if (allPageSelected) {
      const pageIdSet = new Set(pageEntries.map((e) => e.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...pageEntries.map((e) => e.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectId = (entryId: string) => {
    setSelectedIds((prev) =>
      prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
    );
  };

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
      router.push(
        projectId
          ? cmsRoutes.projectContentEntry(projectId, created.id, { from: 'content' })
          : cmsRoutes.contentEntry(created.id, { from: 'content' })
      );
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
    router.push(
      projectId
        ? cmsRoutes.projectContentEntry(projectId, duplicated.id, { from: 'content' })
        : cmsRoutes.contentEntry(duplicated.id, { from: 'content' })
    );
  };

  const handleBulkStatus = async (status: ValdevraContentStatus) => {
    if (!canWrite || selectedIds.length === 0) return;
    setBusyAction(true);
    try {
      const { updatedCount } = await kernel.bulkUpdateEntriesStatus(selectedIds, status);
      kernel.notify({
        title: `Updated ${updatedCount} entr${updatedCount === 1 ? 'y' : 'ies'} to ${status}`,
        variant: 'success',
      });
      setSelectedIds([]);
    } catch (err) {
      kernel.notify({
        title: 'Bulk update failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmTarget) return;
    setBusyAction(true);
    try {
      await confirmTarget.onConfirm();
      setConfirmTarget(null);
    } catch (err) {
      kernel.notify({
        title: 'Action failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Content Engine</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage Pages, Articles, and dynamic custom schemas with editorial workflows, bulk actions, and revisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSchema ? (
            <button
              type="button"
              onClick={() =>
                router.push(
                  projectId ? cmsRoutes.projectContentNewType(projectId) : cmsRoutes.contentNewType()
                )
              }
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

      {/* Type, Workflow, Sort & Search Filters */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between min-w-0">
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
                  onClick={() =>
                    setConfirmTarget({
                      title: `Delete content type "${selectedTypeId}"?`,
                      description:
                        'This removes the custom schema definition. Existing entries referencing this type will remain in storage until deleted separately.',
                      confirmLabel: 'Delete Type',
                      onConfirm: async () => {
                        await kernel.deleteCustomContentType(selectedTypeId);
                        updateFilters({ type: 'all' });
                        kernel.notify({ title: `Deleted custom type "${selectedTypeId}"` });
                      },
                    })
                  }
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

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
          <select
            aria-label="Sort content entries"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortField);
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            <option value="updated-desc">Recently updated</option>
            <option value="title-asc">Title (A–Z)</option>
            <option value="title-desc">Title (Z–A)</option>
            <option value="status-asc">Status</option>
            <option value="revisions-desc">Most revisions</option>
          </select>

          <div className="relative w-full sm:w-60">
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
      </div>

      {/* Bulk Action Bar */}
      {canWrite && selectedIds.length > 0 ? (
        <div
          role="region"
          aria-label="Bulk content actions"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs"
        >
          <span className="font-semibold text-slate-800 tabular-nums">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleBulkStatus('published')}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40"
            >
              Publish
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleBulkStatus('draft')}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40"
            >
              Move to Draft
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleBulkStatus('archived')}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40"
            >
              Archive
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() =>
                setConfirmTarget({
                  title: `Delete ${selectedIds.length} selected entr${selectedIds.length === 1 ? 'y' : 'ies'}?`,
                  description:
                    'This permanently deletes the selected entries and their revision histories.',
                  confirmLabel: `Delete (${selectedIds.length})`,
                  onConfirm: async () => {
                    const { deletedCount } = await kernel.bulkDeleteEntries(selectedIds);
                    setSelectedIds([]);
                    kernel.notify({
                      title: `Deleted ${deletedCount} entr${deletedCount === 1 ? 'y' : 'ies'}`,
                      variant: 'success',
                    });
                  },
                })
              }
              className="rounded border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              Delete Selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded px-2 py-1 text-slate-500 hover:text-slate-900"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {/* Entries Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {filteredAndSortedEntries.length === 0 ? (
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
              {pageEntries.map((entry) => (
                <div key={entry.id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    {canWrite ? (
                      <input
                        type="checkbox"
                        aria-label={`Select ${entry.title}`}
                        checked={visibleSelectedSet.has(entry.id)}
                        onChange={() => toggleSelectId(entry.id)}
                        className="mt-1 h-4 w-4 rounded border-slate-300"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          router.push(
                            projectId
                              ? cmsRoutes.projectContentEntry(projectId, entry.id, { from: 'content' })
                              : cmsRoutes.contentEntry(entry.id, { from: 'content' })
                          )
                        }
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
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${entry.title}`}
                      onClick={() =>
                        router.push(
                          projectId
                            ? cmsRoutes.projectContentEntry(projectId, entry.id, { from: 'content' })
                            : cmsRoutes.contentEntry(entry.id, { from: 'content' })
                        )
                      }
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
                          onClick={() =>
                            setConfirmTarget({
                              title: `Delete "${entry.title}"?`,
                              description: 'This permanently deletes this entry and its revisions.',
                              confirmLabel: 'Delete Entry',
                              onConfirm: async () => {
                                await kernel.deleteEntry(entry.id);
                                setSelectedIds((prev) => prev.filter((id) => id !== entry.id));
                                kernel.notify({ title: `Deleted "${entry.title}"`, variant: 'success' });
                              },
                            })
                          }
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
                    {canWrite ? (
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all entries on this page"
                          checked={allPageSelected}
                          onChange={toggleSelectAllOnPage}
                          className="h-4 w-4 rounded border-slate-300"
                        />
                      </th>
                    ) : null}
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Slug</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Revisions</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/60">
                      {canWrite ? (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${entry.title}`}
                            checked={visibleSelectedSet.has(entry.id)}
                            onChange={() => toggleSelectId(entry.id)}
                            className="h-4 w-4 rounded border-slate-300"
                          />
                        </td>
                      ) : null}
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              projectId
                                ? cmsRoutes.projectContentEntry(projectId, entry.id, { from: 'content' })
                                : cmsRoutes.contentEntry(entry.id, { from: 'content' })
                            )
                          }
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
                            onClick={() =>
                              router.push(
                                projectId
                                  ? cmsRoutes.projectContentEntry(projectId, entry.id, { from: 'content' })
                                  : cmsRoutes.contentEntry(entry.id, { from: 'content' })
                              )
                            }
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
                                onClick={() =>
                                  setConfirmTarget({
                                    title: `Delete "${entry.title}"?`,
                                    description:
                                      'This permanently deletes this entry and its revisions.',
                                    confirmLabel: 'Delete Entry',
                                    onConfirm: async () => {
                                      await kernel.deleteEntry(entry.id);
                                      setSelectedIds((prev) => prev.filter((id) => id !== entry.id));
                                      kernel.notify({ title: `Deleted "${entry.title}"`, variant: 'success' });
                                    },
                                  })
                                }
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

            {/* Pagination Footer */}
            <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  Showing {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, filteredAndSortedEntries.length)} of{' '}
                  {filteredAndSortedEntries.length}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Per page</span>
                  <select
                    aria-label="Entries per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <span className="font-mono tabular-nums px-2">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Confirmation Dialog */}
      {confirmTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="content-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => !busyAction && setConfirmTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="content-confirm-title" className="text-base font-bold text-slate-900">
                {confirmTarget.title}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                disabled={busyAction}
                onClick={() => setConfirmTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmTarget.description}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmTarget(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void runConfirmedAction()}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busyAction ? 'Deleting...' : confirmTarget.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
