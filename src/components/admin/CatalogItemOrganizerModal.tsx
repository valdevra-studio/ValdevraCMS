import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Tag, X } from '@/src/valdevra/iconsReact';
import {
  buildCatalogItemKey,
  normalizeTag,
  normalizeTags,
  type CatalogEditableThemeSurface,
  type CatalogItemKind,
  type CatalogOrganizationState,
} from '@/src/catalog/catalogOrganization';

export interface CatalogOrganizerTarget {
  kind: CatalogItemKind;
  id: string;
  name: string;
  defaultCategory: string;
  defaultTags: readonly string[];
  defaultThemeSurface?: CatalogEditableThemeSurface;
  availableCategories: readonly string[];
  suggestedTags: readonly string[];
}

interface CatalogItemOrganizerModalProps {
  target: CatalogOrganizerTarget | null;
  state: CatalogOrganizationState;
  onClose: () => void;
  onSave: (
    key: string,
    payload: {
      tags: string[];
      category: string;
      themeSurface?: CatalogEditableThemeSurface;
      pinned: boolean;
    }
  ) => void;
  onReset: (key: string) => void;
}

const KIND_LABELS: Record<CatalogItemKind, string> = {
  plugin: 'Plugin',
  theme: 'Theme',
  'dashboard-theme': 'Dashboard Theme',
  master: 'Master Suite',
  'website-widget': 'Website Widget',
  'dashboard-widget': 'Dashboard Widget',
  core: 'Core Module',
  'framework-package': 'Framework Package',
};

function OrganizerForm({
  target,
  state,
  onClose,
  onSave,
  onReset,
}: {
  target: CatalogOrganizerTarget;
  state: CatalogOrganizationState;
  onClose: () => void;
  onSave: CatalogItemOrganizerModalProps['onSave'];
  onReset: CatalogItemOrganizerModalProps['onReset'];
}) {
  const key = buildCatalogItemKey(target.kind, target.id);
  const existing = state.overrides[key];

  const [tags, setTags] = useState<string[]>(() =>
    existing?.tags !== undefined ? [...existing.tags] : normalizeTags(target.defaultTags)
  );
  const [tagInput, setTagInput] = useState('');
  const [category, setCategory] = useState(() => existing?.category ?? target.defaultCategory);
  const [customCategory, setCustomCategory] = useState('');
  const [themeSurface, setThemeSurface] = useState<CatalogEditableThemeSurface | undefined>(
    () => existing?.themeSurface ?? target.defaultThemeSurface
  );
  const [pinned, setPinned] = useState(() => Boolean(existing?.pinned));

  const addTagFromInput = (rawValue: string) => {
    const parts = rawValue.split(',');
    setTags((prev) => normalizeTags([...prev, ...parts]));
    setTagInput('');
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t.toLowerCase() !== tagToRemove.toLowerCase()));
  };

  const categoryChoices = Array.from(
    new Set(
      [
        target.defaultCategory,
        ...target.availableCategories,
        ...state.customCategories,
        ...(existing?.category ? [existing.category] : []),
      ]
        .map((c) => c.trim())
        .filter((c) => c && c !== 'All')
    )
  );

  const quickSuggestions = target.suggestedTags
    .filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()))
    .slice(0, 12);

  const isTheme = target.kind === 'theme' || target.kind === 'dashboard-theme';
  const effectiveCategory = customCategory.trim() || category.trim() || target.defaultCategory;
  const hasAnyOverride = Boolean(existing);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pendingTag = normalizeTag(tagInput);
    const finalTags = pendingTag ? normalizeTags([...tags, pendingTag]) : tags;
    onSave(key, {
      tags: finalTags,
      category: effectiveCategory,
      themeSurface: isTheme ? themeSurface : undefined,
      pinned,
    });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-5 max-h-[80vh] overflow-y-auto">
      {/* Category assignment */}
      <div className="space-y-2">
        <label
          htmlFor="organizer-category-select"
          className="block text-xs font-semibold text-slate-800"
        >
          Display in Category
        </label>
        <select
          id="organizer-category-select"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
        >
          {categoryChoices.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label="Or create a new custom category"
          value={customCategory}
          onChange={(e) => setCustomCategory(e.target.value)}
          placeholder="Or type a new category name (overrides selection)..."
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
        />
      </div>

      {/* Theme surface override */}
      {isTheme && themeSurface ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-800">Theme Surface Tab</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'website', label: 'Website' },
                { id: 'app', label: 'App' },
                { id: 'dashboard', label: 'Dashboard' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setThemeSurface(opt.id)}
                className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  themeSurface === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Choose which tab under Themes displays this item.
          </p>
        </div>
      ) : null}

      {/* Tags editor */}
      <div className="space-y-2">
        <label htmlFor="organizer-tag-input" className="block text-xs font-semibold text-slate-800">
          Tags ({tags.length})
        </label>
        <div className="flex flex-wrap gap-1.5 min-h-[34px] rounded-md border border-slate-200 bg-slate-50 p-2">
          {tags.length === 0 ? (
            <span className="text-xs text-slate-400">No tags assigned yet.</span>
          ) : (
            tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-800"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  aria-label={`Remove tag ${tag}`}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="flex gap-2">
          <input
            id="organizer-tag-input"
            type="text"
            value={tagInput}
            onChange={(e) => {
              const val = e.target.value;
              if (val.includes(',')) {
                addTagFromInput(val);
              } else {
                setTagInput(val);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTagFromInput(tagInput);
              }
            }}
            placeholder="Add tag (press Enter or comma)..."
            className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={() => addTagFromInput(tagInput)}
            disabled={!normalizeTag(tagInput)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>

        {quickSuggestions.length > 0 ? (
          <div className="space-y-1 pt-1">
            <p className="text-[11px] text-slate-500">Quick-add existing tags:</p>
            <div className="flex flex-wrap gap-1">
              {quickSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTags((prev) => normalizeTags([...prev, s]))}
                  className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 cursor-pointer"
                >
                  + {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Pin toggle */}
      <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
        <div>
          <p className="text-xs font-semibold text-slate-900">Pin to top</p>
          <p className="text-[11px] text-slate-500">
            Keep this item pinned ahead of unpinned items in manual order.
          </p>
        </div>
        <input
          type="checkbox"
          checked={pinned}
          onChange={(e) => setPinned(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300"
        />
      </label>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
        {hasAnyOverride ? (
          <button
            type="button"
            onClick={() => {
              onReset(key);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Default
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">Using default catalog values</span>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </div>
    </form>
  );
}

export function CatalogItemOrganizerModal({
  target,
  state,
  onClose,
  onSave,
  onReset,
}: CatalogItemOrganizerModalProps) {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const key = buildCatalogItemKey(target.kind, target.id);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-organizer-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-slate-700 shrink-0" aria-hidden="true" />
              <h2 id="catalog-organizer-title" className="text-base font-bold text-slate-900 truncate">
                Organize {target.name}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {KIND_LABELS[target.kind]} · Default category: {target.defaultCategory}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close organizer modal"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <OrganizerForm
          key={key}
          target={target}
          state={state}
          onClose={onClose}
          onSave={onSave}
          onReset={onReset}
        />
      </div>
    </div>
  );
}
