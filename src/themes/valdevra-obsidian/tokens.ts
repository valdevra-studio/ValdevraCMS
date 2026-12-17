import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraObsidianTokens: ValdevraThemeTokens = {
  colors: {
    background: '#0b0f19',
    surface: '#111827',
    surfaceMuted: '#1f2937',
    text: '#f8fafc',
    textMuted: '#94a3b8',
    border: '#1e293b',
    accent: '#38bdf8',
    accentText: '#082f49',
  },
  typography: {
    displayFont: 'var(--font-manrope), sans-serif',
    bodyFont: 'var(--font-plus-jakarta), sans-serif',
    monoFont: 'var(--font-jetbrains-mono), monospace',
  },
  spacing: {
    containerMax: '1160px',
    sectionGap: '2.5rem',
  },
  radii: {
    card: '0.5rem',
    button: '0.375rem',
  },
};
