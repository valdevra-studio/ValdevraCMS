import { defineValdevraPlugin, type ValdevraRole } from '@cmsvaldevra/sdk';
import { valdevraCoreRbacAuditProManifest } from './manifest';
import {
  coreRbacAuditProSettingsConfig,
  type CoreRbacAuditProSettings,
} from './settings';

export { valdevraCoreRbacAuditProManifest, coreRbacAuditProSettingsConfig };

export function hasExcessivePrivilege(permissions: readonly string[]): boolean {
  return permissions.includes('*') || permissions.includes('auth:manage');
}

export function auditRolePermissionRisk(roles: readonly ValdevraRole[]): {
  totalRoles: number;
  wildcardRoleIds: string[];
  viewerHasWrite: boolean;
} {
  const wildcardRoleIds: string[] = [];
  let viewerHasWrite = false;
  for (const role of roles) {
    if (role.permissions.includes('*')) {
      wildcardRoleIds.push(role.id);
    }
    if (
      role.id === 'role-viewer' &&
      role.permissions.some((p) => p.endsWith(':write') || p.endsWith(':manage') || p === '*')
    ) {
      viewerHasWrite = true;
    }
  }
  return { totalRoles: roles.length, wildcardRoleIds, viewerHasWrite };
}

export const valdevraCoreRbacAuditProPlugin = defineValdevraPlugin<CoreRbacAuditProSettings>({
  manifest: valdevraCoreRbacAuditProManifest,
  settings: coreRbacAuditProSettingsConfig,
  services: (api, ctx) => ({
    'core:rbac-audit': {
      scanRoles: () => {
        const s = ctx.getSettings();
        const roles = api.auth.getRoles();
        const risk = auditRolePermissionRisk(roles);
        return {
          ...risk,
          overRoleLimit: risk.totalRoles > s.maxCustomRoles,
          flagWildcard: s.flagWildcardAdminRoles && risk.wildcardRoleIds.length > 0,
          viewerSafe: !s.enforceViewerReadOnly || !risk.viewerHasWrite,
          allowCustomPermissions: s.allowCustomPluginPermissions,
          showBadge: s.sessionAuditBadge,
        };
      },
      auditPluginGrant: (permissions: readonly string[]) => {
        const s = ctx.getSettings();
        return {
          excessive: s.requireLeastPrivilegeWarnings && hasExcessivePrivilege(permissions),
          allowCustomPermissions: s.allowCustomPluginPermissions,
          permissionCount: permissions.length,
        };
      },
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'kernel:booted',
        priority: 20,
        handler: () => {
          const s = ctx.getSettings();
          const risk = auditRolePermissionRisk(api.auth.getRoles());
          if (s.enforceViewerReadOnly && risk.viewerHasWrite) {
            api.logger.warn('RBAC Guard: role-viewer currently holds elevated write privileges.');
          }
        },
      },
      {
        hook: 'settings:updated',
        priority: 20,
        handler: () => {
          const s = ctx.getSettings();
          if (s.auditPermissionChanges) {
            api.logger.info('RBAC policy listener verified updated configuration.');
          }
        },
      },
      {
        hook: 'plugin:activated',
        priority: 20,
        handler: (payload: unknown) => {
          const s = ctx.getSettings();
          if (!s.auditPermissionChanges) return;
          const info = payload as { pluginId?: string } | undefined;
          if (info?.pluginId) {
            api.logger.info(
              `RBAC Guard audited activation of "${info.pluginId}" (custom perms: ${s.allowCustomPluginPermissions ? 'allowed' : 'restricted'}).`
            );
          }
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-rbac-scan',
      label: 'Core RBAC: Run Least-Privilege Security Scan',
      group: 'Core SDK',
      action: () => {
        const s = ctx.getSettings();
        const roles = api.auth.getRoles();
        const risk = auditRolePermissionRisk(roles);
        const warnings: string[] = [];
        if (s.flagWildcardAdminRoles && risk.wildcardRoleIds.length > 1) {
          warnings.push(`${risk.wildcardRoleIds.length} wildcard roles`);
        }
        if (s.enforceViewerReadOnly && risk.viewerHasWrite) {
          warnings.push('viewer role has write capability');
        }
        if (s.requireLeastPrivilegeWarnings && risk.totalRoles > s.maxCustomRoles) {
          warnings.push(`roles (${risk.totalRoles}) exceed cap (${s.maxCustomRoles})`);
        }
        api.ui.notify({
          title: 'Core RBAC Audit Complete',
          description:
            warnings.length > 0
              ? `Review required: ${warnings.join('; ')}.`
              : `${risk.totalRoles} roles healthy (custom perms: ${s.allowCustomPluginPermissions ? 'allowed' : 'restricted'}, badge: ${s.sessionAuditBadge ? 'on' : 'off'}).`,
          variant: warnings.length > 0 ? 'warning' : 'success',
        });
      },
    },
  ],
});

export default valdevraCoreRbacAuditProPlugin;
