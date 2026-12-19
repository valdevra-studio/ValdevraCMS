import {
  API_VERSION,
  ValdevraValidationError,
  type ValdevraPersistedState,
  type ValdevraSiteBackup,
  type ValdevraSiteSettings,
} from '@valdevra-cms/shared';
import { SiteBackupSchemaZod } from '@valdevra-cms/validation';
import { CURRENT_SCHEMA_VERSION, createSeedState } from './seed.js';

const LEGACY_BUILTIN_ID_MAP: Readonly<Record<string, string>> = {
  'vyeron-core-content': 'valdevra-core-pro',
  'vyeron-core-admin': 'valdevra-core-pro',
  'valdevra-core-content': 'valdevra-core-pro',
  'valdevra-core-admin': 'valdevra-core-pro',
  'vyeron-analytics-widget': 'valdevra-analytics-widget',
  'vyeron-announcement-bar': 'valdevra-announcement-bar',
  'vyeron-author-bio': 'valdevra-author-bio',
  'vyeron-content-guard': 'valdevra-content-guard',
  'vyeron-newsletter-cta': 'valdevra-newsletter-cta',
  'vyeron-reading-time': 'valdevra-reading-time',
  'vyeron-schema-jsonld': 'valdevra-schema-jsonld',
  'vyeron-seo-pro': 'valdevra-seo-pro',
  'vyeron-social-share': 'valdevra-social-share',
  'vyeron-table-of-contents': 'valdevra-table-of-contents',
  'vyeron-atelier-serif': 'valdevra-atelier-serif',
  'vyeron-core-theme': 'valdevra-core-theme',
  'vyeron-editorial-pro': 'valdevra-editorial-pro',
  'vyeron-midnight-ink': 'valdevra-midnight-ink',
  'vyeron-minimal': 'valdevra-minimal',
  'vyeron-nordic-slate': 'valdevra-nordic-slate',
  'vyeron-obsidian': 'valdevra-obsidian',
  'vyeron-swiss-grid': 'valdevra-swiss-grid',
  'vyeron-vermilion-press': 'valdevra-vermilion-press',
};

export function remapLegacyExtensionId(id: string): string {
  return LEGACY_BUILTIN_ID_MAP[id] ?? id;
}

function remapLegacyIdArray(list: readonly string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  return Array.from(new Set(list.map((id) => remapLegacyExtensionId(id))));
}

function remapLegacyRecordKeys<T>(rec: Record<string, T> | undefined): Record<string, T> {
  if (!rec || typeof rec !== 'object') return {};
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(rec)) {
    const mapped = remapLegacyExtensionId(key);
    if (mapped === key || !(mapped in next)) {
      next[mapped] = value;
    }
  }
  return next;
}

function mergeMigratedPluginSettings(
  rec: Record<string, Record<string, unknown>> | undefined
): Record<string, Record<string, unknown>> {
  if (!rec || typeof rec !== 'object') return {};
  const legacyCoreMerged: Record<string, unknown> = {
    ...(rec['vyeron-core-content'] ?? {}),
    ...(rec['vyeron-core-admin'] ?? {}),
    ...(rec['valdevra-core-content'] ?? {}),
    ...(rec['valdevra-core-admin'] ?? {}),
    ...(rec['valdevra-core-pro'] ?? {}),
  };
  const next = remapLegacyRecordKeys(rec);
  if (Object.keys(legacyCoreMerged).length > 0) {
    next['valdevra-core-pro'] = legacyCoreMerged;
  }
  return next;
}

function remapLegacyLibraryMap(
  map: Record<string, string[]> | undefined
): Record<string, string[]> {
  if (!map || typeof map !== 'object') return {};
  const next: Record<string, string[]> = {};
  for (const [uid, list] of Object.entries(map)) {
    next[uid] = remapLegacyIdArray(list);
  }
  return next;
}

function normalizeLegacySiteSettings(
  incoming: Partial<ValdevraSiteSettings> | undefined,
  seedSettings: ValdevraSiteSettings
): ValdevraSiteSettings {
  const merged: ValdevraSiteSettings = { ...seedSettings, ...(incoming ?? {}) };
  if (merged.siteTitle === 'Vyeron Editorial') {
    merged.siteTitle = 'Valdevra Editorial';
  }
  return merged;
}

