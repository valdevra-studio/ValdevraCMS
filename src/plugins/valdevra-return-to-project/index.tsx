import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { RETURN_TO_PROJECT_PLUGIN_ID, valdevraReturnToProjectManifest } from './manifest';
import {
  returnToProjectSettingsConfig,
  returnToProjectSettingsDefaults,
  type ReturnToProjectSettings,
} from './settings';

export {
  RETURN_TO_PROJECT_PLUGIN_ID,
  returnToProjectSettingsConfig,
  returnToProjectSettingsDefaults,
  valdevraReturnToProjectManifest,
};
export type { ReturnToProjectSettings };

export interface ReturnToProjectService {
  readonly pluginId: string;
  getSettings: () => ReturnToProjectSettings;
}

export const valdevraReturnToProjectPlugin = defineValdevraPlugin<ReturnToProjectSettings>({
  manifest: valdevraReturnToProjectManifest,
  settings: returnToProjectSettingsConfig,
  services: (_api, ctx) => ({
    'return-to-project:core': {
      pluginId: RETURN_TO_PROJECT_PLUGIN_ID,
      getSettings: () => ({
        ...returnToProjectSettingsDefaults,
        ...ctx.getSettings(),
      }),
    } satisfies ReturnToProjectService,
  }),
});

export default valdevraReturnToProjectPlugin;
