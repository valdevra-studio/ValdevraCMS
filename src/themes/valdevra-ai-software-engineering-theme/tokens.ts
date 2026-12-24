import type { ValdevraThemeTokens } from '@cmsvaldevra/sdk';

export const valdevraAiEngThemeTokens: ValdevraThemeTokens = {
  colors: {
    background: '#0F172A',
    surface: '#111827',
    surfaceMuted: '#1E293B',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    border: '#334155',
    accent: '#4F46E5',
    accentText: '#FFFFFF',
  },
  typography: {
    displayFont: '"Plus Jakarta Sans", "DM Sans", system-ui, sans-serif',
    bodyFont: '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
  },
  spacing: {
    containerMax: '1440px',
    sectionGap: '1.5rem',
  },
  radii: {
    card: '0.75rem',
    button: '0.5rem',
  },
};
