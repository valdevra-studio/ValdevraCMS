import { z } from '@/src/valdevra/zodCompat';
import { valdevraTeamDirectoryManifest } from './manifest';

export const teamDirectorySettingsSchema = z.object({
  heading: z.string().min(2).max(90),
  subheading: z.string().max(200),
  columns: z.enum(['2', '3', '4']),
  showDepartmentFilter: z.boolean(),
  showEmailLinks: z.boolean(),
  showSummaryBio: z.boolean(),
  membersText: z.string().min(8).max(1800),
  autoShowOnPages: z.boolean(),
});

export type TeamDirectorySettings = z.infer<typeof teamDirectorySettingsSchema>;

export const teamDirectorySettingsDefaults: TeamDirectorySettings = {
  heading: 'Leadership & Specialists',
  subheading: 'Meet the department leads overseeing hardware testing, store operations, and client care.',
  columns: '3',
  showDepartmentFilter: true,
  showEmailLinks: true,
  showSummaryBio: true,
  membersText:
    'Elena Vance|Chief Executive Officer|Leadership|elena@valdevra.example|Leads platform strategy, partner alliances, and independent testing standards.\nMarcus Thorne|Head of Hardware Lab|Engineering|marcus@valdevra.example|Architects display calibration, thermal acoustics, and audio lab workflows.\nSora Lindqvist|Director of Commerce|Operations|sora@valdevra.example|Manages direct inventory fulfillment, global logistics, and client warranties.',
  autoShowOnPages: false,
};

export const teamDirectorySettingsConfig = {
  id: valdevraTeamDirectoryManifest.id,
  title: 'Team Directory Settings',
  description: 'List staff using Name|Title|Department|Email|Summary (one per line).',
  schema: teamDirectorySettingsSchema,
  defaults: teamDirectorySettingsDefaults,
};
