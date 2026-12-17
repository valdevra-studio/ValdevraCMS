import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraMinimalTokens: ValdevraThemeTokens = {
  colors: {
    background: '#fafaf9',
    surface: '#ffffff',
    surfaceMuted: '#f5f5f4',
    text: '#1c1917',
    textMuted: '#57534e',
    border: '#e7e5e4',
    accent: '#1d4ed8',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-playfair), Georgia, serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: {
    containerMax: '1120px',
    sectionGap: '3rem',
  },
  radii: {
    card: '0.5rem',
    button: '0.375rem',
  },
};
