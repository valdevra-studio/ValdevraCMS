import { useSyncExternalStore } from 'react';

export type CatalogItemKind =
  | 'plugin'
  | 'theme'
  | 'dashboard-theme'
  | 'master'
  | 'website-widget'
  | 'dashboard-widget'
  | 'framework-package'
  | 'core';

export type CatalogEditableThemeSurface = 'website' | 'app' | 'dashboard';

export type CatalogSortMode =
  | 'manual'
  | 'name-asc'
  | 'name-desc'
  | 'active-first'
  | 'pinned-first';

export type CatalogStatusFilter = 'all' | 'active' | 'inactive' | 'pinned';

export interface CatalogItemDescriptor {
  key: string;
  defaultTags: readonly string[];
  defaultCategory: string;
}

export function isValidCatalogSortMode(val: string | undefined): val is CatalogSortMode {
  return (
    val === 'manual' ||
    val === 'name-asc' ||
    val === 'name-desc' ||
    val === 'active-first' ||
    val === 'pinned-first'
  );
}

export function isValidCatalogStatusFilter(val: string | undefined): val is CatalogStatusFilter {
  return val === 'all' || val === 'active' || val === 'inactive' || val === 'pinned';
}

export interface CatalogItemOverride {
  tags?: string[];
  category?: string;
  themeSurface?: CatalogEditableThemeSurface;
  order?: number;
  pinned?: boolean;
}

export interface CatalogOrganizationState {
  overrides: Record<string, CatalogItemOverride>;
  customCategories: string[];
}

export const CATALOG_ORGANIZATION_STORAGE_KEY = 'valdevra:catalog-organization:v1';
const CATALOG_ORGANIZATION_EVENT = 'valdevra:catalog-organization-changed';

export const EMPTY_CATALOG_ORGANIZATION: CatalogOrganizationState = Object.freeze({
  overrides: Object.freeze({}) as Record<string, CatalogItemOverride>,
  customCategories: Object.freeze([]) as unknown as string[],
});

export function buildCatalogItemKey(kind: CatalogItemKind, id: string): string {
  return `${kind}:${id}`;
}

