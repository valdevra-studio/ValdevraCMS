import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  FolderTree,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from '@/src/valdevra/iconsReact';
import {
  deleteCustomCategoryGlobally,
  deleteTagGlobally,
  exportCatalogOrganizationJson,
  importCatalogOrganizationJson,
  normalizeTag,
  renameCustomCategoryGlobally,
  renameTagGlobally,
  saveCatalogOrganizationState,
  type CatalogItemDescriptor,
  type CatalogOrganizationState,
} from '@/src/catalog/catalogOrganization';

interface CatalogTaxonomyManagerModalProps {
  open: boolean;
  state: CatalogOrganizationState;
  descriptors: readonly CatalogItemDescriptor[];
  tagCounts: ReadonlyArray<{ tag: string; count: number }>;
  onClose: () => void;
  onNotify: (title: string, variant?: 'success' | 'default' | 'error') => void;
  onTagRenamed?: (oldTag: string, newTag: string) => void;
  onTagDeleted?: (tag: string) => void;
}

export function CatalogTaxonomyManagerModal({
  open,
  state,
  descriptors,
  tagCounts,
  onClose,
  onNotify,
  onTagRenamed,
  onTagDeleted,
}: CatalogTaxonomyManagerModalProps) {
  const [activeTab, setActiveTab] = useState<'tags' | 'categories' | 'backup'>('tags');
  const [tagSearch, setTagSearch] = useState('');
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [editingTagValue, setEditingTagValue] = useState('');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editingCatValue, setEditingCatValue] = useState('');
  const [confirmDeleteTag, setConfirmDeleteTag] = useState<string | null>(null);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return tagCounts;
    return tagCounts.filter((t) => t.tag.toLowerCase().includes(q));
  }, [tagCounts, tagSearch]);

  const categoryUsage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ov of Object.values(state.overrides)) {
      if (!ov.category) continue;
      const lower = ov.category.trim().toLowerCase();
      counts.set(lower, (counts.get(lower) ?? 0) + 1);
    }
    return counts;
  }, [state.overrides]);

  if (!open) return null;

  const handleRenameTag = (oldTag: string) => {
    const clean = normalizeTag(editingTagValue);
    if (!clean) return;
    const next = renameTagGlobally(state, descriptors, oldTag, clean);
    saveCatalogOrganizationState(next);
    setEditingTag(null);
    setEditingTagValue('');
    onTagRenamed?.(oldTag, clean);
    onNotify(`Renamed tag "${oldTag}" to "${clean}"`, 'success');
  };

  const handleDeleteTag = (tag: string) => {
    const next = deleteTagGlobally(state, descriptors, tag);
    saveCatalogOrganizationState(next);
    setConfirmDeleteTag(null);
    onTagDeleted?.(tag);
    onNotify(`Removed tag "${tag}" from catalog`, 'default');
  };

  const handleRenameCategory = (oldCat: string) => {
    const clean = editingCatValue.trim();
    if (!clean || clean === 'All') return;
    const next = renameCustomCategoryGlobally(state, oldCat, clean);
    saveCatalogOrganizationState(next);
    setEditingCat(null);
    setEditingCatValue('');
    onNotify(`Renamed category "${oldCat}" to "${clean}"`, 'success');
  };

  const handleDeleteCategory = (cat: string) => {
    const next = deleteCustomCategoryGlobally(state, cat);
    saveCatalogOrganizationState(next);
    setConfirmDeleteCat(null);
    onNotify(`Deleted custom category "${cat}"`, 'default');
  };

  const handleExport = () => {
    const json = exportCatalogOrganizationJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valdevra-catalog-layout-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('Exported catalog tags & order JSON', 'success');
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = importCatalogOrganizationJson(content);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      saveCatalogOrganizationState(result.state);
      onNotify(
        `Imported ${result.overrideCount} item edit(s) and ${result.categoryCount} custom categor${result.categoryCount === 1 ? 'y' : 'ies'}`,
        'success'
      );
      onClose();
    };
    reader.onerror = () => {
      setImportError('Failed to read the selected file.');
    };
    reader.readAsText(file);
  };

  const overrideCount = Object.keys(state.overrides).length;

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-taxonomy-title"
        className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-slate-700 shrink-0" aria-hidden="true" />
              <h2 id="catalog-taxonomy-title" className="text-base font-bold text-slate-900">
                Manage Catalog Tags, Categories &amp; Layout
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Rename or remove tags across all items, manage custom categories, or export/import your layout.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close taxonomy manager"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div
          role="tablist"
          aria-label="Taxonomy manager tabs"
          className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-5 py-2 shrink-0"
        >
          {(
            [
              { id: 'tags', label: `Tags (${tagCounts.length})`, Icon: Tag },
              {
                id: 'categories',
                label: `Custom Categories (${state.customCategories.length})`,
                Icon: FolderTree,
              },
              { id: 'backup', label: 'Export / Import', Icon: Download },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => {
                setActiveTab(id);
                setImportError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === id
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'tags' ? (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  placeholder="Search tags to rename or remove..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
                />
              </div>

              {filteredTags.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No tags match &ldquo;{tagSearch}&rdquo;.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {filteredTags.slice(0, 80).map(({ tag, count }) => {
                    const isEditing = editingTag === tag;
                    const isConfirmingDelete = confirmDeleteTag === tag;
                    return (
                      <div
                        key={tag}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50/70"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-2 min-w-0">
                            <input
                              type="text"
                              autoFocus
                              value={editingTagValue}
                              onChange={(e) => setEditingTagValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameTag(tag);
                                if (e.key === 'Escape') setEditingTag(null);
                              }}
                              className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => handleRenameTag(tag)}
                              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTag(null)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-800 truncate">
                                <Tag className="h-2.5 w-2.5 text-slate-400 shrink-0" aria-hidden="true" />
                                {tag}
                              </span>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {count} item{count === 1 ? '' : 's'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isConfirmingDelete ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTag(tag)}
                                    className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTag(null)}
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTag(tag);
                                      setEditingTagValue(tag);
                                      setConfirmDeleteTag(null);
                                    }}
                                    aria-label={`Rename tag ${tag}`}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                                    Rename
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTag(tag)}
                                    aria-label={`Delete tag ${tag}`}
                                    className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {filteredTags.length > 80 ? (
                <p className="text-[11px] text-slate-500 text-center">
                  Showing top 80 of {filteredTags.length} tags. Use search above to narrow down.
                </p>
              ) : null}
            </>
          ) : null}

          {activeTab === 'categories' ? (
            state.customCategories.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-8 text-center space-y-1.5">
                <FolderTree className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-700">No custom categories yet</p>
                <p className="text-xs text-slate-500">
                  Create a custom category by clicking the tag icon on any catalog card and typing a new category name.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {state.customCategories.map((cat) => {
                  const usage = categoryUsage.get(cat.toLowerCase()) ?? 0;
                  const isEditing = editingCat === cat;
                  const isConfirmingDelete = confirmDeleteCat === cat;
                  return (
                    <div
                      key={cat}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-slate-50/70"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-2 min-w-0">
                          <input
                            type="text"
                            autoFocus
                            value={editingCatValue}
                            onChange={(e) => setEditingCatValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameCategory(cat);
                              if (e.key === 'Escape') setEditingCat(null);
                            }}
                            className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameCategory(cat)}
                            className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCat(null)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 truncate">{cat}</span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {usage} assigned
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isConfirmingDelete ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCategory(cat)}
                                  className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCat(null)}
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCat(cat);
                                    setEditingCatValue(cat);
                                    setConfirmDeleteCat(null);
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <Edit3 className="h-3 w-3" aria-hidden="true" />
                                  Rename
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCat(cat)}
                                  className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                  aria-label={`Delete custom category ${cat}`}
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : null}

          {activeTab === 'backup' ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-900">Export Catalog Organization</p>
                <p className="text-xs text-slate-600">
                  Download a JSON backup of your custom tags, category assignments, theme surfaces, pinned items, and manual ordering ({overrideCount} customized item{overrideCount === 1 ? '' : 's'}, {state.customCategories.length} custom categor{state.customCategories.length === 1 ? 'y' : 'ies'}).
                </p>
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download Layout JSON
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-900">Import Catalog Organization</p>
                <p className="text-xs text-slate-600">
                  Restore a previously exported Valdevra catalog layout JSON file. Imported rules are validated before applying.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    handleImportFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Choose JSON File
                </button>
                {importError ? (
                  <p role="alert" className="text-xs font-medium text-red-700 pt-1">
                    {importError}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
