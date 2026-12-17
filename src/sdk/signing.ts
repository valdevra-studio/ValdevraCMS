/**
 * Web Crypto HMAC-SHA256 Webhook & External Package Publisher Signing Utilities
 * for @cmsvaldevra/sdk (zero third-party dependencies, constant-time verification).
 *
 * Security notes:
 * - Secrets are never stored, returned, or embedded in exported envelopes.
 * - Comparisons run in constant time (`timingSafeEqualHex`) to prevent timing leaks.
 */

import {
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  type ValdevraPackageSignatureVerifyResult,
  type ValdevraPublisherSignatureEnvelope,
  type ValdevraWebhookSignatureResult,
  type ValdevraWebhookVerifyResult,
} from './types';
import { canonicalJsonStringify, computePackageIntegrity } from './utils';

const textEncoder = new TextEncoder();

/**
 * Constant-time equality comparison for ASCII/hex strings.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const left = String(a ?? '');
  const right = String(b ?? '');
  const maxLen = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < maxLen; i += 1) {
    const lc = i < left.length ? left.charCodeAt(i) : 0;
    const rc = i < right.length ? right.charCodeAt(i) : 0;
    diff |= lc ^ rc;
  }
  return diff === 0 && left.length > 0;
}

async function computeHmacSha256Hex(message: string, secret: string): Promise<string> {
  const cleanSecret = String(secret ?? '');
  if (!cleanSecret) {
    throw new ValdevraError(
      'Signing secret must be a non-empty string.',
      VALDEVRA_ERROR_CODES.INVALID_SIGNATURE
    );
  }
  if (typeof globalThis.crypto?.subtle?.importKey !== 'function') {
    throw new ValdevraError(
      'Web Crypto HMAC-SHA256 is unavailable in this runtime environment.',
      VALDEVRA_ERROR_CODES.INVALID_SIGNATURE
    );
  }
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(cleanSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode(message)
  );
  return Array.from(new Uint8Array(sigBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function normalizeWebhookBody(payload: string | Record<string, unknown>): string {
  return typeof payload === 'string' ? payload : canonicalJsonStringify(payload);
}

/**
 * Signs an outbound webhook payload with HMAC-SHA256 using Stripe-style timestamp binding (`t=<sec>.<body>`).
 */
export async function signWebhookPayload(
  payload: string | Record<string, unknown>,
  secret: string,
  options?: { timestamp?: number }
): Promise<ValdevraWebhookSignatureResult> {
  const timestamp =
    options?.timestamp !== undefined && Number.isFinite(options.timestamp)
      ? Math.floor(options.timestamp)
      : Math.floor(Date.now() / 1000);
  const body = normalizeWebhookBody(payload);
  const signature = await computeHmacSha256Hex(`${timestamp}.${body}`, secret);
  return Object.freeze({
    timestamp,
    signature,
    header: `t=${timestamp},v1=${signature}`,
  });
}

/**
 * Verifies an incoming webhook `X-Valdevra-Signature` header (`t=<sec>,v1=<hex>`) or raw signature
 * in constant time, enforcing replay-window freshness when a timestamp is supplied.
 */
export async function verifyWebhookSignature(
  payload: string | Record<string, unknown>,
  headerOrSignature: string,
  secret: string,
  options?: { toleranceSeconds?: number; nowSeconds?: number }
): Promise<ValdevraWebhookVerifyResult> {
  const raw = String(headerOrSignature ?? '').trim();
  if (!raw || !secret) {
    return Object.freeze({ valid: false, reason: 'Missing signature header or verification secret.' });
  }

  let timestamp: number | undefined;
  let signatureHex = '';

  if (raw.includes('v1=')) {
    const parts = raw.split(',').map((p) => p.trim());
    for (const part of parts) {
      const [k, v] = part.split('=');
      if (k === 't' && v && /^\d+$/.test(v)) {
        timestamp = Number(v);
      } else if (k === 'v1' && v) {
        signatureHex = v.toLowerCase();
      }
    }
  } else {
    signatureHex = raw.toLowerCase();
  }

  if (!/^[0-9a-f]{64}$/.test(signatureHex)) {
    return Object.freeze({ valid: false, reason: 'Malformed HMAC-SHA256 hex signature.' });
  }

  const tolerance = options?.toleranceSeconds ?? 300;
  const nowSec =
    options?.nowSeconds !== undefined ? Math.floor(options.nowSeconds) : Math.floor(Date.now() / 1000);

  if (timestamp !== undefined && tolerance > 0 && Math.abs(nowSec - timestamp) > tolerance) {
    return Object.freeze({
      valid: false,
      timestamp,
      reason: `Signature timestamp outside allowed ${tolerance}s replay window.`,
    });
  }

  const body = normalizeWebhookBody(payload);
  const message = timestamp !== undefined ? `${timestamp}.${body}` : body;
  const expected = await computeHmacSha256Hex(message, secret);
  const matches = timingSafeEqualHex(expected, signatureHex);

  return Object.freeze({
    valid: matches,
    ...(timestamp !== undefined ? { timestamp } : {}),
    ...(matches ? {} : { reason: 'HMAC-SHA256 signature mismatch.' }),
  });
}

