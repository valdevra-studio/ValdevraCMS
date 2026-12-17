import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraEditorialProTokens: ValdevraThemeTokens = {
  colors: {
    background: '#FBF9F5',
    surface: '#FFFFFF',
    surfaceMuted: '#F3EFE7',
    text: '#1C1917',
    textMuted: '#57534E',
    border: '#E5DFD3',
    accent: '#1E3A8A',
    accentText: '#FFFFFF',
  },
  typography: {
    displayFont: 'var(--font-playfair), Georgia, serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: {
    containerMax: '1200px',
    sectionGap: '3rem',
  },
  radii: {
    card: '0.5rem',
    button: '0.375rem',
  },
};
