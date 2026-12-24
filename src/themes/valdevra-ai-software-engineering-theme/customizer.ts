import { z } from '@/src/valdevra/zodCompat';

export const aiEngThemeCustomizerSchema = z.object({
  studioTitle: z.string().min(1).describe('Project studio title displayed in the sidebar'),
  colorMode: z
    .enum(['slate', 'obsidian', 'paper'])
    .describe('Visual surface theme for the engineering studio'),
  accentColor: z.string().min(4).describe('Primary accent color for interactive actions'),
  defaultSection: z
    .enum(['dashboard', 'builder', 'workspace', 'architecture', 'agents', 'database', 'api', 'testing', 'debugging', 'review', 'docs', 'git', 'deploy', 'security'])
    .describe('Initial studio workspace opened on load'),
  showTerminalPanel: z.boolean().describe('Show safe allowlisted terminal runner in the editor view'),
  compactSidebar: z.boolean().describe('Use compact vertical spacing for sidebar navigation items'),
});

export type AiEngThemeCustomizer = z.infer<typeof aiEngThemeCustomizerSchema>;

export const aiEngThemeCustomizerDefaults: AiEngThemeCustomizer = {
  studioTitle: 'Engineering Studio',
  colorMode: 'slate',
  accentColor: '#4F46E5',
  defaultSection: 'dashboard',
  showTerminalPanel: true,
  compactSidebar: false,
};
