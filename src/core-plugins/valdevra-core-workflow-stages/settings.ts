import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreWorkflowStagesManifest } from './manifest';

export const coreWorkflowStagesSettingsSchema = z.object({
  enableStagingWorkflow: z.boolean(),
  requireEditorialReviewNote: z.boolean(),
  autoAssignReviewerRole: z.enum(['role-superadmin', 'role-editor']),
  minimumWordCountToPublish: z.number().int().min(0).max(500),
  notifyOnDraftPromotion: z.boolean(),
  lockArchivedEdits: z.boolean(),
  defaultStageLabel: z.string().min(1).max(40),
});

export type CoreWorkflowStagesSettings = z.infer<typeof coreWorkflowStagesSettingsSchema>;

export const coreWorkflowStagesSettingsDefaults: CoreWorkflowStagesSettings = {
  enableStagingWorkflow: true,
  requireEditorialReviewNote: false,
  autoAssignReviewerRole: 'role-editor',
  minimumWordCountToPublish: 25,
  notifyOnDraftPromotion: true,
  lockArchivedEdits: true,
  defaultStageLabel: 'Editorial Review',
};

export const coreWorkflowStagesSettingsConfig = {
  id: valdevraCoreWorkflowStagesManifest.id,
  title: 'Core Editorial Workflow & Approval Settings',
  description:
    'Configure publish word-count gates, staging stage labels, reviewer assignment role, and archive protection.',
  schema: coreWorkflowStagesSettingsSchema,
  defaults: coreWorkflowStagesSettingsDefaults,
};
