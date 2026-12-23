import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { validateExternalPlugin } from '@cmsvaldevra/sdk';
import { ValdevraKernel } from '../kernel';
import { MemoryDataAdapter, createSeedState } from '../storage/adapter';
import { PLUGIN_CATALOG_DATABASE } from '../../catalog/pluginsCatalog';
import {
  LOADING_PAGE_PLUGIN_ID,
  valdevraLoadingPagePlugin,
} from '../../plugins/valdevra-loading-page';
import {
  DEFAULT_LOADING_PAGE_SETTINGS,
  MATTE_COLOR_PRESETS,
  SPINNER_PRESETS,
  SPINNER_STYLE_IDS,
} from '../../plugins/valdevra-loading-page/settings';
import {
  getLoadingScopeLabel,
  normalizeLoadingPageSettings,
  resolveLoadingPageState,
  shouldRenderLoadingPage,
  syncLoadingPageRuntime,
} from '../../plugins/valdevra-loading-page/runtime';
import { ValdevraLoadingPage } from '../../plugins/valdevra-loading-page/components/LoadingSpinner';

describe('Valdevra Loading Page Plugin', () => {
  beforeEach(() => {
    syncLoadingPageRuntime({
      active: true,
      settings: DEFAULT_LOADING_PAGE_SETTINGS,
    });
  });

  it('passes SDK validation and is registered once in the plugin catalog', () => {
    const report = validateExternalPlugin(valdevraLoadingPagePlugin);
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);

    const matches = PLUGIN_CATALOG_DATABASE.filter((p) => p.id === LOADING_PAGE_PLUGIN_ID);
    expect(matches).toHaveLength(1);
  });

  it('is enabled by default in fresh seed state for all roles', () => {
    const seed = createSeedState();
    expect(seed.enabledPlugins).toContain(LOADING_PAGE_PLUGIN_ID);
    expect(seed.installedPlugins).toContain(LOADING_PAGE_PLUGIN_ID);
    expect(seed.userPluginLibrary?.['user-superadmin']).toContain(LOADING_PAGE_PLUGIN_ID);
    expect(seed.userPluginLibrary?.['user-editor']).toContain(LOADING_PAGE_PLUGIN_ID);
    expect(seed.userPluginLibrary?.['user-viewer']).toContain(LOADING_PAGE_PLUGIN_ID);
  });

  it('defaults to a small matte spinning circle on a transparent track and backdrop with text hidden', () => {
    expect(DEFAULT_LOADING_PAGE_SETTINGS.enabled).toBe(true);
    expect(DEFAULT_LOADING_PAGE_SETTINGS.spinnerStyle).toBe('matte-ring');
    expect(DEFAULT_LOADING_PAGE_SETTINGS.sizePx).toBeLessThanOrEqual(28);
    expect(DEFAULT_LOADING_PAGE_SETTINGS.trackMode).toBe('transparent');
    expect(DEFAULT_LOADING_PAGE_SETTINGS.trackOpacity).toBe(0);
    expect(DEFAULT_LOADING_PAGE_SETTINGS.backdropMode).toBe('transparent');
    expect(DEFAULT_LOADING_PAGE_SETTINGS.showText).toBe(false);
    expect(SPINNER_PRESETS).toHaveLength(SPINNER_STYLE_IDS.length);
    expect(new Set(SPINNER_PRESETS.map((p) => p.id)).size).toBe(8);
    expect(MATTE_COLOR_PRESETS.length).toBeGreaterThanOrEqual(6);
  });

  it('normalizes and clamps invalid settings values safely', () => {
    const normalized = normalizeLoadingPageSettings({
      sizePx: 999,
      strokeWidth: 0.1,
      speedMs: 50,
      color: 'not-a-color',
      spinnerStyle: 'unknown-style',
      trackOpacity: 2,
      backdropOpacity: -1,
    });
    expect(normalized.sizePx).toBe(96);
    expect(normalized.strokeWidth).toBe(1.5);
    expect(normalized.speedMs).toBe(350);
    expect(normalized.color).toBe(DEFAULT_LOADING_PAGE_SETTINGS.color);
    expect(normalized.spinnerStyle).toBe('matte-ring');
    expect(normalized.trackOpacity).toBe(0.4);
    expect(normalized.backdropOpacity).toBe(0);
  });

  it('disables loading screens across every scope when plugin is deactivated or master toggle is off', () => {
    const scopes = ['initial-boot', 'boot', 'admin-studio', 'workspace', 'frontend', 'hydration', 'inline'] as const;

    const inactive = { active: false, settings: DEFAULT_LOADING_PAGE_SETTINGS };
    for (const scope of scopes) {
      expect(shouldRenderLoadingPage(inactive, scope)).toBe(false);
    }

    const disabledSetting = {
      active: true,
      settings: { ...DEFAULT_LOADING_PAGE_SETTINGS, enabled: false },
    };
    for (const scope of scopes) {
      expect(shouldRenderLoadingPage(disabledSetting, scope)).toBe(false);
    }

    const selective = {
      active: true,
      settings: { ...DEFAULT_LOADING_PAGE_SETTINGS, applyToAdminRoutes: false },
    };
    expect(shouldRenderLoadingPage(selective, 'workspace')).toBe(false);
    expect(shouldRenderLoadingPage(selective, 'boot')).toBe(true);
  });

  it('resolves native surface labels inside the plugin', () => {
    const customState = {
      active: true,
      settings: {
        ...DEFAULT_LOADING_PAGE_SETTINGS,
        overrideBootText: 'Starting Studio…',
        overrideWorkspaceText: 'Opening Module…',
        overrideFrontendText: 'Preparing Site…',
      },
    };
    expect(getLoadingScopeLabel(customState, 'boot')).toBe('Starting Studio…');
    expect(getLoadingScopeLabel(customState, 'workspace')).toBe('Opening Module…');
    expect(getLoadingScopeLabel(customState, 'frontend')).toBe('Preparing Site…');
  });

  it('syncs runtime state on kernel activation and deactivation', async () => {
    const kernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
      disableBroadcast: true,
    });
    kernel.registerPlugin(valdevraLoadingPagePlugin);
    await kernel.boot();

    expect(kernel.getSnapshot().enabledPlugins).toContain(LOADING_PAGE_PLUGIN_ID);
    expect(resolveLoadingPageState().active).toBe(true);

    await kernel.deactivatePlugin(LOADING_PAGE_PLUGIN_ID);
    expect(kernel.getSnapshot().enabledPlugins).not.toContain(LOADING_PAGE_PLUGIN_ID);
    expect(resolveLoadingPageState().active).toBe(false);
  });

  it('renders every circular spinner preset as SVG when active and renders nothing when deactivated', () => {
    for (const styleId of SPINNER_STYLE_IDS) {
      const html = renderToStaticMarkup(
        React.createElement(ValdevraLoadingPage, {
          scope: 'workspace',
          settingsOverride: { ...DEFAULT_LOADING_PAGE_SETTINGS, spinnerStyle: styleId },
          forceShow: true,
        })
      );
      expect(html).toContain('<svg');
      expect(html).toContain(`data-valdevra-loader-style="${styleId}"`);
      expect(html).not.toContain('Loading…');
    }

    syncLoadingPageRuntime({ active: false });
    const offHtml = renderToStaticMarkup(
      React.createElement(ValdevraLoadingPage, { scope: 'workspace' })
    );
    expect(offHtml).toBe('');

    const offWithHeading = renderToStaticMarkup(
      React.createElement(ValdevraLoadingPage, {
        scope: 'hydration',
        heading: 'Hello',
        excerpt: 'World',
      })
    );
    expect(offWithHeading).toContain('Hello');
    expect(offWithHeading).not.toContain('<svg');
  });
});
