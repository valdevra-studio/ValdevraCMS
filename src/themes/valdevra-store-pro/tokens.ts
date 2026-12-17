import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraStoreProTokens: ValdevraThemeTokens = {
  colors: {
    background: '#09090B',
    surface: '#12131A',
    surfaceMuted: '#1A1C26',
    text: '#F4F4F5',
    textMuted: '#A1A1AA',
    border: '#272936',
    accent: '#E11D48',
    accentText: '#FFFFFF',
  },
  typography: {
    displayFont: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
    bodyFont: "'Inter', system-ui, -apple-system, sans-serif",
    monoFont: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  },
  spacing: {
    containerMax: '1280px',
    sectionGap: '3.25rem',
  },
  radii: {
    card: '0.875rem',
    button: '0.5rem',
  },
};
