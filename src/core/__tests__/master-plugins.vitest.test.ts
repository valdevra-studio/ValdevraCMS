import { describe, expect, it } from 'vitest';
import {
  MASTER_PLUGIN_CATALOG,
  computeMasterPluginStatus,
  getMasterPluginById,
  getMasterPluginCategories,
  getMasterPluginsContainingPlugin,
} from '@/src/catalog/masterPluginsCatalog';
import { PLUGIN_CATALOG_DATABASE } from '@/src/catalog/pluginsCatalog';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';
import { cmsRoutes, parseAdminRoute, resolveBackTarget } from '../routes';
import { isProtectedCoreAdminRoute } from '../pluginGuard';

async function createTestKernel() {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
  });
  await kernel.boot({ safeMode: false });
  for (const entry of PLUGIN_CATALOG_DATABASE) {
    kernel.registerCatalogPlugin(entry);
  }
  return kernel;
}

describe('Master Plugins catalog & lifecycle', () => {
  it('references only real plugins registered in PLUGIN_CATALOG_DATABASE', () => {
    expect(MASTER_PLUGIN_CATALOG.length).toBeGreaterThanOrEqual(4);
    const catalogIds = new Set(PLUGIN_CATALOG_DATABASE.map((entry) => entry.id));
    const seenMasterIds = new Set<string>();

    for (const master of MASTER_PLUGIN_CATALOG) {
      expect(seenMasterIds.has(master.id), `duplicate master id: ${master.id}`).toBe(false);
      seenMasterIds.add(master.id);
      expect(master.members.length).toBeGreaterThanOrEqual(3);

      const seenMembers = new Set<string>();
      for (const member of master.members) {
        expect(
          catalogIds.has(member.pluginId),
          `${master.id} references unknown plugin "${member.pluginId}"`
        ).toBe(true);
        expect(
          seenMembers.has(member.pluginId),
          `${master.id} has duplicate member "${member.pluginId}"`
        ).toBe(false);
        seenMembers.add(member.pluginId);
      }
    }

    expect(getMasterPluginCategories()[0]).toBe('All');
    expect(getMasterPluginsContainingPlugin('valdevra-seo-pro').length).toBeGreaterThan(0);
  });

  it('computes inactive, partial, and active statuses accurately', () => {
    const master = getMasterPluginById('master-seo-growth');
    expect(master).toBeDefined();
    if (!master) return;

    const allIds = master.members.map((m) => m.pluginId);

    const inactive = computeMasterPluginStatus(master, []);
    expect(inactive.status).toBe('inactive');
    expect(inactive.activeCount).toBe(0);
    expect(inactive.totalCount).toBe(allIds.length);
    expect(inactive.progressPercent).toBe(0);

    const partial = computeMasterPluginStatus(master, [allIds[0]!]);
    expect(partial.status).toBe('partial');
    expect(partial.activeCount).toBe(1);
    expect(partial.enabledMemberIds).toEqual([allIds[0]!]);
    expect(partial.inactiveMemberIds).toHaveLength(allIds.length - 1);
    expect(partial.progressPercent).toBeGreaterThan(0);
    expect(partial.progressPercent).toBeLessThan(100);

    const active = computeMasterPluginStatus(master, allIds);
    expect(active.status).toBe('active');
    expect(active.activeCount).toBe(allIds.length);
    expect(active.inactiveMemberIds).toEqual([]);
    expect(active.progressPercent).toBe(100);
  });

  it('wires canonical routes, back origin, and route guard protection', () => {
    expect(cmsRoutes.catalog('master-plugins')).toBe('/admin/catalog/master-plugins');
    expect(parseAdminRoute('/admin/catalog/master-plugins')).toEqual({
      kind: 'catalog',
      tab: 'master-plugins',
    });
    expect(
      resolveBackTarget('catalog-master-plugins', { label: 'Fallback', href: '/admin/catalog/plugins' })
    ).toEqual({
      label: 'Master Plugins',
      href: '/admin/catalog/master-plugins',
    });
    expect(isProtectedCoreAdminRoute('/admin/catalog/master-plugins')).toBe(true);
  });

  it('activates a full suite, allows individual member toggling, and deactivates cleanly via ValdevraKernel', async () => {
    const kernel = await createTestKernel();
    const master = getMasterPluginById('master-editorial-publishing');
    expect(master).toBeDefined();
    if (!master) return;

    const memberIds = master.members.map((m) => m.pluginId);

    // Ensure clean baseline for this suite
    await kernel.deactivatePluginsBatch(memberIds);
    expect(computeMasterPluginStatus(master, kernel.getSnapshot().enabledPlugins).status).toBe(
      'inactive'
    );

    // Activate whole Master Plugin suite
    const batchOn = await kernel.activatePluginsBatch(memberIds);
    expect(batchOn.failed).toEqual([]);
    expect(computeMasterPluginStatus(master, kernel.getSnapshot().enabledPlugins).status).toBe(
      'active'
    );

    // Toggle a single member off -> suite becomes partial
    const targetMember = memberIds[0]!;
    await kernel.deactivatePlugin(targetMember);
    const partialReport = computeMasterPluginStatus(master, kernel.getSnapshot().enabledPlugins);
    expect(partialReport.status).toBe('partial');
    expect(partialReport.activeCount).toBe(memberIds.length - 1);
    expect(partialReport.inactiveMemberIds).toEqual([targetMember]);

    // Toggle that single member back on -> suite returns to active
    const reactivated = await kernel.activatePlugin(targetMember);
    expect(reactivated).toBe(true);
    expect(computeMasterPluginStatus(master, kernel.getSnapshot().enabledPlugins).status).toBe(
      'active'
    );

    // Deactivate whole Master Plugin suite
    const batchOff = await kernel.deactivatePluginsBatch(memberIds);
    expect(batchOff.deactivated.length).toBe(memberIds.length);
    expect(computeMasterPluginStatus(master, kernel.getSnapshot().enabledPlugins).status).toBe(
      'inactive'
    );
  });
});