export function migrateLegacyBackupPayload(backup: ValdevraSiteBackup): ValdevraSiteBackup {
  return {
    ...backup,
    activeThemeId: remapLegacyExtensionId(backup.activeThemeId),
    enabledPlugins: remapLegacyIdArray(backup.enabledPlugins),
    enabledCorePlugins: Array.isArray(backup.enabledCorePlugins)
      ? Array.from(new Set(backup.enabledCorePlugins))
      : [],
    coreLinkedModules: Array.isArray(backup.coreLinkedModules)
      ? Array.from(new Set(backup.coreLinkedModules))
      : [],
    siteSettings: {
      ...backup.siteSettings,
      siteTitle:
        backup.siteSettings.siteTitle === 'Vyeron Editorial'
          ? 'Valdevra Editorial'
          : backup.siteSettings.siteTitle,
    },
    pluginSettings: mergeMigratedPluginSettings(backup.pluginSettings),
    themeCustomizers: remapLegacyRecordKeys(backup.themeCustomizers),
    themeLinkedPlugins: backup.themeLinkedPlugins
      ? remapLegacyLibraryMap(backup.themeLinkedPlugins)
      : undefined,
    userPluginLibrary: backup.userPluginLibrary
      ? remapLegacyLibraryMap(backup.userPluginLibrary)
      : undefined,
    userHiddenPlugins: backup.userHiddenPlugins
      ? remapLegacyLibraryMap(backup.userHiddenPlugins)
      : undefined,
    userThemeLibrary: backup.userThemeLibrary
      ? remapLegacyLibraryMap(backup.userThemeLibrary)
      : undefined,
  };
}

export function migratePersistedState(raw: unknown): ValdevraPersistedState | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as Partial<ValdevraPersistedState>;
  if (typeof candidate.schemaVersion !== 'number' || !candidate.seeded) {
    return null;
  }
  const seed = createSeedState();
  const baseUserThemeLibrary = remapLegacyLibraryMap(
    candidate.userThemeLibrary ?? seed.userThemeLibrary ?? {}
  );
  const mergedUserThemeLibrary: Record<string, string[]> = {};
  for (const [uid, list] of Object.entries(baseUserThemeLibrary)) {
    mergedUserThemeLibrary[uid] = Array.from(
      new Set([...list, 'valdevra-store-pro', 'valdevra-cine-review', 'valdevra-editorial-pro'])
    );
  }
  if (!mergedUserThemeLibrary['user-superadmin']) {
    mergedUserThemeLibrary['user-superadmin'] =
      seed.userThemeLibrary?.['user-superadmin'] ?? [
        'valdevra-core-theme',
        'valdevra-store-pro',
        'valdevra-cine-review',
        'valdevra-editorial-pro',
      ];
  }

  return {
    ...seed,
    ...candidate,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeThemeId: candidate.activeThemeId
      ? remapLegacyExtensionId(candidate.activeThemeId)
      : seed.activeThemeId,
    enabledPlugins: Array.isArray(candidate.enabledPlugins)
      ? remapLegacyIdArray(candidate.enabledPlugins)
      : seed.enabledPlugins,
    coreLinkedModules: Array.isArray(candidate.coreLinkedModules)
      ? Array.from(new Set(candidate.coreLinkedModules))
      : [],
    installedPlugins: Array.isArray(candidate.installedPlugins)
      ? remapLegacyIdArray(candidate.installedPlugins)
      : seed.installedPlugins,
    siteSettings: normalizeLegacySiteSettings(candidate.siteSettings, seed.siteSettings),
    roles: Array.isArray(candidate.roles) && candidate.roles.length > 0 ? candidate.roles : seed.roles,
    users: Array.isArray(candidate.users) && candidate.users.length > 0 ? candidate.users : seed.users,
    pluginSettings: mergeMigratedPluginSettings(candidate.pluginSettings),
    themeCustomizers: {
      ...seed.themeCustomizers,
      ...remapLegacyRecordKeys(candidate.themeCustomizers),
    },
    themeLinkedPlugins: candidate.themeLinkedPlugins
      ? remapLegacyLibraryMap(candidate.themeLinkedPlugins)
      : {},
    pluginStorage: remapLegacyRecordKeys(candidate.pluginStorage),
    pluginVersions: remapLegacyRecordKeys(candidate.pluginVersions),
    userPluginLibrary: candidate.userPluginLibrary
      ? remapLegacyLibraryMap(candidate.userPluginLibrary)
      : seed.userPluginLibrary,
    userHiddenPlugins: remapLegacyLibraryMap(candidate.userHiddenPlugins),
    userThemeLibrary: mergedUserThemeLibrary,
    externalPluginPackages: Array.isArray(candidate.externalPluginPackages)
      ? candidate.externalPluginPackages
      : [],
    externalThemePackages: Array.isArray(candidate.externalThemePackages)
      ? candidate.externalThemePackages
      : [],
    externalApis: Array.isArray(candidate.externalApis) ? candidate.externalApis : [],
  };
}

