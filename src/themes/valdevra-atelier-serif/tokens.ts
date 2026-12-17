import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraAtelierSerifTokens: ValdevraThemeTokens = {
  colors: {
    background: '#f9f8f4',
    surface: '#ffffff',
    surfaceMuted: '#f2efe9',
    text: '#1c1917',
    textMuted: '#57534e',
    border: '#e5e0d5',
    accent: '#14532d',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-playfair), Georgia, serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: { containerMax: '1080px', sectionGap: '3rem' },
  radii: { card: '0.375rem', button: '0.25rem' },
};