export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = normalizeTag(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export function sanitizeCatalogOrganizationState(
  raw: unknown
): CatalogOrganizationState {
  if (!raw || typeof raw !== 'object') {
    return { overrides: {}, customCategories: [] };
  }
  const obj = raw as Record<string, unknown>;
  const overrides: Record<string, CatalogItemOverride> = {};

  if (obj.overrides && typeof obj.overrides === 'object') {
    for (const [key, value] of Object.entries(obj.overrides as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const clean: CatalogItemOverride = {};
      if (Array.isArray(v.tags)) {
        clean.tags = normalizeTags(v.tags.filter((t): t is string => typeof t === 'string'));
      }
      if (typeof v.category === 'string' && v.category.trim()) {
        clean.category = v.category.trim();
      }
      if (
        v.themeSurface === 'website' ||
        v.themeSurface === 'app' ||
        v.themeSurface === 'dashboard'
      ) {
        clean.themeSurface = v.themeSurface;
      }
      if (typeof v.order === 'number' && Number.isFinite(v.order)) {
        clean.order = v.order;
      }
      if (v.pinned === true) {
        clean.pinned = true;
      }
      if (Object.keys(clean).length > 0) {
        overrides[key] = clean;
      }
    }
  }

  const customCategories: string[] = [];
  const seenCats = new Set<string>();
  if (Array.isArray(obj.customCategories)) {
    for (const rawCat of obj.customCategories) {
      if (typeof rawCat !== 'string') continue;
      const cleanCat = rawCat.trim();
      if (!cleanCat) continue;
      const lower = cleanCat.toLowerCase();
      if (seenCats.has(lower)) continue;
      seenCats.add(lower);
      customCategories.push(cleanCat);
    }
  }

  return { overrides, customCategories };
}

function isOverrideEmpty(ov: CatalogItemOverride | undefined): boolean {
  if (!ov) return true;
  return (
    ov.tags === undefined &&
    ov.category === undefined &&
    ov.themeSurface === undefined &&
    ov.order === undefined &&
    ov.pinned !== true
  );
}

export function resolveItemTags(
  state: CatalogOrganizationState,
  kind: CatalogItemKind,
  id: string,
  defaultTags: readonly string[]
): string[] {
  const ov = state.overrides[buildCatalogItemKey(kind, id)];
  if (ov?.tags !== undefined) {
    return ov.tags;
  }
  return normalizeTags(defaultTags);
}

export function resolveItemCategory(
  state: CatalogOrganizationState,
  kind: CatalogItemKind,
  id: string,
  defaultCategory: string
): string {
  const ov = state.overrides[buildCatalogItemKey(kind, id)];
  if (ov?.category && ov.category.trim()) {
    return ov.category.trim();
  }
  return defaultCategory;
}

export function resolveItemPinned(
  state: CatalogOrganizationState,
  kind: CatalogItemKind,
  id: string
): boolean {
  return Boolean(state.overrides[buildCatalogItemKey(kind, id)]?.pinned);
}

export function resolveItemOrder(
  state: CatalogOrganizationState,
  kind: CatalogItemKind,
  id: string
): number | undefined {
  return state.overrides[buildCatalogItemKey(kind, id)]?.order;
}

export function resolveThemeSurfaceWithOverride(
  state: CatalogOrganizationState,
  kind: 'theme' | 'dashboard-theme',
  id: string,
  defaultSurface: CatalogEditableThemeSurface
): CatalogEditableThemeSurface {
  const ov = state.overrides[buildCatalogItemKey(kind, id)];
  if (ov?.themeSurface) return ov.themeSurface;
  return defaultSurface;
}

export function hasItemOverride(
  state: CatalogOrganizationState,
  kind: CatalogItemKind,
  id: string
): boolean {
  return !isOverrideEmpty(state.overrides[buildCatalogItemKey(kind, id)]);
}

export function itemMatchesTag(tags: readonly string[], activeTag: string): boolean {
  const needle = activeTag.trim().toLowerCase();
  if (!needle) return true;
  return tags.some((t) => t.toLowerCase() === needle);
}

/**
 * Stable sort respecting pinned items first, then explicit manual order ascending,
 * then original catalog order for unarranged items.
 */
export function sortCatalogItems<T>(
  items: readonly T[],
  getKey: (item: T) => string,
  state: CatalogOrganizationState
): T[] {
  return items
    .map((item, index) => {
      const ov = state.overrides[getKey(item)];
      return {
        item,
        index,
        pinned: ov?.pinned === true ? 0 : 1,
        hasOrder: typeof ov?.order === 'number' && Number.isFinite(ov.order) ? 0 : 1,
        order: typeof ov?.order === 'number' && Number.isFinite(ov.order) ? ov.order : 0,
      };
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned - b.pinned;
      if (a.hasOrder !== b.hasOrder) return a.hasOrder - b.hasOrder;
      if (a.hasOrder === 0 && a.order !== b.order) return a.order - b.order;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function updateCatalogItemOverride(
  state: CatalogOrganizationState,
  key: string,
  patch: Partial<CatalogItemOverride> & {
    clearTags?: boolean;
    clearCategory?: boolean;
    clearThemeSurface?: boolean;
    clearOrder?: boolean;
    clearPinned?: boolean;
  }
): CatalogOrganizationState {
  const current = state.overrides[key] ?? {};
  const nextOv: CatalogItemOverride = { ...current };

  if (patch.clearTags) delete nextOv.tags;
  else if (patch.tags !== undefined) nextOv.tags = normalizeTags(patch.tags);

  let nextCustomCategories = state.customCategories;
  if (patch.clearCategory) delete nextOv.category;
  else if (patch.category !== undefined) {
    const cleanCat = patch.category.trim();
    if (cleanCat) {
      nextOv.category = cleanCat;
      if (!nextCustomCategories.some((c) => c.toLowerCase() === cleanCat.toLowerCase())) {
        nextCustomCategories = [...nextCustomCategories, cleanCat];
      }
    } else {
      delete nextOv.category;
    }
  }

  if (patch.clearThemeSurface) delete nextOv.themeSurface;
  else if (patch.themeSurface !== undefined) nextOv.themeSurface = patch.themeSurface;

  if (patch.clearOrder) delete nextOv.order;
  else if (patch.order !== undefined && Number.isFinite(patch.order)) nextOv.order = patch.order;

  if (patch.clearPinned) delete nextOv.pinned;
  else if (patch.pinned !== undefined) {
    if (patch.pinned) nextOv.pinned = true;
    else delete nextOv.pinned;
  }

  const nextOverrides = { ...state.overrides };
  if (isOverrideEmpty(nextOv)) {
    delete nextOverrides[key];
  } else {
    nextOverrides[key] = nextOv;
  }

  return {
    overrides: nextOverrides,
    customCategories: nextCustomCategories,
  };
}

export function resetCatalogItemOverride(
  state: CatalogOrganizationState,
  key: string
): CatalogOrganizationState {
  if (!state.overrides[key]) return state;
  const nextOverrides = { ...state.overrides };
  delete nextOverrides[key];
  return {
    ...state,
    overrides: nextOverrides,
  };
}

export function moveCatalogItem(
  state: CatalogOrganizationState,
  orderedKeys: readonly string[],
  key: string,
  direction: 'up' | 'down' | 'top' | 'bottom'
): CatalogOrganizationState {
  const currentIndex = orderedKeys.indexOf(key);
  if (currentIndex === -1) return state;

  let targetIndex = currentIndex;
  if (direction === 'up') targetIndex = Math.max(0, currentIndex - 1);
  else if (direction === 'down') targetIndex = Math.min(orderedKeys.length - 1, currentIndex + 1);
  else if (direction === 'top') targetIndex = 0;
  else if (direction === 'bottom') targetIndex = orderedKeys.length - 1;

  if (targetIndex === currentIndex) return state;

  const reordered = [...orderedKeys];
  const [moved] = reordered.splice(currentIndex, 1);
  reordered.splice(targetIndex, 0, moved);

  const nextOverrides = { ...state.overrides };
  reordered.forEach((itemKey, idx) => {
    const prev = nextOverrides[itemKey] ?? {};
    nextOverrides[itemKey] = {
      ...prev,
      order: idx,
      ...(direction === 'top' && itemKey === key ? { pinned: true } : {}),
    };
  });

  return {
    ...state,
    overrides: nextOverrides,
  };
}

export function reorderCatalogItemsByDrop(
  state: CatalogOrganizationState,
  orderedKeys: readonly string[],
  fromKey: string,
  toKey: string
): CatalogOrganizationState {
  if (fromKey === toKey) return state;
  const fromIndex = orderedKeys.indexOf(fromKey);
  const toIndex = orderedKeys.indexOf(toKey);
  if (fromIndex === -1 || toIndex === -1) return state;

  const reordered = [...orderedKeys];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, moved);

  const nextOverrides = { ...state.overrides };
  reordered.forEach((itemKey, idx) => {
    nextOverrides[itemKey] = {
      ...(nextOverrides[itemKey] ?? {}),
      order: idx,
    };
  });

  return {
    ...state,
    overrides: nextOverrides,
  };
}

export function collectTagCounts(
  tagLists: readonly (readonly string[])[]
): Array<{ tag: string; count: number }> {
  const map = new Map<string, { tag: string; count: number }>();
  for (const list of tagLists) {
    const seenInItem = new Set<string>();
    for (const raw of list) {
      const clean = normalizeTag(raw);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seenInItem.has(lower)) continue;
      seenInItem.add(lower);
      const existing = map.get(lower);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(lower, { tag: clean, count: 1 });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag);
  });
}

export function sortCatalogItemsByMode<T>(
  items: readonly T[],
  getKey: (item: T) => string,
  getName: (item: T) => string,
  getActive: (item: T) => boolean,
  state: CatalogOrganizationState,
  mode: CatalogSortMode
): T[] {
  if (mode === 'manual') {
    return sortCatalogItems(items, getKey, state);
  }
  return items
    .map((item, index) => {
      const ov = state.overrides[getKey(item)];
      return {
        item,
        index,
        name: getName(item).toLowerCase(),
        active: getActive(item) ? 0 : 1,
        pinned: ov?.pinned === true ? 0 : 1,
      };
    })
    .sort((a, b) => {
      if (mode === 'name-asc') return a.name.localeCompare(b.name) || a.index - b.index;
      if (mode === 'name-desc') return b.name.localeCompare(a.name) || a.index - b.index;
      if (mode === 'active-first') {
        return a.active - b.active || a.pinned - b.pinned || a.name.localeCompare(b.name);
      }
      // pinned-first
      return a.pinned - b.pinned || a.name.localeCompare(b.name) || a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function renameTagGlobally(
  state: CatalogOrganizationState,
  descriptors: readonly CatalogItemDescriptor[],
  oldTag: string,
  newTag: string
): CatalogOrganizationState {
  const targetLower = normalizeTag(oldTag).toLowerCase();
  const cleanNew = normalizeTag(newTag);
  if (!targetLower || !cleanNew) return state;

  const nextOverrides = { ...state.overrides };
  let changed = false;

  for (const desc of descriptors) {
    const current = nextOverrides[desc.key];
    const baseTags = current?.tags !== undefined ? current.tags : normalizeTags(desc.defaultTags);
    const hasMatch = baseTags.some((t) => t.toLowerCase() === targetLower);
    if (!hasMatch) continue;
    const replaced = normalizeTags(
      baseTags.map((t) => (t.toLowerCase() === targetLower ? cleanNew : t))
    );
    nextOverrides[desc.key] = { ...(current ?? {}), tags: replaced };
    changed = true;
  }

  return changed ? { ...state, overrides: nextOverrides } : state;
}

export function deleteTagGlobally(
  state: CatalogOrganizationState,
  descriptors: readonly CatalogItemDescriptor[],
  tagToDelete: string
): CatalogOrganizationState {
  const targetLower = normalizeTag(tagToDelete).toLowerCase();
  if (!targetLower) return state;

  const nextOverrides = { ...state.overrides };
  let changed = false;

  for (const desc of descriptors) {
    const current = nextOverrides[desc.key];
    const baseTags = current?.tags !== undefined ? current.tags : normalizeTags(desc.defaultTags);
    const filtered = baseTags.filter((t) => t.toLowerCase() !== targetLower);
    if (filtered.length === baseTags.length) continue;
    nextOverrides[desc.key] = { ...(current ?? {}), tags: filtered };
    changed = true;
  }

  return changed ? { ...state, overrides: nextOverrides } : state;
}

export function renameCustomCategoryGlobally(
  state: CatalogOrganizationState,
  oldCategory: string,
  newCategory: string
): CatalogOrganizationState {
  const oldLower = oldCategory.trim().toLowerCase();
  const cleanNew = newCategory.trim();
  if (!oldLower || !cleanNew || cleanNew === 'All') return state;

  const nextOverrides: Record<string, CatalogItemOverride> = {};
  for (const [key, ov] of Object.entries(state.overrides)) {
    if (ov.category && ov.category.trim().toLowerCase() === oldLower) {
      nextOverrides[key] = { ...ov, category: cleanNew };
    } else {
      nextOverrides[key] = ov;
    }
  }

  const seen = new Set<string>();
  const nextCustomCategories: string[] = [];
  for (const cat of state.customCategories) {
    const mapped = cat.trim().toLowerCase() === oldLower ? cleanNew : cat.trim();
    const lower = mapped.toLowerCase();
    if (!mapped || seen.has(lower)) continue;
    seen.add(lower);
    nextCustomCategories.push(mapped);
  }
  if (!seen.has(cleanNew.toLowerCase())) {
    nextCustomCategories.push(cleanNew);
  }

  return { overrides: nextOverrides, customCategories: nextCustomCategories };
}

export function deleteCustomCategoryGlobally(
  state: CatalogOrganizationState,
  categoryToDelete: string
): CatalogOrganizationState {
  const targetLower = categoryToDelete.trim().toLowerCase();
  if (!targetLower) return state;

  const nextOverrides: Record<string, CatalogItemOverride> = {};
  for (const [key, ov] of Object.entries(state.overrides)) {
    if (ov.category && ov.category.trim().toLowerCase() === targetLower) {
      const rest: CatalogItemOverride = { ...ov };
      delete rest.category;
      if (!isOverrideEmpty(rest)) {
        nextOverrides[key] = rest;
      }
    } else {
      nextOverrides[key] = ov;
    }
  }

  const nextCustomCategories = state.customCategories.filter(
    (c) => c.trim().toLowerCase() !== targetLower
  );

  return { overrides: nextOverrides, customCategories: nextCustomCategories };
}

export function exportCatalogOrganizationJson(state: CatalogOrganizationState): string {
  return JSON.stringify(
    {
      schema: 'valdevra-catalog-organization-v1',
      exportedAt: new Date().toISOString(),
      overrides: state.overrides,
      customCategories: state.customCategories,
    },
    null,
    2
  );
}

export type CatalogOrganizationImportResult =
  | { ok: true; state: CatalogOrganizationState; overrideCount: number; categoryCount: number }
  | { ok: false; error: string };

export function importCatalogOrganizationJson(rawJson: string): CatalogOrganizationImportResult {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'File must contain a valid catalog organization JSON object.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!('overrides' in obj) && !('customCategories' in obj)) {
      return {
        ok: false,
        error: 'JSON file is missing expected "overrides" or "customCategories" fields.',
      };
    }
    const state = sanitizeCatalogOrganizationState(obj);
    return {
      ok: true,
      state,
      overrideCount: Object.keys(state.overrides).length,
      categoryCount: state.customCategories.length,
    };
  } catch {
    return { ok: false, error: 'Could not parse JSON file. Please verify the file format.' };
  }
}

// --- Client-side reactive store backed by localStorage ---

let cachedRawJson: string | null = null;
let cachedState: CatalogOrganizationState = EMPTY_CATALOG_ORGANIZATION;
const listeners = new Set<() => void>();

function readStorage(): CatalogOrganizationState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return EMPTY_CATALOG_ORGANIZATION;
  }
  try {
    const raw = window.localStorage.getItem(CATALOG_ORGANIZATION_STORAGE_KEY);
    if (raw === cachedRawJson) return cachedState;
    cachedRawJson = raw;
    if (!raw) {
      cachedState = EMPTY_CATALOG_ORGANIZATION;
      return cachedState;
    }
    cachedState = sanitizeCatalogOrganizationState(JSON.parse(raw));
    return cachedState;
  } catch {
    return EMPTY_CATALOG_ORGANIZATION;
  }
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CATALOG_ORGANIZATION_EVENT));
  }
}

export function saveCatalogOrganizationState(next: CatalogOrganizationState): void {
  const clean = sanitizeCatalogOrganizationState(next);
  const serialized = JSON.stringify(clean);
  cachedRawJson = serialized;
  cachedState = clean;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(CATALOG_ORGANIZATION_STORAGE_KEY, serialized);
    } catch {
      // Ignore quota errors gracefully; in-memory state still updates.
    }
  }
  emitChange();
}

export function resetAllCatalogOrganization(): void {
  cachedRawJson = null;
  cachedState = EMPTY_CATALOG_ORGANIZATION;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(CATALOG_ORGANIZATION_STORAGE_KEY);
    } catch {
      // Ignore storage errors gracefully.
    }
  }
  emitChange();
}

export function getCatalogOrganizationSnapshot(): CatalogOrganizationState {
  return readStorage();
}

function subscribeCatalogOrganization(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === CATALOG_ORGANIZATION_STORAGE_KEY) {
      cachedRawJson = null;
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export function useCatalogOrganization(): CatalogOrganizationState {
  return useSyncExternalStore(
    subscribeCatalogOrganization,
    getCatalogOrganizationSnapshot,
    () => EMPTY_CATALOG_ORGANIZATION
  );
}
