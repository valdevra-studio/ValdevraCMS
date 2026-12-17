import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreThemeTokenBridgeManifest } from './manifest';
import {
  coreThemeTokenBridgeSettingsConfig,
  type CoreThemeTokenBridgeSettings,
} from './settings';

export { valdevraCoreThemeTokenBridgeManifest, coreThemeTokenBridgeSettingsConfig };

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0]! + clean[0]!, 16),
      parseInt(clean[1]! + clean[1]!, 16),
      parseInt(clean[2]! + clean[2]!, 16),
    ];
  }
  return null;
}

export function computeHexContrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const lum = (rgb: [number, number, number]) => {
    const lin = rgb.map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
  };
  const l1 = lum(rgbA);
  const l2 = lum(rgbB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Math.round(((bright + 0.05) / (dark + 0.05)) * 100) / 100;
}

export function normalizeCssVarPrefix(prefix: string): string {
  return prefix.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'valdevra';
}

export const valdevraCoreThemeTokenBridgePlugin =
  defineValdevraPlugin<CoreThemeTokenBridgeSettings>({
    manifest: valdevraCoreThemeTokenBridgeManifest,
    settings: coreThemeTokenBridgeSettingsConfig,
    services: (api, ctx) => ({
      'core:theme-token-bridge': {
        inspectActiveThemeTokens: () => {
          const s = ctx.getSettings();
          const themeCfg = api.settings.getThemeConfig();
          const accent =
            typeof themeCfg.values.accentColor === 'string' &&
            api.security.isSafeCssValue(themeCfg.values.accentColor)
              ? themeCfg.values.accentColor
              : s.fallbackAccentHex;
          const contrastOnLight = computeHexContrastRatio(accent, '#ffffff');
          return {
            themeId: themeCfg.themeId,
            accent,
            contrastOnLight,
            meetsWcagAaLarge: !s.enforceContrastFloor || contrastOnLight >= 3,
            maxContainerPx: s.maxContainerWidthPx,
            reducedMotionToken: s.enableReducedMotionToken,
            cssPrefix: `--${normalizeCssVarPrefix(s.tokenNamespacePrefix)}`,
            injectCssVars: s.injectCssCustomVars,
            validateSlots: s.validateMandatorySlots,
          };
        },
        getCssVariablesMap: (): Record<string, string> => {
          const s = ctx.getSettings();
          if (!s.injectCssCustomVars) return {};
          const prefix = `--${normalizeCssVarPrefix(s.tokenNamespacePrefix)}`;
          return {
            [`${prefix}-bridge-accent-fallback`]: s.fallbackAccentHex,
            [`${prefix}-bridge-container-max`]: `${s.maxContainerWidthPx}px`,
            [`${prefix}-reduced-motion`]: s.enableReducedMotionToken ? 'reduce' : 'no-preference',
          };
        },
      },
    }),
    hooks: (api, ctx) => ({
      actions: [
        {
          hook: 'theme:switched',
          priority: 20,
          handler: () => {
            const s = ctx.getSettings();
            const themeCfg = api.settings.getThemeConfig();
            const accent =
              typeof themeCfg.values.accentColor === 'string'
                ? themeCfg.values.accentColor
                : s.fallbackAccentHex;
            const ratio = computeHexContrastRatio(accent, '#ffffff');
            if (s.enforceContrastFloor && ratio < 3) {
              api.ui.notify({
                title: `Theme Contrast Advisory (${themeCfg.name})`,
                description: `Accent ${accent} ratio (${ratio}:1) is below 3:1 floor; fallback token ${s.fallbackAccentHex} ready.`,
                variant: 'warning',
              });
            }
          },
        },
      ],
    }),
    commands: (api, ctx) => [
      {
        id: 'core-theme-token-audit',
        label: 'Core Token Bridge: Audit Active Theme Contrast & Slots',
        group: 'Core SDK',
        action: () => {
          const s = ctx.getSettings();
          const themeCfg = api.settings.getThemeConfig();
          const accent =
            typeof themeCfg.values.accentColor === 'string'
              ? themeCfg.values.accentColor
              : s.fallbackAccentHex;
          const ratio = computeHexContrastRatio(accent, '#ffffff');
          api.ui.notify({
            title: `Theme Token Audit (${themeCfg.name})`,
            description: `Accent ${accent} contrast=${ratio}:1 on white (--${normalizeCssVarPrefix(s.tokenNamespacePrefix)}, max ${s.maxContainerWidthPx}px).`,
            variant: s.enforceContrastFloor && ratio < 3 ? 'warning' : 'success',
          });
        },
      },
    ],
  });

export default valdevraCoreThemeTokenBridgePlugin;
