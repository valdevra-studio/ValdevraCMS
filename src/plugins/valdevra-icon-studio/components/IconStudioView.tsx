import React, { useMemo, useState } from 'react';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import {
  detectDuplicateIconBodies,
  getFavoriteIcons,
  getIconCategories,
  getIconRegistryStats,
  getRecentIcons,
  recordRecentIcon,
  registerIcon,
  removeIcon,
  renderIconSvg,
  searchIcons,
  toggleFavoriteIcon,
  type IconCategory,
  type ValdevraIconDefinition,
} from '@/src/valdevra/icons';
import { cx } from '@/src/valdevra/classes';
import type { IconStudioSettings } from '../settings';

export function IconStudioView({ getSettings }: { getSettings: () => IconStudioSettings }) {
  const settings = getSettings();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<IconCategory | 'All' | 'Favorites' | 'Recent'>('All');
  const [size, setSize] = useState(settings.defaultSize);
  const [strokeWidth, setStrokeWidth] = useState(settings.defaultStrokeWidth);
  const [color, setColor] = useState('#0f172a');
  const [selectedName, setSelectedName] = useState('sparkles');
  const [tick, setTick] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<IconCategory>('Design');
  const [newTags, setNewTags] = useState('');
  const [newBody, setNewBody] = useState('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>');
  const [feedback, setFeedback] = useState('');

  void tick;
  const categories = useMemo(() => getIconCategories(), []);
  const stats = getIconRegistryStats();
  const favorites = getFavoriteIcons();
  const recents = getRecentIcons();
  const duplicates = detectDuplicateIconBodies();

  const icons = useMemo(() => {
    void tick;
    if (category === 'Favorites') {
      const favSet = new Set(favorites);
      return searchIcons(query, 'All').filter((i) => favSet.has(i.name));
    }
    if (category === 'Recent') {
      const recMap = new Map(recents.map((name, idx) => [name, idx]));
      return searchIcons(query, 'All')
        .filter((i) => recMap.has(i.name))
        .sort((a, b) => (recMap.get(a.name) ?? 0) - (recMap.get(b.name) ?? 0));
    }
    return searchIcons(query, category);
  }, [query, category, favorites, recents, tick]);

  const selectedIcon: ValdevraIconDefinition | undefined =
    icons.find((i) => i.name === selectedName) ?? searchIcons(selectedName, 'All')[0];

  const handleSelect = (name: string) => {
    setSelectedName(name);
    recordRecentIcon(name);
    setTick((t) => t + 1);
  };

  const handleToggleFav = (name: string) => {
    toggleFavoriteIcon(name);
    setTick((t) => t + 1);
  };

  const handleRegisterCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const res = registerIcon({
      name: newName,
      category: newCategory,
      tags: newTags.split(',').map((t) => t.trim()).filter(Boolean),
      body: newBody,
      custom: true,
      license: 'Custom',
    });
    if (!res.valid) {
      setFeedback(res.errors.join(' '));
      return;
    }
    setFeedback(`Registered custom icon "${newName.trim().toLowerCase()}".`);
    setSelectedName(newName.trim().toLowerCase());
    setNewName('');
    setNewTags('');
    setShowAddForm(false);
    setTick((t) => t + 1);
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(`Copied ${label}.`);
    } catch {
      setFeedback(`Clipboard unavailable to copy ${label}.`);
    }
  };

  const jsxSnippet = selectedIcon
    ? `<ValdevraIcon name="${selectedIcon.name}" size={${size}} strokeWidth={${strokeWidth}} color="${color}" />`
    : '';
  const svgSnippet = selectedIcon
    ? renderIconSvg(selectedIcon.name, { size, strokeWidth, color })
    : '';

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ValdevraIcon name="palette" size={20} className="text-slate-700 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900 truncate">Valdevra Icon Studio</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {stats.total} icons registered ({stats.builtIn} built-in, {stats.custom} custom) · {stats.categories} categories · {duplicates.length} duplicate bodies
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 self-start sm:self-auto"
        >
          <ValdevraIcon name="plus" size={14} />
          Register Custom SVG
        </button>
      </header>

      {feedback && (
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {feedback}
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleRegisterCustom} className="rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Icon Name (kebab-case)</span>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="brand-mark"
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Category</span>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as IconCategory)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs font-medium text-slate-700">Tags (comma-separated)</span>
            <input
              type="text"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="logo, badge, custom"
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs font-medium text-slate-700">SVG Inner Markup (sanitized automatically)</span>
            <textarea
              rows={2}
              required
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono"
            />
          </label>
          <div className="md:col-span-2 flex gap-2">
            <button type="submit" className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
              Save Icon
            </button>
            <button type="button" onClick={() => setShowAddForm(false)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search icon name, tag, or alias..."
              aria-label="Search icons"
              className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
              aria-label="Filter icon category"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="All">All Categories</option>
              <option value="Favorites">Favorites ({favorites.length})</option>
              <option value="Recent">Recent ({recents.length})</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2 rounded-lg border border-slate-200 bg-white p-3 max-h-[520px] overflow-y-auto">
            {icons.map((icon) => {
              const active = selectedIcon?.name === icon.name;
              return (
                <button
                  key={icon.name}
                  type="button"
                  onClick={() => handleSelect(icon.name)}
                  className={cx(
                    'flex flex-col items-center justify-center gap-1.5 rounded-md border p-2.5 text-center transition',
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-100 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-white'
                  )}
                >
                  <ValdevraIcon
                    name={icon.name}
                    size={size}
                    strokeWidth={strokeWidth}
                    color={active ? '#ffffff' : color}
                  />
                  <span className="w-full truncate text-[10px] font-mono">{icon.name}</span>
                </button>
              );
            })}
            {icons.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-slate-500">
                No matching icons found.
              </p>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-4 min-w-0">
          {selectedIcon ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold font-mono text-slate-900">{selectedIcon.name}</h2>
                  <p className="text-xs text-slate-500">
                    {selectedIcon.category} · {selectedIcon.license ?? 'MIT'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFav(selectedIcon.name)}
                  aria-label="Toggle favorite"
                  className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
                >
                  <ValdevraIcon
                    name="star"
                    size={15}
                    color={favorites.includes(selectedIcon.name) ? '#d97706' : 'currentColor'}
                  />
                </button>
              </div>

              <div className="flex items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 h-28">
                <ValdevraIcon name={selectedIcon.name} size={Math.min(64, size * 1.8)} strokeWidth={strokeWidth} color={color} />
              </div>

              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Size: {size}px</span>
                  <input type="range" min={12} max={48} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full" />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Stroke Width: {strokeWidth}</span>
                  <input type="range" min={0.75} max={3} step={0.25} value={strokeWidth} onChange={(e) => setStrokeWidth(Number(e.target.value))} className="w-full" />
                </label>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
                  <span>Color</span>
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-12 rounded border border-slate-300" />
                </label>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => handleCopy(jsxSnippet, 'JSX snippet')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Copy JSX Component
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(svgSnippet, 'raw SVG markup')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Copy Standalone SVG
                </button>
                {selectedIcon.custom && (
                  <button
                    type="button"
                    onClick={() => {
                      removeIcon(selectedIcon.name);
                      setFeedback(`Removed custom icon "${selectedIcon.name}".`);
                      setTick((t) => t + 1);
                    }}
                    className="w-full rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    Remove Custom Icon
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Select an icon to inspect and export.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
