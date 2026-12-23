import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { LOADING_PAGE_PLUGIN_ID } from './manifest';

export const SPINNER_STYLE_IDS = [
  'matte-ring',
  'thin-arc',
  'dual-ring',
  'dashed-orbit',
  'dotted-halo',
  'quarter-sweep',
  'pulse-ring',
  'segment-track',
] as const;

export type SpinnerStyleId = (typeof SPINNER_STYLE_IDS)[number];

export interface SpinnerPresetMeta {
  id: SpinnerStyleId;
  name: string;
  description: string;
  defaultStroke: number;
}

export const SPINNER_PRESETS: readonly SpinnerPresetMeta[] = [
  {
    id: 'matte-ring',
    name: 'Matte Ring',
    description: 'Small clean circle with transparent track and matte arc.',
    defaultStroke: 2.5,
  },
  {
    id: 'thin-arc',
    name: 'Hairline Arc',
    description: 'Ultra-thin 180° quiet matte circular sweep.',
    defaultStroke: 1.75,
  },
  {
    id: 'dual-ring',
    name: 'Dual Counter Ring',
    description: 'Concentric matte rings rotating in opposite directions.',
    defaultStroke: 2,
  },
  {
    id: 'dashed-orbit',
    name: 'Dashed Orbit',
    description: 'Evenly spaced matte dashes revolving smoothly.',
    defaultStroke: 2.25,
  },
  {
    id: 'dotted-halo',
    name: 'Dotted Halo',
    description: 'Circular constellation of soft matte dots with gentle fade.',
    defaultStroke: 2.25,
  },
  {
    id: 'quarter-sweep',
    name: 'Quarter Sweep',
    description: 'Compact 90° precision matte arc on a transparent track.',
    defaultStroke: 2.75,
  },
  {
    id: 'pulse-ring',
    name: 'Breathing Ring',
    description: 'Minimal matte circle expanding softly with calm rhythm.',
    defaultStroke: 2,
  },
  {
    id: 'segment-track',
    name: 'Segmented Track',
    description: 'Three balanced matte circular segments in crisp rotation.',
    defaultStroke: 2.5,
  },
];

export interface MatteColorPreset {
  name: string;
  hex: string;
}

export const MATTE_COLOR_PRESETS: readonly MatteColorPreset[] = [
  { name: 'Matte Slate', hex: '#475569' },
  { name: 'Charcoal', hex: '#334155' },
  { name: 'Warm Stone', hex: '#57534e' },
  { name: 'Muted Gray', hex: '#6b7280' },
  { name: 'Matte Sage', hex: '#52665a' },
  { name: 'Dusty Navy', hex: '#3e4c5e' },
  { name: 'Soft Clay', hex: '#7c5c52' },
  { name: 'Drift Sand', hex: '#78716c' },
];

