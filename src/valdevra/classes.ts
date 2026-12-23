/**
 * Valdevra Classes — Zero-dependency conditional class composition engine.
 * Native replacement for `clsx`.
 */

export type ClassDictionary = Record<string, unknown>;
export type ClassArray = readonly ClassValue[];
export type ClassValue =
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | ClassDictionary
  | ClassArray;

function appendClassValue(value: ClassValue, out: string[]): void {
  if (!value && value !== 0) return;
  const type = typeof value;

  if (type === 'string') {
    const trimmed = (value as string).trim();
    if (trimmed) out.push(trimmed);
    return;
  }

  if (type === 'number' || type === 'bigint') {
    if (type === 'number' && !Number.isFinite(value as number)) return;
    if (value === 0) return;
    out.push(String(value));
    return;
  }

  if (type !== 'object') return;

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      appendClassValue(value[i], out);
    }
    return;
  }

  const record = value as ClassDictionary;
  for (const key of Object.keys(record)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (record[key]) {
      const trimmed = key.trim();
      if (trimmed) out.push(trimmed);
    }
  }
}

/**
 * Conditionally joins class names into a single space-delimited string.
 * Supports strings, finite non-zero numbers, nested arrays, and conditional objects.
 */
export function cx(...inputs: ClassValue[]): string {
  const out: string[] = [];
  for (let i = 0; i < inputs.length; i += 1) {
    appendClassValue(inputs[i], out);
  }
  return out.join(' ');
}

/** Deduplicated class joining preserving last occurrence order. */
export function cxUnique(...inputs: ClassValue[]): string {
  const raw = cx(...inputs);
  if (!raw) return '';
  const tokens = raw.split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const reversed: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const tok = tokens[i]!;
    if (!seen.has(tok)) {
      seen.add(tok);
      reversed.push(tok);
    }
  }
  reversed.reverse();
  return reversed.join(' ');
}

export const clsx = cx;
export const classNames = cx;
