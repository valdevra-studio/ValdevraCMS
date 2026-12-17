import { API_VERSION, defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreCliSyncManifest } from './manifest';
import { coreCliSyncSettingsConfig, type CoreCliSyncSettings } from './settings';

export { valdevraCoreCliSyncManifest, coreCliSyncSettingsConfig };

export function normalizePackageSlug(raw: string): string {
  const clean = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'valdevra-extension';
}

export function buildPortableManifestStub(id: string, name: string, author: string) {
  return {
    id: normalizePackageSlug(id),
    name: name.trim() || 'Untitled Extension',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: author.trim() || 'Studio Valdevra',
  };
}

export const valdevraCoreCliSyncPlugin = defineValdevraPlugin<CoreCliSyncSettings>({
  manifest: valdevraCoreCliSyncManifest,
  settings: coreCliSyncSettingsConfig,
  services: (api, ctx) => ({
    'core:cli-sync': {
      buildExportTemplate: (id: string, name: string) => {
        const s = ctx.getSettings();
        const slug = s.enforceKebabFolderNaming ? normalizePackageSlug(id) : id.trim();
        return {
          packageVersion: s.bundleSchemaVersion,
          manifest: buildPortableManifestStub(slug, name, s.defaultExportAuthor),
          includeChecksums: s.includeManifestChecksums,
          includeSettingsSchemas: s.includeSettingsSchemas,
          stripSensitiveDefaults: s.stripSensitiveDefaults,
          requireReadme: s.requireReadmeInBundles,
          activePluginCount: api.runtime.listActivePluginIds().length,
        };
      },
      getSyncTimestamp: () => api.cache.get<string>('cli:lastBundleSync') ?? null,
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'plugin:activated',
        priority: 40,
        handler: () => {
          const s = ctx.getSettings();
          api.cache.set('cli:lastBundleSync', new Date().toISOString(), 600_000);
          api.logger.info(
            `CLI Sync refreshed portable bundle index (schema v${s.bundleSchemaVersion}, author "${s.defaultExportAuthor}").`
          );
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-cli-manifest-preview',
      label: 'Core CLI Sync: Preview Portable Bundle Policy',
      group: 'Core SDK',
      action: () => {
        const s = ctx.getSettings();
        api.ui.notify({
          title: `Portable Bundle Export v${s.bundleSchemaVersion}`,
          description: `Author "${s.defaultExportAuthor}" · checksums=${s.includeManifestChecksums ? 'on' : 'off'}, schemas=${s.includeSettingsSchemas ? 'on' : 'off'}.`,
          variant: 'success',
        });
      },
    },
  ],
});

export default valdevraCoreCliSyncPlugin;
