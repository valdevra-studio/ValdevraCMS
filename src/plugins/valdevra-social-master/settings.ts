import { z } from '@/src/valdevra/zodCompat';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { SOCIAL_MASTER_PLUGIN_ID } from './manifest';

export const socialMasterSettingsSchema = z.object({
  networkName: z.string().min(1).describe('Public brand name for the social network'),
  networkTagline: z.string().describe('Short subtitle shown on onboarding and empty states'),
  activePresetId: z
    .enum([
      'general-social',
      'professional-network',
      'creator-influencer',
      'community-forum',
      'photography-visual',
      'video-entertainment',
      'education-learning',
      'local-neighborhood',
      'social-commerce',
      'private-membership',
    ])
    .describe('Active network configuration preset'),
  defaultPostVisibility: z
    .enum(['public', 'followers', 'community', 'private'])
    .describe('Default audience for newly composed posts'),
  registrationPolicy: z
    .enum(['open', 'approval-required', 'invite-only'])
    .describe('How new members join the network'),
  moderationMode: z
    .enum(['post-publish', 'pre-review-flagged', 'strict-pre-approval'])
    .describe('Review workflow for reported or flagged content'),
  feedAlgorithm: z
    .enum(['chronological', 'engagement-weighted', 'following-first'])
    .describe('Default ranking policy for the home feed'),
  enableReadReceipts: z.boolean().describe('Allow direct message read receipts when permitted'),
  enableOnlinePresence: z.boolean().describe('Expose member availability indicators'),
  preserveDataOnDisable: z
    .boolean()
    .describe('Retain module records when a specialist module or the master plugin is deactivated'),
});

export type SocialMasterSettings = z.infer<typeof socialMasterSettingsSchema>;

export const SOCIAL_MASTER_DEFAULTS: SocialMasterSettings = {
  networkName: 'Valdevra Commons',
  networkTagline: 'An independent network for builders, editors, and creative studios.',
  activePresetId: 'general-social',
  defaultPostVisibility: 'public',
  registrationPolicy: 'open',
  moderationMode: 'pre-review-flagged',
  feedAlgorithm: 'following-first',
  enableReadReceipts: true,
  enableOnlinePresence: true,
  preserveDataOnDisable: true,
};

export const socialMasterSettingsConfig = definePluginSettings({
  id: SOCIAL_MASTER_PLUGIN_ID,
  title: 'Social Network Master Settings',
  description:
    'Global orchestration defaults, privacy baselines, feed ranking policies, and data retention rules for the Valdevra Social Network ecosystem.',
  schema: socialMasterSettingsSchema,
  defaults: SOCIAL_MASTER_DEFAULTS,
});
