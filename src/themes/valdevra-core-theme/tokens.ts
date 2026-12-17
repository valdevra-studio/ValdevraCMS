import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraCoreThemeTokens: ValdevraThemeTokens = {
  colors: {
    background: '#ffffff',
    surface: '#f8fafc',
    surfaceMuted: '#f1f5f9',
    text: '#0f172a',
    textMuted: '#475569',
    border: '#e2e8f0',
    accent: '#0f172a',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-plus-jakarta), sans-serif',
    bodyFont: 'var(--font-manrope), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: {
    containerMax: '1120px',
    sectionGap: '2.5rem',
  },
  radii: {
    card: '0.5rem',
    button: '0.375rem',
  },
};
