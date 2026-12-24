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

test('validateConfigVariableValue enforces types, bounds, URL credentials, and rejects plaintext secrets', async () => {
  const { validateConfigVariableValue, isSensitiveConfigType } = await import('./index.js');

  assert.equal(isSensitiveConfigType('api-key'), true);
  assert.equal(isSensitiveConfigType('url'), false);

  const secretAttempt = validateConfigVariableValue({
    key: 'MY_API_KEY',
    type: 'api-key',
    value: 'sk-live-secret-value',
  });
  assert.equal(secretAttempt.ok, false);
  if (!secretAttempt.ok) assert.equal(secretAttempt.code, 'SECRET_KEY_FORBIDDEN');

  const badUrl = validateConfigVariableValue({
    key: 'API_BASE_URL',
    type: 'url',
    value: 'https://user:pass@example.com/v1',
  });
  assert.equal(badUrl.ok, false);
  if (!badUrl.ok) assert.equal(badUrl.code, 'URL_CREDENTIALS_FORBIDDEN');

  const goodUrl = validateConfigVariableValue({
    key: 'API_BASE_URL',
    type: 'url',
    value: 'https://example.com/v1/',
  });
  assert.equal(goodUrl.ok, true);
  if (goodUrl.ok) assert.equal(goodUrl.normalizedValue, 'https://example.com/v1');

  const goodInt = validateConfigVariableValue({
    key: 'MAX_RETRIES',
    type: 'integer',
    value: '3',
    validation: { min: 1, max: 5 },
  });
  assert.equal(goodInt.ok, true);
  if (goodInt.ok) assert.equal(goodInt.normalizedValue, '3');

  const badInt = validateConfigVariableValue({
    key: 'MAX_RETRIES',
    type: 'integer',
    value: '2.5',
  });
  assert.equal(badInt.ok, false);

  const goodBool = validateConfigVariableValue({
    key: 'FEATURE_FLAG',
    type: 'boolean',
    value: 'TRUE',
  });
  assert.equal(goodBool.ok, true);
  if (goodBool.ok) assert.equal(goodBool.normalizedValue, 'true');

  const badEmail = validateConfigVariableValue({
    key: 'SUPPORT_EMAIL',
    type: 'email',
    value: 'not-an-email',
  });
  assert.equal(badEmail.ok, false);

  const goodJson = validateConfigVariableValue({
    key: 'WIDGET_CONFIG',
    type: 'json',
    value: '{ "cols": 3 }',
  });
  assert.equal(goodJson.ok, true);
  if (goodJson.ok) assert.equal(goodJson.normalizedValue, '{"cols":3}');
});

test('validateExtensionConfigDeclaration rejects theme secrets and duplicate keys', async () => {
  const { validateExtensionConfigDeclaration } = await import('./index.js');

  const badTheme = validateExtensionConfigDeclaration({
    id: 'editorial-theme',
    name: 'Editorial Theme',
    scope: 'theme',
    variables: [
      { key: 'THEME_TOKEN', type: 'token', required: true },
      { key: 'BRAND_MODE', type: 'string' },
      { key: 'BRAND_MODE', type: 'string' },
    ],
  });
  assert.equal(badTheme.valid, false);
  assert.ok(badTheme.errors.some((e) => e.includes('Theme variable')));
  assert.ok(badTheme.errors.some((e) => e.includes('Duplicate')));

  const goodPlugin = validateExtensionConfigDeclaration({
    id: 'search-plugin',
    name: 'Search Plugin',
    scope: 'plugin',
    variables: [
      { key: 'SEARCH_INDEX_NAME', type: 'string', required: true },
      { key: 'SEARCH_API_KEY', type: 'api-key', required: false },
    ],
  });
  assert.equal(goodPlugin.valid, true);
});

test('validateConfigProfile, diffConfigProfiles, safe export/import, and scoped resolution', async () => {
  const {
    validateConfigProfile,
    diffConfigProfiles,
    buildSafeConfigExportPayload,
    previewConfigImportPayload,
    resolveScopedConfigValue,
  } = await import('./index.js');

  const now = new Date().toISOString();
  const baseVars = [
    {
      id: 'v1',
      key: 'SITE_MODE',
      type: 'string' as const,
      scope: 'project' as const,
      projectId: 'p1',
      profileId: 'development',
      category: 'Application',
      description: 'Mode',
      value: 'dev',
      sensitive: false,
      required: true,
      enabled: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'v2',
      key: 'SERVICE_API_KEY',
      type: 'api-key' as const,
      scope: 'project' as const,
      projectId: 'p1',
      profileId: 'development',
      category: 'API',
      description: 'Secret key',
      value: null,
      sensitive: true,
      required: true,
      enabled: true,
      configured: false,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const report = validateConfigProfile('development', baseVars);
  assert.equal(report.valid, false);
  assert.equal(report.missingRequired, 1);

  const prodVars = [
    { ...baseVars[0], profileId: 'production', value: 'prod' },
    { ...baseVars[1], profileId: 'production', configured: true },
  ];
  const diff = diffConfigProfiles(baseVars, prodVars);
  assert.equal(diff.length, 2);
  const modeDiff = diff.find((d) => d.key === 'SITE_MODE');
  assert.equal(modeDiff?.status, 'changed');
  assert.equal(modeDiff?.leftValue, 'dev');
  assert.equal(modeDiff?.rightValue, 'prod');
  const secretDiff = diff.find((d) => d.key === 'SERVICE_API_KEY');
  assert.equal(secretDiff?.leftValue, '[MISSING]');
  assert.equal(secretDiff?.rightValue, '[CONFIGURED]');

  const exported = buildSafeConfigExportPayload({
    scope: 'project',
    projectId: 'p1',
    profileId: 'development',
    variables: baseVars,
  });
  assert.equal(exported.variables.length, 1);
  assert.equal(exported.secretReferences.length, 1);
  assert.equal(exported.secretReferences[0].key, 'SERVICE_API_KEY');

  const preview = previewConfigImportPayload(
    {
      schemaVersion: 1,
      scope: 'project',
      profileId: 'staging',
      variables: [
        {
          key: 'SITE_MODE',
          type: 'string',
          category: 'Application',
          description: 'Mode',
          value: 'staging',
          required: true,
          enabled: true,
          sensitive: false,
        },
        {
          key: 'LEAKED_KEY',
          type: 'api-key',
          category: 'API',
          description: 'Should skip',
          value: 'secret',
          required: false,
          enabled: true,
          sensitive: true,
        },
      ],
    },
    baseVars,
    'project'
  );
  assert.equal(preview.valid, true);
  assert.deepEqual(preview.toUpdate, ['SITE_MODE']);
  assert.deepEqual(preview.skippedSecrets, ['LEAKED_KEY']);

  const wrongScope = previewConfigImportPayload(
    { schemaVersion: 1, scope: 'studio', profileId: 'staging', variables: [] },
    baseVars,
    'project'
  );
  assert.equal(wrongScope.valid, false);

  assert.equal(resolveScopedConfigValue(baseVars, 'SITE_MODE'), 'dev');
  assert.throws(() => resolveScopedConfigValue(baseVars, 'SERVICE_API_KEY'));
});

