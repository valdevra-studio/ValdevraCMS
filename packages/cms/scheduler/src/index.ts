import {
  PLUGIN_JOBS_DEFAULT_CONCURRENCY,
  PLUGIN_JOBS_MAX_CONCURRENCY,
  PLUGIN_JOBS_MAX_QUEUED,
  PLUGIN_SCHEDULER_MAX_DELAY_MS,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_SCHEDULER_MIN_INTERVAL_MS,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  withRetry,
  type ValdevraContentEntry,
  type ValdevraJobEnqueueOptions,
  type ValdevraJobHandle,
  type ValdevraJobQueueAPI,
  type ValdevraJobQueueStats,
  type ValdevraJobRecord,
  type ValdevraJobStatus,
  type ValdevraSchedulerAPI,
} from '@valdevra-cms/shared';

export interface ScopedSchedulerHandle {
  readonly api: ValdevraSchedulerAPI;
  readonly clearAll: () => number;
}

export function createScopedScheduler(options: {
  pluginId: string;
  maxTimers?: number;
  minIntervalMs?: number;
  maxDelayMs?: number;
  onError?: (label: string, error: unknown) => void;
}): ScopedSchedulerHandle {
  const maxTimers = Math.max(1, Math.min(100, Math.floor(options.maxTimers ?? PLUGIN_SCHEDULER_MAX_TIMERS)));
  const minIntervalMs = Math.max(
    10,
    Math.floor(options.minIntervalMs ?? PLUGIN_SCHEDULER_MIN_INTERVAL_MS)
  );
  const maxDelayMs = Math.max(1000, Math.floor(options.maxDelayMs ?? PLUGIN_SCHEDULER_MAX_DELAY_MS));

  const activeHandles = new Map<number, () => void>();
  let seq = 0;

  const assertCapacity = () => {
    if (activeHandles.size >= maxTimers) {
      throw new ValdevraError(
        `Plugin "${options.pluginId}" exceeded the maximum of ${maxTimers} active scheduled timers.`,
        VALDEVRA_ERROR_CODES.SCHEDULER_LIMIT_EXCEEDED,
        options.pluginId
      );
    }
  };

  const clampDelay = (ms: number, floor: number): number => {
    if (!Number.isFinite(ms)) return floor;
    return Math.max(floor, Math.min(maxDelayMs, Math.floor(ms)));
  };

  const runSafely = (label: string, fn: () => void | Promise<void>) => {
    try {
      const maybePromise = fn();
      if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
        void (maybePromise as Promise<unknown>).catch((err) => {
          options.onError?.(label, err);
        });
      }
    } catch (err) {
      options.onError?.(label, err);
    }
  };

  const scheduleTimeout = (
    fn: () => void | Promise<void>,
    delayMs: number,
    label = 'timeout'
  ): (() => void) => {
    assertCapacity();
    const id = ++seq;
    const safeDelay = clampDelay(delayMs, 0);
    const timer = globalThis.setTimeout(() => {
      activeHandles.delete(id);
      runSafely(label, fn);
    }, safeDelay);
    const cancel = () => {
      if (!activeHandles.has(id)) return;
      activeHandles.delete(id);
      globalThis.clearTimeout(timer);
    };
    activeHandles.set(id, cancel);
    return cancel;
  };

  const scheduleInterval = (
    fn: () => void | Promise<void>,
    intervalMs: number,
    label = 'interval'
  ): (() => void) => {
    assertCapacity();
    const id = ++seq;
    const safeInterval = clampDelay(intervalMs, minIntervalMs);
    const timer = globalThis.setInterval(() => {
      runSafely(label, fn);
    }, safeInterval);
    const cancel = () => {
      if (!activeHandles.has(id)) return;
      activeHandles.delete(id);
      globalThis.clearInterval(timer);
    };
    activeHandles.set(id, cancel);
    return cancel;
  };

  const clearAll = (): number => {
    const cancels = [...activeHandles.values()];
    for (const cancel of cancels) {
      cancel();
    }
    return cancels.length;
  };

  const api: ValdevraSchedulerAPI = Object.freeze({
    maxTimers,
    minIntervalMs,
    setTimeout: scheduleTimeout,
    setInterval: scheduleInterval,
    activeCount: () => activeHandles.size,
    clearAll: () => {
      clearAll();
    },
  });

  return { api, clearAll };
}

