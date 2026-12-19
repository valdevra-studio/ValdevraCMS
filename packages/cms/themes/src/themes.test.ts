import test from 'node:test';
import assert from 'node:assert/strict';
import type { ValdevraThemeTokens } from '@valdevra-cms/shared';
import {
  ThemeRegistry,
  auditThemeTokens,
  computeThemeFrontendCssVars,
  formatThemeTokensCssBlock,
  getContrastRatio,
  pickContrastingAccentText,
} from './index.js';

const sampleTokens: ValdevraThemeTokens = {
  colors: {
    background: '#FAF9F6',
    surface: '#FFFFFF',
    surfaceMuted: '#F3F4F6',
    text: '#111827',
    textMuted: '#4B5563',
    border: '#E5E7EB',
    accent: '#1E3A8A',
    accentText: '#FFFFFF',
  },
  typography: {
    displayFont: 'Georgia, serif',
    bodyFont: 'Inter, sans-serif',
    monoFont: 'JetBrains Mono, monospace',
  },
  spacing: {
    containerMax: '1200px',
    sectionGap: '3rem',
  },
  radii: {
    card: '0.75rem',
    button: '0.5rem',
  },
};

test('auditThemeTokens scores accessible tokens as Grade A and exports CSS block', () => {
  const report = auditThemeTokens(sampleTokens, { expectDarkMode: false });
  assert.equal(report.valid, true);
  assert.equal(report.grade, 'A');
  assert.ok((getContrastRatio('#111827', '#FAF9F6') ?? 0) >= 15);
  assert.ok(formatThemeTokensCssBlock(sampleTokens).includes('--valdevra-accent: #1E3A8A;'));
});

test('pickContrastingAccentText adapts dark/light foreground automatically', () => {
  assert.equal(pickContrastingAccentText('#FACC15', '#FFFFFF'), '#0F172A');
  assert.equal(pickContrastingAccentText('#1E3A8A', '#FFFFFF'), '#FFFFFF');
});

test('ThemeRegistry manages active theme, customizer, and CSS var overrides', () => {
  const registry = new ThemeRegistry([
    {
      manifest: {
        id: 'editorial',
        name: 'Editorial',
        version: '1.0.0',
        apiVersion: '1.0.0',
        author: 'Valdevra',
        description: 'Editorial theme',
        supports: { darkMode: false, menus: ['primary'], widgetAreas: ['frontend.header'] },
      },
      tokens: sampleTokens,
      customizerDefaults: { accentColor: '#1E3A8A', containerWidth: '1200px' },
    },
  ], 'editorial');
  registry.updateCustomizer('editorial', { accentColor: '#FDE047' });
  const vars = computeThemeFrontendCssVars(sampleTokens, registry.getCustomizer('editorial'));
  assert.equal(vars['--valdevra-accent'], '#FDE047');
  assert.equal(vars['--valdevra-accent-text'], '#0F172A');
});
