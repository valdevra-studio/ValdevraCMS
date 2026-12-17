import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraCineReviewTokens: ValdevraThemeTokens = {
  colors: {
    background: '#090B11',
    surface: '#121621',
    surfaceMuted: '#1A2030',
    text: '#F5F7FB',
    textMuted: '#A6B1C6',
    border: '#262E42',
    accent: '#D61F4B',
    accentText: '#FFFFFF',
  },
  typography: {
    displayFont: 'var(--font-outfit), var(--font-plus-jakarta), sans-serif',
    bodyFont: 'var(--font-manrope), var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: {
    containerMax: '1280px',
    sectionGap: '3rem',
  },
  radii: {
    card: '0.75rem',
    button: '0.5rem',
  },
};
