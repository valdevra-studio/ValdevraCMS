import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { isBlockedProbeAddress, probeDomainTls } from '../../server/tlsProbe';
import {
  getDnsAdapterStatuses,
  pushCloudflareDnsRecord,
  pushDigitalOceanDnsRecord,
} from '../../server/dnsAdapters';

async function startTestServer(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function stopTestServer(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

describe('SSRF-Safe TLS Probe & Server DNS Adapters', () => {
  const envKeys = [
    'VALDEVRA_CLOUDFLARE_API_TOKEN',
    'VALDEVRA_CLOUDFLARE_ZONE_ID',
    'VALDEVRA_DIGITALOCEAN_TOKEN',
  ] as const;

  afterEach(() => {
    for (const k of envKeys) {
      delete process.env[k];
    }
  });

  it('blocks loopback, private RFC1918, metadata, CGNAT, and IPv4-mapped IPv6 addresses', () => {
    expect(isBlockedProbeAddress('127.0.0.1')).toBe(true);
    expect(isBlockedProbeAddress('10.0.0.5')).toBe(true);
    expect(isBlockedProbeAddress('172.16.1.10')).toBe(true);
    expect(isBlockedProbeAddress('192.168.1.1')).toBe(true);
    expect(isBlockedProbeAddress('169.254.169.254')).toBe(true);
    expect(isBlockedProbeAddress('100.64.0.1')).toBe(true);
    expect(isBlockedProbeAddress('0.0.0.0')).toBe(true);
    expect(isBlockedProbeAddress('::1')).toBe(true);
    expect(isBlockedProbeAddress('0:0:0:0:0:0:0:1')).toBe(true);
    expect(isBlockedProbeAddress('fe80::1')).toBe(true);
    expect(isBlockedProbeAddress('fc00::1')).toBe(true);
    expect(isBlockedProbeAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedProbeAddress('0:0:0:0:0:ffff:127.0.0.1')).toBe(true);
    expect(isBlockedProbeAddress('::127.0.0.1')).toBe(true);
    expect(isBlockedProbeAddress('::ffff:169.254.169.254')).toBe(true);
    expect(isBlockedProbeAddress('64:ff9b::127.0.0.1')).toBe(true);
    expect(isBlockedProbeAddress('2002:7f00:0001::')).toBe(true);
    expect(isBlockedProbeAddress('2001:0000:4136:e378:8000:63bf:3fff:fdd2')).toBe(true);

    expect(isBlockedProbeAddress('93.184.216.34')).toBe(false);
    expect(isBlockedProbeAddress('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
  });

  it('rejects localhost and DNS records resolving to private IPs before connecting', async () => {
    const connectSpy = vi.fn();
    const localRes = await probeDomainTls('localhost', { connectFn: connectSpy });
    expect(localRes.blocked).toBe(true);
    expect(localRes.sslStatus).toBe('none');
    expect(connectSpy).not.toHaveBeenCalled();

    const metaRes = await probeDomainTls('rebind.example.com', {
      lookupFn: async () => [{ address: '169.254.169.254', family: 4 }],
      connectFn: connectSpy,
    });
    expect(metaRes.blocked).toBe(true);
    expect(metaRes.error).toContain('private or non-public');
    expect(connectSpy).not.toHaveBeenCalled();
  });

  it('reports valid authorized TLS cert as active and expired/untrusted cert as pending', async () => {
    const futureDate = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toUTCString();
    const ok = await probeDomainTls('app.example.com', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      connectFn: async ({ address, servername }) => {
        expect(address).toBe('93.184.216.34');
        expect(servername).toBe('app.example.com');
        return {
          authorized: true,
          protocol: 'TLSv1.3',
          validTo: futureDate,
          issuer: "Let's Encrypt",
        };
      },
    });
    expect(ok.reachable).toBe(true);
    expect(ok.sslStatus).toBe('active');
    expect(ok.daysRemaining).toBeGreaterThanOrEqual(44);
    expect(ok.issuer).toBe("Let's Encrypt");

    const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toUTCString();
    const expired = await probeDomainTls('old.example.com', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      connectFn: async () => ({
        authorized: true,
        validTo: pastDate,
      }),
    });
    expect(expired.reachable).toBe(true);
    expect(expired.sslStatus).toBe('pending');
    expect(expired.error).toContain('expired');
  });

  it('exposes DNS adapter status without leaking secrets and enforces auth/RBAC on Cloudflare sync and TLS probe routes', async () => {
    const unconfigured = await pushCloudflareDnsRecord({ type: 'A', name: '@', content: '93.184.216.34' });
    expect(unconfigured.ok).toBe(false);
    if (!unconfigured.ok) {
      expect(unconfigured.code).toBe('ADAPTER_NOT_CONFIGURED');
    }

    process.env.VALDEVRA_CLOUDFLARE_API_TOKEN = 'super-secret-cf-token-value';
    process.env.VALDEVRA_CLOUDFLARE_ZONE_ID = '0123456789abcdef0123456789abcdef';
    const statuses = getDnsAdapterStatuses();
    expect(statuses.find((s) => s.id === 'cloudflare')?.configured).toBe(true);
    expect(JSON.stringify(statuses)).not.toContain('super-secret-cf-token-value');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-tls-dns-'));
    const app = express();
    const auth = createStudioAuthService({ persistencePath: path.join(tmpDir, 'auth.json') });
    auth.mountRoutes(app);
    mountStudioProjectRoutes(app, {
      authService: auth,
      persistencePath: path.join(tmpDir, 'projects.json'),
      probeTlsFn: async (hostname) => ({
        hostname,
        reachable: true,
        authorized: true,
        sslStatus: 'active',
        checkedAt: new Date().toISOString(),
        daysRemaining: 60,
        issuer: 'Test CA',
      }),
      dnsFetchFn: (async (url) => {
        const target = String(url);
        if (target.includes('api.digitalocean.com')) {
          return new Response(JSON.stringify({ domain_record: { id: 987654 } }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ success: true, result: { id: 'cf-rec-123', proxied: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch,
    });

    const { server, baseUrl } = await startTestServer(app);
    try {
      // Unauthenticated -> 401 before 404
      expect((await fetch(`${baseUrl}/api/studio/dns-adapters`)).status).toBe(401);
      expect(
        (await fetch(`${baseUrl}/api/studio/projects/missing/domains/d1/probe-tls`, { method: 'POST' })).status
      ).toBe(401);

      const setup = await fetch(`${baseUrl}/api/studio/auth/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'admin-tls-test-password' }),
      });
      const adminToken = ((await setup.json()) as { token: string }).token;
      const adminHeaders = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

      const adaptersRes = await fetch(`${baseUrl}/api/studio/dns-adapters`, { headers: adminHeaders });
      expect(adaptersRes.status).toBe(200);
      const adaptersText = await adaptersRes.text();
      expect(adaptersText).toContain('api-configured');
      expect(adaptersText).not.toContain('super-secret-cf-token-value');

      // Create project with custom domain & run TLS probe + Cloudflare sync
      const createdProj = (await (
        await fetch(`${baseUrl}/api/studio/projects`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({
            name: 'TLS App',
            slug: 'tls-app',
            blueprintId: 'corporate-website',
            domainStrategy: 'custom',
            hostname: 'tls.example.com',
            dnsProvider: 'cloudflare',
          }),
        })
      ).json()) as { project: { id: string; domains: Array<{ id: string }> } };
      const projectId = createdProj.project.id;
      const domainId = createdProj.project.domains[0].id;

      const probeRes = await fetch(`${baseUrl}/api/studio/projects/${projectId}/domains/${domainId}/probe-tls`, {
        method: 'POST',
        headers: adminHeaders,
      });
      expect(probeRes.status).toBe(200);
      expect((await probeRes.json()).sslStatus).toBe('active');

      const syncRes = await fetch(`${baseUrl}/api/studio/projects/${projectId}/dns/cloudflare-sync`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          domainId,
          type: 'A',
          name: 'tls.example.com',
          value: '93.184.216.34',
          ttl: 999999,
          proxied: true,
        }),
      });
      expect(syncRes.status).toBe(201);
      const syncBody = (await syncRes.json()) as {
        providerRecordId: string;
        record: { status: string; ttl: number };
      };
      expect(syncBody.providerRecordId).toBe('cf-rec-123');
      expect(syncBody.record.status).toBe('pending');
      expect(syncBody.record.ttl).toBe(86400);

      // Health endpoint reflects real probed TLS count and configured DNS adapter
      const health = (await (
        await fetch(`${baseUrl}/api/studio/projects/${projectId}/health`, { headers: adminHeaders })
      ).json()) as {
        localRuntime: { tlsProbedDomains: number; tlsActiveDomains: number };
        externalProbes: { sslMonitoring: string; dnsProvider: string };
      };
      expect(health.localRuntime.tlsProbedDomains).toBe(1);
      expect(health.localRuntime.tlsActiveDomains).toBe(1);
      expect(health.externalProbes.sslMonitoring).toBe('on-demand-probe');
      expect(health.externalProbes.dnsProvider).toBe('api-configured');

      // DigitalOcean DNS adapter fails honestly when token is unset, succeeds cleanly when configured
      const doUnconfigured = await pushDigitalOceanDnsRecord({
        domain: 'tls.example.com',
        type: 'A',
        name: 'www.tls.example.com',
        content: '93.184.216.34',
      });
      expect(doUnconfigured.ok).toBe(false);
      if (!doUnconfigured.ok) {
        expect(doUnconfigured.code).toBe('ADAPTER_NOT_CONFIGURED');
      }
      const doMissingRes = await fetch(`${baseUrl}/api/studio/projects/${projectId}/dns/digitalocean-sync`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ domainId, type: 'A', name: 'www', value: '93.184.216.34' }),
      });
      expect(doMissingRes.status).toBe(409);

      process.env.VALDEVRA_DIGITALOCEAN_TOKEN = 'super-secret-do-token-value';
      const doSyncRes = await fetch(`${baseUrl}/api/studio/projects/${projectId}/dns/digitalocean-sync`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          domainId,
          domain: 'tls.example.com',
          type: 'A',
          name: 'www.tls.example.com',
          value: '93.184.216.34',
          ttl: 10,
        }),
      });
      expect(doSyncRes.status).toBe(201);
      const doBody = (await doSyncRes.json()) as {
        providerRecordId: string;
        record: { status: string; ttl: number };
      };
      expect(doBody.providerRecordId).toBe('987654');
      expect(doBody.record.status).toBe('pending');
      expect(doBody.record.ttl).toBe(60);
      expect(JSON.stringify(doBody)).not.toContain('super-secret-do-token-value');
    } finally {
      await stopTestServer(server);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