export function exportSiteBackup(state: ValdevraPersistedState): ValdevraSiteBackup {
  return {
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    cmsVersion: API_VERSION,
    activeThemeId: state.activeThemeId,
    enabledPlugins: [...state.enabledPlugins],
    enabledCorePlugins: [...(state.enabledCorePlugins ?? [])],
    coreLinkedModules: [...(state.coreLinkedModules ?? [])],
    siteSettings: structuredClone(state.siteSettings),
    contentTypes: structuredClone(state.contentTypes),
    entries: structuredClone(state.entries),
    media: structuredClone(state.media),
    menus: structuredClone(state.menus),
    roles: structuredClone(state.roles),
    users: structuredClone(state.users),
    pluginSettings: structuredClone(state.pluginSettings),
    themeCustomizers: structuredClone(state.themeCustomizers),
    themeLinkedPlugins: structuredClone(state.themeLinkedPlugins ?? {}),
    userPluginLibrary: structuredClone(state.userPluginLibrary ?? {}),
    userHiddenPlugins: structuredClone(state.userHiddenPlugins ?? {}),
    userThemeLibrary: structuredClone(state.userThemeLibrary ?? {}),
    externalPluginPackages: structuredClone(state.externalPluginPackages ?? []),
    externalThemePackages: structuredClone(state.externalThemePackages ?? []),
    externalApis: structuredClone(state.externalApis ?? []),
  };
}

export function importSiteBackup(
  rawJson: unknown,
  currentState?: ValdevraPersistedState
): ValdevraPersistedState {
  const parsed = SiteBackupSchemaZod.safeParse(rawJson);
  if (!parsed.success) {
    throw new ValdevraValidationError(
      'Site backup validation failed.',
      parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
      '@valdevra-cms/storage'
    );
  }
  const base = currentState ?? createSeedState();
  const migrated = migrateLegacyBackupPayload(parsed.data);
  return {
    ...base,
    activeThemeId: migrated.activeThemeId,
    enabledPlugins: migrated.enabledPlugins,
    enabledCorePlugins: migrated.enabledCorePlugins ?? [],
    coreLinkedModules: migrated.coreLinkedModules ?? [],
    siteSettings: {
      ...base.siteSettings,
      ...migrated.siteSettings,
      submenuLayout: migrated.siteSettings.submenuLayout ?? 'accordion',
    },
    contentTypes: migrated.contentTypes,
    entries: migrated.entries,
    media: migrated.media,
    menus: migrated.menus,
    roles: migrated.roles,
    users: migrated.users,
    pluginSettings: migrated.pluginSettings,
    themeCustomizers: migrated.themeCustomizers,
    themeLinkedPlugins: migrated.themeLinkedPlugins ?? {},
    userPluginLibrary: migrated.userPluginLibrary ?? base.userPluginLibrary,
    userHiddenPlugins: migrated.userHiddenPlugins ?? base.userHiddenPlugins,
    userThemeLibrary: migrated.userThemeLibrary ?? base.userThemeLibrary,
    externalPluginPackages: migrated.externalPluginPackages ?? base.externalPluginPackages ?? [],
    externalThemePackages: migrated.externalThemePackages ?? base.externalThemePackages ?? [],
    externalApis: migrated.externalApis ?? [],
  };
}
