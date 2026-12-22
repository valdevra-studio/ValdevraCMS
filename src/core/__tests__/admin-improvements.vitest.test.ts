import { describe, expect, it } from 'vitest';
import {
  getAccessibleForeground,
  getContrastRatio,
  getRelativeLuminance,
} from '@/src/core/colorContrast';
import {
  DASHBOARD_WIDGET_CATALOG,
  WEBSITE_WIDGET_CATALOG,
  findDashboardWidgetDescriptor,
  isDashboardWidgetCompatible,
  isWebsiteWidgetCompatible,
} from '@/src/catalog/widgetsCatalog';
import { CATALOG_TABS, cmsRoutes, parseAdminRoute } from '@/src/core/routes';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';

async function createBootedKernel() {
  const kernel = new ValdevraKernel({
    adapter: new MemoryDataAdapter(createSeedState()),
  });
  await kernel.boot();
  return kernel;
}

describe('colorContrast WCAG 2.2 helpers', () => {
  it('computes relative luminance for black, white, and 3-digit hex values', () => {
    expect(getRelativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(getRelativeLuminance('#000')).toBeCloseTo(0, 5);
    expect(getRelativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(getRelativeLuminance('#fff')).toBeCloseTo(1, 5);
    expect(getRelativeLuminance('not-a-hex')).toBeNull();
  });

  it('computes accurate contrast ratios between dark and light colors', () => {
    expect(getContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 2);
    expect(getContrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 2);
    expect(getContrastRatio('#1d4ed8', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio('invalid', '#ffffff')).toBeNull();
  });

  it('picks accessible foreground colors with the highest contrast', () => {
    expect(getAccessibleForeground('#0f172a')).toBe('#ffffff');
    expect(getAccessibleForeground('#1d4ed8')).toBe('#ffffff');
    expect(getAccessibleForeground('#9f1239')).toBe('#ffffff');
    expect(getAccessibleForeground('#10b981')).toBe('#0f172a');
    expect(getAccessibleForeground('#f8fafc')).toBe('#0f172a');
    expect(getAccessibleForeground('#000')).toBe('#ffffff');
    expect(getAccessibleForeground('#fff')).toBe('#0f172a');
    expect(getAccessibleForeground('var(--custom)', '#123456')).toBe('#123456');
  });
});

describe('Kernel media metadata updates and bulk content operations', () => {
  it('updates media item filename and alt text and returns null for unknown IDs', async () => {
    const kernel = await createBootedKernel();
    const initialMedia = kernel.getSnapshot().media;
    expect(initialMedia.length).toBeGreaterThan(0);

    const target = initialMedia[0];
    const updated = await kernel.updateMediaItem(target.id, {
      filename: '  updated-hero.jpg  ',
      alt: '  Updated editorial hero image  ',
    });

    expect(updated).not.toBeNull();
    expect(updated?.filename).toBe('updated-hero.jpg');
    expect(updated?.alt).toBe('Updated editorial hero image');

    const persisted = kernel.getSnapshot().media.find((m) => m.id === target.id);
    expect(persisted?.filename).toBe('updated-hero.jpg');
    expect(persisted?.alt).toBe('Updated editorial hero image');

    const missing = await kernel.updateMediaItem('non-existent-media-id', { alt: 'Nope' });
    expect(missing).toBeNull();
  });

  it('preserves existing filename when patch provides blank filename', async () => {
    const kernel = await createBootedKernel();
    const target = kernel.getSnapshot().media[0];
    const originalFilename = target.filename;

    const updated = await kernel.updateMediaItem(target.id, {
      filename: '   ',
      alt: 'Clear filename fallback',
    });

    expect(updated?.filename).toBe(originalFilename);
    expect(updated?.alt).toBe('Clear filename fallback');
  });

  it('enforces media:write permission when updating media metadata', async () => {
    const kernel = await createBootedKernel();
    const viewer = kernel.getSnapshot().users.find((u) => u.roleId === 'role-viewer');
    expect(viewer).toBeDefined();
    await kernel.switchActiveUser(viewer!.id);

    const target = kernel.getSnapshot().media[0];
    await expect(
      kernel.updateMediaItem(target.id, { alt: 'Unauthorized update' })
    ).rejects.toThrow(/Permission denied: media:write/);
  });

  it('bulk updates entry statuses, skips unchanged items, records revisions, and sets publishedAt', async () => {
    const kernel = await createBootedKernel();
    const entries = kernel.getSnapshot().entries;
    expect(entries.length).toBeGreaterThanOrEqual(2);

    const draftTarget = entries.find((e) => e.status !== 'published') ?? entries[0];
    if (draftTarget.status === 'published') {
      await kernel.bulkUpdateEntriesStatus([draftTarget.id], 'draft');
    }
    const alreadyPublished = entries.find((e) => e.status === 'published' && e.id !== draftTarget.id);
    const beforeRevisions =
      kernel.getSnapshot().entries.find((e) => e.id === draftTarget.id)!.revisions.length;

    const ids = alreadyPublished ? [draftTarget.id, alreadyPublished.id] : [draftTarget.id];
    const result = await kernel.bulkUpdateEntriesStatus(ids, 'published');
    expect(result.updatedCount).toBe(1);

    const after = kernel.getSnapshot().entries.find((e) => e.id === draftTarget.id)!;
    expect(after.status).toBe('published');
    expect(after.publishedAt).toBeTruthy();
    expect(after.revisions.length).toBe(beforeRevisions + 1);
    expect(after.revisions[0].note).toBe('Bulk status changed to published');
  });

  it('bulk deletes entries accurately and enforces content:write permission', async () => {
    const kernel = await createBootedKernel();
    const beforeEntries = kernel.getSnapshot().entries;
    expect(beforeEntries.length).toBeGreaterThanOrEqual(2);

    const toDelete = beforeEntries.slice(0, 2).map((e) => e.id);
    const result = await kernel.bulkDeleteEntries([...toDelete, 'missing-entry-id']);
    expect(result.deletedCount).toBe(2);
    expect(kernel.getSnapshot().entries.length).toBe(beforeEntries.length - 2);

    const viewer = kernel.getSnapshot().users.find((u) => u.roleId === 'role-viewer');
    expect(viewer).toBeDefined();
    await kernel.switchActiveUser(viewer!.id);

    await expect(kernel.bulkUpdateEntriesStatus(['any'], 'draft')).rejects.toThrow(
      /Permission denied: content:write/
    );
    await expect(kernel.bulkDeleteEntries(['any'])).rejects.toThrow(
      /Permission denied: content:write/
    );
  });

  it('enforces RBAC permissions across content, schema, media, menus, auth, and backup mutations', async () => {
    const kernel = await createBootedKernel();
    const backup = kernel.exportBackup();
    const viewer = kernel.getSnapshot().users.find((u) => u.roleId === 'role-viewer');
    const editor = kernel.getSnapshot().users.find((u) => u.roleId === 'role-editor');
    expect(viewer).toBeDefined();
    expect(editor).toBeDefined();

    await kernel.switchActiveUser(viewer!.id);

    await expect(
      kernel.saveEntry({ typeId: 'post', title: 'Blocked', slug: '/blocked' })
    ).rejects.toThrow(/Permission denied: content:write/);
    await expect(kernel.rollbackEntryRevision('any', 'rev')).rejects.toThrow(
      /Permission denied: content:write/
    );
    await expect(kernel.deleteEntry('any')).rejects.toThrow(/Permission denied: content:write/);
    await expect(
      kernel.saveCustomContentType({
        id: 'blocked-type',
        name: 'Blocked',
        singularName: 'Blocked',
        slugPrefix: '/blocked/',
        fields: [],
      })
    ).rejects.toThrow(/Permission denied: content:schema/);
    await expect(kernel.deleteCustomContentType('post')).rejects.toThrow(
      /Permission denied: content:schema/
    );
    await expect(
      kernel.addMediaItem({
        filename: 'nope.png',
        mimeType: 'image/png',
        url: 'https://example.com/nope.png',
        alt: 'Nope',
        sizeBytes: 0,
        uploadedBy: viewer!.id,
      })
    ).rejects.toThrow(/Permission denied: media:write/);
    await expect(kernel.deleteMediaItem('any')).rejects.toThrow(/Permission denied: media:write/);
    await expect(
      kernel.saveMenu({
        id: 'menu-blocked',
        name: 'Blocked',
        location: 'blocked',
        items: [],
        updatedAt: new Date().toISOString(),
      })
    ).rejects.toThrow(/Permission denied: menus:write/);
    await expect(kernel.deleteMenu('menu-primary')).rejects.toThrow(
      /Permission denied: menus:write/
    );
    await expect(
      kernel.saveRole({
        id: 'role-blocked',
        name: 'Blocked',
        description: 'Blocked',
        permissions: [],
      })
    ).rejects.toThrow(/Permission denied: auth:manage/);
    await expect(
      kernel.saveUser({
        id: 'user-blocked',
        name: 'Blocked',
        email: 'blocked@example.com',
        roleId: 'role-viewer',
        status: 'active',
        createdAt: new Date().toISOString(),
      })
    ).rejects.toThrow(/Permission denied: auth:manage/);
    expect(await kernel.deleteUser('user-editor')).toBe(false);
    expect(await kernel.deleteRole('role-viewer')).toBe(false);
    await expect(kernel.importBackup(backup)).rejects.toThrow(/Permission denied: settings:write/);

    // Editors can write content & media but still cannot manage schema, menus, auth, or backups
    await kernel.switchActiveUser(editor!.id);
    await expect(kernel.deleteCustomContentType('post')).rejects.toThrow(
      /Permission denied: content:schema/
    );
    await expect(kernel.deleteMenu('menu-primary')).rejects.toThrow(
      /Permission denied: menus:write/
    );
    expect(await kernel.deleteUser('user-viewer')).toBe(false);
    await expect(kernel.importBackup(backup)).rejects.toThrow(/Permission denied: settings:write/);
  });
});

describe('Website & Dashboard Widget Catalogs', () => {
  it('registers website-widgets and dashboard-widgets tabs in routes and parser', () => {
    expect(CATALOG_TABS).toContain('website-widgets');
    expect(CATALOG_TABS).toContain('dashboard-widgets');
    expect(parseAdminRoute(cmsRoutes.catalog('website-widgets'))).toEqual({
      kind: 'catalog',
      tab: 'website-widgets',
    });
    expect(parseAdminRoute(cmsRoutes.catalog('dashboard-widgets'))).toEqual({
      kind: 'catalog',
      tab: 'dashboard-widgets',
    });
  });

  it('provides unique, rich dashboard and website widget definitions with valid compatibility helpers', () => {
    expect(DASHBOARD_WIDGET_CATALOG.length).toBeGreaterThanOrEqual(14);
    expect(WEBSITE_WIDGET_CATALOG.length).toBeGreaterThanOrEqual(12);

    const dashIds = new Set(DASHBOARD_WIDGET_CATALOG.map((w) => w.id));
    expect(dashIds.size).toBe(DASHBOARD_WIDGET_CATALOG.length);

    const siteIds = new Set(WEBSITE_WIDGET_CATALOG.map((w) => w.id));
    expect(siteIds.size).toBe(WEBSITE_WIDGET_CATALOG.length);

    const pulse = findDashboardWidgetDescriptor('dash-publishing-pulse');
    expect(pulse).toBeDefined();
    expect(isDashboardWidgetCompatible(pulse!, 'dashboard-classic-cms')).toBe(true);

    const governance = findDashboardWidgetDescriptor('core-governance-summary');
    expect(governance).toBeDefined();
    expect(isDashboardWidgetCompatible(governance!, 'dashboard-enterprise-admin')).toBe(true);
    expect(isDashboardWidgetCompatible(governance!, 'dashboard-editorial-studio')).toBe(false);

    const scorecard = WEBSITE_WIDGET_CATALOG.find((w) => w.id === 'site-review-scorecard');
    expect(scorecard).toBeDefined();
    expect(isWebsiteWidgetCompatible(scorecard!, 'valdevra-cine-review')).toBe(true);
    expect(isWebsiteWidgetCompatible(scorecard!, 'valdevra-atelier-serif')).toBe(false);
  });

  it('persists newly added extended dashboard widgets in dashboard preferences', async () => {
    const kernel = await createBootedKernel();
    const prefs = kernel.getDashboardPreferences('dashboard-classic-cms');
    const updated = await kernel.updateDashboardPreferences('dashboard-classic-cms', {
      ...prefs,
      widgetOrder: [
        ...prefs.widgetOrder,
        { id: 'dash-publishing-pulse', size: 'half', visible: true },
        { id: 'dash-seo-readiness', size: 'half', visible: true },
      ],
    });
    expect(updated).toBe(true);
    const saved = kernel.getDashboardPreferences('dashboard-classic-cms').widgetOrder;
    expect(saved.some((w) => w.id === 'dash-publishing-pulse' && w.visible)).toBe(true);
    expect(saved.some((w) => w.id === 'dash-seo-readiness' && w.visible)).toBe(true);
  });
});
