const SAFE_URL_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

const DANGEROUS_TAG_PATTERN =
  /<\s*(script|iframe|object|embed|applet|base|form|input|button|textarea|select|meta|link|style|svg|math|foreignobject|noscript|template)\b[^>]*>[\s\S]*?<\/\s*\1\s*>|<\s*(script|iframe|object|embed|applet|base|form|input|button|textarea|select|meta|link|style|svg|math|foreignobject|noscript|template)\b[^>]*\/?>/gi;

const EVENT_ATTR_PATTERN = /(?:^|[\s/])on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const SRCDOC_ATTR_PATTERN = /(?:^|[\s/])srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const URI_ATTR_PATTERN =
  /((?:^|[\s/])(?:href|src|xlink:href|formaction|poster|action)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

const STYLE_ATTR_PATTERN =
  /(?:^|[\s/])style\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

const NAMED_ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  colon: ':',
  tab: '\t',
  newline: '\n',
  nbsp: ' ',
};

function decodeHtmlEntities(input: string): string {
  return input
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
    .replace(/&([a-z]+);/gi, (m, name: string) => NAMED_ENTITY_MAP[name.toLowerCase()] ?? m);
}

function normalizeUriInspectionValue(raw: string): string {
  return decodeHtmlEntities(raw).replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
}

const SAFE_RASTER_DATA_URI = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i;

function isDangerousUriValue(raw: string): boolean {
  const normalized = normalizeUriInspectionValue(raw);
  if (normalized.startsWith('javascript:') || normalized.startsWith('vbscript:')) {
    return true;
  }
  if (normalized.startsWith('data:') && !SAFE_RASTER_DATA_URI.test(normalized)) {
    return true;
  }
  return false;
}

export function sanitizeUrl(rawUrl: string): string {
  const withoutControl = String(rawUrl ?? '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!withoutControl) {
    return '#';
  }

  if (isDangerousUriValue(withoutControl)) {
    return '#';
  }

  if (
    withoutControl.startsWith('//') ||
    withoutControl.startsWith('/\\') ||
    withoutControl.startsWith('\\')
  ) {
    return '#';
  }

  if (
    withoutControl.startsWith('/') ||
    withoutControl.startsWith('#') ||
    withoutControl.startsWith('./') ||
    withoutControl.startsWith('../')
  ) {
    return withoutControl;
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(withoutControl)) {
    return withoutControl;
  }

  try {
    const parsed = new URL(withoutControl);
    if (SAFE_URL_PROTOCOLS.includes(parsed.protocol.toLowerCase())) {
      return parsed.toString();
    }
  } catch {
    return '#';
  }

  return '#';
}

export function sanitizeHtml(rawHtml: string): string {
  if (!rawHtml) {
    return '';
  }

  let clean = rawHtml;
  for (let pass = 0; pass < 10; pass++) {
    const before = clean;
    clean = clean
      .replace(DANGEROUS_TAG_PATTERN, '')
      .replace(EVENT_ATTR_PATTERN, '')
      .replace(SRCDOC_ATTR_PATTERN, '');
    if (clean === before) {
      break;
    }
  }

  clean = clean.replace(
    URI_ATTR_PATTERN,
    (full, _prefix: string, dq?: string, sq?: string, uq?: string) => {
      const value = dq ?? sq ?? uq ?? '';
      return isDangerousUriValue(value) ? '' : full;
    }
  );

  clean = clean.replace(
    STYLE_ATTR_PATTERN,
    (full, dq?: string, sq?: string, uq?: string) => {
      const rawStyle = dq ?? sq ?? uq ?? '';
      const decoded = normalizeUriInspectionValue(rawStyle);
      if (
        decoded.includes('expression(') ||
        decoded.includes('javascript:') ||
        decoded.includes('vbscript:') ||
        decoded.includes('behavior:') ||
        decoded.includes('-moz-binding') ||
        decoded.includes('data:text/html') ||
        decoded.includes('data:image/svg+xml') ||
        decoded.includes('data:application/xhtml+xml') ||
        decoded.includes('data:text/javascript')
      ) {
        return '';
      }
      return full;
    }
  );

  clean = clean.replace(
    /<a\b([^>]*target\s*=\s*(?:"_blank"|'_blank'|_blank)[^>]*)>/gi,
    (_match, attrs: string) => {
      const relMatch = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      if (relMatch) {
        const existingTokens = (relMatch[1] ?? relMatch[2] ?? relMatch[3] ?? '')
          .split(/\s+/)
          .filter(Boolean);
        const lowerSet = new Set(existingTokens.map((t) => t.toLowerCase()));
        if (!lowerSet.has('noopener')) existingTokens.push('noopener');
        if (!lowerSet.has('noreferrer')) existingTokens.push('noreferrer');
        const nextAttrs = attrs.replace(relMatch[0], `rel="${existingTokens.join(' ')}"`);
        return `<a${nextAttrs}>`;
      }
      return `<a${attrs} rel="noopener noreferrer">`;
    }
  );

  return clean;
}

export function sanitizeMetaText(raw: string): string {
  return raw.replace(/[<>]/g, '').trim();
}
