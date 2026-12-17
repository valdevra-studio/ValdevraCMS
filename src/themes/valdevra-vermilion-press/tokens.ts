import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraVermilionPressTokens: ValdevraThemeTokens = {
  colors: {
    background: '#ffffff',
    surface: '#fafafa',
    surfaceMuted: '#f4f4f5',
    text: '#18181b',
    textMuted: '#52525b',
    border: '#e4e4e7',
    accent: '#b91c1c',
    accentText: '#ffffff',
  },
  typography: {
    displayFont: 'var(--font-playfair), Georgia, serif',
    bodyFont: 'var(--font-manrope), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: { containerMax: '1160px', sectionGap: '2.5rem' },
  radii: { card: '0.25rem', button: '0.25rem' },
};
