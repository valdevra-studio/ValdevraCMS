import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreSchedulerProManifest } from './manifest';

export const coreSchedulerProSettingsSchema = z.object({
  jobConcurrency: z.number().int().min(1).max(10),
  maxQueuedJobs: z.number().int().min(10).max(50),
  autoPublishSweepSec: z.number().int().min(15).max(300),
  retryFailedJobsCount: z.number().int().min(0).max(5),
  pauseBackgroundQueue: z.boolean(),
  pruneCompletedJobsAfterMin: z.number().int().min(5).max(1440),
  notifyOnScheduledPublish: z.boolean(),
});

export type CoreSchedulerProSettings = z.infer<typeof coreSchedulerProSettingsSchema>;

export const coreSchedulerProSettingsDefaults: CoreSchedulerProSettings = {
  jobConcurrency: 3,
  maxQueuedJobs: 40,
  autoPublishSweepSec: 60,
  retryFailedJobsCount: 1,
  pauseBackgroundQueue: false,
  pruneCompletedJobsAfterMin: 60,
  notifyOnScheduledPublish: true,
};

export const coreSchedulerProSettingsConfig = {
  id: valdevraCoreSchedulerProManifest.id,
  title: 'Core Scheduler & Job Queue Settings',
  description:
    'Control worker concurrency, queue depth bounds, retry budget, sweep cadence, and completion retention.',
  schema: coreSchedulerProSettingsSchema,
  defaults: coreSchedulerProSettingsDefaults,
};
