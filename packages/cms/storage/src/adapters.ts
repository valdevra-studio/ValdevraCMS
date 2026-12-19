import type {
  IValdevraDataAdapter,
  ValdevraPersistedState,
} from '@valdevra-cms/shared';
import { CURRENT_SCHEMA_VERSION, createSeedState } from './seed.js';
import { migratePersistedState } from './migration.js';

const DB_NAME = 'cmsvaldevra_pro_db';
const DB_VERSION = 1;
const STORE_NAME = 'valdevra_state';
const STATE_KEY = 'root';
const LS_KEY = 'cmsvaldevra_pro_state_v1';

const LEGACY_DB_NAME = 'cmsvyeron_pro_db';
const LEGACY_STORE_NAME = 'vyeron_state';
const LEGACY_LS_KEY = 'cmsvyeron_pro_state_v1';

export class MemoryDataAdapter implements IValdevraDataAdapter {
  readonly name = 'MemoryDataAdapter';
  readonly schemaVersion = CURRENT_SCHEMA_VERSION;
  private state: ValdevraPersistedState | null = null;

  constructor(initialState: ValdevraPersistedState | null = null) {
    this.state = initialState;
  }

  async loadState(): Promise<ValdevraPersistedState | null> {
    return this.state ? structuredClone(this.state) : null;
  }

  async saveState(state: ValdevraPersistedState): Promise<void> {
    this.state = structuredClone(state);
  }

  async clearState(): Promise<void> {
    this.state = null;
  }
}

export class LocalStorageAdapter implements IValdevraDataAdapter {
  readonly name = 'LocalStorageAdapter';
  readonly schemaVersion = CURRENT_SCHEMA_VERSION;

  async loadCurrentOnly(): Promise<ValdevraPersistedState | null> {
    if (typeof globalThis.window === 'undefined' || !globalThis.window.localStorage) return null;
    try {
      const raw = globalThis.window.localStorage.getItem(LS_KEY);
      if (!raw) return null;
      return migratePersistedState(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async loadLegacyOnly(): Promise<ValdevraPersistedState | null> {
    if (typeof globalThis.window === 'undefined' || !globalThis.window.localStorage) return null;
    try {
      const legacyRaw = globalThis.window.localStorage.getItem(LEGACY_LS_KEY);
      if (!legacyRaw) return null;
      return migratePersistedState(JSON.parse(legacyRaw));
    } catch {
      return null;
    }
  }

  async loadState(): Promise<ValdevraPersistedState | null> {
    const current = await this.loadCurrentOnly();
    if (current) return current;
    const migrated = await this.loadLegacyOnly();
    if (migrated) {
      await this.saveState(migrated);
    }
    return migrated;
  }

  async saveState(state: ValdevraPersistedState): Promise<void> {
    if (typeof globalThis.window === 'undefined' || !globalThis.window.localStorage) return;
    try {
      globalThis.window.localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      // Ignore QuotaExceededError or restricted storage environments
    }
  }

  async clearState(): Promise<void> {
    if (typeof globalThis.window === 'undefined' || !globalThis.window.localStorage) return;
    globalThis.window.localStorage.removeItem(LS_KEY);
  }
}

export class IndexedDBAdapter implements IValdevraDataAdapter {
  readonly name = 'IndexedDBAdapter';
  readonly schemaVersion = CURRENT_SCHEMA_VERSION;
  private fallback = new LocalStorageAdapter();

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    });
  }

  private async readLegacyIndexedDb(): Promise<ValdevraPersistedState | null> {
    if (typeof indexedDB === 'undefined') return null;
    try {
      if (typeof indexedDB.databases === 'function') {
        const dbs = await indexedDB.databases();
        if (!dbs.some((entry) => entry.name === LEGACY_DB_NAME)) {
          return null;
        }
      }
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        let createdFresh = false;
        const req = indexedDB.open(LEGACY_DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          createdFresh = true;
        };
        req.onsuccess = () => {
          const result = req.result;
          if (createdFresh && !result.objectStoreNames.contains(LEGACY_STORE_NAME)) {
            result.close();
            try {
              indexedDB.deleteDatabase(LEGACY_DB_NAME);
            } catch {
              // Ignore cleanup failure
            }
            reject(new Error('No legacy database'));
            return;
          }
          resolve(result);
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to open legacy IndexedDB'));
      });
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.close();
        return null;
      }
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(LEGACY_STORE_NAME, 'readonly');
        const store = tx.objectStore(LEGACY_STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return raw ? migratePersistedState(raw) : null;
    } catch {
      return null;
    }
  }

  async loadState(): Promise<ValdevraPersistedState | null> {
    try {
      const db = await this.openDb();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (raw) {
        return migratePersistedState(raw);
      }
    } catch {
      // Fall through to localStorage / legacy migration checks
    }

    const currentLs = await this.fallback.loadCurrentOnly();
    if (currentLs) {
      return currentLs;
    }

    const legacyIdb = await this.readLegacyIndexedDb();
    if (legacyIdb) {
      await this.saveState(legacyIdb);
      return legacyIdb;
    }

    const legacyLs = await this.fallback.loadLegacyOnly();
    if (legacyLs) {
      await this.saveState(legacyLs);
      return legacyLs;
    }

    return null;
  }

  async saveState(state: ValdevraPersistedState): Promise<void> {
    await this.fallback.saveState(state);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(state, STATE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch {
      // Fallback already persisted to localStorage
    }
  }

  async clearState(): Promise<void> {
    await this.fallback.clearState();
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(STATE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch {
      // Ignore if IndexedDB unavailable
    }
  }
}

export async function seedInitialData(
  adapter: IValdevraDataAdapter
): Promise<ValdevraPersistedState> {
  const existing = await adapter.loadState();
  if (existing && existing.seeded) {
    return existing;
  }
  const seeded = createSeedState();
  await adapter.saveState(seeded);
  return seeded;
}
