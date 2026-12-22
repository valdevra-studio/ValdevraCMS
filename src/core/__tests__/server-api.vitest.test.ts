import { describe, expect, it } from 'vitest';
import { createValdevraKernel } from '@valdevra-cms/core';
import { createCmsEndpoints } from '@valdevra-cms/api';
import {
  createCmsValdevraRuntime,
  mountCmsRoutesOnExpress,
  resolveExpressOrigin,
  type ExpressAppLike,
  type ExpressRequestLike,
  type ExpressResponseLike,
} from '@valdevra-cms/valdevra';
import { SiteBackupSchemaZod } from '@cmsvaldevra/sdk';
import { ValdevraKernel } from '../kernel';
import { createSeedState, MemoryDataAdapter } from '../storage/adapter';

function createMockRequest(overrides: Partial<ExpressRequestLike> = {}): ExpressRequestLike {
  const headers: Record<string, string | string[] | undefined> = overrides.headers ?? {};
  return {
    method: overrides.method ?? 'GET',
    path: overrides.path ?? '/',
    protocol: overrides.protocol ?? 'http',
    headers,
    body: overrides.body,
    query: overrides.query ?? {},
    params: overrides.params ?? {},
    app: overrides.app ?? { get: () => false },
    get: (name: string) => {
      const match = Object.entries(headers).find(([k]) => k.toLowerCase() === name.toLowerCase());
      const value = match?.[1];
      return Array.isArray(value) ? value[0] : value;
    },
  };
}

function createMockResponse() {
  let statusCode = 200;
  let jsonBody: unknown;
  let sentBody: unknown;
  let contentType: string | undefined;
  const headers: Record<string, string> = {};

  const res: ExpressResponseLike = {
    headersSent: false,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = body;
      res.headersSent = true;
      return res;
    },
    type(ct: string) {
      contentType = ct;
      return res;
    },
    send(body: unknown) {
      sentBody = body;
      res.headersSent = true;
      return res;
    },
    end() {
      res.headersSent = true;
      return res;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getSent: () => sentBody,
    getType: () => contentType,
    getHeaders: () => headers,
  };
}

describe('CMS Server API Hardening & Backup Validation', () => {
  it('clamps pagination bounds and allowlists status in listCmsContent', async () => {
    const kernel = createValdevraKernel();
    await kernel.boot();
    const endpoints = createCmsEndpoints({ getKernel: () => kernel });
    const listEp = endpoints.find((e) => e.id === 'listCmsContent')!;

    const clampedHigh = (await listEp.handler!({
      params: {},
      query: { type: '*', page: '999999', pageSize: '5000', status: 'invalid-status' },
      body: undefined,
    })) as { page: number; pageSize: number; totalPages: number; items: Array<{ status: string }> };

    expect(clampedHigh.pageSize).toBe(100);
    expect(clampedHigh.page).toBe(clampedHigh.totalPages);
    expect(clampedHigh.items.every((item) => item.status === 'published')).toBe(true);

    const clampedLow = (await listEp.handler!({
      params: {},
      query: { type: '*', page: '0', pageSize: '-10' },
      body: undefined,
    })) as { page: number; pageSize: number };

    expect(clampedLow.page).toBe(1);
    expect(clampedLow.pageSize).toBe(20);

    await kernel.destroy();
  });

  it('handles malformed percent-encoding cleanly in getCmsContentById', async () => {
    const kernel = createValdevraKernel();
    await kernel.boot();
    const endpoints = createCmsEndpoints({ getKernel: () => kernel });
    const getEp = endpoints.find((e) => e.id === 'getCmsContentById')!;

    const res = (await getEp.handler!({
      params: { id: '%E0%A4%A' },
      query: {},
      body: undefined,
    })) as { found: boolean; entry: unknown };

    expect(res.found).toBe(false);
    expect(res.entry).toBeNull();
    await kernel.destroy();
  });

  it('sanitizes host headers and honors trust proxy in resolveExpressOrigin', () => {
    const unsafe = createMockRequest({
      headers: { host: 'evil.com/path?x=1' },
      protocol: 'http',
    });
    expect(resolveExpressOrigin(unsafe)).toBe('http://localhost:3000');

    const trusted = createMockRequest({
      headers: { host: 'internal:3000', 'x-forwarded-host': 'cms.example.com, proxy.internal' },
      protocol: 'https',
      app: { get: (k: string) => k === 'trust proxy' },
    });
    expect(resolveExpressOrigin(trusted)).toBe('https://cms.example.com');
  });

  it('rejects traversal, relative, backslash, and control-char paths on POST /api/valdevra/ssr', async () => {
    const kernel = createValdevraKernel();
    const runtime = createCmsValdevraRuntime({ kernel });
    await runtime.start();

    const postHandlers = new Map<string, (req: ExpressRequestLike, res: ExpressResponseLike) => unknown>();
    const fakeApp: ExpressAppLike = {
      use: () => fakeApp,
      get: () => fakeApp,
      post: (p, h) => {
        postHandlers.set(p, h);
        return fakeApp;
      },
      put: () => fakeApp,
      patch: () => fakeApp,
      delete: () => fakeApp,
    };

    mountCmsRoutesOnExpress(fakeApp, runtime);
    const ssrHandler = postHandlers.get('/api/valdevra/ssr')!;
    expect(ssrHandler).toBeDefined();

    for (const badPath of ['../secret', '/posts/../admin', 'posts/hello', '/bad\\path', '/bad\npath']) {
      const mock = createMockResponse();
      await ssrHandler(createMockRequest({ method: 'POST', path: '/api/valdevra/ssr', body: { path: badPath } }), mock.res);
      expect(mock.getStatus()).toBe(400);
    }

    const okMock = createMockResponse();
    await ssrHandler(createMockRequest({ method: 'POST', path: '/api/valdevra/ssr', body: { path: '/' } }), okMock.res);
    expect(okMock.getStatus()).toBe(200);
    expect((okMock.getJson() as { status: number }).status).toBe(200);

    await runtime.stop();
  });

  it('validates exported backups with SiteBackupSchemaZod and rejects malformed payloads', async () => {
    const appKernel = new ValdevraKernel({
      adapter: new MemoryDataAdapter(createSeedState()),
    });
    await appKernel.boot();

    const exported = appKernel.exportBackup();
    expect(SiteBackupSchemaZod.safeParse(exported).success).toBe(true);

    expect(SiteBackupSchemaZod.safeParse({}).success).toBe(false);
    expect(SiteBackupSchemaZod.safeParse({ entries: 'not-an-array' }).success).toBe(false);

    await appKernel.destroy();
  });
});
