import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { ValdevraMenu } from '@cmsvaldevra/sdk';
import { sanitizeUrl } from '@/src/core/security/sanitizer';
import { useValdevraStore } from '@/src/core/store';

export function MenuBuilderView() {
  const { kernel, snapshot } = useValdevraStore();
  const [selectedMenuId, setSelectedMenuId] = useState<string>('menu-primary');
  const [newLabel, setNewLabel] = useState('');
  const [newHref, setNewHref] = useState('/');
  const [openNewTab, setOpenNewTab] = useState(false);
  const [showNewMenuForm, setShowNewMenuForm] = useState(false);
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuLocation, setNewMenuLocation] = useState('');

  if (!kernel || !snapshot) return null;

  const activeMenu: ValdevraMenu | undefined =
    snapshot.menus.find((m) => m.id === selectedMenuId) ?? snapshot.menus[0];
  const canWrite = kernel.can('menus:write');

  if (!activeMenu) {
    return <p className="text-sm text-slate-500">No menus registered.</p>;
  }

  const handleCreateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !newMenuName.trim() || !newMenuLocation.trim()) return;
    const loc = newMenuLocation.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
    const created: ValdevraMenu = {
      id: `menu-${loc}-${Date.now().toString(36).slice(-3)}`,
      name: newMenuName.trim(),
      location: loc,
      items: [],
      updatedAt: new Date().toISOString(),
    };
    await kernel.saveMenu(created);
    setSelectedMenuId(created.id);
    setNewMenuName('');
    setNewMenuLocation('');
    setShowNewMenuForm(false);
    kernel.notify({ title: `Created menu "${created.name}"`, variant: 'success' });
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newHref.trim() || !canWrite) return;
    const rawHref = newHref.trim();
    const safeHref = sanitizeUrl(rawHref);
    if (safeHref === '#' && rawHref !== '#') {
      kernel.notify({
        title: 'Unsafe or invalid destination URL',
        description: 'Use a relative path like /about or an http(s) URL.',
        variant: 'error',
      });
      return;
    }
    const nextMenu: ValdevraMenu = {
      ...activeMenu,
      items: [
        ...activeMenu.items,
        {
          id: `mi-${Date.now()}`,
          label: newLabel.trim(),
          href: safeHref,
          target: openNewTab ? '_blank' : '_self',
          order: activeMenu.items.length + 1,
        },
      ],
    };
    await kernel.saveMenu(nextMenu);
    setNewLabel('');
    setNewHref('/');
    setOpenNewTab(false);
    kernel.notify({ title: 'Navigation item added', variant: 'success' });
  };

  const moveItem = async (index: number, dir: -1 | 1) => {
    if (!canWrite) return;
    const target = index + dir;
    if (target < 0 || target >= activeMenu.items.length) return;
    const items = [...activeMenu.items];
    const current = items[index];
    const swap = items[target];
    if (!current || !swap) return;
    items[index] = swap;
    items[target] = current;
    await kernel.saveMenu({
      ...activeMenu,
      items: items.map((item, idx) => ({ ...item, order: idx + 1 })),
    });
  };

  const removeItem = async (itemId: string) => {
    if (!canWrite) return;
    await kernel.saveMenu({
      ...activeMenu,
      items: activeMenu.items
        .filter((i) => i.id !== itemId)
        .map((item, idx) => ({ ...item, order: idx + 1 })),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Navigation Menu Builder
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure theme-bound navigation menus (<code className="font-mono text-xs">primary</code>,{' '}
          <code className="font-mono text-xs">footer</code>) synced live to public themes.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {snapshot.menus.map((menu) => (
            <button
              key={menu.id}
              type="button"
              onClick={() => setSelectedMenuId(menu.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold ${
                activeMenu.id === menu.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {menu.name} ({menu.location})
            </button>
          ))}
        </div>

        {canWrite ? (
          <button
            type="button"
            onClick={() => setShowNewMenuForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showNewMenuForm ? 'Cancel' : 'New Menu'}
          </button>
        ) : null}
      </div>

      {showNewMenuForm ? (
        <form
          onSubmit={(e) => void handleCreateMenu(e)}
          className="rounded-lg border border-slate-200 bg-white p-4 grid grid-cols-1 gap-3 md:grid-cols-3 items-end"
        >
          <label className="block text-xs font-medium text-slate-700">
            Menu Name
            <input
              type="text"
              required
              value={newMenuName}
              onChange={(e) => setNewMenuName(e.target.value)}
              placeholder="e.g. Sidebar Resources"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Theme Location Slug
            <input
              type="text"
              required
              value={newMenuLocation}
              onChange={(e) => setNewMenuLocation(e.target.value)}
              placeholder="e.g. resources"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
            />
          </label>
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Create Menu Location
          </button>
        </form>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {activeMenu.name} Items ({activeMenu.items.length})
            </h2>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-slate-500">
                Location: {activeMenu.location}
              </span>
              {canWrite && activeMenu.location !== 'primary' && activeMenu.location !== 'footer' ? (
                <button
                  type="button"
                  onClick={() => {
                    const fallback = snapshot.menus.find((m) => m.id !== activeMenu.id);
                    void kernel.deleteMenu(activeMenu.id);
                    if (fallback) setSelectedMenuId(fallback.id);
                    kernel.notify({ title: `Deleted menu "${activeMenu.name}"` });
                  }}
                  className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete Menu
                </button>
              ) : null}
            </div>
          </div>

          {activeMenu.items.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No links in this menu yet. Add a link using the form on the right.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeMenu.items.map((item, idx) => (
                <div key={item.id} className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 break-words">{item.label}</p>
                    <p className="font-mono text-xs text-slate-500 break-all">{item.href}</p>
                  </div>
                  {canWrite ? (
                    <div className="flex items-center gap-1.5 sm:gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move ${item.label} up`}
                        disabled={idx === 0}
                        onClick={() => void moveItem(idx, -1)}
                        className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${item.label} down`}
                        disabled={idx === activeMenu.items.length - 1}
                        onClick={() => void moveItem(idx, 1)}
                        className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.label}`}
                        onClick={() => void removeItem(item.id)}
                        className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => void handleAddItem(e)}
          className="min-w-0 lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-slate-900">Add Menu Link</h2>
          <label className="block text-xs font-medium text-slate-700">
            Link Label
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. Documentation"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Destination Path or URL
            <input
              type="text"
              required
              value={newHref}
              onChange={(e) => setNewHref(e.target.value)}
              placeholder="/about"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
            />
          </label>
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500">Quick Pick Published Pages</p>
            <div className="flex flex-wrap gap-1.5">
              {snapshot.entries
                .filter((e) => e.status === 'published')
                .slice(0, 4)
                .map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setNewLabel(entry.title.split(' ').slice(0, 2).join(' '));
                      setNewHref(entry.slug);
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
                  >
                    {entry.slug}
                  </button>
                ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-medium text-slate-700">
            <span>Open link in new tab</span>
            <input
              type="checkbox"
              checked={openNewTab}
              onChange={(e) => setOpenNewTab(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
            />
          </label>
          <button
            type="submit"
            disabled={!canWrite}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add to Menu
          </button>
        </form>
      </div>
    </div>
  );
}
