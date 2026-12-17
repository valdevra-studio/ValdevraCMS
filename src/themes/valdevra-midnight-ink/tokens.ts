import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraMidnightInkTokens: ValdevraThemeTokens = {
  colors: {
    background: '#090d16',
    surface: '#111625',
    surfaceMuted: '#1a2236',
    text: '#f1f5f9',
    textMuted: '#94a3b8',
    border: '#1e293b',
    accent: '#f59e0b',
    accentText: '#0f172a',
  },
  typography: {
    displayFont: 'var(--font-manrope), sans-serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: { containerMax: '1160px', sectionGap: '2.5rem' },
  radii: { card: '0.5rem', button: '0.375rem' },
};
