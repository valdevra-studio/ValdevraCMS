import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
  PROJECT_DASHBOARD_SETTINGS_KEY,
  canUserAccessProjectDashboard,
  getDefaultDashboardHrefForSettings,
  getProjectDashboardRoot,
  mergeThemeProjectDashboardSettings,
  resolveEffectiveDashboardSettings,
  resolveThemeProjectDashboardSettings,
  resolveThemeProjectHref,
  scopeMenusToProject,
} from './projectDashboardLogic';

test('getProjectDashboardRoot always returns canonical project route', () => {
  assert.equal(getProjectDashboardRoot('proj-alpha'), '/admin/projects/proj-alpha');
  assert.equal(getProjectDashboardRoot('my project/1'), '/admin/projects/my%20project%2F1');
  assert.equal(getProjectDashboardRoot(''), '/admin/projects/project-default');
  assert.equal(getProjectDashboardRoot(undefined), '/admin/projects/project-default');
});

test('resolveThemeProjectHref never escapes to Studio root or another project', () => {
  assert.equal(resolveThemeProjectHref('proj-a', '/admin'), '/admin/projects/proj-a');
  assert.equal(resolveThemeProjectHref('proj-a', '/admin/'), '/admin/projects/proj-a');
  assert.equal(resolveThemeProjectHref('proj-a', undefined), '/admin/projects/proj-a');
  assert.equal(resolveThemeProjectHref('proj-a', '/admin/projects'), '/admin/projects/proj-a');
  assert.equal(resolveThemeProjectHref('proj-a', '/admin/projects/new'), '/admin/projects/proj-a');

  // Cross-project escape attempts are rewritten back to the owning project
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/projects/proj-b'),
    '/admin/projects/proj-a'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/projects/proj-b/themes/valdevra-store-pro'),
    '/admin/projects/proj-a/themes/valdevra-store-pro'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/projects/proj-b/content?tab=posts#top'),
    '/admin/projects/proj-a/content?tab=posts#top'
  );

  // Global admin subpaths map strictly inside owning project
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/content'),
    '/admin/projects/proj-a/content'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/themes/valdevra-store-pro'),
    '/admin/projects/proj-a/themes/valdevra-store-pro'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/plugins'),
    '/admin/projects/proj-a/plugins'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/catalog/master-plugins'),
    '/admin/projects/proj-a/catalog/master-plugins'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/social-master'),
    '/admin/projects/proj-a/plugins/valdevra-social-master'
  );
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/settings/general'),
    '/admin/projects/proj-a/settings'
  );
  // Unknown Studio-only path safely falls back to owning project dashboard
  assert.equal(
    resolveThemeProjectHref('proj-a', '/admin/extensions/health'),
    '/admin/projects/proj-a'
  );

  // Non-admin links remain untouched
  assert.equal(resolveThemeProjectHref('proj-a', '/about'), '/about');
  assert.equal(resolveThemeProjectHref('proj-a', 'https://example.com'), 'https://example.com');
});

test('resolveThemeProjectDashboardSettings provides safe defaults and sanitizes overrides', () => {
  assert.deepEqual(
    resolveThemeProjectDashboardSettings(undefined),
    DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS
  );

  const custom = resolveThemeProjectDashboardSettings({
    [PROJECT_DASHBOARD_SETTINGS_KEY]: {
      enabled: false,
      label: '  Studio Back  ',
      targetSection: 'themes',
      showProjectName: true,
      variant: 'solid',
      placement: 'both',
      size: 'xs',
      iconOnly: true,
      offsetTopPx: 4,
      offsetRightPx: 250,
    },
  });
  assert.deepEqual(custom, {
    enabled: false,
    label: 'Studio Back',
    targetSection: 'themes',
    showProjectName: true,
    variant: 'solid',
    placement: 'both',
    size: 'xs',
    iconOnly: true,
    offsetTopPx: 8,
    offsetRightPx: 96,
  });

  const invalid = resolveThemeProjectDashboardSettings({
    [PROJECT_DASHBOARD_SETTINGS_KEY]: {
      label: '   ',
      targetSection: 'studio-root',
      variant: 'neon-glow',
    },
  });
  assert.deepEqual(invalid, DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS);
});

test('mergeThemeProjectDashboardSettings preserves existing theme fields', () => {
  const original = { accentColor: '#2563eb', showSidebar: true };
  const updated = mergeThemeProjectDashboardSettings(original, {
    targetSection: 'content',
    variant: 'subtle',
  });
  assert.equal(updated.accentColor, '#2563eb');
  assert.equal(updated.showSidebar, true);
  assert.deepEqual(resolveThemeProjectDashboardSettings(updated), {
    ...DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
    targetSection: 'content',
    variant: 'subtle',
  });
});

