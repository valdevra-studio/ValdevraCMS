import type {
  ValdevraSchemaValidator,
  ValdevraThemeManifest,
  ValdevraThemeTokens,
} from '@valdevra-cms/shared';
import { pickContrastingAccentText } from './audit.js';

export {
  getContrastRatio,
  pickContrastingAccentText,
  themeTokensToCssVars,
  formatThemeTokensCssBlock,
  auditThemeTokens,
  type ThemeContrastCheck,
  type ThemeAuditFinding,
  type ThemeTokenAuditReport,
} from './audit.js';

export interface HeadlessThemeDefinition<TCustomizer = Record<string, unknown>> {
  manifest: ValdevraThemeManifest;
  tokens: ValdevraThemeTokens;
  customizerSchema?: ValdevraSchemaValidator<TCustomizer> | ValdevraSchemaValidator<unknown>;
  customizerDefaults: TCustomizer;
}

export function computeThemeFrontendCssVars(
  tokens: ValdevraThemeTokens,
  customizer: Record<string, unknown> = {},
  bridgeVars: Record<string, string> = {}
): Record<string, string> {
  const accentOverride =
    typeof customizer.accentColor === 'string' && customizer.accentColor.trim()
      ? customizer.accentColor.trim()
      : tokens.colors.accent;

  const accentText =
    accentOverride.toLowerCase() !== tokens.colors.accent.toLowerCase()
      ? pickContrastingAccentText(accentOverride, tokens.colors.accentText)
      : tokens.colors.accentText;

  const containerOverride =
    typeof customizer.containerWidth === 'string' && customizer.containerWidth.trim()
      ? customizer.containerWidth.trim()
      : tokens.spacing.containerMax;

  return {
    ...bridgeVars,
    '--valdevra-bg': tokens.colors.background,
    '--valdevra-surface': tokens.colors.surface,
    '--valdevra-surface-muted': tokens.colors.surfaceMuted,
    '--valdevra-text': tokens.colors.text,
    '--valdevra-text-muted': tokens.colors.textMuted,
    '--valdevra-border': tokens.colors.border,
    '--valdevra-accent': accentOverride,
    '--valdevra-accent-text': accentText,
    '--valdevra-font-display': tokens.typography.displayFont,
    '--valdevra-font-body': tokens.typography.bodyFont,
    '--valdevra-font-mono': tokens.typography.monoFont,
    '--valdevra-container-max': containerOverride,
    '--valdevra-section-gap': tokens.spacing.sectionGap,
    '--valdevra-radius-card': tokens.radii.card,
    '--valdevra-radius-button': tokens.radii.button,
  };
}

export class ThemeRegistry<TTheme extends HeadlessThemeDefinition<any> = HeadlessThemeDefinition> {
  private readonly themes = new Map<string, TTheme>();
  private activeThemeId: string;
  private readonly customizers = new Map<string, Record<string, unknown>>();
  private readonly linkedPlugins = new Map<string, string[]>();

  constructor(
    initialThemes: ReadonlyArray<TTheme> = [],
    activeThemeId = 'valdevra-core-theme'
  ) {
    this.activeThemeId = activeThemeId;
    for (const theme of initialThemes) {
      this.register(theme);
    }
  }

  register(theme: TTheme): void {
    this.themes.set(theme.manifest.id, theme);
  }

  unregister(themeId: string): boolean {
    return this.themes.delete(themeId);
  }

  list(): TTheme[] {
    return [...this.themes.values()];
  }

  getById(themeId: string): TTheme | undefined {
    return this.themes.get(themeId);
  }

  getActiveThemeId(): string {
    return this.activeThemeId;
  }

  setActiveTheme(themeId: string): boolean {
    if (!this.themes.has(themeId)) return false;
    this.activeThemeId = themeId;
    return true;
  }

  getActiveTheme(): TTheme | undefined {
    return (
      this.themes.get(this.activeThemeId) ??
      this.themes.get('valdevra-core-theme') ??
      this.themes.values().next().value
    );
  }

  getCustomizer(themeId = this.activeThemeId): Record<string, unknown> {
    const theme = this.themes.get(themeId);
    const defaults = (theme?.customizerDefaults ?? {}) as Record<string, unknown>;
    return { ...defaults, ...(this.customizers.get(themeId) ?? {}) };
  }

  updateCustomizer(themeId: string, patch: Record<string, unknown>): Record<string, unknown> {
    const next = { ...this.getCustomizer(themeId), ...patch };
    const theme = this.themes.get(themeId);
    if (theme?.customizerSchema) {
      const parsed = theme.customizerSchema.safeParse(next);
      if (parsed.success) {
        this.customizers.set(themeId, parsed.data as Record<string, unknown>);
        return parsed.data as Record<string, unknown>;
      }
    }
    this.customizers.set(themeId, next);
    return next;
  }

  getLinkedPlugins(themeId: string): string[] {
    return [...(this.linkedPlugins.get(themeId) ?? [])];
  }

  setLinkedPlugins(themeId: string, pluginIds: ReadonlyArray<string>): void {
    this.linkedPlugins.set(themeId, Array.from(new Set(pluginIds)));
  }
}
