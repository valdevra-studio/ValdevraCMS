import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraNordicSlateTokens: ValdevraThemeTokens = {
  colors: {
    background: '#f8fafc',
    surface: '#ffffff',
    surfaceMuted: '#f1f5f9',
    text: '#0f172a',
    textMuted: '#475569',
    border: '#cbd5e1',
    accent: '#0369a1',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-manrope), sans-serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: { containerMax: '1180px', sectionGap: '2.5rem' },
  radii: { card: '0.5rem', button: '0.375rem' },
};
