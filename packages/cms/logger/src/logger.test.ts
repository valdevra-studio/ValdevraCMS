import test from 'node:test';
import assert from 'node:assert/strict';
import { DiagnosticLogBuffer, createCmsLogger } from './index.js';

test('DiagnosticLogBuffer records, filters, and bounds log history', () => {
  const seen: string[] = [];
  const buffer = new DiagnosticLogBuffer({
    maxEntries: 10,
    onRecord: (entry) => seen.push(`${entry.level}:${entry.source}`),
  });

  const logger = createCmsLogger('plugin-seo', buffer);
  logger.info('Initialized SEO analyzer');
  logger.warn('Missing focus keyword', 'entry=1');
  logger.error('Meta serialization failed', 'timeout');

  assert.equal(buffer.size(), 3);
  assert.equal(seen.length, 3);
  assert.equal(buffer.list({ level: 'error' }).length, 1);
  assert.equal(buffer.list({ source: 'plugin-seo', limit: 2 }).length, 2);

  for (let i = 0; i < 15; i++) {
    buffer.info('core', `Event ${i}`);
  }
  assert.equal(buffer.size(), 10);
  buffer.clear();
  assert.equal(buffer.size(), 0);
});
