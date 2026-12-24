import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { PACKAGES_REGISTRY_PLUGIN_ID } from './manifest';

export const packagesRegistrySettingsSchema = v.object({
  defaultProjectId: v
    .string()
    .describe('Default project workspace ID selected when opening the Packages Registry.'),
  enforceSignatureCheck: v
    .boolean()
    .describe('Require checksum and signature verification before installing or activating packages.'),
  strictProjectIsolation: v
    .boolean()
    .describe('Enforce independent per-project package installations, configs, and rollback history.'),
  allowOptionalAutoInstall: v
    .boolean()
    .describe('Keep disabled by default so optional dependencies are never installed automatically.'),
  maxAuditEntries: v
    .number()
    .min(20)
    .max(500)
    .describe('Maximum number of audit log entries retained per registry workspace.'),
  compatibilityTargetVersion: v
    .string()
    .describe('Valdevra.js framework workspace version used for compatibility evaluation.'),
});

export type PackagesRegistrySettings = Infer<typeof packagesRegistrySettingsSchema>;

export const DEFAULT_PACKAGES_REGISTRY_SETTINGS: PackagesRegistrySettings = {
  defaultProjectId: 'root',
  enforceSignatureCheck: true,
  strictProjectIsolation: true,
  allowOptionalAutoInstall: false,
  maxAuditEntries: 200,
  compatibilityTargetVersion: '1.1.0',
};

export const packagesRegistrySettingsConfig = definePluginSettings({
  id: PACKAGES_REGISTRY_PLUGIN_ID,
  title: 'Valdevra Packages Registry Settings',
  description:
    'Governance, verification, isolation, compatibility target, and audit retention controls for the 150-package application ecosystem.',
  schema: packagesRegistrySettingsSchema,
  defaults: DEFAULT_PACKAGES_REGISTRY_SETTINGS,
});
