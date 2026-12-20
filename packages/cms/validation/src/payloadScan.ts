import type { ValdevraExternalApiConfig } from '@valdevra-cms/shared';
import { isSafeExternalApiUrl, isUrlAllowedByExternalApis } from './schemas.js';

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const UNSAFE_HTML_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /<\s*script\b/i, label: 'inline <script> tag' },
  { pattern: /<\/\s*script\s*>/i, label: 'closing </script> tag' },
  { pattern: /<\s*iframe\b/i, label: 'embedded <iframe> tag' },
  { pattern: /<\s*object\b/i, label: 'embedded <object> tag' },
  { pattern: /<\s*embed\b/i, label: 'embedded <embed> tag' },
  { pattern: /<\s*svg\b/i, label: 'embedded <svg> tag' },
  { pattern: /<\s*math\b/i, label: 'embedded <math> tag' },
  { pattern: /<\s*foreignobject\b/i, label: 'embedded <foreignObject> tag' },
  { pattern: /<\s*noscript\b/i, label: 'embedded <noscript> tag' },
  { pattern: /<\s*template\b/i, label: 'embedded <template> tag' },
  { pattern: /(?:^|[\s/])srcdoc\s*=/i, label: 'inline srcdoc attribute' },
  { pattern: /(?:^|[\s/])on[a-z]{2,20}\s*=/i, label: 'inline event handler attribute' },
  { pattern: /\bjavascript\s*:/i, label: 'javascript: URI scheme' },
  { pattern: /\bvbscript\s*:/i, label: 'vbscript: URI scheme' },
  {
    pattern:
      /\bdata\s*:\s*(?:text\/html|image\/svg\+xml|application\/xhtml\+xml|text\/javascript|application\/javascript|text\/xml|application\/xml)/i,
    label: 'active data: URI payload',
  },
];

function decodeScanEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;|&newline;/gi, '');
}

export const API_ENDPOINT_KEY_PATTERN =
  /(apiurl|api_url|endpoint|webhook|baseurl|base_url|fetchurl|fetch_url|remoteurl|remote_url)/i;

const RAW_JSON_PROTO_KEY_PATTERN = /"(?:__proto__|constructor|prototype)"\s*:/;

export interface PayloadSecurityScanResult {
  readonly errors: string[];
  readonly warnings: string[];
  readonly externalUrls: string[];
}

export function scanPayloadSecurity(
  payload: unknown,
  allowedExternalApis: readonly ValdevraExternalApiConfig[] = [],
  rawJsonText?: string
): PayloadSecurityScanResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const externalUrls: string[] = [];

  if (typeof rawJsonText === 'string' && RAW_JSON_PROTO_KEY_PATTERN.test(rawJsonText)) {
    errors.push(
      'Forbidden object key detected ("__proto__", "constructor", or "prototype") in raw package JSON.'
    );
  }

  const MAX_DEPTH = 14;
  const MAX_NODES = 4000;
  let visited = 0;

  const walk = (node: unknown, path: string, keyName: string, depth: number): void => {
    if (visited >= MAX_NODES) {
      if (visited === MAX_NODES) {
        errors.push('Package payload exceeds safe inspection size limit (4000 nodes).');
        visited++;
      }
      return;
    }
    visited++;

    if (depth > MAX_DEPTH) {
      errors.push(`Package payload exceeds safe nesting depth (${MAX_DEPTH}) at "${path}".`);
      return;
    }

    if (typeof node === 'string') {
      const normalizedNode = decodeScanEntities(node).replace(/[\u0000-\u001f\u007f]+/g, '');
      for (const rule of UNSAFE_HTML_PATTERNS) {
        if (rule.pattern.test(node) || rule.pattern.test(normalizedNode)) {
          errors.push(`Unsafe ${rule.label} detected at "${path}".`);
        }
      }

      const trimmed = node.trim();
      const looksLikeHttp = /^https?:\/\//i.test(trimmed);
      if (looksLikeHttp) {
        externalUrls.push(trimmed);
        if (API_ENDPOINT_KEY_PATTERN.test(keyName)) {
          if (!isSafeExternalApiUrl(trimmed)) {
            errors.push(
              `Unsafe external API endpoint at "${path}": only public HTTPS URLs without embedded credentials are permitted.`
            );
          } else if (!isUrlAllowedByExternalApis(trimmed, allowedExternalApis)) {
            errors.push(
              `Unapproved external API endpoint "${trimmed}" at "${path}". Add and enable this HTTPS endpoint visually in Admin -> Settings -> External APIs before installing.`
            );
          }
        } else if (trimmed.startsWith('http://')) {
          warnings.push(
            `Insecure "http://" link found at "${path}". Prefer HTTPS or a relative CMS route.`
          );
        }
      }
      return;
    }

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        walk(node[i], `${path}[${i}]`, keyName, depth + 1);
      }
      return;
    }

    if (node && typeof node === 'object') {
      for (const key of Object.getOwnPropertyNames(node)) {
        if (DANGEROUS_OBJECT_KEYS.has(key)) {
          errors.push(`Forbidden prototype-pollution key "${key}" detected at "${path}.${key}".`);
          continue;
        }
        const value = (node as Record<string, unknown>)[key];
        walk(value, path ? `${path}.${key}` : key, key, depth + 1);
      }
    }
  };

  walk(payload, '$', '', 0);

  return {
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
    externalUrls: Array.from(new Set(externalUrls)),
  };
}