test('getDefaultDashboardHrefForSettings maps targets strictly inside owning project', () => {
  assert.equal(
    getDefaultDashboardHrefForSettings('proj-1', {
      ...DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
      targetSection: 'overview',
    }),
    '/admin/projects/proj-1'
  );
  assert.equal(
    getDefaultDashboardHrefForSettings('proj-1', {
      ...DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS,
      targetSection: 'plugins',
    }),
    '/admin/projects/proj-1/plugins'
  );
});

test('scopeMenusToProject rewrites /admin menu links without altering site links', () => {
  const menus = [
    {
      id: 'footer',
      items: [
        { id: '1', label: 'Home', href: '/' },
        { id: '2', label: 'Admin Console', href: '/admin' },
        { id: '3', label: 'Other Project', href: '/admin/projects/other/content' },
        { id: '4', label: 'Docs', href: 'https://example.com' },
      ],
    },
  ];
  const scoped = scopeMenusToProject(menus, 'proj-beta');
  assert.deepEqual(
    scoped[0].items.map((i) => i.href),
    [
      '/',
      '/admin/projects/proj-beta',
      '/admin/projects/proj-beta/content',
      'https://example.com',
    ]
  );
});

test('canUserAccessProjectDashboard strictly gates button visibility to authorized users', () => {
  const members = [{ projectId: 'proj-a', userId: 'u-viewer', roleId: 'viewer' }];

  // Anonymous / signed-out visitors never see the button
  assert.equal(
    canUserAccessProjectDashboard({
      projectId: 'proj-a',
      activeUserId: null,
      isPlatformSuperAdmin: false,
      hasWriteOrSettingsAccess: false,
      projectMembers: members,
    }),
    false
  );

  // Platform superadmin always sees it
  assert.equal(
    canUserAccessProjectDashboard({
      projectId: 'proj-a',
      activeUserId: 'u-admin',
      isPlatformSuperAdmin: true,
      hasWriteOrSettingsAccess: false,
      projectMembers: [],
    }),
    true
  );

  // Explicit member of this project sees it
  assert.equal(
    canUserAccessProjectDashboard({
      projectId: 'proj-a',
      activeUserId: 'u-viewer',
      isPlatformSuperAdmin: false,
      hasWriteOrSettingsAccess: false,
      projectMembers: members,
    }),
    true
  );

  // Same viewer on a DIFFERENT project without membership or write rights is denied
  assert.equal(
    canUserAccessProjectDashboard({
      projectId: 'proj-b',
      activeUserId: 'u-viewer',
      isPlatformSuperAdmin: false,
      hasWriteOrSettingsAccess: false,
      projectMembers: members,
    }),
    false
  );

  // Editor with write/settings access sees it
  assert.equal(
    canUserAccessProjectDashboard({
      projectId: 'proj-b',
      activeUserId: 'u-editor',
      isPlatformSuperAdmin: false,
      hasWriteOrSettingsAccess: true,
      projectMembers: [],
    }),
    true
  );
});

test('resolveEffectiveDashboardSettings respects plugin defaults and enforces top-right when enabled', () => {
  const customizer = {
    [PROJECT_DASHBOARD_SETTINGS_KEY]: {
      enabled: false,
      label: 'Custom Back',
      placement: 'header',
      size: 'md',
    },
  };

  // When enforceTopRight is active and overrides are allowed, custom label/size apply
  // BUT enabled is forced true and header-only placement is promoted to 'both'.
  const allowed = resolveEffectiveDashboardSettings(customizer, {
    enforceTopRight: true,
    allowThemeOverrides: true,
    defaultLabel: 'Plugin Back',
    defaultSize: 'xs',
  });
  assert.equal(allowed.enabled, true);
  assert.equal(allowed.label, 'Custom Back');
  assert.equal(allowed.placement, 'both');
  assert.equal(allowed.size, 'md');

  // When enforceTopRight is disabled, theme overrides including enabled: false are honored.
  const unenforced = resolveEffectiveDashboardSettings(customizer, {
    enforceTopRight: false,
    allowThemeOverrides: true,
    defaultLabel: 'Plugin Back',
    defaultSize: 'xs',
  });
  assert.equal(unenforced.enabled, false);
  assert.equal(unenforced.placement, 'header');

  // When overrides are locked, plugin defaults and top-right enforcement win.
  const locked = resolveEffectiveDashboardSettings(customizer, {
    enforceTopRight: true,
    allowThemeOverrides: false,
    defaultLabel: 'Plugin Back',
    defaultSize: 'xs',
    defaultVariant: 'solid',
    defaultOffsetTopPx: 20,
    defaultOffsetRightPx: 24,
  });
  assert.equal(locked.label, 'Plugin Back');
  assert.equal(locked.placement, 'top-right');
  assert.equal(locked.enabled, true);
  assert.equal(locked.size, 'xs');
  assert.equal(locked.variant, 'solid');
  assert.equal(locked.offsetTopPx, 20);
  assert.equal(locked.offsetRightPx, 24);
});