export const loadingPageSettingsSchema = v.object({
  enabled: v.boolean().describe('Master switch for native loading screens inside this plugin.'),
  spinnerStyle: v
    .enum(SPINNER_STYLE_IDS)
    .describe('Choose the circular spinning loader animation style.'),
  sizePx: v.number().min(14).max(96).describe('Spinner circle diameter in pixels.'),
  strokeWidth: v.number().min(1.5).max(8).describe('Ring stroke thickness in pixels.'),
  color: v.string().describe('Primary matte hex color for the spinning arc.'),
  trackMode: v
    .enum(['transparent', 'subtle', 'tinted'])
    .describe('Background track ring visibility.'),
  trackOpacity: v.number().min(0).max(0.4).describe('Track ring opacity when not transparent.'),
  speedMs: v.number().min(350).max(2400).describe('One full rotation duration in milliseconds.'),
  showText: v.boolean().describe('Show optional loading text next to or below the circle.'),
  loadingText: v.string().describe('Default loading label when scope text is omitted.'),
  subtitleText: v.string().describe('Optional muted subtitle shown under the loading label.'),
  textPosition: v.enum(['bottom', 'right']).describe('Placement of optional loading text.'),
  textSize: v.enum(['xs', 'sm', 'base']).describe('Font size for loading text.'),
  textColor: v.string().describe('Matte hex color for loading text.'),
  backdropMode: v
    .enum(['transparent', 'subtle', 'blur', 'solid'])
    .describe('Background surface behind full-page loaders.'),
  backdropColor: v.string().describe('Backdrop hex color for subtle, blur, or solid modes.'),
  backdropOpacity: v.number().min(0).max(1).describe('Backdrop opacity level.'),
  delayMs: v.number().min(0).max(1000).describe('Delay before displaying loader to avoid flash.'),
  minDurationMs: v
    .number()
    .min(0)
    .max(2000)
    .describe('Minimum time a loader remains visible once shown.'),
  fadeDurationMs: v.number().min(0).max(600).describe('Fade-in transition duration in ms.'),
  applyToInitialBoot: v.boolean().describe('Use this loader during pre-React initial boot.'),
  applyToKernelBoot: v.boolean().describe('Use this loader while the CMS kernel boots.'),
  applyToAdminStudio: v.boolean().describe('Use this loader while Admin Studio loads.'),
  applyToAdminRoutes: v.boolean().describe('Use this loader during admin route suspense.'),
  applyToFrontend: v.boolean().describe('Use this loader for frontend site & hydration.'),
  applyToInlineViews: v.boolean().describe('Use this loader inside inline cards and tables.'),
  respectReducedMotion: v.boolean().describe('Honor OS prefers-reduced-motion settings.'),
  ariaLabel: v.string().describe('Accessible screen-reader label for the spinner.'),
  overrideBootText: v.string().describe('Label used while the CMS microkernel boots.'),
  overrideAdminStudioText: v.string().describe('Label used while Admin Studio chunk loads.'),
  overrideWorkspaceText: v.string().describe('Label used while an admin workspace view loads.'),
  overrideFrontendText: v.string().describe('Label used while the frontend site loads.'),
  overrideHydrationText: v.string().describe('Label used while hydrating the SSR runtime.'),
});

export type LoadingPageSettings = Infer<typeof loadingPageSettingsSchema>;

export const DEFAULT_LOADING_PAGE_SETTINGS: LoadingPageSettings = {
  enabled: true,
  spinnerStyle: 'matte-ring',
  sizePx: 24,
  strokeWidth: 2.5,
  color: '#475569',
  trackMode: 'transparent',
  trackOpacity: 0,
  speedMs: 900,
  showText: false,
  loadingText: 'Loading…',
  subtitleText: '',
  textPosition: 'bottom',
  textSize: 'xs',
  textColor: '#64748b',
  backdropMode: 'transparent',
  backdropColor: '#f8fafc',
  backdropOpacity: 0,
  delayMs: 0,
  minDurationMs: 0,
  fadeDurationMs: 150,
  applyToInitialBoot: true,
  applyToKernelBoot: true,
  applyToAdminStudio: true,
  applyToAdminRoutes: true,
  applyToFrontend: true,
  applyToInlineViews: true,
  respectReducedMotion: true,
  ariaLabel: 'Loading',
  overrideBootText: 'Booting ValdevraCMS Pro Microkernel...',
  overrideAdminStudioText: 'Loading ValdevraCMS Admin Studio...',
  overrideWorkspaceText: 'Loading workspace view...',
  overrideFrontendText: 'Loading Valdevra Site...',
  overrideHydrationText: 'Hydrating Valdevra.js runtime...',
};

export const loadingPageSettingsConfig = definePluginSettings({
  id: LOADING_PAGE_PLUGIN_ID,
  title: 'Loading Page Settings',
  description:
    'Configure native spinning circle styles, matte colors, transparent track/backdrop, text labels, timing, and target surfaces.',
  schema: loadingPageSettingsSchema,
  defaults: DEFAULT_LOADING_PAGE_SETTINGS,
});
