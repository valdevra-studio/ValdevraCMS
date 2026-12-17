import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreSchedulerProManifest } from './manifest';
import { coreSchedulerProSettingsConfig, type CoreSchedulerProSettings } from './settings';

export { valdevraCoreSchedulerProManifest, coreSchedulerProSettingsConfig };

export function clampJobConcurrency(val: number): number {
  if (!Number.isFinite(val)) return 2;
  return Math.max(1, Math.min(10, Math.round(val)));
}

export function classifyScheduledDueState(
  scheduledIso: string | undefined,
  nowMs: number
): 'due' | 'upcoming' | 'invalid' {
  if (!scheduledIso) return 'invalid';
  const ts = new Date(scheduledIso).getTime();
  if (Number.isNaN(ts)) return 'invalid';
  return ts <= nowMs ? 'due' : 'upcoming';
}

export const valdevraCoreSchedulerProPlugin = defineValdevraPlugin<CoreSchedulerProSettings>({
  manifest: valdevraCoreSchedulerProManifest,
  settings: coreSchedulerProSettingsConfig,
  services: (api, ctx) => ({
    'core:scheduler-queue': {
      enqueueSweep: async () => {
        const s = ctx.getSettings();
        if (s.pauseBackgroundQueue) {
          return { paused: true, dueCount: 0, upcomingCount: 0 };
        }
        const effectiveConcurrency = Math.min(
          api.jobs.concurrency,
          clampJobConcurrency(s.jobConcurrency)
        );
        const job = api.jobs.enqueue(
          async () => {
            const entries = await api.content.query('*', { status: 'scheduled' });
            const nowMs = new Date().getTime();
            let dueCount = 0;
            let upcomingCount = 0;
            for (const entry of entries) {
              const st = classifyScheduledDueState(entry.scheduledAt, nowMs);
              if (st === 'due') dueCount += 1;
              else if (st === 'upcoming') upcomingCount += 1;
            }
            return { paused: false, effectiveConcurrency, dueCount, upcomingCount };
          },
          { label: 'core-scheduler-sweep' }
        );
        return job.promise;
      },
      getQueuePolicy: () => {
        const s = ctx.getSettings();
        return {
          concurrency: clampJobConcurrency(s.jobConcurrency),
          maxQueuedJobs: s.maxQueuedJobs,
          retries: s.retryFailedJobsCount,
          sweepSec: s.autoPublishSweepSec,
          pruneAfterMin: s.pruneCompletedJobsAfterMin,
          paused: s.pauseBackgroundQueue,
          stats: api.jobs.stats(),
        };
      },
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'kernel:booted',
        priority: 15,
        handler: () => {
          const s = ctx.getSettings();
          api.logger.info(
            `Core Scheduler Pro ready (concurrency=${clampJobConcurrency(s.jobConcurrency)}, sweep=${s.autoPublishSweepSec}s, paused=${s.pauseBackgroundQueue}).`
          );
        },
      },
      {
        hook: 'scheduler:sweepCompleted',
        priority: 10,
        handler: (payload: unknown) => {
          const info = payload as { promotedCount?: number } | undefined;
          const s = ctx.getSettings();
          if (s.notifyOnScheduledPublish && (info?.promotedCount ?? 0) > 0) {
            api.ui.notify({
              title: 'Scheduled Content Published',
              description: `${info?.promotedCount} scheduled entry(s) promoted automatically by Core Scheduler Pro.`,
              variant: 'success',
            });
          }
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-scheduler-sweep',
      label: 'Core Scheduler: Run Queue & Scheduled Post Sweep',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        if (s.pauseBackgroundQueue) {
          api.ui.notify({
            title: 'Background queue is paused',
            description: 'Uncheck "Pause Background Queue" in settings to run sweeps.',
            variant: 'warning',
          });
          return;
        }
        const entries = await api.content.query('*', { status: 'scheduled' });
        const stats = api.jobs.stats();
        if (s.notifyOnScheduledPublish) {
          api.ui.notify({
            title: 'Core Scheduler Sweep Complete',
            description: `${entries.length} scheduled entry(s); jobs running=${stats.running}, completed=${stats.completed} (cap ${s.maxQueuedJobs}, retries ${s.retryFailedJobsCount}).`,
            variant: 'success',
          });
        }
      },
    },
  ],
});

export default valdevraCoreSchedulerProPlugin;
