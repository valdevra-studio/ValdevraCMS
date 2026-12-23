import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraSocialNetworkTokens: ValdevraThemeTokens = {
  colors: {
    background: '#F6F7F9',
    surface: '#FFFFFF',
    surfaceMuted: '#EFF2F6',
    text: '#111827',
    textMuted: '#4B5563',
    border: '#E2E6ED',
    accent: '#0F52BA',
    accentText: '#FFFFFF',
  },
  typography: {
    displayFont: 'var(--font-plus-jakarta), Inter, system-ui, sans-serif',
    bodyFont: 'var(--font-plus-jakarta), Inter, system-ui, sans-serif',
    monoFont: 'var(--font-jetbrains-mono), ui-monospace, monospace',
  },
  spacing: {
    containerMax: '1240px',
    sectionGap: '1.5rem',
  },
  radii: {
    card: '0.75rem',
    button: '0.5rem',
  },
};
