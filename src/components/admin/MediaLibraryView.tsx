import React, { useState } from 'react';
import { Check, Copy, ImageOff, Plus, Search, Trash2, Upload } from 'lucide-react';
import { sanitizeUrl } from '@/src/core/security/sanitizer';
import { useValdevraStore } from '@/src/core/store';

export function MediaLibraryView() {
  const { kernel, snapshot } = useValdevraStore();
  const [urlInput, setUrlInput] = useState('');
  const [filenameInput, setFilenameInput] = useState('');
  const [altInput, setAltInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});

  if (!kernel || !snapshot) return null;
  const canWrite = kernel.can('media:write');
  const filteredMedia = searchQuery.trim()
    ? snapshot.media.filter((item) => {
        const q = searchQuery.toLowerCase();
        return item.filename.toLowerCase().includes(q) || item.alt.toLowerCase().includes(q);
      })
    : snapshot.media;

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
      sizeBytes: 120000,
      alt: altInput.trim() || 'Media asset',
      uploadedBy: snapshot.activeUserId,
    });
    setUrlInput('');
    setFilenameInput('');
    setAltInput('');
    kernel.notify({ title: 'Media asset added', variant: 'success' });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canWrite) return;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Media Library</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload local images or register external asset URLs for pages and block layouts.
          </p>
        </div>

        {canWrite ? (
          <label className="inline-flex self-start sm:self-auto cursor-pointer items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        ) : null}
      </div>

      {canWrite ? (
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
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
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
        <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
          {filteredMedia.length} of {snapshot.media.length} assets
        </span>
      </div>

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
                  {Math.round(item.sizeBytes / 1024)} KB · {item.mimeType}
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
                  <button
                    type="button"
                    aria-label={`Delete ${item.filename}`}
                    onClick={() => void kernel.deleteMediaItem(item.id)}
                    className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
