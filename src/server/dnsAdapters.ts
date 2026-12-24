/**
 * Server-side DNS adapter configuration status and optional Cloudflare API client.
 * Reads credentials strictly from server process.env and never echoes secret values.
 */
import type { DnsProviderId, DnsRecordType } from '../../packages/cms/projects/src/index.ts';
import { resolveEffectiveProjectVar } from './runtimeEnvConfig.ts';

export interface DnsAdapterRuntimeStatus {
  id: DnsProviderId;
  configured: boolean;
  mode: 'manual' | 'api-configured' | 'unconfigured';
  requiredEnvVars: string[];
  note: string;
}

export function getDnsAdapterStatuses(projectId?: string): DnsAdapterRuntimeStatus[] {
  const hasCfToken = Boolean(process.env.VALDEVRA_CLOUDFLARE_API_TOKEN?.trim());
  const hasCfZone = Boolean(resolveEffectiveProjectVar(projectId, 'VALDEVRA_CLOUDFLARE_ZONE_ID')?.trim());
  const cfConfigured = hasCfToken && hasCfZone;

  const hasAwsKeys = Boolean(
    process.env.AWS_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_SECRET_ACCESS_KEY?.trim() &&
      resolveEffectiveProjectVar(projectId, 'VALDEVRA_ROUTE53_ZONE_ID')?.trim()
  );

  const hasDoToken = Boolean(process.env.VALDEVRA_DIGITALOCEAN_TOKEN?.trim());

  return [
    {
      id: 'manual',
      configured: true,
      mode: 'manual',
      requiredEnvVars: [],
      note: 'Configure DNS records at your registrar and verify ownership via live DNS TXT lookup.',
    },
    {
      id: 'cloudflare',
      configured: cfConfigured,
      mode: cfConfigured ? 'api-configured' : 'unconfigured',
      requiredEnvVars: ['VALDEVRA_CLOUDFLARE_API_TOKEN', 'VALDEVRA_CLOUDFLARE_ZONE_ID'],
      note: cfConfigured
        ? 'Cloudflare API credentials are configured in the server environment.'
        : 'Set VALDEVRA_CLOUDFLARE_API_TOKEN and VALDEVRA_CLOUDFLARE_ZONE_ID on the server to enable API record syncing.',
    },
    {
      id: 'route53',
      configured: hasAwsKeys,
      mode: hasAwsKeys ? 'api-configured' : 'unconfigured',
      requiredEnvVars: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'VALDEVRA_ROUTE53_ZONE_ID'],
      note: hasAwsKeys
        ? 'Route 53 environment credentials detected (adapter sync not yet enabled).'
        : 'Set AWS credentials and VALDEVRA_ROUTE53_ZONE_ID on the server.',
    },
    {
      id: 'digitalocean',
      configured: hasDoToken,
      mode: hasDoToken ? 'api-configured' : 'unconfigured',
      requiredEnvVars: ['VALDEVRA_DIGITALOCEAN_TOKEN'],
      note: hasDoToken
        ? 'DigitalOcean API token is configured in the server environment.'
        : 'Set VALDEVRA_DIGITALOCEAN_TOKEN on the server to enable API record syncing.',
    },
  ];
}

export function getDnsAdapterStatus(id: DnsProviderId, projectId?: string): DnsAdapterRuntimeStatus {
  const all = getDnsAdapterStatuses(projectId);
  return all.find((a) => a.id === id) ?? all[0];
}

export async function pushCloudflareDnsRecord(input: {
  projectId?: string;
  type: DnsRecordType;
  name: string;
  content: string;
  ttl?: number;
  proxied?: boolean;
  fetchFn?: typeof fetch;
}): Promise<{ ok: true; recordId: string; proxied: boolean } | { ok: false; code: string; error: string }> {
  const token = process.env.VALDEVRA_CLOUDFLARE_API_TOKEN?.trim();
  const zoneId = resolveEffectiveProjectVar(input.projectId, 'VALDEVRA_CLOUDFLARE_ZONE_ID')?.trim();
  if (!token || !zoneId) {
    return {
      ok: false,
      code: 'ADAPTER_NOT_CONFIGURED',
      error: 'Cloudflare DNS adapter requires VALDEVRA_CLOUDFLARE_API_TOKEN and VALDEVRA_CLOUDFLARE_ZONE_ID on the server.',
    };
  }
  if (!/^[a-fA-F0-9]{16,64}$/.test(zoneId)) {
    return {
      ok: false,
      code: 'INVALID_ZONE_ID',
      error: 'VALDEVRA_CLOUDFLARE_ZONE_ID does not match expected Cloudflare zone identifier format.',
    };
  }

  const doFetch = input.fetchFn ?? fetch;
  try {
    const res = await doFetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        type: input.type,
        name: input.name,
        content: input.content,
        ttl: input.ttl ?? 1,
        proxied: Boolean(input.proxied),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      result?: { id?: string; proxied?: boolean };
      errors?: Array<{ message?: string }>;
    };
    if (!res.ok || !data.success || !data.result?.id) {
      const msg = data.errors?.[0]?.message || `Cloudflare API returned HTTP ${res.status}.`;
      return { ok: false, code: 'CLOUDFLARE_API_ERROR', error: msg };
    }
    return {
      ok: true,
      recordId: data.result.id,
      proxied: Boolean(data.result.proxied),
    };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'Failed to reach Cloudflare API.',
    };
  }
}

export async function pushDigitalOceanDnsRecord(input: {
  domain: string;
  type: DnsRecordType;
  name: string;
  content: string;
  ttl?: number;
  fetchFn?: typeof fetch;
}): Promise<{ ok: true; recordId: string } | { ok: false; code: string; error: string }> {
  const token = process.env.VALDEVRA_DIGITALOCEAN_TOKEN?.trim();
  if (!token) {
    return {
      ok: false,
      code: 'ADAPTER_NOT_CONFIGURED',
      error: 'DigitalOcean DNS adapter requires VALDEVRA_DIGITALOCEAN_TOKEN on the server.',
    };
  }
  const cleanDomain = input.domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
  if (!cleanDomain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) {
    return {
      ok: false,
      code: 'INVALID_DOMAIN',
      error: 'A valid target domain name is required for DigitalOcean DNS syncing.',
    };
  }

  const normalizedName = input.name.trim().toLowerCase().replace(/\.+$/, '');
  const relativeName =
    !normalizedName || normalizedName === cleanDomain
      ? '@'
      : normalizedName.endsWith(`.${cleanDomain}`)
        ? normalizedName.slice(0, -(cleanDomain.length + 1))
        : normalizedName;

  const doFetch = input.fetchFn ?? fetch;
  try {
    const res = await doFetch(
      `https://api.digitalocean.com/v2/domains/${encodeURIComponent(cleanDomain)}/records`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          type: input.type,
          name: relativeName,
          data: input.content,
          ttl: input.ttl ?? 1800,
        }),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      domain_record?: { id?: number | string };
      message?: string;
    };
    if (!res.ok || data.domain_record?.id === undefined) {
      return {
        ok: false,
        code: 'DIGITALOCEAN_API_ERROR',
        error: data.message || `DigitalOcean API returned HTTP ${res.status}.`,
      };
    }
    return {
      ok: true,
      recordId: String(data.domain_record.id),
    };
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'Failed to reach DigitalOcean API.',
    };
  }
}