const MAX_HISTORY_RECORDS = 100;

interface InternalJob {
  id: string;
  label: string;
  status: ValdevraJobStatus;
  attempts: number;
  maxAttempts: number;
  baseDelayMs: number;
  createdAt: string;
  finishedAt?: string;
  error?: string;
  controller: AbortController;
  slotReleased: boolean;
  run: (ctx: { signal: AbortSignal; attempt: number; jobId: string }) => Promise<unknown> | unknown;
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}

export interface ScopedTaskQueueHandle {
  readonly api: ValdevraJobQueueAPI;
  readonly cancelAll: () => number;
}

export function createScopedTaskQueue(options: {
  pluginId: string;
  concurrency?: number;
  maxQueued?: number;
  onError?: (label: string, error: unknown) => void;
}): ScopedTaskQueueHandle {
  const concurrency = Math.max(
    1,
    Math.min(
      PLUGIN_JOBS_MAX_CONCURRENCY,
      Math.floor(options.concurrency ?? PLUGIN_JOBS_DEFAULT_CONCURRENCY)
    )
  );
  const maxQueued = Math.max(
    1,
    Math.min(200, Math.floor(options.maxQueued ?? PLUGIN_JOBS_MAX_QUEUED))
  );

  let seq = 0;
  let runningCount = 0;
  let completedCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;

  const pendingQueue: InternalJob[] = [];
  const activeJobs = new Map<string, InternalJob>();
  const history: ValdevraJobRecord[] = [];

  const pushHistory = (job: InternalJob) => {
    const snapshot: ValdevraJobRecord = Object.freeze({
      id: job.id,
      label: job.label,
      status: job.status,
      attempts: job.attempts,
      createdAt: job.createdAt,
      ...(job.finishedAt ? { finishedAt: job.finishedAt } : {}),
      ...(job.error ? { error: job.error } : {}),
    });
    const idx = history.findIndex((r) => r.id === job.id);
    if (idx >= 0) {
      history[idx] = snapshot;
    } else {
      history.push(snapshot);
      if (history.length > MAX_HISTORY_RECORDS) {
        history.shift();
      }
    }
  };

  const releaseSlot = (job: InternalJob) => {
    if (!job.slotReleased) {
      job.slotReleased = true;
      runningCount = Math.max(0, runningCount - 1);
    }
  };

  const pump = () => {
    while (runningCount < concurrency && pendingQueue.length > 0) {
      const job = pendingQueue.shift()!;
      if (job.status === 'cancelled' || job.controller.signal.aborted) {
        continue;
      }
      runningCount += 1;
      job.slotReleased = false;
      job.status = 'running';
      pushHistory(job);

      void (async () => {
        try {
          const result = await withRetry(
            async (attempt) => {
              job.attempts = attempt;
              if (job.controller.signal.aborted) {
                throw new ValdevraError(
                  `Job "${job.label}" was cancelled.`,
                  VALDEVRA_ERROR_CODES.JOB_CANCELLED,
                  options.pluginId
                );
              }
              return job.run({
                signal: job.controller.signal,
                attempt,
                jobId: job.id,
              });
            },
            {
              maxAttempts: job.maxAttempts,
              baseDelayMs: job.baseDelayMs,
              signal: job.controller.signal,
              shouldRetry: (err) => {
                if (job.controller.signal.aborted) return false;
                if (err instanceof ValdevraError && err.code === VALDEVRA_ERROR_CODES.JOB_CANCELLED) {
                  return false;
                }
                return true;
              },
            }
          );

          if (job.status === 'cancelled' || job.controller.signal.aborted) {
            return;
          }
          job.status = 'completed';
          job.finishedAt = new Date().toISOString();
          completedCount += 1;
          activeJobs.delete(job.id);
          pushHistory(job);
          job.resolve(result);
        } catch (err) {
          if (job.status === 'cancelled' || job.controller.signal.aborted) {
            return;
          }
          job.status = 'failed';
          job.finishedAt = new Date().toISOString();
          job.error = err instanceof Error ? err.message : String(err);
          failedCount += 1;
          activeJobs.delete(job.id);
          pushHistory(job);
          options.onError?.(job.label, err);
          job.reject(err);
        } finally {
          releaseSlot(job);
          pump();
        }
      })();
    }
  };

  const cancelJob = (jobId: string): boolean => {
    const job = activeJobs.get(jobId);
    if (!job || (job.status !== 'queued' && job.status !== 'running')) {
      return false;
    }
    const wasQueued = job.status === 'queued';
    job.status = 'cancelled';
    job.finishedAt = new Date().toISOString();
    job.error = 'Cancelled';
    cancelledCount += 1;
    activeJobs.delete(jobId);
    if (wasQueued) {
      const idx = pendingQueue.findIndex((j) => j.id === jobId);
      if (idx >= 0) pendingQueue.splice(idx, 1);
    } else {
      releaseSlot(job);
    }
    job.controller.abort();
    pushHistory(job);
    job.reject(
      new ValdevraError(
        `Background job "${job.label}" (${job.id}) was cancelled.`,
        VALDEVRA_ERROR_CODES.JOB_CANCELLED,
        options.pluginId
      )
    );
    if (!wasQueued) {
      pump();
    }
    return true;
  };

  const cancelAll = (): number => {
    const ids = Array.from(activeJobs.keys());
    let count = 0;
    for (const id of ids) {
      if (cancelJob(id)) count += 1;
    }
    return count;
  };

  const enqueue = <T>(
    task: (ctx: { signal: AbortSignal; attempt: number; jobId: string }) => Promise<T> | T,
    opts?: ValdevraJobEnqueueOptions
  ): ValdevraJobHandle<T> => {
    if (activeJobs.size >= maxQueued) {
      throw new ValdevraError(
        `Plugin "${options.pluginId}" exceeded the maximum of ${maxQueued} active/queued background jobs.`,
        VALDEVRA_ERROR_CODES.JOB_QUEUE_FULL,
        options.pluginId
      );
    }

    const id = `${options.pluginId}:job-${++seq}`;
    const label = opts?.label?.trim() || `job-${seq}`;
    let resolveFn!: (value: unknown) => void;
    let rejectFn!: (reason?: unknown) => void;

    const promise = new Promise<T>((resolve, reject) => {
      resolveFn = resolve as (value: unknown) => void;
      rejectFn = reject;
    });

    const job: InternalJob = {
      id,
      label,
      status: 'queued',
      attempts: 0,
      maxAttempts: Math.max(1, Math.min(5, Math.floor(opts?.maxAttempts ?? 1))),
      baseDelayMs: Math.max(0, Math.min(10_000, Math.floor(opts?.baseDelayMs ?? 50))),
      createdAt: new Date().toISOString(),
      controller: new AbortController(),
      slotReleased: true,
      run: task as InternalJob['run'],
      resolve: resolveFn,
      reject: rejectFn,
    };

    activeJobs.set(id, job);
    pendingQueue.push(job);
    pushHistory(job);
    pump();

    return Object.freeze({
      id,
      promise,
      cancel: () => cancelJob(id),
    });
  };

  const stats = (): ValdevraJobQueueStats =>
    Object.freeze({
      concurrency,
      maxQueued,
      queued: pendingQueue.length,
      running: runningCount,
      completed: completedCount,
      failed: failedCount,
      cancelled: cancelledCount,
    });

  const api: ValdevraJobQueueAPI = Object.freeze({
    maxQueued,
    concurrency,
    enqueue,
    list: () => Object.freeze([...history]),
    cancel: cancelJob,
    cancelAll,
    stats,
  });

  return { api, cancelAll };
}

export function findDueScheduledEntries(
  entries: readonly Pick<ValdevraContentEntry, 'id' | 'status' | 'scheduledAt'>[],
  nowMs: number = Date.now()
): string[] {
  const dueIds: string[] = [];
  for (const entry of entries) {
    if (entry.status !== 'scheduled' || !entry.scheduledAt) continue;
    const targetMs = new Date(entry.scheduledAt).getTime();
    if (Number.isFinite(targetMs) && targetMs <= nowMs) {
      dueIds.push(entry.id);
    }
  }
  return dueIds;
}
