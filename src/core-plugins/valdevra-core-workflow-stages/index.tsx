import { defineValdevraPlugin, type ValdevraBlockInstance, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreWorkflowStagesManifest } from './manifest';
import {
  coreWorkflowStagesSettingsConfig,
  type CoreWorkflowStagesSettings,
} from './settings';

export { valdevraCoreWorkflowStagesManifest, coreWorkflowStagesSettingsConfig };

export function countBlockWords(blocks: readonly Pick<ValdevraBlockInstance, 'data'>[]): number {
  let count = 0;
  for (const b of blocks) {
    const raw = JSON.stringify(b.data ?? {})
      .replace(/<[^>]*>/g, ' ')
      .replace(/[{}[\]"':,]/g, ' ');
    const words = raw
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0 && /[a-zA-Z0-9]/.test(w));
    count += words.length;
  }
  return count;
}

export function canPromoteDraftToPublished(
  wordCount: number,
  minWords: number,
  note: string,
  requireNote: boolean
): { ok: boolean; reason?: string } {
  if (wordCount < minWords) {
    return {
      ok: false,
      reason: `Entry has ${wordCount} words, below configured floor of ${minWords}.`,
    };
  }
  if (requireNote && !note.trim()) {
    return {
      ok: false,
      reason: 'Editorial review note is required before publishing.',
    };
  }
  return { ok: true };
}

export const valdevraCoreWorkflowStagesPlugin =
  defineValdevraPlugin<CoreWorkflowStagesSettings>({
    manifest: valdevraCoreWorkflowStagesManifest,
    settings: coreWorkflowStagesSettingsConfig,
    services: (_api, ctx) => ({
      'core:workflow-stages': {
        checkReadyToPublish: (
          blocks: readonly Pick<ValdevraBlockInstance, 'data'>[],
          reviewNote = ''
        ) => {
          const s = ctx.getSettings();
          return canPromoteDraftToPublished(
            countBlockWords(blocks),
            s.minimumWordCountToPublish,
            reviewNote,
            s.requireEditorialReviewNote
          );
        },
        getStageMeta: () => {
          const s = ctx.getSettings();
          return {
            enabled: s.enableStagingWorkflow,
            stageLabel: s.defaultStageLabel,
            reviewerRole: s.autoAssignReviewerRole,
            lockArchived: s.lockArchivedEdits,
          };
        },
      },
    }),
    hooks: (api, ctx) => ({
      filters: [
        {
          hook: 'content:beforeSave',
          priority: 16,
          handler: (value: unknown) => {
            if (!value || typeof value !== 'object') return value;
            const s = ctx.getSettings();
            const entry = value as ValdevraContentEntry;
            if (!s.enableStagingWorkflow) return entry;

            const words = countBlockWords(entry.blocks ?? []);
            const note = String(entry.fields?.editorialReviewNote ?? '');
            const readiness = canPromoteDraftToPublished(
              words,
              s.minimumWordCountToPublish,
              note,
              s.requireEditorialReviewNote
            );

            if (entry.status === 'archived' && s.lockArchivedEdits) {
              api.logger.info(
                `Workflow Stages: archived entry "${entry.title}" marked locked for edit protection.`
              );
            } else if (entry.status === 'published' && !readiness.ok) {
              api.logger.warn(
                `Workflow Stages [${s.defaultStageLabel}]: "${entry.title}" flagged (${readiness.reason ?? 'review needed'}).`
              );
            } else if (entry.status === 'draft' && readiness.ok && s.notifyOnDraftPromotion) {
              api.logger.info(
                `Workflow Stages: draft "${entry.title}" ready for promotion (assigned: ${s.autoAssignReviewerRole}).`
              );
            }
            return entry;
          },
        },
      ],
    }),
    commands: (api, ctx) => [
      {
        id: 'core-workflow-check',
        label: 'Core Workflow: Audit Drafts & Publish Readiness',
        group: 'Core SDK',
        action: async () => {
          const s = ctx.getSettings();
          const drafts = await api.content.query('*', { status: 'draft' });
          const readyCount = drafts.filter(
            (d) =>
              countBlockWords(d.blocks ?? []) >= s.minimumWordCountToPublish
          ).length;
          if (s.notifyOnDraftPromotion || drafts.length >= 0) {
            api.ui.notify({
              title: `Core Workflow (${s.defaultStageLabel})`,
              description: `${readyCount} of ${drafts.length} draft(s) meet the ${s.minimumWordCountToPublish}-word publish gate (reviewer: ${s.autoAssignReviewerRole}).`,
              variant: 'success',
            });
          }
        },
      },
    ],
  });

export default valdevraCoreWorkflowStagesPlugin;
