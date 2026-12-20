import test from 'node:test';
import assert from 'node:assert/strict';
import {
  API_VERSION,
  DisposalRegistry,
  ValdevraError,
  ValdevraPermissionError,
  checkNpmDependenciesCompatibility,
  computePackageIntegrity,
  computeReadingTime,
  createIsolatedEventBus,
  createRateLimiter,
  createTranslator,
  escapeHtml,
  isApiVersionCompatible,
  isSemVerCompatible,
  sanitizeHtml,
  sanitizeUrl,
  slugify,
  verifyPackageIntegrity,
} from './index.js';

test('sanitizer neutralizes XSS tags, events, and javascript URIs', () => {
  const dirty = '<p onclick="alert(1)">Hello <script>evil()</script><a href="javascript:alert(2)">link</a></p>';
  const clean = sanitizeHtml(dirty);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('javascript:'), false);
  assert.equal(sanitizeUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeUrl('data:application/xhtml+xml,<html/>'), '#');
  assert.equal(sanitizeUrl('https://valdevracms.dev/docs'), 'https://valdevracms.dev/docs');
  const xhtmlLink = sanitizeHtml('<a href="data:application/xhtml+xml,<script>alert(1)</script>">x</a>');
  assert.equal(xhtmlLink.includes('application/xhtml+xml'), false);
  const blankLink = sanitizeHtml('<a href="https://example.com" target="_blank" rel="nofollow">ext</a>');
  assert.ok(blankLink.includes('nofollow'));
  assert.ok(blankLink.includes('noopener'));
  assert.ok(blankLink.includes('noreferrer'));
});

test('semver, slugify, escapeHtml, translator, and integrity hash behave deterministically', async () => {
  assert.equal(isSemVerCompatible('1.0.0', API_VERSION), true);
  assert.equal(isApiVersionCompatible('2.0.0', '1.0.0'), false);
  assert.equal(slugify('Café & Modular CMS!'), 'cafe-modular-cms');
  assert.equal(escapeHtml('<div & "quote">'), '&lt;div &amp; &quot;quote&quot;&gt;');

  const t = createTranslator({ en: { hi: 'Hello {{name}}' }, fr: { hi: 'Bonjour {{name}}' } });
  assert.equal(t('hi', { name: 'Valdevra' }, 'fr'), 'Bonjour Valdevra');

  const payload = { b: 2, a: 1 };
  const digest = await computePackageIntegrity(payload);
  assert.ok(digest.startsWith('sha256-'));
  const verified = await verifyPackageIntegrity({ a: 1, b: 2 }, digest);
  assert.equal(verified.valid, true);
});

test('disposal registry, rate limiter, event bus, and reading time work cleanly', async () => {
  const registry = new DisposalRegistry();
  let disposed = 0;
  registry.track('ext-a', 'hook', 'onSave', () => {
    disposed += 1;
  });
  assert.equal(registry.getCount('ext-a'), 1);
  assert.equal(registry.disposeExtension('ext-a'), 1);
  assert.equal(disposed, 1);

  let now = 1000;
  const limiter = createRateLimiter({ maxRequests: 2, windowMs: 500, now: () => now });
  assert.equal(limiter.consume('ip1').allowed, true);
  assert.equal(limiter.consume('ip1').allowed, true);
  assert.equal(limiter.consume('ip1').allowed, false);
  now += 600;
  assert.equal(limiter.consume('ip1').allowed, true);

  const bus = createIsolatedEventBus();
  let received = '';
  bus.on<string>('p1', 'ping', (v) => {
    received = v;
  });
  await bus.emit('ping', 'pong');
  assert.equal(received, 'pong');

  const rt = computeReadingTime('<p>' + 'word '.repeat(230) + '</p>');
  assert.equal(rt.words, 230);
  assert.equal(rt.minutes, 2);

  const err = new ValdevraPermissionError('p1', 'content:write', 'save');
  assert.ok(err instanceof ValdevraError);

  const compat = checkNpmDependenciesCompatibility({ zod: '^4.0.0', axios: '^1.0.0' });
  assert.equal(compat.compatible, false);
  assert.equal(compat.satisfied.length, 1);
  assert.equal(compat.blocked.length, 1);
});
