import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';

export interface TlsProbeResult {
  hostname: string;
  reachable: boolean;
  authorized: boolean;
  sslStatus: 'active' | 'pending' | 'none';
  checkedAt: string;
  validFrom?: string;
  validTo?: string;
  daysRemaining?: number;
  issuer?: string;
  subject?: string;
  protocol?: string;
  resolvedAddress?: string;
  error?: string;
  blocked?: boolean;
}

export interface TlsProbeOptions {
  timeoutMs?: number;
  lookupFn?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  connectFn?: (params: {
    address: string;
    servername: string;
    port: number;
    timeoutMs: number;
  }) => Promise<{
    authorized: boolean;
    authorizationError?: string;
    protocol?: string | null;
    validFrom?: string;
    validTo?: string;
    issuer?: string;
    subject?: string;
  }>;
}

function normalizeHostnameOnly(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
}

/**
 * Returns true if an IPv4 address belongs to loopback, RFC 1918 private,
 * link-local / cloud metadata, CGNAT, unspecified, multicast, or reserved ranges.
 */
export function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 unspecified
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function expandIpv6Hextets(rawIp: string): number[] | null {
  let ip = rawIp.toLowerCase().split('%')[0];
  if (!ip) return null;
  // Convert trailing dotted-quad IPv4 suffix (e.g. ::ffff:127.0.0.1) to two 16-bit hextets.
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1) {
    const tail = ip.slice(lastColon + 1);
    if (tail.includes('.')) {
      if (!net.isIPv4(tail)) return null;
      const octets = tail.split('.').map(Number);
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      ip = `${ip.slice(0, lastColon)}:${hi}:${lo}`;
    }
  }
  const doubleColonParts = ip.split('::');
  if (doubleColonParts.length > 2) return null;
  let groups: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = ip.split(':');
    if (groups.length !== 8) return null;
  }
  const nums = groups.map((g) => {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return Number.NaN;
    return parseInt(g, 16);
  });
  return nums.some((n) => Number.isNaN(n)) ? null : nums;
}

/**
 * Returns true if an IPv6 address is loopback, unspecified, link-local,
 * unique-local (fc00::/7), multicast, transition/NAT64/6to4/Teredo, or an
 * IPv4-mapped/compatible address pointing to a blocked IPv4 range.
 */
export function isBlockedIpv6(rawIp: string): boolean {
  const h = expandIpv6Hextets(rawIp);
  if (!h) return true;
  const allZeroPrefix6 = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0;
  // ::/128 unspecified and ::1/128 loopback (including expanded forms)
  if (allZeroPrefix6 && h[6] === 0 && (h[7] === 0 || h[7] === 1)) return true;
  // IPv4-compatible (::a.b.c.d) or IPv4-mapped (::ffff:a.b.c.d) including expanded forms
  if (allZeroPrefix6 || (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff)) {
    const ipv4 = `${(h[6] >> 8) & 0xff}.${h[6] & 0xff}.${(h[7] >> 8) & 0xff}.${h[7] & 0xff}`;
    return isBlockedIpv4(ipv4);
  }
  // NAT64 well-known & local-use prefixes (64:ff9b::/96, 64:ff9b:1::/48)
  if (h[0] === 0x0064 && h[1] === 0xff9b) return true;
  // Teredo (2001:0000::/32)
  if (h[0] === 0x2001 && h[1] === 0x0000) return true;
  // 6to4 (2002::/16) — embeds IPv4 in hextets 1 and 2
  if (h[0] === 0x2002) {
    const ipv4 = `${(h[1] >> 8) & 0xff}.${h[1] & 0xff}.${(h[2] >> 8) & 0xff}.${h[2] & 0xff}`;
    return isBlockedIpv4(ipv4);
  }
  // Documentation prefix (2001:db8::/32)
  if (h[0] === 0x2001 && h[1] === 0x0db8) return true;
  // Unique local (fc00::/7)
  if ((h[0] & 0xfe00) === 0xfc00) return true;
  // Link-local (fe80::/10)
  if ((h[0] & 0xffc0) === 0xfe80) return true;
  // Multicast (ff00::/8)
  if ((h[0] & 0xff00) === 0xff00) return true;
  return false;
}

export function isBlockedProbeAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isBlockedIpv4(ip);
  if (version === 6) return isBlockedIpv6(ip);
  return true;
}

function isBlockedHostnameLiteral(hostname: string): boolean {
  if (!hostname) return true;
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    return true;
  }
  if (net.isIP(hostname) !== 0 && isBlockedProbeAddress(hostname)) return true;
  return false;
}

