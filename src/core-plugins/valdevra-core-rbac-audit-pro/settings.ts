import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreRbacAuditProManifest } from './manifest';

export const coreRbacAuditProSettingsSchema = z.object({
  requireLeastPrivilegeWarnings: z.boolean(),
  flagWildcardAdminRoles: z.boolean(),
  auditPermissionChanges: z.boolean(),
  allowCustomPluginPermissions: z.boolean(),
  enforceViewerReadOnly: z.boolean(),
  maxCustomRoles: z.number().int().min(3).max(25),
  sessionAuditBadge: z.boolean(),
});

export type CoreRbacAuditProSettings = z.infer<typeof coreRbacAuditProSettingsSchema>;

export const coreRbacAuditProSettingsDefaults: CoreRbacAuditProSettings = {
  requireLeastPrivilegeWarnings: true,
  flagWildcardAdminRoles: true,
  auditPermissionChanges: true,
  allowCustomPluginPermissions: true,
  enforceViewerReadOnly: true,
  maxCustomRoles: 12,
  sessionAuditBadge: true,
};

export const coreRbacAuditProSettingsConfig = {
  id: valdevraCoreRbacAuditProManifest.id,
  title: 'Core RBAC & Permission Guard Settings',
  description:
    'Configure least-privilege warnings, wildcard role detection, viewer read-only enforcement, and custom role ceilings.',
  schema: coreRbacAuditProSettingsSchema,
  defaults: coreRbacAuditProSettingsDefaults,
};
