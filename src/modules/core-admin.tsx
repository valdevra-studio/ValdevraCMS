import { z } from '@/src/valdevra/zodCompat';
import { API_VERSION, SiteSettingsSchemaZod, type ValdevraPlugin } from '@cmsvaldevra/sdk';

export const coreAdminPlugin: ValdevraPlugin = {
  manifest: {
    id: 'valdevra-core-admin',
    name: 'Core Admin & Governance',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Pro Core',
    description: 'Registers Extensions & Themes Manager, SDK Compliance Inspector, RBAC, and Site Settings.',
    isCoreModule: true,
    permissions: ['ui:menus', 'commands:register', 'settings:write', 'settings:read'],
  },
  onActivate(api) {
    api.ui.registerAdminMenuItem({
      id: 'themes',
      label: 'Themes',
      path: '/admin/themes',
      group: 'Appearance',
      icon: 'Palette',
      order: 11,
    });

    api.ui.registerAdminMenuItem({
      id: 'dashboard-theme',
      label: 'Dashboard Theme',
      path: '/admin/dashboard-theme',
      group: 'Appearance',
      icon: 'Sliders',
      order: 12,
    });

    api.ui.registerAdminMenuItem({
      id: 'plugins',
      label: 'Plugins',
      path: '/admin/plugins',
      group: 'Extensions',
      icon: 'Puzzle',
      order: 12,
    });

    api.ui.registerAdminMenuItem({
      id: 'plugins-api',
      label: 'Developer API',
      path: '/admin/api',
      group: 'Extensions',
      icon: 'Code2',
      order: 13,
    });

    api.ui.registerAdminMenuItem({
      id: 'users',
      label: 'Users & RBAC',
      path: '/admin/users',
      group: 'System',
      icon: 'ShieldCheck',
      order: 20,
    });

    api.ui.registerAdminMenuItem({
      id: 'settings',
      label: 'Settings & Backup',
      path: '/admin/settings',
      group: 'System',
      icon: 'Settings',
      order: 21,
    });

    api.ui.registerAdminMenuItem({
      id: 'health',
      label: 'System Health',
      path: '/admin/health',
      group: 'System',
      icon: 'Activity',
      order: 22,
    });

    api.commands.registerCommand({
      id: 'nav-themes',
      label: 'Manage Themes, Catalog & Customizer',
      group: 'Appearance',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/themes' }));
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-dashboard-theme',
      label: 'Configure Active Dashboard Theme & Widgets',
      group: 'Appearance',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('valdevra:navigate', { detail: '/admin/dashboard-theme' })
          );
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-plugins',
      label: 'Manage My Plugins & Settings',
      group: 'Extensions',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/plugins' }));
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-developer-api',
      label: 'Open Developer API & External Extension Builder',
      group: 'Extensions',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/api/builder' }));
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-docs',
      label: 'Open Docs & Mandatory Extension Structure Rules',
      group: 'Documentation',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/docs' }));
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-catalog',
      label: 'Browse Unified Plugin & Theme Catalog',
      group: 'Extensions',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/catalog/plugins' }));
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-users',
      label: 'Manage Roles & Users (RBAC)',
      group: 'System',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/users' }));
        }
      },
    });

    api.commands.registerCommand({
      id: 'nav-settings',
      label: 'Open Site Settings & JSON Backup',
      group: 'System',
      action: () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('valdevra:navigate', { detail: '/admin/settings' }));
        }
      },
    });

    api.settings.registerSettingsSchema({
      id: 'valdevra-core-admin',
      title: 'Admin Governance',
      description: 'Core editorial workflow and audit retention preferences.',
      schema: z.object({
        enforceRevisionNotes: z.boolean(),
        maxRevisionsPerEntry: z.number().int().min(5).max(50),
        defaultContentStatus: z.enum(['draft', 'published']),
      }),
      defaults: {
        enforceRevisionNotes: false,
        maxRevisionsPerEntry: 25,
        defaultContentStatus: 'draft',
      },
    });

    // Reference validation check to keep SiteSettingsSchemaZod bundled cleanly
    void SiteSettingsSchemaZod;
  },
};
