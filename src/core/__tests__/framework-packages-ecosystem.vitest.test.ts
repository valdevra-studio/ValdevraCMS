import { execFile } from 'node:child_process';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import express from 'express';

const execFileAsync = promisify(execFile);

function buildRawUnsafeTarGz(entryName: string, content: string): Buffer {
  const data = Buffer.from(content, 'utf8');
  const header = Buffer.alloc(512, 0);
  header.write(entryName, 0, Math.min(entryName.length, 100), 'utf8');
  header.write('0000644\0', 100, 8, 'ascii');
  header.write('0000000\0', 108, 8, 'ascii');
  header.write('0000000\0', 116, 8, 'ascii');
  header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii');
  header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136, 12, 'ascii');
  header.write('        ', 148, 8, 'ascii');
  header.write('0', 156, 1, 'ascii');
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');
  let chksum = 0;
  for (let i = 0; i < 512; i += 1) chksum += header[i]!;
  header.write(`${chksum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
  const padLen = (512 - (data.length % 512)) % 512;
  const tar = Buffer.concat([header, data, Buffer.alloc(padLen, 0), Buffer.alloc(1024, 0)]);
  return zlib.gzipSync(tar);
}
import { afterEach, describe, expect, it } from 'vitest';
import {
  DISALLOWED_FIRST_PARTY_SCOPES,
  FRAMEWORK_PACKAGE_CATALOG_TAG,
  FRAMEWORK_PACKAGES_CATALOG,
  MIGRATED_150_FRAMEWORK_PACKAGES,
  VALDEVRA_CMS_ALIAS_PLAN,
  VALDEVRA_ORGANIZATION_NAME,
  VALDEVRA_ORGANIZATION_SCOPE,
  WORKSPACE_FRAMEWORK_PACKAGES,
  verifyFrameworkCatalogMigration,
} from '@/src/catalog/frameworkPackagesCatalog';
import { resolveCatalogPrimarySection } from '@/src/catalog/catalogTaxonomy';
import { MASTER_PLUGIN_CATALOG } from '@/src/catalog/masterPluginsCatalog';
import { parseAdminRoute } from '@/src/core/routes';
import { mountPackageRegistryRoutes } from '../../server/packageRegistryRoutes';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { createRuntimeEnvConfigService } from '../../server/runtimeEnvConfig';
import { createStudioAuthService } from '../../server/studioAuth';
import {
  buildNpmTarball,
  computeTarballIntegrity,
  inspectNpmTarball,
} from '../../server/packageTarball';

async function startServer(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function stopServer(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

function createNpmTestEnv(baseUrl: string, token: string, workDir: string) {
  const npmrcPath = path.join(workDir, '.npmrc');
  const cacheDir = path.join(workDir, '.npm-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const registryUrl = `${baseUrl}/api/studio/npm/`;
  const authHost = registryUrl.replace(/^https?:/, '');
  fs.writeFileSync(
    npmrcPath,
    [
      `@valdevra:registry=${registryUrl}`,
      `${authHost}:_authToken=${token}`,
      `always-auth=true`,
      `audit=false`,
      `fund=false`,
      `update-notifier=false`,
      `ignore-scripts=true`,
      `cache=${cacheDir}`,
    ].join('\n') + '\n',
    'utf8'
  );
  return {
    npmrcPath,
    registryUrl,
    env: {
      ...process.env,
      NPM_CONFIG_USERCONFIG: npmrcPath,
      npm_config_userconfig: npmrcPath,
      npm_config_cache: cacheDir,
    },
  };
}

describe('Framework Packages Catalog & Closed Ecosystem Suite', () => {
  const cleanupDirs: string[] = [];
  const originalMasterKey = process.env.VALDEVRA_CONFIG_MASTER_KEY;

  afterEach(() => {
    if (originalMasterKey === undefined) {
      delete process.env.VALDEVRA_CONFIG_MASTER_KEY;
    } else {
      process.env.VALDEVRA_CONFIG_MASTER_KEY = originalMasterKey;
    }
    while (cleanupDirs.length > 0) {
      fs.rmSync(cleanupDirs.pop()!, { recursive: true, force: true });
    }
  });

  function createStack() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-pkg-eco-'));
    cleanupDirs.push(tmpDir);
    process.env.VALDEVRA_CONFIG_MASTER_KEY = 'b'.repeat(64);

    const app = express();
    const studioAuth = createStudioAuthService({
      persistencePath: path.join(tmpDir, 'auth.json'),
      maxFailedAttempts: 5,
      rateLimitWindowMs: 60_000,
    });
    const envConfig = createRuntimeEnvConfigService({
      persistencePath: path.join(tmpDir, 'env.json'),
    });
    studioAuth.mountRoutes(app);
    const studioRoutes = mountStudioProjectRoutes(app, {
      authService: studioAuth,
      envConfigService: envConfig,
      persistencePath: path.join(tmpDir, 'projects.json'),
    });
    const dataDir = path.join(tmpDir, 'data');
    mountPackageRegistryRoutes(app, {
      dataDir,
      authService: studioAuth,
      projectExists: (id) => studioRoutes.getProjects().some((p) => p.id === id),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
    });
    return { app, tmpDir, dataDir, studioRoutes };
  }

  it('preserves Master Plugin Registry while separating 175 inert Framework Packages into Catalog', () => {
    const verification = verifyFrameworkCatalogMigration();
    expect(verification.sourceCount).toBe(150);
    expect(verification.migratedCount).toBe(150);
    expect(verification.workspaceCount).toBe(25);
    expect(verification.uniqueIds).toBe(true);
    expect(verification.missingIds).toHaveLength(0);
    expect(verification.allTaggedFrameworkPackage).toBe(true);

    expect(MIGRATED_150_FRAMEWORK_PACKAGES).toHaveLength(150);
    expect(WORKSPACE_FRAMEWORK_PACKAGES).toHaveLength(25);
    expect(FRAMEWORK_PACKAGES_CATALOG).toHaveLength(175);

    expect(VALDEVRA_ORGANIZATION_NAME).toBe('Valdevra');
    expect(VALDEVRA_ORGANIZATION_SCOPE).toBe('@valdevra');
    expect(DISALLOWED_FIRST_PARTY_SCOPES).toEqual([
      '@valdevra-studio',
      '@valdevrajs',
      '@valdevracms',
      '@valdevra-cms',
    ]);
    expect(VALDEVRA_CMS_ALIAS_PLAN).toHaveLength(20);
    for (const alias of VALDEVRA_CMS_ALIAS_PLAN) {
      expect(alias.legacyWorkspaceName.startsWith('@valdevra-cms/')).toBe(true);
      expect(alias.canonicalNpmName).toBe(
        `@valdevra/cms-${alias.legacyWorkspaceName.slice('@valdevra-cms/'.length)}`
      );
      expect(alias.status).toBe('compatibility-alias');
    }

    for (const pkg of FRAMEWORK_PACKAGES_CATALOG) {
      expect(pkg.tags).toContain(FRAMEWORK_PACKAGE_CATALOG_TAG);
      expect(pkg.tags).toContain(VALDEVRA_ORGANIZATION_SCOPE);
      expect(pkg.organization).toBe(VALDEVRA_ORGANIZATION_NAME);
      expect(pkg.scope).toBe(VALDEVRA_ORGANIZATION_SCOPE);
      expect(pkg.isFirstParty).toBe(true);
      expect(pkg.canonicalNpmName.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`)).toBe(true);
      expect(pkg.migratedFrom).toBeTruthy();
    }

    // Retired valdevra-packages-registry plugin removed from Master Plugins; registry packages live exclusively in Catalog
    expect(MASTER_PLUGIN_CATALOG.length).toBeGreaterThan(0);
    expect(
      MASTER_PLUGIN_CATALOG.some((m) =>
        m.members.some((mem) => mem.pluginId === 'valdevra-packages-registry')
      )
    ).toBe(false);

    // Routing & taxonomy resolve dedicated Framework Packages area cleanly
    expect(parseAdminRoute('/admin/catalog/framework-packages')).toEqual({
      kind: 'catalog',
      tab: 'framework-packages',
    });
    expect(parseAdminRoute('/admin/projects/alpha/packages')).toEqual({
      kind: 'project-packages',
      projectId: 'alpha',
    });
    expect(resolveCatalogPrimarySection('framework-packages').section).toBe('framework-packages');
  });

  it('rejects malicious tarballs, prototype pollution, and detects lifecycle scripts without executing', () => {
    const valid = buildNpmTarball({
      'package.json': JSON.stringify({
        name: '@valdevra/safe-lib',
        version: '1.0.0',
        scripts: { postinstall: 'node evil.js' },
      }),
      'index.js': 'export const ok = true;\n',
    });
    const inspected = inspectNpmTarball(valid);
    expect(inspected.manifest.name).toBe('@valdevra/safe-lib');
    expect(inspected.manifest.version).toBe('1.0.0');
    expect(inspected.manifest.lifecycleScripts).toContain('postinstall');
    expect(inspected.integrity.integrity.startsWith('sha512-')).toBe(true);

    // Path traversal entry rejected by BOTH builder and raw untrusted tarball inspector
    expect(() =>
      buildNpmTarball({
        'package.json': JSON.stringify({ name: '@valdevra/bad-path', version: '1.0.0' }),
        '../escape.js': 'console.log("pwn");',
      })
    ).toThrow(/unsafe|traversal/i);
    expect(() =>
      inspectNpmTarball(buildRawUnsafeTarGz('package/../escape.js', 'console.log("pwn");'))
    ).toThrow(/unsafe|traversal/i);

    // Absolute path entry rejected by BOTH builder and raw untrusted tarball inspector
    expect(() =>
      buildNpmTarball({
        'package.json': JSON.stringify({ name: '@valdevra/bad-abs', version: '1.0.0' }),
        '/etc/passwd': 'nope',
      })
    ).toThrow(/unsafe|absolute/i);
    expect(() =>
      inspectNpmTarball(buildRawUnsafeTarGz('/etc/passwd', 'nope'))
    ).toThrow(/unsafe|absolute/i);

    // Invalid semver / invalid name rejected
    const badVerTar = buildNpmTarball({
      'package.json': JSON.stringify({ name: '@valdevra/bad-ver', version: 'not-semver' }),
    });
    expect(() => inspectNpmTarball(badVerTar)).toThrow(/semver|version/i);

    // Prototype pollution keys rejected explicitly during manifest parsing
    const protoTar = buildNpmTarball({
      'package.json': '{"name":"@valdevra/proto","version":"1.0.0","__proto__":{"polluted":true}}',
    });
    expect(() => inspectNpmTarball(protoTar)).toThrow(/prototype/i);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('enforces 401-before-404, account ownership, immutable versions, offline closure, backups, migration rollback, and strict project isolation', async () => {
    const rootPkgJsonPath = path.resolve(process.cwd(), 'package.json');
    const rootPkgBefore = fs.readFileSync(rootPkgJsonPath, 'utf8');

    const { app, dataDir } = createStack();
    const { server, baseUrl } = await startServer(app);
    try {
      const spoofHeaders = {
        'x-valdevra-actor': 'user-superadmin',
        'x-valdevra-role': 'superadmin',
      };

      // 1. Unauthenticated / spoofed requests fail closed with 401 before 404
      const must401: Array<[string, string]> = [
        ['GET', '/api/studio/packages/settings'],
        ['GET', '/api/studio/packages/account'],
        ['GET', '/api/studio/packages/tokens'],
        ['GET', '/api/studio/packages/migration/status'],
        ['GET', '/api/studio/packages/audit'],
        ['GET', '/api/studio/npm/@valdevra/does-not-exist'],
        ['GET', '/api/studio/npm/-/package/@valdevra/does-not-exist/dist-tags'],
        ['GET', '/api/studio/projects/does-not-exist/packages'],
        ['POST', '/api/studio/projects/does-not-exist/packages/install'],
      ];
      for (const [method, url] of must401) {
        const res = await fetch(`${baseUrl}${url}`, {
          method,
          headers: { ...spoofHeaders, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
          body: method === 'POST' ? JSON.stringify({ packageName: '@valdevra/x' }) : undefined,
        });
        expect(res.status, `${method} ${url}`).toBe(401);
      }

      // 2. Setup superadmin & create Alpha and Beta projects
      const setupRes = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-pkg-strong-pass-123!' }),
      });
      expect(setupRes.status).toBe(201);
      const adminToken = (await setupRes.json()).token as string;
      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };

      const alphaRes = await fetch(`${baseUrl}/api/studio/projects`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Alpha Pkg', slug: 'alpha-pkg', blueprintId: 'corporate-website', domainStrategy: 'path' }),
      });
      expect(alphaRes.status).toBe(201);
      const alphaId = (await alphaRes.json()).project.id as string;

      const betaRes = await fetch(`${baseUrl}/api/studio/projects`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Beta Pkg', slug: 'beta-pkg', blueprintId: 'corporate-website', domainStrategy: 'path' }),
      });
      expect(betaRes.status).toBe(201);
      const betaId = (await betaRes.json()).project.id as string;

      // 3. Create single-project viewer and confirm 403 on superadmin account routes
      const acctRes = await fetch(`${baseUrl}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-pkg-viewer',
          email: 'viewer@pkg.local',
          displayName: 'Pkg Viewer',
          password: 'viewer-pkg-password-456!',
        }),
      });
      expect(acctRes.status).toBe(201);
      await fetch(`${baseUrl}/api/studio/projects/${alphaId}/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ userId: 'user-pkg-viewer', roleId: 'viewer' }),
      });
      const vLogin = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'viewer@pkg.local', password: 'viewer-pkg-password-456!' }),
      });
      const viewerHeaders = {
        Authorization: `Bearer ${(await vLogin.json()).token}`,
        'Content-Type': 'application/json',
      };
      expect((await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ manifest: { name: '@valdevra/nope', version: '1.0.0' } }),
      })).status).toBe(403);
      expect((await fetch(`${baseUrl}/api/studio/packages/tokens`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ label: 'nope' }),
      })).status).toBe(403);

      // 4. Offline mode default blocks external import
      const settingsRes = await fetch(`${baseUrl}/api/studio/packages/settings`, { headers: adminHeaders });
      const settingsJson = await settingsRes.json();
      expect(settingsJson.settings.offlineMode).toBe(true);
      expect(settingsJson.settings.allowExternalImport).toBe(false);
      expect(settingsJson.settings.disableUntrustedLifecycleScripts).toBe(true);

      const extImportRes = await fetch(`${baseUrl}/api/studio/packages/account/import`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: 'left-pad', registryUrl: 'https://registry.npmjs.org' }),
      });
      expect(extImportRes.status).toBe(403);
      expect((await extImportRes.json()).code).toBe('EXTERNAL_IMPORT_DISABLED');

      // 5. Publish @valdevra/app-kit@1.0.0 with missing dependency -> closure fails in offline mode
      const appKitV1 = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          visibility: 'private',
          origin: 'framework',
          manifest: {
            name: '@valdevra/app-kit',
            version: '1.0.0',
            description: 'App kit requiring core-util',
            dependencies: { '@valdevra/core-util': '1.0.0' },
          },
          entryCode: 'export const kitVersion = "1.0.0";\n',
        }),
      });
      expect(appKitV1.status).toBe(201);
      const appKitV1Json = await appKitV1.json();
      const appKitKey = appKitV1Json.package.key as string;

      // Immutable overwrite returns 409
      const dupRes = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          manifest: { name: '@valdevra/app-kit', version: '1.0.0' },
        }),
      });
      expect(dupRes.status).toBe(409);

      // Visibility toggle private -> published
      const patchRes = await fetch(`${baseUrl}/api/studio/packages/account/${encodeURIComponent(appKitKey)}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ visibility: 'published' }),
      });
      expect(patchRes.status).toBe(200);
      expect((await patchRes.json()).package.visibility).toBe('published');

      // Download tarball & verify SHA-512 integrity
      const dlTgz = await fetch(`${baseUrl}/api/studio/packages/account/${encodeURIComponent(appKitKey)}/1.0.0/download`, {
        headers: adminHeaders,
      });
      expect(dlTgz.status).toBe(200);
      const tgzBytes = Buffer.from(await dlTgz.arrayBuffer());
      expect(computeTarballIntegrity(tgzBytes).integrity).toBe(appKitV1Json.version.integrity);

      // Register repo in Alpha ONLY -> verify NOT in Beta
      const addRepo = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/repositories`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Alpha Internal',
          registryUrl: `${baseUrl}/api/studio/npm`,
          scopes: ['@valdevra'],
          authMode: 'none',
        }),
      });
      expect(addRepo.status).toBe(201);
      const repoId = (await addRepo.json()).repository.id as string;

      const betaStateBefore = await (await fetch(`${baseUrl}/api/studio/projects/${betaId}/packages`, { headers: adminHeaders })).json();
      expect(betaStateBefore.repositories).toHaveLength(0);
      expect(betaStateBefore.packages).toHaveLength(0);

      // Sync Alpha repo
      const syncRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/repositories/${repoId}/sync`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(syncRes.status).toBe(200);

      // Install @valdevra/app-kit@1.0.0 while dependency @valdevra/core-util is MISSING -> 422
      const failInstall = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/install`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: '@valdevra/app-kit', version: '1.0.0' }),
      });
      expect(failInstall.status).toBe(422);
      expect((await failInstall.json()).code).toBe('DEPENDENCY_CLOSURE_FAILED');

      // Publish missing dependency @valdevra/core-util@1.0.0
      const depRes = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          visibility: 'published',
          origin: 'framework',
          manifest: {
            name: '@valdevra/core-util',
            version: '1.0.0',
            description: 'Core utility',
            scripts: { postinstall: 'echo should-not-run' },
          },
          entryCode: 'export const utilVersion = "1.0.0";\n',
        }),
      });
      expect(depRes.status).toBe(201);

      // Download in Alpha -> DOWNLOADED stage
      const dlProjRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/download`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: '@valdevra/app-kit', version: '1.0.0' }),
      });
      expect(dlProjRes.status).toBe(200);
      expect((await dlProjRes.json()).package.state).toBe('DOWNLOADED');

      // Install in Alpha -> closure passes, defaults to INSTALLED_DISABLED
      const okInstall = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/install`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: '@valdevra/app-kit', version: '1.0.0' }),
      });
      expect(okInstall.status).toBe(201);
      const installedPkg = (await okInstall.json()).package;
      expect(installedPkg.state).toBe('INSTALLED_DISABLED');

      // Beta still completely isolated
      const betaStateAfter = await (await fetch(`${baseUrl}/api/studio/projects/${betaId}/packages`, { headers: adminHeaders })).json();
      expect(betaStateAfter.packages).toHaveLength(0);

      // Enable then Disable explicitly in Alpha
      const enableRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/${encodeURIComponent(appKitKey)}/enable`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(enableRes.status).toBe(200);
      expect((await enableRes.json()).package.state).toBe('ENABLED');

      // Publish v1.1.0, upgrade Alpha, then rollback to v1.0.0
      await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          visibility: 'published',
          origin: 'framework',
          manifest: {
            name: '@valdevra/app-kit',
            version: '1.1.0',
            dependencies: { '@valdevra/core-util': '1.0.0' },
          },
          entryCode: 'export const kitVersion = "1.1.0";\n',
        }),
      });
      const upgradeRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/install`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: '@valdevra/app-kit', version: '1.1.0' }),
      });
      expect(upgradeRes.status).toBe(201);
      expect((await upgradeRes.json()).package.version).toBe('1.1.0');

      const rbRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/${encodeURIComponent(appKitKey)}/rollback`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(rbRes.status).toBe(200);
      expect((await rbRes.json()).package.version).toBe('1.0.0');

      // Verify project-isolated .npmrc contains NO raw credentials
      const npmrcRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/npmrc`, { headers: adminHeaders });
      const npmrcJson = await npmrcRes.json();
      expect(typeof npmrcJson.npmrc).toBe('string');
      expect(npmrcJson.npmrc).toContain('@valdevra:registry=');
      expect(npmrcJson.npmrc).not.toContain(adminToken);

      // Verify physical project storage isolation
      expect(fs.existsSync(path.join(dataDir, 'projects', alphaId, 'packages', 'package.json'))).toBe(true);
      expect(fs.existsSync(path.join(dataDir, 'projects', betaId, 'packages', 'installed'))).toBe(false);

      // Backup export & checksum verification
      const backupRes = await fetch(`${baseUrl}/api/studio/packages/backup`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(backupRes.status).toBe(200);
      const { sha256, backup } = await backupRes.json();

      // Tampered checksum rejected with 422
      const badRestore = await fetch(`${baseUrl}/api/studio/packages/restore`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ sha256: 'deadbeef', backup }),
      });
      expect(badRestore.status).toBe(422);

      // Valid checksum restore succeeds
      const goodRestore = await fetch(`${baseUrl}/api/studio/packages/restore`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ sha256, backup }),
      });
      expect(goodRestore.status).toBe(200);
      expect((await goodRestore.json()).ok).toBe(true);

      // Migration rollback & re-apply
      const migRb = await fetch(`${baseUrl}/api/studio/packages/migration/rollback`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(migRb.status).toBe(200);
      expect((await migRb.json()).migration.status).toBe('rolled-back');

      const migApply = await fetch(`${baseUrl}/api/studio/packages/migration/apply`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(migApply.status).toBe(200);
      expect((await migApply.json()).migration.status).toBe('applied');

      // Project token scoping & revocation
      const tokRes = await fetch(`${baseUrl}/api/studio/packages/tokens`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'alpha-ci', projectId: alphaId, scopes: ['read'] }),
      });
      expect(tokRes.status).toBe(201);
      const { token: rawPkgToken, record: tokRecord } = await tokRes.json();
      expect(rawPkgToken.startsWith('vdrpkg_')).toBe(true);

      // Token read works on npm endpoint
      const npmGetOk = await fetch(`${baseUrl}/api/studio/npm/@valdevra/app-kit`, {
        headers: { Authorization: `Bearer ${rawPkgToken}` },
      });
      expect(npmGetOk.status).toBe(200);

      // Read-only token cannot publish (403)
      const npmPutDenied = await fetch(`${baseUrl}/api/studio/npm/@valdevra/app-kit`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${rawPkgToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ _attachments: {} }),
      });
      expect(npmPutDenied.status).toBe(403);

      // Revoke token -> 401 immediately
      await fetch(`${baseUrl}/api/studio/packages/tokens/${tokRecord.id}`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
      const npmGetRevoked = await fetch(`${baseUrl}/api/studio/npm/@valdevra/app-kit`, {
        headers: { Authorization: `Bearer ${rawPkgToken}` },
      });
      expect(npmGetRevoked.status).toBe(401);

      // Uninstall from Alpha
      const delRes = await fetch(`${baseUrl}/api/studio/projects/${alphaId}/packages/${encodeURIComponent(appKitKey)}`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
      expect(delRes.status).toBe(200);

      // Studio root package.json completely unchanged
      expect(fs.readFileSync(rootPkgJsonPath, 'utf8')).toBe(rootPkgBefore);
    } finally {
      await stopServer(server);
    }
  });

  it('supports real npm CLI operations (ping, view, dist-tag, publish, install) against internal registry', async () => {
    const { app, tmpDir } = createStack();
    const { server, baseUrl } = await startServer(app);
    try {
      // Setup superadmin & mint publish+read token
      const setupRes = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-npm-cli-pass-123!' }),
      });
      const adminToken = (await setupRes.json()).token as string;
      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };
      const tokRes = await fetch(`${baseUrl}/api/studio/packages/tokens`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'npm-cli-rw', scopes: ['read', 'publish'] }),
      });
      const pkgToken = (await tokRes.json()).token as string;

      // Seed a package to test publish via real npm CLI
      const pubDir = path.join(tmpDir, 'pub-pkg');
      fs.mkdirSync(pubDir, { recursive: true });
      fs.writeFileSync(
        path.join(pubDir, 'package.json'),
        JSON.stringify(
          {
            name: '@valdevra/cli-smoke',
            version: '1.0.0',
            main: 'index.js',
            license: 'MIT',
            description: 'Real npm CLI compatibility verification package',
          },
          null,
          2
        ),
        'utf8'
      );
      fs.writeFileSync(path.join(pubDir, 'index.js'), 'module.exports = { hello: "valdevra" };\n', 'utf8');

      const consumerDir = path.join(tmpDir, 'consumer');
      fs.mkdirSync(consumerDir, { recursive: true });
      fs.writeFileSync(
        path.join(consumerDir, 'package.json'),
        JSON.stringify({ name: 'consumer-app', version: '0.1.0', private: true }, null, 2),
        'utf8'
      );

      const { env, registryUrl } = createNpmTestEnv(baseUrl, pkgToken, tmpDir);

      // 1. npm ping
      const pingOut = await execFileAsync('npm', ['ping', '--registry', registryUrl], {
        cwd: consumerDir,
        env,
        encoding: 'utf8',
      });
      expect(pingOut.stdout).toBeDefined();

      // 2. npm publish
      await execFileAsync('npm', ['publish', '--registry', registryUrl], {
        cwd: pubDir,
        env,
        encoding: 'utf8',
      });

      // 3. npm view
      const viewOut = (
        await execFileAsync('npm', ['view', '@valdevra/cli-smoke', 'version', '--registry', registryUrl], {
          cwd: consumerDir,
          env,
          encoding: 'utf8',
        })
      ).stdout.trim();
      expect(viewOut).toBe('1.0.0');

      // 4. npm dist-tag add / ls
      await execFileAsync('npm', ['dist-tag', 'add', '@valdevra/cli-smoke@1.0.0', 'beta', '--registry', registryUrl], {
        cwd: consumerDir,
        env,
        encoding: 'utf8',
      });
      const tagsOut = (
        await execFileAsync('npm', ['dist-tag', 'ls', '@valdevra/cli-smoke', '--registry', registryUrl], {
          cwd: consumerDir,
          env,
          encoding: 'utf8',
        })
      ).stdout;
      expect(tagsOut).toContain('beta: 1.0.0');

      // 5. npm install --ignore-scripts
      await execFileAsync('npm', ['install', '@valdevra/cli-smoke@1.0.0', '--ignore-scripts'], {
        cwd: consumerDir,
        env,
        encoding: 'utf8',
      });
      const installedPkgJson = JSON.parse(
        fs.readFileSync(path.join(consumerDir, 'node_modules', '@valdevra', 'cli-smoke', 'package.json'), 'utf8')
      );
      expect(installedPkgJson.version).toBe('1.0.0');

      // 6. Deprecate via Studio endpoint and confirm npm view reflects deprecation
      const deprecateRes = await fetch(
        `${baseUrl}/api/studio/packages/account/${encodeURIComponent('@valdevra/cli-smoke')}/1.0.0/deprecate`,
        {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ message: 'Use 2.0.0 once available' }),
        }
      );
      expect(deprecateRes.status).toBe(200);
      const depJson = await deprecateRes.json();
      expect(depJson.version.deprecated).toBe('Use 2.0.0 once available');

      const depViewOut = (
        await execFileAsync('npm', ['view', '@valdevra/cli-smoke@1.0.0', 'deprecated', '--registry', registryUrl], {
          cwd: consumerDir,
          env,
          encoding: 'utf8',
        })
      ).stdout.trim();
      expect(depViewOut).toBe('Use 2.0.0 once available');

      // 7. Publish dependent package & verify offline transitive install + npm ci + npm uninstall
      const parentDir = path.join(tmpDir, 'parent-pkg');
      fs.mkdirSync(parentDir, { recursive: true });
      fs.writeFileSync(
        path.join(parentDir, 'package.json'),
        JSON.stringify(
          {
            name: '@valdevra/cli-parent',
            version: '1.0.0',
            main: 'index.js',
            license: 'MIT',
            dependencies: {
              '@valdevra/cli-smoke': '1.0.0',
            },
          },
          null,
          2
        ),
        'utf8'
      );
      fs.writeFileSync(
        path.join(parentDir, 'index.js'),
        'module.exports = { smoke: require("@valdevra/cli-smoke") };\n',
        'utf8'
      );
      await execFileAsync('npm', ['publish', '--registry', registryUrl], {
        cwd: parentDir,
        env,
        encoding: 'utf8',
      });

      const ciDir = path.join(tmpDir, 'ci-consumer');
      fs.mkdirSync(ciDir, { recursive: true });
      fs.writeFileSync(
        path.join(ciDir, 'package.json'),
        JSON.stringify({ name: 'ci-consumer', version: '0.1.0', private: true }, null, 2),
        'utf8'
      );

      // Install parent (pulls @valdevra/cli-smoke transitively from internal registry only)
      await execFileAsync('npm', ['install', '@valdevra/cli-parent@1.0.0', '--ignore-scripts'], {
        cwd: ciDir,
        env,
        encoding: 'utf8',
      });
      expect(fs.existsSync(path.join(ciDir, 'package-lock.json'))).toBe(true);
      expect(
        fs.existsSync(path.join(ciDir, 'node_modules', '@valdevra', 'cli-smoke', 'package.json'))
      ).toBe(true);

      // Remove node_modules and reproduce strictly with npm ci --ignore-scripts
      fs.rmSync(path.join(ciDir, 'node_modules'), { recursive: true, force: true });
      await execFileAsync('npm', ['ci', '--ignore-scripts'], {
        cwd: ciDir,
        env,
        encoding: 'utf8',
      });
      expect(
        fs.existsSync(path.join(ciDir, 'node_modules', '@valdevra', 'cli-parent', 'package.json'))
      ).toBe(true);
      expect(
        fs.existsSync(path.join(ciDir, 'node_modules', '@valdevra', 'cli-smoke', 'package.json'))
      ).toBe(true);

      // Uninstall parent via real npm CLI
      await execFileAsync('npm', ['uninstall', '@valdevra/cli-parent'], {
        cwd: ciDir,
        env,
        encoding: 'utf8',
      });
      expect(
        fs.existsSync(path.join(ciDir, 'node_modules', '@valdevra', 'cli-parent'))
      ).toBe(false);

      // 8. Remove dist-tag beta and verify account stats + dist-tag-remove audit
      await execFileAsync('npm', ['dist-tag', 'rm', '@valdevra/cli-smoke', 'beta', '--registry', registryUrl], {
        cwd: consumerDir,
        env,
        encoding: 'utf8',
      });
      const acctStatsJson = await (
        await fetch(`${baseUrl}/api/studio/packages/account`, { headers: adminHeaders })
      ).json();
      expect(acctStatsJson.stats.totalPackages).toBe(2);
      expect(acctStatsJson.stats.totalVersions).toBe(2);
      expect(acctStatsJson.stats.officialCount).toBe(2);
      expect(acctStatsJson.stats.importedCount).toBe(0);
      expect(acctStatsJson.stats.deprecatedVersions).toBe(1);
      expect(acctStatsJson.stats.totalBytes).toBeGreaterThan(0);

      const cliAuditJson = await (
        await fetch(`${baseUrl}/api/studio/packages/audit`, { headers: adminHeaders })
      ).json();
      expect(
        cliAuditJson.audit.some(
          (e: { action: string; target?: string }) =>
            e.action === 'dist-tag-remove' && e.target === '@valdevra/cli-smoke:beta'
        )
      ).toBe(true);
    } finally {
      await stopServer(server);
    }
  }, 45_000);

  it('enforces @valdevra organization scope, blocks competing/reserved scopes, and records deprecation audit', async () => {
    const { app } = createStack();
    const { server, baseUrl } = await startServer(app);
    try {
      // Unauthenticated organization endpoint fails closed with 401
      const unauthOrg = await fetch(`${baseUrl}/api/studio/packages/organization`, {
        headers: {
          'x-valdevra-actor': 'user-superadmin',
          'x-valdevra-role': 'superadmin',
        },
      });
      expect(unauthOrg.status).toBe(401);

      const setupRes = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-org-check-pass-123!' }),
      });
      expect(setupRes.status).toBe(201);
      const adminToken = (await setupRes.json()).token as string;
      const adminHeaders = {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      };

      // Authenticated organization endpoint returns @valdevra rules & 20 compatibility aliases
      const orgRes = await fetch(`${baseUrl}/api/studio/packages/organization`, {
        headers: adminHeaders,
      });
      expect(orgRes.status).toBe(200);
      const orgJson = await orgRes.json();
      expect(orgJson.organization).toBe('Valdevra');
      expect(orgJson.scope).toBe('@valdevra');
      expect(orgJson.disallowedFirstPartyScopes).toEqual([
        '@valdevra-studio',
        '@valdevrajs',
        '@valdevracms',
        '@valdevra-cms',
      ]);
      expect(orgJson.aliases).toHaveLength(20);

      // Competing first-party scopes are rejected with 400 INVALID_FIRST_PARTY_SCOPE
      for (const badName of [
        '@valdevra-studio/bad',
        '@valdevrajs/bad',
        '@valdevracms/bad',
        '@valdevra-cms/bad',
      ]) {
        const res = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            origin: 'framework',
            manifest: { name: badName, version: '1.0.0' },
          }),
        });
        expect(res.status, badName).toBe(400);
        expect((await res.json()).code).toBe('INVALID_FIRST_PARTY_SCOPE');
      }

      // Unscoped framework package is rejected with 400 INVALID_FIRST_PARTY_SCOPE
      const unscopedFw = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          origin: 'framework',
          manifest: { name: 'unscoped-fw-pkg', version: '1.0.0' },
        }),
      });
      expect(unscopedFw.status).toBe(400);
      expect((await unscopedFw.json()).code).toBe('INVALID_FIRST_PARTY_SCOPE');

      // Third-party import claiming @valdevra/* is rejected with 403 RESERVED_FIRST_PARTY_SCOPE
      const spoofedImport = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          origin: 'imported',
          manifest: { name: '@valdevra/fake-import', version: '1.0.0' },
        }),
      });
      expect(spoofedImport.status).toBe(403);
      expect((await spoofedImport.json()).code).toBe('RESERVED_FIRST_PARTY_SCOPE');

      // Legitimate third-party package keeps its own scope and is not marked first-party
      const thirdPartyRes = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          origin: 'imported',
          visibility: 'published',
          manifest: { name: '@vendor/helper', version: '1.0.0' },
          entryCode: 'export const v = 1;\n',
        }),
      });
      expect(thirdPartyRes.status).toBe(201);
      const thirdPartyJson = await thirdPartyRes.json();
      expect(thirdPartyJson.package.scope).toBe('@vendor');
      expect(thirdPartyJson.package.isFirstParty).toBe(false);

      // Official @valdevra publish, deprecate, verify packument & audit log
      const okFw = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          origin: 'framework',
          visibility: 'published',
          manifest: { name: '@valdevra/org-verified', version: '1.0.0' },
          entryCode: 'export const org = "@valdevra";\n',
        }),
      });
      expect(okFw.status).toBe(201);
      const okFwJson = await okFw.json();
      expect(okFwJson.package.organization).toBe('Valdevra');
      expect(okFwJson.package.scope).toBe('@valdevra');
      expect(okFwJson.package.isFirstParty).toBe(true);

      const depRes = await fetch(
        `${baseUrl}/api/studio/packages/account/${encodeURIComponent(okFwJson.package.key)}/1.0.0/deprecate`,
        {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ message: 'Deprecated for replacement @valdevra/org-v2' }),
        }
      );
      expect(depRes.status).toBe(200);

      // Immutable version remains preserved in packument with deprecated message
      const packRes = await fetch(`${baseUrl}/api/studio/npm/@valdevra/org-verified`, {
        headers: adminHeaders,
      });
      expect(packRes.status).toBe(200);
      const packJson = await packRes.json();
      expect(packJson.organization).toBe('Valdevra');
      expect(packJson.scope).toBe('@valdevra');
      expect(packJson.isFirstParty).toBe(true);
      expect(packJson.versions['1.0.0'].deprecated).toBe(
        'Deprecated for replacement @valdevra/org-v2'
      );

      // Audit log records the deprecation event
      const auditRes = await fetch(`${baseUrl}/api/studio/packages/audit`, {
        headers: adminHeaders,
      });
      expect(auditRes.status).toBe(200);
      const auditJson = await auditRes.json();
      expect(
        auditJson.audit.some(
          (e: { action: string; target?: string }) =>
            e.action === 'deprecate-version' &&
            String(e.target ?? '').includes('@valdevra/org-verified')
        )
      ).toBe(true);
    } finally {
      await stopServer(server);
    }
  });

  it('blocks private package leaks, mismatched npm publish names, external import SSRF, and malformed octal tar headers', async () => {
    // 1. Strict octal rejection in tar headers
    const goodTar = buildNpmTarball({
      'package.json': JSON.stringify({ name: '@valdevra/octal-ok', version: '1.0.0' }),
    });
    const zlib = await import('node:zlib');
    const badRawTar = Buffer.from(zlib.gunzipSync(goodTar));
    // Corrupt mode octal field (offset 100..108) with trailing non-octal characters
    badRawTar.write('0644xyz\0', 100, 8, 'ascii');
    const badOctalTgz = zlib.gzipSync(badRawTar);
    expect(() => inspectNpmTarball(badOctalTgz)).toThrow(/octal/i);

    const { app } = createStack();
    const { server, baseUrl } = await startServer(app);
    try {
      const setupRes = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-sec-strong-pass-123!' }),
      });
      expect(setupRes.status).toBe(201);
      const adminToken = (await setupRes.json()).token as string;
      const adminHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

      // Create project & single-project viewer + project-scoped read token
      const projRes = await fetch(`${baseUrl}/api/studio/projects`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ name: 'Sec Proj', slug: 'sec-proj', blueprintId: 'corporate-website', domainStrategy: 'path' }),
      });
      const projId = (await projRes.json()).project.id as string;

      const acctCreateRes = await fetch(`${baseUrl}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'user-sec-viewer',
          email: 'sec-viewer@pkg.local',
          displayName: 'Sec Viewer',
          password: 'viewer-sec-password-456!',
        }),
      });
      expect(acctCreateRes.status).toBe(201);
      const vLogin = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sec-viewer@pkg.local', password: 'viewer-sec-password-456!' }),
      });
      expect(vLogin.status).toBe(200);
      const viewerHeaders = { Authorization: `Bearer ${(await vLogin.json()).token}` };

      const tokRes = await fetch(`${baseUrl}/api/studio/packages/tokens`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ label: 'sec-proj-tok', projectId: projId, scopes: ['read'] }),
      });
      expect(tokRes.status).toBe(201);
      const projToken = (await tokRes.json()).token as string;
      const projTokHeaders = { Authorization: `Bearer ${projToken}` };

      // Upload a strictly private package
      const privRes = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          visibility: 'private',
          origin: 'framework',
          manifest: { name: '@valdevra/secret-kit', version: '1.0.0', description: 'Private kit' },
          entryCode: 'export const secret = 1;\n',
        }),
      });
      expect(privRes.status).toBe(201);
      const privKey = (await privRes.json()).package.key as string;

      // 2. Non-superadmin viewer and project-scoped read token MUST get 403 across packument, dist-tags, tarball, and closure
      for (const hdrs of [viewerHeaders, projTokHeaders]) {
        expect((await fetch(`${baseUrl}/api/studio/npm/@valdevra/secret-kit`, { headers: hdrs })).status).toBe(403);
        expect((await fetch(`${baseUrl}/api/studio/npm/-/package/@valdevra/secret-kit/dist-tags`, { headers: hdrs })).status).toBe(403);
        expect((await fetch(`${baseUrl}/api/studio/npm/@valdevra/secret-kit/-/secret-kit-1.0.0.tgz`, { headers: hdrs })).status).toBe(403);
      }
      expect((await fetch(`${baseUrl}/api/studio/packages/closure/${encodeURIComponent(privKey)}/1.0.0`, { headers: viewerHeaders })).status).toBe(403);

      // 3. Superadmin PUT publish with mismatched tarball name vs URL target MUST fail with 400 PACKAGE_NAME_MISMATCH
      const wrongTar = buildNpmTarball({
        'package.json': JSON.stringify({ name: '@valdevra/other-pkg', version: '1.0.0' }),
      });
      const mismatchRes = await fetch(`${baseUrl}/api/studio/npm/@valdevra/target-pkg`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({
          'dist-tags': { latest: '1.0.0' },
          _attachments: { 'target-pkg-1.0.0.tgz': { data: wrongTar.toString('base64') } },
        }),
      });
      expect(mismatchRes.status).toBe(400);
      expect((await mismatchRes.json()).code).toBe('PACKAGE_NAME_MISMATCH');

      // 4. Enable external import explicitly, then verify loopback/metadata SSRF hosts are blocked
      await fetch(`${baseUrl}/api/studio/packages/settings`, {
        method: 'PUT',
        headers: adminHeaders,
        body: JSON.stringify({ offlineMode: false, allowExternalImport: true }),
      });
      for (const blockedUrl of ['https://127.0.0.1:443', 'https://169.254.169.254', 'https://localhost:8443']) {
        const ssrfRes = await fetch(`${baseUrl}/api/studio/packages/account/import`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ name: 'left-pad', registryUrl: blockedUrl }),
        });
        expect(ssrfRes.status, blockedUrl).toBe(400);
      }

      // 5. Non-superadmin developer whose userId contains "superadmin" MUST NOT sync/download/install private package
      const fakeSuperAcct = await fetch(`${baseUrl}/api/studio/auth/accounts`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          userId: 'fake-superadmin-dev',
          email: 'dev-sub@pkg.local',
          displayName: 'Dev Sub',
          password: 'dev-sub-password-789!',
        }),
      });
      expect(fakeSuperAcct.status).toBe(201);
      await fetch(`${baseUrl}/api/studio/projects/${projId}/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ userId: 'fake-superadmin-dev', roleId: 'developer' }),
      });
      const devLogin = await fetch(`${baseUrl}/api/studio/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'dev-sub@pkg.local', password: 'dev-sub-password-789!' }),
      });
      expect(devLogin.status).toBe(200);
      const devHeaders = {
        Authorization: `Bearer ${(await devLogin.json()).token}`,
        'Content-Type': 'application/json',
      };
      const addDevRepo = await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/repositories`, {
        method: 'POST',
        headers: devHeaders,
        body: JSON.stringify({
          name: 'Dev Internal',
          registryUrl: `${baseUrl}/api/studio/npm`,
          scopes: ['@valdevra'],
          authMode: 'none',
        }),
      });
      expect(addDevRepo.status).toBe(201);
      const devRepoId = (await addDevRepo.json()).repository.id as string;
      const syncJson = await (
        await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/repositories/${devRepoId}/sync`, {
          method: 'POST',
          headers: devHeaders,
        })
      ).json();
      expect(syncJson.discovered).toBe(0);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/download`, {
            method: 'POST',
            headers: devHeaders,
            body: JSON.stringify({ name: '@valdevra/secret-kit', version: '1.0.0' }),
          })
        ).status
      ).toBe(403);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/install`, {
            method: 'POST',
            headers: devHeaders,
            body: JSON.stringify({ name: '@valdevra/secret-kit', version: '1.0.0' }),
          })
        ).status
      ).toBe(403);

      // 6. Public package depending on private @valdevra/secret-kit MUST NOT leak private metadata in /closure
      //    and MUST fail closed (422 DEPENDENCY_CLOSURE_FAILED) on non-superadmin project install
      const pubWrapRes = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          visibility: 'published',
          origin: 'framework',
          manifest: {
            name: '@valdevra/public-wrapper',
            version: '1.0.0',
            description: 'Public wrapper',
            dependencies: { '@valdevra/secret-kit': '1.0.0' },
          },
          entryCode: 'export const wrapped = true;\n',
        }),
      });
      expect(pubWrapRes.status).toBe(201);
      const pubWrapKey = (await pubWrapRes.json()).package.key as string;
      const devClosureRes = await fetch(
        `${baseUrl}/api/studio/packages/closure/${encodeURIComponent(pubWrapKey)}/1.0.0`,
        { headers: devHeaders }
      );
      expect(devClosureRes.status).toBe(200);
      const devClosure = await devClosureRes.json();
      expect(devClosure.ok).toBe(false);
      expect(devClosure.resolved.some((r: { name: string }) => r.name === '@valdevra/secret-kit')).toBe(false);
      expect(devClosure.missing.some((m: { dependency: string }) => m.dependency === '@valdevra/secret-kit')).toBe(true);
      const devInstallWrap = await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/install`, {
        method: 'POST',
        headers: devHeaders,
        body: JSON.stringify({ name: '@valdevra/public-wrapper', version: '1.0.0' }),
      });
      expect(devInstallWrap.status).toBe(422);
      expect((await devInstallWrap.json()).code).toBe('DEPENDENCY_CLOSURE_FAILED');

      // 7. Backup restore rejects unsafe backslash artifact paths before writing any file
      const badBackupRes = await fetch(`${baseUrl}/api/studio/packages/restore`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          backup: {
            schema: 'valdevra-package-ecosystem-backup-v1',
            packages: {},
            artifacts: {
              'valid-first.tgz': Buffer.from('x').toString('base64'),
              '..\\escape.tgz': Buffer.from('y').toString('base64'),
            },
          },
        }),
      });
      expect(badBackupRes.status).toBe(400);

      // 8. Prototype-unsafe dist-tags ("constructor", "prototype") are rejected cleanly
      const badTagRes = await fetch(
        `${baseUrl}/api/studio/npm/-/package/${encodeURIComponent('@valdevra/public-wrapper')}/dist-tags/constructor`,
        {
          method: 'PUT',
          headers: adminHeaders,
          body: JSON.stringify('1.0.0'),
        }
      );
      expect(badTagRes.status).toBe(400);

      // 9. Repository URLs with embedded credentials are rejected (never persisted to .npmrc)
      const credRepoRes = await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/repositories`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'Leaky Repo',
          registryUrl: 'https://user:supersecret@registry.example.com',
          scopes: ['@custom'],
        }),
      });
      expect(credRepoRes.status).toBe(400);

      // 10. Package installed while public then turned private MUST NOT leak newer version metadata
      //     to non-owners in GET /api/studio/projects/:id/packages, and rollback MUST return 403
      const privTogglePkg = await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          visibility: 'published',
          origin: 'framework',
          manifest: { name: '@valdevra/visibility-flip', version: '1.0.0', description: 'Initial public' },
          entryCode: 'export const v = "1.0.0";\n',
        }),
      });
      expect(privTogglePkg.status).toBe(201);
      const flipKey = (await privTogglePkg.json()).package.key as string;
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/install`, {
            method: 'POST',
            headers: devHeaders,
            body: JSON.stringify({ name: '@valdevra/visibility-flip', version: '1.0.0' }),
          })
        ).status
      ).toBe(201);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({
              visibility: 'published',
              origin: 'framework',
              manifest: { name: '@valdevra/visibility-flip', version: '2.0.0', description: 'Upgrade' },
              entryCode: 'export const v = "2.0.0";\n',
            }),
          })
        ).status
      ).toBe(201);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/projects/${projId}/packages/install`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({ name: '@valdevra/visibility-flip', version: '2.0.0' }),
          })
        ).status
      ).toBe(201);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/packages/account/upload`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({
              visibility: 'published',
              origin: 'framework',
              manifest: { name: '@valdevra/visibility-flip', version: '3.0.0', description: 'Secret release' },
              entryCode: 'export const v = "3.0.0";\n',
            }),
          })
        ).status
      ).toBe(201);
      expect(
        (
          await fetch(`${baseUrl}/api/studio/packages/account/${encodeURIComponent(flipKey)}`, {
            method: 'PATCH',
            headers: adminHeaders,
            body: JSON.stringify({ visibility: 'private' }),
          })
        ).status
      ).toBe(200);

      const devListRes = await fetch(`${baseUrl}/api/studio/projects/${projId}/packages`, {
        headers: devHeaders,
      });
      expect(devListRes.status).toBe(200);
      const devListJson = await devListRes.json();
      const flipEntry = devListJson.packages.find((p: { name: string }) => p.name === '@valdevra/visibility-flip');
      expect(flipEntry.latestAvailableVersion).toBe('2.0.0');
      expect(flipEntry.updateAvailable).toBe(false);

      const devRollbackRes = await fetch(
        `${baseUrl}/api/studio/projects/${projId}/packages/${encodeURIComponent(flipKey)}/rollback`,
        { method: 'POST', headers: devHeaders }
      );
      expect(devRollbackRes.status).toBe(403);
    } finally {
      await stopServer(server);
    }
  });
});

