import test from 'node:test';
import assert from 'node:assert/strict';
import { createScopedScheduler, createScopedTaskQueue, findDueScheduledEntries } from './index.js';

test('scheduler cancels all active timers cleanly', () => {
  const sched = createScopedScheduler({ pluginId: 'sched-test', maxTimers: 5 });
  sched.api.setInterval(() => {}, 250, 'tick');
  sched.api.setTimeout(() => {}, 1000, 'later');
  assert.equal(sched.api.activeCount(), 2);
  assert.equal(sched.clearAll(), 2);
  assert.equal(sched.api.activeCount(), 0);
});

test('task queue executes with bounded concurrency and finds due entries', async () => {
  const q = createScopedTaskQueue({ pluginId: 'job-test', concurrency: 2, maxQueued: 10 });
  const h1 = q.api.enqueue(async () => 40 + 2, { label: 'compute' });
  assert.equal(await h1.promise, 42);
  assert.equal(q.api.stats().completed, 1);

  const due = findDueScheduledEntries(
    [
      { id: 'e1', status: 'scheduled', scheduledAt: '2020-01-01T00:00:00.000Z' },
      { id: 'e2', status: 'scheduled', scheduledAt: '2099-01-01T00:00:00.000Z' },
      { id: 'e3', status: 'draft', scheduledAt: '2020-01-01T00:00:00.000Z' },
    ],
    Date.parse('2026-06-01T00:00:00.000Z')
  );
  assert.deepEqual(due, ['e1']);
});