function defaultTlsConnect(params: {
  address: string;
  servername: string;
  port: number;
  timeoutMs: number;
}): Promise<{
  authorized: boolean;
  authorizationError?: string;
  protocol?: string | null;
  validFrom?: string;
  validTo?: string;
  issuer?: string;
  subject?: string;
}> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    const socket = tls.connect({
      host: params.address,
      port: params.port,
      servername: params.servername,
      rejectUnauthorized: false,
      timeout: params.timeoutMs,
    });

    const timer = setTimeout(() => {
      socket.destroy();
      finish(() => reject(new Error(`TLS handshake timed out after ${params.timeoutMs}ms.`)));
    }, params.timeoutMs);

    socket.once('secureConnect', () => {
      clearTimeout(timer);
      const cert = socket.getPeerCertificate(false);
      const authorized = socket.authorized;
      const authError = socket.authorizationError ? String(socket.authorizationError) : undefined;
      const protocol = socket.getProtocol();
      const issuer =
        cert && cert.issuer
          ? [cert.issuer.O, cert.issuer.CN].filter(Boolean).join(' — ') || undefined
          : undefined;
      const subject =
        cert && cert.subject
          ? [cert.subject.CN, cert.subject.O].filter(Boolean).join(' — ') || undefined
          : undefined;
      socket.end();
      finish(() =>
        resolve({
          authorized,
          authorizationError: authError,
          protocol,
          validFrom: cert?.valid_from,
          validTo: cert?.valid_to,
          issuer,
          subject,
        })
      );
    });

    socket.once('error', (err) => {
      clearTimeout(timer);
      socket.destroy();
      finish(() => reject(err));
    });
  });
}

export async function probeDomainTls(rawHostname: string, options: TlsProbeOptions = {}): Promise<TlsProbeResult> {
  const hostname = normalizeHostnameOnly(rawHostname);
  const checkedAt = new Date().toISOString();
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 5000, 500), 10000);

  if (isBlockedHostnameLiteral(hostname) || !/^[a-z0-9.-]+$/.test(hostname)) {
    return {
      hostname,
      reachable: false,
      authorized: false,
      sslStatus: 'none',
      checkedAt,
      blocked: true,
      error: `TLS probe blocked for non-public or invalid hostname "${hostname || rawHostname}".`,
    };
  }

  const lookupFn = options.lookupFn ?? ((host: string) => dns.lookup(host, { all: true }));
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookupFn(hostname);
  } catch (err) {
    return {
      hostname,
      reachable: false,
      authorized: false,
      sslStatus: 'pending',
      checkedAt,
      error: err instanceof Error ? `DNS resolution failed for ${hostname}: ${err.message}` : `DNS resolution failed for ${hostname}.`,
    };
  }

  if (!addresses.length) {
    return {
      hostname,
      reachable: false,
      authorized: false,
      sslStatus: 'pending',
      checkedAt,
      error: `No DNS A/AAAA records resolved for ${hostname}.`,
    };
  }

  // Reject if ANY resolved address points to a private/loopback/metadata range (prevents DNS rebinding/SSRF).
  const blockedAddr = addresses.find((a) => isBlockedProbeAddress(a.address));
  if (blockedAddr) {
    return {
      hostname,
      reachable: false,
      authorized: false,
      sslStatus: 'none',
      checkedAt,
      blocked: true,
      error: `TLS probe blocked: "${hostname}" resolves to a private or non-public IP address.`,
    };
  }

  const targetAddress = addresses[0].address;
  const connectFn = options.connectFn ?? defaultTlsConnect;
  try {
    const info = await connectFn({
      address: targetAddress,
      servername: hostname,
      port: 443,
      timeoutMs,
    });
    const expiresMs = info.validTo ? Date.parse(info.validTo) : Number.NaN;
    const daysRemaining = Number.isFinite(expiresMs)
      ? Math.floor((expiresMs - Date.now()) / (24 * 60 * 60 * 1000))
      : undefined;
    const notExpired = daysRemaining === undefined ? true : daysRemaining >= 0;
    const isActive = Boolean(info.authorized && notExpired);
    return {
      hostname,
      reachable: true,
      authorized: info.authorized,
      sslStatus: isActive ? 'active' : 'pending',
      checkedAt,
      validFrom: info.validFrom,
      validTo: info.validTo,
      daysRemaining,
      issuer: info.issuer,
      subject: info.subject,
      protocol: info.protocol ?? undefined,
      resolvedAddress: targetAddress,
      error: isActive
        ? undefined
        : info.authorizationError || (!notExpired ? 'TLS certificate has expired.' : 'TLS certificate is not trusted.'),
    };
  } catch (err) {
    return {
      hostname,
      reachable: false,
      authorized: false,
      sslStatus: 'pending',
      checkedAt,
      resolvedAddress: targetAddress,
      error: err instanceof Error ? `TLS connection failed: ${err.message}` : 'TLS connection failed.',
    };
  }
}
