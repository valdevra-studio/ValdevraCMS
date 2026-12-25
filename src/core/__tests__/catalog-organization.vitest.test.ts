import { describe, expect, it } from 'vitest';
import {
  buildCatalogItemKey,
  collectTagCounts,
  itemMatchesTag,
  moveCatalogItem,
  normalizeTags,
  reorderCatalogItemsByDrop,
  resetCatalogItemOverride,
  resolveItemCategory,
  resolveItemTags,
  resolveThemeSurfaceWithOverride,
  sortCatalogItems,
  updateCatalogItemOverride,
  type CatalogOrganizationState,
} from '@/src/catalog/catalogOrganization';

const EMPTY: CatalogOrganizationState = { overrides: {}, customCategories: [] };

describe('Catalog Manual Organization, Tags & Categories', () => {
  it('normalizes tags cleanly and matches case-insensitively', () => {
    expect(normalizeTags([' #Featured ', 'featured', 'AI Studio', '', '  ', '#Pro'])).toEqual([
      'Featured',
      'AI Studio',
      'Pro',
    ]);
    expect(itemMatchesTag(['Featured', 'SEO'], 'seo')).toBe(true);
    expect(itemMatchesTag(['Featured', 'SEO'], 'commerce')).toBe(false);
    expect(itemMatchesTag(['Featured'], '')).toBe(true);
  });

  it('overrides tags, category, and theme surface cleanly and resets back to defaults', () => {
    const key = buildCatalogItemKey('theme', 'valdevra-store-pro');
    const updated = updateCatalogItemOverride(EMPTY, key, {
      tags: ['flagship', 'shop', 'FLAGSHIP'],
      category: 'Featured Apps',
      themeSurface: 'app',
    });

    expect(resolveItemTags(updated, 'theme', 'valdevra-store-pro', ['store'])).toEqual([
      'flagship',
      'shop',
    ]);
    expect(resolveItemCategory(updated, 'theme', 'valdevra-store-pro', 'E-Commerce')).toBe(
      'Featured Apps'
    );
    expect(
      resolveThemeSurfaceWithOverride(updated, 'theme', 'valdevra-store-pro', 'website')
    ).toBe('app');
    expect(updated.customCategories).toEqual(['Featured Apps']);

    const cleared = resetCatalogItemOverride(updated, key);
    expect(resolveItemTags(cleared, 'theme', 'valdevra-store-pro', ['store'])).toEqual(['store']);
    expect(resolveItemCategory(cleared, 'theme', 'valdevra-store-pro', 'E-Commerce')).toBe(
      'E-Commerce'
    );
    expect(
      resolveThemeSurfaceWithOverride(cleared, 'theme', 'valdevra-store-pro', 'website')
    ).toBe('website');
  });

  it('sorts stably with pinned items first, then explicit order, then default order', () => {
    const items = ['a', 'b', 'c', 'd'];
    let state = EMPTY;
    state = updateCatalogItemOverride(state, 'plugin:c', { pinned: true, order: 5 });
    state = updateCatalogItemOverride(state, 'plugin:d', { order: 0 });
    state = updateCatalogItemOverride(state, 'plugin:b', { order: 1 });

    const sorted = sortCatalogItems(items, (id) => `plugin:${id}`, state);
    expect(sorted).toEqual(['c', 'd', 'b', 'a']);
  });

  it('supports move up/down/top/bottom and drag-drop reordering cleanly', () => {
    const keys = ['plugin:a', 'plugin:b', 'plugin:c'];
    const movedUp = moveCatalogItem(EMPTY, keys, 'plugin:c', 'up');
    expect(sortCatalogItems(keys, (k) => k, movedUp)).toEqual([
      'plugin:a',
      'plugin:c',
      'plugin:b',
    ]);

    const pinnedTop = moveCatalogItem(movedUp, ['plugin:a', 'plugin:c', 'plugin:b'], 'plugin:b', 'top');
    expect(sortCatalogItems(keys, (k) => k, pinnedTop)).toEqual([
      'plugin:b',
      'plugin:a',
      'plugin:c',
    ]);

    const dropped = reorderCatalogItemsByDrop(
      EMPTY,
      ['plugin:a', 'plugin:b', 'plugin:c'],
      'plugin:a',
      'plugin:c'
    );
    expect(sortCatalogItems(keys, (k) => k, dropped)).toEqual([
      'plugin:b',
      'plugin:c',
      'plugin:a',
    ]);
  });

  it('aggregates unique tag counts sorted by frequency then alphabetically', () => {
    const counts = collectTagCounts([
      ['seo', 'growth', 'SEO'],
      ['growth', 'featured'],
      ['alpha'],
    ]);
    expect(counts).toEqual([
      { tag: 'growth', count: 2 },
      { tag: 'alpha', count: 1 },
      { tag: 'featured', count: 1 },
      { tag: 'seo', count: 1 },
    ]);
  });

  it('sorts items cleanly by name, active state, and pinned state', async () => {
    const mod = await import('@/src/catalog/catalogOrganization');
    const items = [
      { id: 'c', name: 'Zeta', active: false },
      { id: 'a', name: 'Alpha', active: true },
      { id: 'b', name: 'Beta', active: false },
    ];
    let state = EMPTY;
    state = updateCatalogItemOverride(state, 'plugin:b', { pinned: true });

    expect(
      mod.sortCatalogItemsByMode(
        items,
        (x) => `plugin:${x.id}`,
        (x) => x.name,
        (x) => x.active,
        state,
        'name-asc'
      ).map((x) => x.id)
    ).toEqual(['a', 'b', 'c']);

    expect(
      mod.sortCatalogItemsByMode(
        items,
        (x) => `plugin:${x.id}`,
        (x) => x.name,
        (x) => x.active,
        state,
        'name-desc'
      ).map((x) => x.id)
    ).toEqual(['c', 'b', 'a']);

    expect(
      mod.sortCatalogItemsByMode(
        items,
        (x) => `plugin:${x.id}`,
        (x) => x.name,
        (x) => x.active,
        state,
        'active-first'
      ).map((x) => x.id)
    ).toEqual(['a', 'b', 'c']);

    expect(
      mod.sortCatalogItemsByMode(
        items,
        (x) => `plugin:${x.id}`,
        (x) => x.name,
        (x) => x.active,
        state,
        'pinned-first'
      ).map((x) => x.id)
    ).toEqual(['b', 'a', 'c']);
  });

  it('renames and deletes tags and custom categories globally across items', async () => {
    const mod = await import('@/src/catalog/catalogOrganization');
    const descriptors = [
      { key: 'plugin:one', defaultTags: ['legacy', 'seo'], defaultCategory: 'Growth' },
      { key: 'plugin:two', defaultTags: ['analytics'], defaultCategory: 'Data' },
    ];
    let state = updateCatalogItemOverride(EMPTY, 'plugin:two', {
      tags: ['Legacy', 'charts'],
      category: 'My Tools',
    });

    state = mod.renameTagGlobally(state, descriptors, 'legacy', 'modern');
    expect(resolveItemTags(state, 'plugin', 'one', ['legacy', 'seo'])).toEqual(['modern', 'seo']);
    expect(resolveItemTags(state, 'plugin', 'two', ['analytics'])).toEqual(['modern', 'charts']);

    state = mod.deleteTagGlobally(state, descriptors, 'modern');
    expect(resolveItemTags(state, 'plugin', 'one', ['legacy', 'seo'])).toEqual(['seo']);
    expect(resolveItemTags(state, 'plugin', 'two', ['analytics'])).toEqual(['charts']);

    state = mod.renameCustomCategoryGlobally(state, 'My Tools', 'Power Tools');
    expect(state.customCategories).toEqual(['Power Tools']);
    expect(resolveItemCategory(state, 'plugin', 'two', 'Data')).toBe('Power Tools');

    state = mod.deleteCustomCategoryGlobally(state, 'Power Tools');
    expect(state.customCategories).toEqual([]);
    expect(resolveItemCategory(state, 'plugin', 'two', 'Data')).toBe('Data');
  });

  it('exports and imports validated catalog organization JSON', async () => {
    const mod = await import('@/src/catalog/catalogOrganization');
    const state = updateCatalogItemOverride(EMPTY, 'theme:demo', {
      tags: ['featured', 'dark'],
      category: 'Favorites',
      pinned: true,
    });
    const json = mod.exportCatalogOrganizationJson(state);
    const parsed = mod.importCatalogOrganizationJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.overrideCount).toBe(1);
      expect(parsed.categoryCount).toBe(1);
      expect(parsed.state.overrides['theme:demo']?.pinned).toBe(true);
    }

    const invalid = mod.importCatalogOrganizationJson('{not valid json');
    expect(invalid.ok).toBe(false);
  });
});
