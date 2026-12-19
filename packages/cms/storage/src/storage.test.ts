import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MemoryDataAdapter,
  exportSiteBackup,
  importSiteBackup,
  migratePersistedState,
  remapLegacyExtensionId,
  seedInitialData,
} from './index.js';

test('seedInitialData initializes and reloads cloned state via MemoryDataAdapter', async () => {
  const adapter = new MemoryDataAdapter();
  const seeded = await seedInitialData(adapter);
  assert.equal(seeded.seeded, true);
  assert.ok(seeded.entries.length >= 6);
  assert.ok(seeded.roles.length >= 5);

  const loaded = await adapter.loadState();
  assert.equal(loaded?.activeThemeId, seeded.activeThemeId);
  assert.notEqual(loaded, seeded);
});

test('exportSiteBackup and importSiteBackup round-trip safely and remap legacy IDs', async () => {
  const adapter = new MemoryDataAdapter();
  const seeded = await seedInitialData(adapter);
  const backup = exportSiteBackup(seeded);
  backup.activeThemeId = 'vyeron-editorial-pro';
  backup.enabledPlugins = ['vyeron-seo-pro', 'valdevra-analytics-widget'];

  const restored = importSiteBackup(backup, seeded);
  assert.equal(restored.activeThemeId, 'valdevra-editorial-pro');
  assert.ok(restored.enabledPlugins.includes('valdevra-seo-pro'));
  assert.equal(remapLegacyExtensionId('vyeron-core-content'), 'valdevra-core-pro');
});

test('migratePersistedState rejects invalid payloads and restores missing userThemeLibrary', async () => {
  assert.equal(migratePersistedState(null), null);
  const adapter = new MemoryDataAdapter();
  const seeded = await seedInitialData(adapter);
  const migrated = migratePersistedState({
    ...seeded,
    userThemeLibrary: undefined,
  });
  assert.ok(migrated?.userThemeLibrary?.['user-superadmin']?.includes('valdevra-cine-review'));
});
