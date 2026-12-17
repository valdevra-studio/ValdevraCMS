import React, { useEffect, useState } from 'react';
import { useValdevraRouter, useValdevraSearch } from '@/src/core/navigation';
import { Copy, Edit3, ExternalLink, Layers, Plus, Search, Trash2 } from 'lucide-react';
import type {
  ValdevraContentEntry,
  ValdevraContentStatus,
  ValdevraContentTypeSchema,
  ValdevraFieldDefinition,
} from '@cmsvaldevra/sdk';
import { parseQueryString } from '@/src/core/routing';
import { useValdevraStore } from '@/src/core/store';
import { resolveCoreProSettings } from '@/src/modules/core-pro';

function toSingular(plural: string): string {
  const trimmed = plural.trim();
  if (!trimmed) return 'Entry';
  if (/ies$/i.test(trimmed)) return trimmed.replace(/ies$/i, 'y');
  if (/(ch|sh|x|z|s)es$/i.test(trimmed)) return trimmed.replace(/es$/i, '');
  if (/s$/i.test(trimmed) && !/ss$/i.test(trimmed)) return trimmed.replace(/s$/i, '');
  return trimmed;
}

export function ContentManagerView() {
  const router = useValdevraRouter();
  const navSearch = useValdevraSearch();
  const { kernel, snapshot } = useValdevraStore();
  const urlType = parseQueryString(navSearch).type || 'all';
  const [selectedTypeId, setSelectedTypeId] = useState<string>(urlType);
  const [prevUrlType, setPrevUrlType] = useState<string>(urlType);
  const [statusFilter, setStatusFilter] = useState<ValdevraContentStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [showTypeBuilder, setShowTypeBuilder] = useState(false);

  if (urlType !== prevUrlType) {
    setPrevUrlType(urlType);
    setSelectedTypeId(urlType);
  }

  // New Content Type Builder state
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeId, setNewTypeId] = useState('');
  const [newTypePrefix, setNewTypePrefix] = useState('/items/');
  const [newTypeFields, setNewTypeFields] = useState<ValdevraFieldDefinition[]>([
    { key: 'summary', label: 'Summary', type: 'textarea', localizable: true },
  ]);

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
    const slug = `${prefix.endsWith('/') ? prefix : `${prefix}/`}untitled-${Date.now().toString(36)}`;
    const registeredBlock = snapshot.blocks.find((b) => b.type === defaultBlockType);
    const initialBlockData = registeredBlock?.defaultData
      ? structuredClone(registeredBlock.defaultData)
      : defaultBlockType === 'heading'
        ? { level: 2, text: 'Section Heading' }
        : defaultBlockType === 'image'
          ? { url: '/assets/images/hero_editorial_studio.jpg', alt: '', caption: '' }
          : { text: 'Start writing...' };
    const blockSuffix = Math.random().toString(36).slice(2, 6);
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
              id: `blk-${Date.now().toString(36)}-${blockSuffix}-${defaultBlockType}`,
              type: defaultBlockType,
              data: initialBlockData,
            },
          ],
        },
        'Initial entry created'
      );
      router.push(`/admin/editor/${created.id}`);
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
    router.push(`/admin/editor/${duplicated.id}`);
  };

  const handleCreateContentType = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = (newTypeId || newTypeName)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!id || !newTypeName.trim()) return;

    const schema: ValdevraContentTypeSchema = {
      id,
      name: newTypeName.trim(),
      singularName: toSingular(newTypeName),
      slugPrefix: newTypePrefix.startsWith('/') ? newTypePrefix : `/${newTypePrefix}`,
      supportsBlocks: true,
      supportsI18n: true,
      fields: newTypeFields.filter((f) => f.key.trim() && f.label.trim()),
      registeredBy: 'custom-schema-builder',
    };
    await kernel.saveCustomContentType(schema);
    setNewTypeName('');
    setNewTypeId('');
    setShowTypeBuilder(false);
    setSelectedTypeId(schema.id);
    kernel.notify({ title: `Content Type "${schema.name}" created`, variant: 'success' });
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
              onClick={() => setShowTypeBuilder((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              {showTypeBuilder ? 'Close Schema Builder' : 'New Content Type'}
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

      {/* Custom Content Type Builder */}
      {showTypeBuilder ? (
        <form
          onSubmit={(e) => void handleCreateContentType(e)}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Define Custom Content Type Schema
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-medium text-slate-700">
              Plural Name
              <input
                type="text"
                required
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="Case Studies"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Type ID (slug)
              <input
                type="text"
                value={newTypeId}
                onChange={(e) => setNewTypeId(e.target.value)}
                placeholder="case-study"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              URL Prefix
              <input
                type="text"
                value={newTypePrefix}
                onChange={(e) => setNewTypePrefix(e.target.value)}
                placeholder="/case-studies/"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-700">Schema Fields</p>
              <button
                type="button"
                onClick={() =>
                  setNewTypeFields((prev) => [
                    ...prev,
                    { key: `field_${prev.length + 1}`, label: 'Custom Field', type: 'text' },
                  ])
                }
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                + Add Field
              </button>
            </div>
            {newTypeFields.map((field, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  aria-label="Field key"
                  value={field.key}
                  onChange={(e) =>
                    setNewTypeFields((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, key: e.target.value } : f))
                    )
                  }
                  placeholder="field_key"
                  className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                />
                <input
                  type="text"
                  aria-label="Field label"
                  value={field.label}
                  onChange={(e) =>
                    setNewTypeFields((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, label: e.target.value } : f))
                    )
                  }
                  placeholder="Field Label"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  aria-label="Field type"
                  value={field.type}
                  onChange={(e) =>
                    setNewTypeFields((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, type: e.target.value } : f))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="text">Text</option>
                  <option value="textarea">Textarea</option>
                  <option value="richtext">Rich Text</option>
                  <option value="media">Media Picker</option>
                  <option value="boolean">Boolean Toggle</option>
                  <option value="date">Date</option>
                  {snapshot.fieldTypes.map((ft) => (
                    <option key={ft.type} value={ft.type}>
                      {ft.label} (Plugin)
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Save Content Type
          </button>
        </form>
      ) : null}

      {/* Type & Workflow Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setSelectedTypeId('all')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                selectedTypeId === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All Types
            </button>
            {snapshot.contentTypes.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => setSelectedTypeId(ct.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  selectedTypeId === ct.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {ct.name}
              </button>
            ))}
          </div>

          {selectedTypeId !== 'all' ? (
            <div className="inline-flex items-center gap-1.5">
              <a
                href={`/archive/${selectedTypeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                View Archive
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              {canSchema && !['page', 'post'].includes(selectedTypeId) ? (
                <button
                  type="button"
                  onClick={() => {
                    void kernel.deleteCustomContentType(selectedTypeId);
                    setSelectedTypeId('all');
                    kernel.notify({ title: `Deleted custom type "${selectedTypeId}"` });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete Type
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(['all', 'published', 'draft', 'scheduled', 'archived'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                  statusFilter === status ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter entries"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
          <div className="overflow-x-auto">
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
                        onClick={() => router.push(`/admin/editor/${entry.id}`)}
                        className="text-left hover:underline"
                      >
                        {entry.title}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{entry.typeId}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{entry.slug}</td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-700">{entry.status}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                      {entry.revisions.length}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Edit ${entry.title}`}
                          onClick={() => router.push(`/admin/editor/${entry.id}`)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
        )}
      </div>
    </div>
  );
}
