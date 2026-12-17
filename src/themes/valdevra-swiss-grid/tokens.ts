import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraSwissGridTokens: ValdevraThemeTokens = {
  colors: {
    background: '#f4f4f5',
    surface: '#ffffff',
    surfaceMuted: '#e4e4e7',
    text: '#09090b',
    textMuted: '#52525b',
    border: '#d4d4d8',
    accent: '#dc2626',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-plus-jakarta), sans-serif',
    bodyFont: 'var(--font-manrope), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: { containerMax: '1200px', sectionGap: '2.5rem' },
  radii: { card: '0px', button: '0px' },
};
