import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_SETTINGS,
  ExternalApiRegistry,
  normalizeSiteSettings,
  validateSiteSettings,
} from './index.js';

test('normalizeSiteSettings fills defaults and clamps bounds', () => {
  const settings = normalizeSiteSettings({
    siteTitle: '  Tech Review Daily  ',
    postsPerPage: 500,
    submenuLayout: 'external',
  });
  assert.equal(settings.siteTitle, 'Tech Review Daily');
  assert.equal(settings.postsPerPage, 100);
  assert.equal(settings.submenuLayout, 'external');
  assert.equal(settings.defaultLocale, DEFAULT_SITE_SETTINGS.defaultLocale);
});

test('validateSiteSettings detects invalid values', () => {
  const bad = validateSiteSettings({
    siteTitle: '',
    tagline: 'ok',
    defaultLocale: 'en',
    postsPerPage: 0,
    maintenanceMode: false,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.issues.length > 0);
});

test('ExternalApiRegistry enforces HTTPS public URLs and method/path allowlisting', () => {
  const registry = new ExternalApiRegistry();
  assert.throws(() =>
    registry.register({
      id: 'local',
      name: 'Localhost Blocked',
      baseUrl: 'http://localhost:3000/api',
      allowedMethods: ['GET'],
    })
  );

  const created = registry.register({
    id: 'github-api',
    name: 'GitHub REST',
    baseUrl: 'https://api.github.com/repos/',
    allowedMethods: ['GET'],
  });
  assert.equal(created.baseUrl, 'https://api.github.com/repos');
  assert.equal(registry.isRequestAllowed('https://api.github.com/repos/valdevra/valdevra.js', 'GET'), true);
  assert.equal(registry.isRequestAllowed('https://api.github.com/repos/valdevra/valdevra.js', 'DELETE'), false);

  registry.setEnabled('github-api', false);
  assert.equal(registry.isUrlAllowed('https://api.github.com/repos/valdevra/valdevra.js'), false);
});
