import assert from 'node:assert/strict';
import test from 'node:test';
import { ContentTypeRegistry } from '@valdevra-cms/content-types';
import { MemoryDataAdapter, createSeedState } from '@valdevra-cms/storage';
import {
  ContentService,
  parseSocialVideoUrl,
  resolveEntryReviewData,
} from './index.js';

test('ContentService creates, queries, paginates, versions, and publishes scheduled entries', async () => {
  const adapter = new MemoryDataAdapter();
  await adapter.saveState(createSeedState());
  const service = new ContentService(adapter, new ContentTypeRegistry());
  await service.init();

  const created = service.create({
    type: 'post',
    title: 'Modular Architecture',
    slug: 'modular-architecture',
    status: 'published',
    excerpt: 'Deep dive',
    body: '<p>Clean ESM packages.</p>',
    category: 'Engineering',
  });
  assert.equal(created.slug, 'modular-architecture');
  assert.equal(created.typeId, 'post');
  assert.equal(created.revisions.length, 1);

  const page = await service.queryPaginated('post', { page: 1, pageSize: 2 });
  assert.ok(page.total >= 2);
  assert.equal(page.items.length, 2);
  const filteredPage = await service.queryPaginated('post', {
    page: 1,
    pageSize: 2,
    search: 'Modular Architecture',
  });
  assert.ok(filteredPage.items.some((e) => e.id === created.id));

  const updated = await service.save(
    { ...created, title: 'Modular Architecture v2' },
    { note: 'Refined headline' }
  );
  assert.equal(updated.revisions.length, 2);
  const oldRevId = updated.revisions[1]!.id;
  const restored = await service.restoreRevision(created.id, oldRevId);
  assert.equal(restored.title, 'Modular Architecture');

  const due = service.create({
    type: 'post',
    title: 'Scheduled Post',
    slug: 'scheduled-post',
    status: 'scheduled',
    scheduledAt: new Date(Date.now() - 5000).toISOString(),
  });
  const autoPublished = await service.processDueScheduled();
  assert.ok(autoPublished.some((e) => e.id === due.id && e.status === 'published'));
});

test('Review & social video metadata helpers parse YouTube and compute score averages', () => {
  const video = parseSocialVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=45');
  assert.equal(video.valid, true);
  assert.equal(video.platform, 'youtube');
  assert.ok(video.embedUrl?.includes('start=45'));

  const review = resolveEntryReviewData({
    reviewNiche: 'games',
    reviewAspects: [
      { label: 'Gameplay', score: 9.0 },
      { label: 'Audio', score: 8.0 },
    ],
  });
  assert.equal(review.enabled, true);
  assert.equal(review.score, 8.5);
});
