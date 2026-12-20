import assert from 'node:assert/strict';
import test from 'node:test';
import { MemoryDataAdapter, createSeedState } from '@valdevra-cms/storage';
import {
  InMemoryMediaStorageBackend,
  MediaLibraryService,
  validateMediaDescriptor,
} from './index.js';

test('MediaLibraryService adds, updates alt text, lists, and removes assets', async () => {
  const adapter = new MemoryDataAdapter();
  await adapter.saveState(createSeedState());
  const backend = new InMemoryMediaStorageBackend();
  const stored = await backend.put('hero banner.png', 'mock-bytes', 'image/png');
  assert.ok(stored.url.startsWith('/media/'));

  const media = new MediaLibraryService(adapter, backend);
  await media.init();

  const added = await media.add({
    filename: 'hero-banner.png',
    url: stored.url,
    mimeType: 'image/png',
    sizeBytes: 4096,
    alt: 'Initial hero alt',
    uploadedBy: 'admin',
  });
  assert.ok(added.id.startsWith('media-'));

  const updated = await media.updateAlt(added.id, 'Updated hero alt', 'Spring issue');
  assert.equal(updated?.alt, 'Updated hero alt');
  assert.equal(updated?.caption, 'Spring issue');

  const items = await media.list();
  assert.ok(items.some((m) => m.id === added.id));

  assert.equal(await media.remove(added.id), true);
  assert.equal(await media.getById(added.id), null);
});

test('validateMediaDescriptor rejects unsafe javascript URLs and unsupported mime types', () => {
  const bad = validateMediaDescriptor({
    filename: 'evil.html',
    url: 'javascript:alert(1)',
    mimeType: 'text/html',
    sizeBytes: 120,
    alt: '',
    uploadedBy: 'attacker',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 2);

  const svg = validateMediaDescriptor({
    filename: 'vector.svg',
    url: 'data:image/svg+xml,<svg onload=alert(1)></svg>',
    mimeType: 'image/svg+xml',
    sizeBytes: 64,
    alt: 'svg',
    uploadedBy: 'attacker',
  });
  assert.equal(svg.valid, false);
  assert.ok(svg.errors.length >= 2);

  const safePng = validateMediaDescriptor({
    filename: 'pixel.png',
    url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    mimeType: 'image/png',
    sizeBytes: 68,
    alt: 'pixel',
    uploadedBy: 'editor',
  });
  assert.equal(safePng.valid, true);
});
