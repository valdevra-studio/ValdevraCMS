import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ImageOff,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from '@/src/valdevra/iconsReact';
import type { ValdevraMediaItem } from '@cmsvaldevra/sdk';
import { sanitizeUrl } from '@/src/core/security/sanitizer';
import { useValdevraStore } from '@/src/core/store';

type MediaSort = 'newest' | 'name-asc' | 'size-desc';

export function MediaLibraryView() {
  const { kernel, snapshot } = useValdevraStore();
  const [urlInput, setUrlInput] = useState('');
  const [filenameInput, setFilenameInput] = useState('');
  const [altInput, setAltInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [mimeFilter, setMimeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<MediaSort>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isDragging, setIsDragging] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [editingItem, setEditingItem] = useState<ValdevraMediaItem | null>(null);
  const [editFilename, setEditFilename] = useState('');
  const [editAlt, setEditAlt] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ValdevraMediaItem | null>(null);

  useEffect(() => {
    if (!editingItem && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingItem(null);
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingItem, deleteTarget]);

  const filteredMedia = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = snapshot.media.filter((item) => {
      if (mimeFilter !== 'all' && item.mimeType !== mimeFilter) return false;
      if (q) {
        return item.filename.toLowerCase().includes(q) || item.alt.toLowerCase().includes(q);
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name-asc') return a.filename.localeCompare(b.filename);
      if (sortBy === 'size-desc') return (b.sizeBytes || 0) - (a.sizeBytes || 0);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [snapshot, searchQuery, mimeFilter, sortBy]);

  if (!kernel || !snapshot) return null;
  const canWrite = kernel.can('media:write');

  const mimeTypes = Array.from(new Set(snapshot.media.map((m) => m.mimeType))).sort();

  const processFile = (file: File) => {
    if (!canWrite) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      kernel.notify({
        title: 'Unsupported image format',
        description: 'Upload a PNG, JPEG, WebP, or GIF image.',
        variant: 'error',
      });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      kernel.notify({
        title: 'Image exceeds 2 MB limit',
        description: 'Use an image under 2 MB or register an external URL.',
        variant: 'error',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await kernel.addMediaItem({
          filename: file.name,
          url: reader.result,
          mimeType: file.type || 'image/png',
          sizeBytes: file.size,
          alt: file.name.replace(/\.[^.]+$/, ''),
          uploadedBy: snapshot.activeUserId,
        });
        kernel.notify({ title: `Uploaded ${file.name}`, variant: 'success' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !canWrite) return;
    const safeUrl = sanitizeUrl(urlInput.trim());
    if (safeUrl === '#') {
      kernel.notify({
        title: 'Invalid media URL',
        description: 'Enter a valid http(s) URL or relative /assets/ path.',
        variant: 'error',
      });
      return;
    }
    await kernel.addMediaItem({
      filename: filenameInput.trim() || 'external-asset.jpg',
      url: safeUrl,
      mimeType: 'image/jpeg',
      sizeBytes: 0,
      alt: altInput.trim() || 'Media asset',
      uploadedBy: snapshot.activeUserId,
    });
    setUrlInput('');
    setFilenameInput('');
    setAltInput('');
    kernel.notify({ title: 'Media asset added', variant: 'success' });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      Array.from(files).forEach(processFile);
    }
    e.target.value = '';
  };

  const copyUrl = (id: string, url: string) => {
    const fallbackCopy = () => {
      if (typeof document === 'undefined') return;
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch {
        // Clipboard unavailable in restricted sandbox
      }
      document.body.removeChild(textarea);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
  };

  const formatSize = (bytes: number) =>
    bytes > 0 ? `${Math.round(bytes / 1024)} KB` : 'External URL';

  const openEditor = (item: ValdevraMediaItem) => {
    setEditingItem(item);
    setEditFilename(item.filename);
    setEditAlt(item.alt);
  };

  const saveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !canWrite) return;
    try {
      await kernel.updateMediaItem(editingItem.id, {
        filename: editFilename,
        alt: editAlt,
      });
      kernel.notify({ title: 'Media metadata updated', variant: 'success' });
      setEditingItem(null);
    } catch (err) {
      kernel.notify({
        title: 'Unable to update metadata',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Media Library</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload local images, register external URLs, and manage accessible alt metadata.
          </p>
        </div>

        {canWrite ? (
          <label className="inline-flex self-start sm:self-auto cursor-pointer items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Image
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        ) : null}
      </div>

      {/* Drag-and-drop upload zone + URL registration */}
      {canWrite ? (
        <div className="space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              Array.from(e.dataTransfer.files).forEach(processFile);
            }}
            className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
              isDragging
                ? 'border-slate-900 bg-slate-100'
                : 'border-slate-300 bg-slate-50/60'
            }`}
          >
            <Upload className="mx-auto h-5 w-5 text-slate-500" aria-hidden="true" />
            <p className="mt-1.5 text-xs font-medium text-slate-700">
              Drag and drop PNG, JPEG, WebP, or GIF images here (max 2 MB each)
            </p>
          </div>

          <form
            onSubmit={(e) => void handleAddByUrl(e)}
            className="rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 items-end"
          >
            <label className="block text-xs font-medium text-slate-700">
              Asset URL
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="/assets/images/..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Filename
              <input
                type="text"
                value={filenameInput}
                onChange={(e) => setFilenameInput(e.target.value)}
                placeholder="studio-cover.jpg"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Alt Description
              <input
                type="text"
                value={altInput}
                onChange={(e) => setAltInput(e.target.value)}
                placeholder="Accessible alt text"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-9 sm:min-h-0 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Register Asset
            </button>
          </form>
        </div>
      ) : null}

      {/* Filter, Sort & View Controls */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Filter media assets"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by filename or alt text..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Filter by image format"
            value={mimeFilter}
            onChange={(e) => setMimeFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            <option value="all">All formats</option>
            {mimeTypes.map((mime) => (
              <option key={mime} value={mime}>
                {mime}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort media assets"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as MediaSort)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            <option value="newest">Newest first</option>
            <option value="name-asc">Filename (A–Z)</option>
            <option value="size-desc">Largest first</option>
          </select>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3">
          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filteredMedia.length} of {snapshot.media.length} assets
          </span>
          <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`rounded p-1.5 ${viewMode === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`rounded p-1.5 ${viewMode === 'list' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {filteredMedia.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          No media assets match the current filter.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredMedia.map((item) => (
            <div
              key={item.id}
              className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white flex flex-col"
            >
              <div className="aspect-[4/3] bg-slate-100 border-b border-slate-200 overflow-hidden flex items-center justify-center">
                {failedImageIds[item.id] ? (
                  <div className="flex flex-col items-center gap-1.5 px-4 text-center text-slate-400">
                    <ImageOff className="h-6 w-6" aria-hidden="true" />
                    <span className="font-mono text-[11px] truncate max-w-full">Preview unavailable</span>
                  </div>
                ) : (
                  <img
                    src={item.url}
                    alt={item.alt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImageIds((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-900 truncate">
                    {item.filename}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{item.alt}</p>
                  <p className="font-mono text-[11px] text-slate-400 tabular-nums mt-1">
                    {formatSize(item.sizeBytes)} · {item.mimeType}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => copyUrl(item.id, item.url)}
                    className="inline-flex min-h-9 sm:min-h-0 items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy URL
                      </>
                    )}
                  </button>
                  {canWrite ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit metadata for ${item.filename}`}
                        onClick={() => openEditor(item)}
                        className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${item.filename}`}
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="valdevra-table-scroll">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Alt Text</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMedia.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-14 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-100 flex items-center justify-center">
                          {failedImageIds[item.id] ? (
                            <ImageOff className="h-4 w-4 text-slate-400" aria-hidden="true" />
                          ) : (
                            <img
                              src={item.url}
                              alt={item.alt}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImageIds((prev) => ({ ...prev, [item.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <span className="font-mono font-semibold text-slate-900 truncate max-w-[220px]">
                          {item.filename}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 max-w-[240px] truncate">{item.alt}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{item.mimeType}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatSize(item.sizeBytes)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => copyUrl(item.id, item.url)}
                          className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          {copiedId === item.id ? 'Copied' : 'Copy'}
                        </button>
                        {canWrite ? (
                          <>
                            <button
                              type="button"
                              aria-label={`Edit metadata for ${item.filename}`}
                              onClick={() => openEditor(item)}
                              className="rounded border border-slate-300 p-1 text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${item.filename}`}
                              onClick={() => setDeleteTarget(item)}
                              className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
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
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-edit-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setEditingItem(null)}
        >
          <form
            onSubmit={(e) => void saveMetadata(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="media-edit-title" className="text-base font-bold text-slate-900">
                Edit Media Details
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setEditingItem(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Filename
              <input
                type="text"
                required
                value={editFilename}
                onChange={(e) => setEditFilename(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Alt Text (Accessibility)
              <input
                type="text"
                value={editAlt}
                onChange={(e) => setEditAlt(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
          >
            <h2 id="media-delete-title" className="text-base font-bold text-slate-900">
              Delete "{deleteTarget.filename}"?
            </h2>
            <p className="text-xs text-slate-600">
              Any content blocks referencing this asset URL may show a fallback preview until replaced.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await kernel.deleteMediaItem(deleteTarget.id);
                  kernel.notify({ title: `Deleted ${deleteTarget.filename}`, variant: 'success' });
                  setDeleteTarget(null);
                }}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete Asset
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
