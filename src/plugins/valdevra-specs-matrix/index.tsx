import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraSpecsMatrixManifest } from './manifest';
import { specsMatrixSettingsConfig, type SpecsMatrixSettings } from './settings';
import {
  SpecsMatrixBlockEditor,
  createSpecsAfterSlot,
  createSpecsBeforeSlot,
  createSpecsMatrixBlockRender,
  createSpecsSidebarSlot,
} from './components/SpecsMatrixComponents';

export { valdevraSpecsMatrixManifest, specsMatrixSettingsConfig };

export const valdevraSpecsMatrixPlugin = defineValdevraPlugin<SpecsMatrixSettings>({
  manifest: valdevraSpecsMatrixManifest,
  settings: specsMatrixSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'specs-pros-cons',
      label: 'Pros, Cons & Specs',
      category: 'plugin',
      description: 'Standalone strengths/trade-offs balance matrix and filterable technical specifications.',
      defaultData: {
        mode: 'combined',
        niche: 'electronics',
        heading: 'Key Specs & Quick Facts',
        pros: [
          'Color-accurate OLED display with smooth 120Hz motion',
          'Whisper-quiet cooling under sustained workloads',
          'Precision milled chassis with full-size ports',
        ],
        cons: [
          'Premium launch price compared to entry models',
          'Memory cannot be upgraded after purchase',
        ],
        specs: [
          { label: 'Display', value: '16-inch Tandem OLED · 120Hz' },
          { label: 'Battery', value: '99Wh · Up to 16 hrs' },
          { label: 'Weight', value: '1.78 kg' },
          { label: 'Warranty', value: '2-Year Studio Care' },
        ],
      },
      EditorComponent: SpecsMatrixBlockEditor,
      RenderComponent: createSpecsMatrixBlockRender(ctx.getSettings),
    },
  ],
  slots: (_api, ctx) => [
    {
      slotName: 'frontend.beforeContent',
      priority: 20,
      Component: createSpecsBeforeSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.afterContent',
      priority: 7,
      Component: createSpecsAfterSlot(ctx.getSettings),
    },
    {
      slotName: 'frontend.sidebar',
      priority: 18,
      Component: createSpecsSidebarSlot(ctx.getSettings),
    },
  ],
});

export default valdevraSpecsMatrixPlugin;