function buildEnvelopeSigningString(meta: {
  algorithm: 'hmac-sha256';
  publisherId: string;
  keyId: string;
  signedAt: string;
  digest: string;
}): string {
  return [meta.algorithm, meta.publisherId, meta.keyId, meta.signedAt, meta.digest].join('|');
}

/**
 * Produces an optional detached publisher HMAC-SHA256 signature envelope over a portable
 * extension package's canonical SHA-256 digest. Never stores or echoes the signing secret.
 */
export async function signExtensionPackage(
  pkg: unknown,
  secret: string,
  options: { publisherId: string; keyId?: string; signedAt?: string }
): Promise<ValdevraPublisherSignatureEnvelope> {
  const publisherId = String(options.publisherId ?? '').trim();
  if (!publisherId) {
    throw new ValdevraError(
      'publisherId is required when signing an extension package.',
      VALDEVRA_ERROR_CODES.VALIDATION_ERROR
    );
  }
  const keyId = String(options.keyId ?? 'default').trim() || 'default';
  const signedAt = options.signedAt ?? new Date().toISOString();
  const digest = await computePackageIntegrity(pkg);
  const signingString = buildEnvelopeSigningString({
    algorithm: 'hmac-sha256',
    publisherId,
    keyId,
    signedAt,
    digest,
  });
  const signature = await computeHmacSha256Hex(signingString, secret);
  return Object.freeze({
    algorithm: 'hmac-sha256',
    publisherId,
    keyId,
    signedAt,
    digest,
    signature,
  });
}

/**
 * Verifies a portable extension package against its publisher signature envelope
 * (both canonical SHA-256 payload digest and constant-time HMAC-SHA256 signature).
 */
export async function verifyExtensionPackageSignature(
  pkg: unknown,
  envelope: ValdevraPublisherSignatureEnvelope,
  secret: string
): Promise<ValdevraPackageSignatureVerifyResult> {
  const actualDigest = (await computePackageIntegrity(pkg)).toLowerCase();
  const expectedDigest = String(envelope.digest ?? '').trim().toLowerCase();
  const digestMatches = timingSafeEqualHex(actualDigest, expectedDigest);

  if (envelope.algorithm !== 'hmac-sha256') {
    return Object.freeze({
      valid: false,
      digestMatches,
      signatureMatches: false,
      expectedDigest,
      actualDigest,
      reason: `Unsupported signature algorithm "${String(envelope.algorithm)}".`,
    });
  }

  if (!secret) {
    return Object.freeze({
      valid: false,
      digestMatches,
      signatureMatches: false,
      expectedDigest,
      actualDigest,
      reason: 'Missing publisher verification secret.',
    });
  }

  const signingString = buildEnvelopeSigningString({
    algorithm: 'hmac-sha256',
    publisherId: envelope.publisherId,
    keyId: envelope.keyId,
    signedAt: envelope.signedAt,
    digest: envelope.digest,
  });
  const expectedSig = await computeHmacSha256Hex(signingString, secret);
  const signatureMatches = timingSafeEqualHex(
    expectedSig,
    String(envelope.signature ?? '').trim().toLowerCase()
  );

  const valid = digestMatches && signatureMatches;
  let reason: string | undefined;
  if (!digestMatches) {
    reason = 'Package content was modified after signing (SHA-256 digest mismatch).';
  } else if (!signatureMatches) {
    reason = 'Publisher HMAC-SHA256 signature did not match the supplied secret.';
  }

  return Object.freeze({
    valid,
    digestMatches,
    signatureMatches,
    expectedDigest,
    actualDigest,
    ...(reason ? { reason } : {}),
  });
}
