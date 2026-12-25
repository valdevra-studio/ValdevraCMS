import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerStudioAuthHeaderProvider } from '@/src/valdevra/authBridge';
import {
  extractActiveProjectId,
  resolveScopedDashboardPath,
  resolveScopedPluginPath,
} from '@/src/valdevra/navigationScope';
import { WebAiController } from '@/src/plugins/valdevra-web-ai/core/webAiController';
import { resolveProjectPluginRoute } from '@/src/core/routes';

describe('Valdevra Web AI controller auth bridge & server wiring', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    registerStudioAuthHeaderProvider(() => ({ Authorization: 'Bearer test-studio-token' }));
  });

  afterEach(() => {
    registerStudioAuthHeaderProvider(null);
    vi.unstubAllGlobals();
  });

  it('attaches Bearer auth header and tracks server node:os source on hardware probe', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          hardware: [
            {
              id: 'cpu-node-x64',
              name: 'Test Server CPU',
              kind: 'cpu',
              status: 'available',
              architecture: 'x64',
              platform: 'linux',
              logicalCores: 8,
              totalMemoryBytes: 16 * 1024 * 1024 * 1024,
              freeMemoryBytes: 8 * 1024 * 1024 * 1024,
              runtime: 'Node.js v22',
              notes: 'Server CPU',
            },
          ],
          webgpuSupported: false,
          gpuAvailable: false,
          npuAvailable: false,
          probedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const ctrl = new WebAiController(null);
    const hw = await ctrl.probeServerHardware();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-studio-token');
    expect(hw[0].name).toBe('Test Server CPU');
    expect(ctrl.getLastHardwareSource()).toBe('server-node-os');
    expect(ctrl.getLastHardwareProbeMessage()).toContain('8 logical cores');
  });

  it('reports honest browser-local fallback when server probe returns 401', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'AUTH_REQUIRED' }), { status: 401 }));

    const ctrl = new WebAiController(null);
    await ctrl.probeServerHardware();

    expect(ctrl.getLastHardwareSource()).toBe('browser-local');
    expect(ctrl.getLastHardwareProbeMessage()).toContain('Studio sign-in required');
  });

  it('updates local project knowledge immediately on saveKnowledgeToServer and deletes via DELETE route', async () => {
    const serverEntry = {
      id: 'know-a1b2c3d4e5f6',
      title: 'API Auth Contract',
      kind: 'note' as const,
      content: 'Always return 401 before 404.',
      updatedAt: '2026-12-25T10:00:00.000Z',
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, entry: serverEntry, redactedSecretsCount: 1 }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, deletedId: serverEntry.id }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const ctrl = new WebAiController(null);
    ctrl.setContext('project', 'proj-alpha');

    const saveRes = await ctrl.saveKnowledgeToServer({
      title: serverEntry.title,
      kind: 'note',
      content: serverEntry.content,
    });
    expect(saveRes.ok).toBe(true);
    expect(saveRes.message).toContain('1 secret(s) redacted');
    expect(ctrl.getSnapshot().knowledge.entries.map((e) => e.id)).toContain(serverEntry.id);

    const [, postInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((postInit.headers as Record<string, string>).Authorization).toBe('Bearer test-studio-token');

    const delRes = await ctrl.deleteKnowledgeFromServer(serverEntry.id);
    expect(delRes.ok).toBe(true);
    expect(ctrl.getSnapshot().knowledge.entries.map((e) => e.id)).not.toContain(serverEntry.id);

    const [delUrl, delInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(delUrl).toBe('/api/studio/projects/proj-alpha/web-ai/knowledge/know-a1b2c3d4e5f6');
    expect(delInit.method).toBe('DELETE');
    expect((delInit.headers as Record<string, string>).Authorization).toBe('Bearer test-studio-token');
  });

  it('sends Bearer auth header on server CPU benchmark and records server-node-cpu source', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          result: {
            backend: 'cpu-native',
            matrixSize: 32,
            iterations: 2,
            operationsExecuted: 131072,
            durationMs: 4,
            mflops: 32.8,
            checksum: 1234,
            memoryUsedBytes: 16384,
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const ctrl = new WebAiController(null);
    const res = await ctrl.runServerCpuBenchmark(32, 2);

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.result.source).toBe('server-node-cpu');
      expect(res.result.mflops).toBe(32.8);
    }
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/studio/web-ai/compute/benchmark');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-studio-token');
  });

  it('attaches Bearer auth header on loopback probe endpoint', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: true, reachable: false, latencyMs: 12, message: 'No local server' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const ctrl = new WebAiController(null);
    const probe = await ctrl.probeLocalModelEndpoint('http://127.0.0.1:11434', 'ollama');

    expect(probe.reachable).toBe(false);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-studio-token');
  });

  it('keeps extension sidebar routes inside project scope via resolveProjectPluginRoute', () => {
    const routes = [
      {
        registeredBy: 'valdevra-web-ai',
        path: '/admin/projects/proj-alpha/ext/valdevra-web-ai/web-ai-workspace',
      },
    ];
    expect(
      resolveProjectPluginRoute(routes, 'proj-alpha', 'valdevra-web-ai', '/admin/web-ai')
    ).toBe('/admin/projects/proj-alpha/ext/valdevra-web-ai/web-ai-workspace');
    expect(
      resolveProjectPluginRoute(routes, 'proj-beta', 'valdevra-web-ai', '/admin/web-ai')
    ).toBe('/admin/projects/proj-beta/plugins/valdevra-web-ai');
    expect(resolveProjectPluginRoute(routes, null, 'valdevra-web-ai', '/admin/web-ai')).toBe(
      '/admin/web-ai'
    );
  });

  it('loads persisted project artifacts with Bearer auth, clears on project switch, and handles 401 honestly', async () => {
    const persisted = {
      id: 'artifact-demo',
      name: 'Demo Adapter',
      version: '0.1.0',
      target: 'independent-plugin',
      validationStatus: 'verified' as const,
      files: [{ path: 'manifest.ts', content: 'export const ok = true;' }],
      criticalFindingsCount: 0,
      savedAt: '2026-12-25T12:00:00.000Z',
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, projectId: 'proj-alpha', artifacts: [persisted] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'AUTH_REQUIRED' }), { status: 401 })
      );

    const ctrl = new WebAiController(null);
    ctrl.setContext('project', 'proj-alpha');

    const loadRes = await ctrl.loadArtifactsFromServer();
    expect(loadRes.ok).toBe(true);
    expect(loadRes.count).toBe(1);
    expect(ctrl.getPersistedArtifacts()[0]?.id).toBe('artifact-demo');
    const [getUrl, getInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(getUrl).toBe('/api/studio/projects/proj-alpha/web-ai/artifacts');
    expect((getInit.headers as Record<string, string>).Authorization).toBe('Bearer test-studio-token');

    // Switching projects must clear cached artifacts so projects never leak state.
    ctrl.setContext('project', 'proj-beta');
    expect(ctrl.getPersistedArtifacts()).toEqual([]);

    const unauthRes = await ctrl.loadArtifactsFromServer();
    expect(unauthRes.ok).toBe(false);
    expect(unauthRes.message).toContain('Studio authentication');
  });

  it('caches newly saved server artifacts immediately on saveArtifactToServer', async () => {
    const saved = {
      id: 'artifact-saved',
      name: 'Saved Component',
      version: '0.2.0',
      target: 'integration-adapter',
      validationStatus: 'verified' as const,
      files: [{ path: 'index.ts', content: 'export default {};' }],
      criticalFindingsCount: 0,
      savedAt: '2026-12-25T12:05:00.000Z',
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, artifact: saved, findings: [] }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    );

    const ctrl = new WebAiController(null);
    ctrl.setContext('project', 'proj-alpha');
    const artifact = ctrl.generateComponent({
      name: 'Saved Component',
      description: 'Adapter test',
      target: 'integration-adapter',
    });
    const res = await ctrl.saveArtifactToServer(artifact);
    expect(res.ok).toBe(true);
    expect(ctrl.getPersistedArtifacts().map((a) => a.id)).toContain('artifact-saved');
  });

  it('resolves plugin and dashboard paths within project scope without escaping Studio-level routes', () => {
    expect(extractActiveProjectId('/admin/projects/project-default/ext/valdevra-web-ai/web-ai-workspace')).toBe(
      'project-default'
    );
    expect(extractActiveProjectId('/admin/projects/new')).toBeNull();
    expect(extractActiveProjectId('/admin/projects/%E0%A4%A')).toBeNull();
    expect(extractActiveProjectId('/admin/web-ai')).toBeNull();

    expect(
      resolveScopedPluginPath(
        'valdevra-seo-pro',
        'seo-suite',
        '/admin/seo',
        '/admin/projects/proj-123/plugins'
      )
    ).toBe('/admin/projects/proj-123/ext/valdevra-seo-pro/seo-suite');
    expect(
      resolveScopedPluginPath('valdevra-seo-pro', 'seo-suite', '/admin/seo', '/admin/dashboard')
    ).toBe('/admin/seo');

    expect(resolveScopedDashboardPath('/admin/projects/proj-123/ext/valdevra-social-master/social-master-workspace')).toBe(
      '/admin/projects/proj-123'
    );
    expect(resolveScopedDashboardPath('/admin/social-master')).toBe('/admin');
  });
});
