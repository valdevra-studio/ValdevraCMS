import type { ResolvedReviewData, ValdevraArticleFormat } from './reviewMeta';

export type CodeTokenKind =
  | 'plain'
  | 'keyword'
  | 'string'
  | 'comment'
  | 'number'
  | 'type'
  | 'function';

export interface CodeToken {
  readonly kind: CodeTokenKind;
  readonly text: string;
}

const JS_TS_KEYWORDS = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'new',
  'null',
  'of',
  'private',
  'protected',
  'public',
  'readonly',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'yield',
]);

const PYTHON_KEYWORDS = new Set([
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'False',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'None',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'True',
  'try',
  'while',
  'with',
  'yield',
]);

const SQL_KEYWORDS = new Set([
  'select',
  'from',
  'where',
  'insert',
  'into',
  'values',
  'update',
  'set',
  'delete',
  'create',
  'table',
  'alter',
  'drop',
  'join',
  'left',
  'right',
  'inner',
  'on',
  'group',
  'by',
  'order',
  'limit',
  'offset',
  'as',
  'and',
  'or',
  'not',
  'null',
  'primary',
  'key',
]);

function pushToken(tokens: CodeToken[], kind: CodeTokenKind, text: string): void {
  if (!text) return;
  const prev = tokens[tokens.length - 1];
  if (prev && prev.kind === kind) {
    tokens[tokens.length - 1] = { kind, text: prev.text + text };
    return;
  }
  tokens.push({ kind, text });
}

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_$]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_$]/.test(ch);
}

/**
 * Pure line-level code syntax tokenizer.
 * Guarantees lossless output: joining every token's `text` reproduces `line` verbatim.
 */
export function tokenizeCodeLine(line: string, language = 'typescript'): CodeToken[] {
  if (!line) return [];
  const lang = language.trim().toLowerCase();
  const isSql = lang === 'sql' || lang === 'postgres' || lang === 'postgresql';
  const isPython = lang === 'py' || lang === 'python';
  const isHashCommentLang =
    isPython ||
    lang === 'bash' ||
    lang === 'sh' ||
    lang === 'shell' ||
    lang === 'zsh' ||
    lang === 'yaml' ||
    lang === 'yml' ||
    lang === 'toml';
  const isJson = lang === 'json' || lang === 'jsonc';

  const keywords = isSql
    ? SQL_KEYWORDS
    : isPython
      ? PYTHON_KEYWORDS
      : JS_TS_KEYWORDS;

  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i]!;
    const next = line[i + 1] ?? '';

    // Single-line comments: //, /* ... */, -- (SQL), # (Shell/Python/YAML)
    if (ch === '/' && next === '/') {
      pushToken(tokens, 'comment', line.slice(i));
      break;
    }
    if (ch === '/' && next === '*') {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        pushToken(tokens, 'comment', line.slice(i));
        break;
      }
      pushToken(tokens, 'comment', line.slice(i, end + 2));
      i = end + 2;
      continue;
    }
    if (isSql && ch === '-' && next === '-') {
      pushToken(tokens, 'comment', line.slice(i));
      break;
    }
    if (isHashCommentLang && ch === '#') {
      pushToken(tokens, 'comment', line.slice(i));
      break;
    }

    // Strings: ', ", `
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      pushToken(tokens, 'string', line.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      if (ch === '0' && (next === 'x' || next === 'X')) {
        j = i + 2;
        while (j < line.length && /[0-9a-fA-F_]/.test(line[j]!)) j += 1;
      } else {
        while (j < line.length && /[0-9._]/.test(line[j]!)) j += 1;
      }
      pushToken(tokens, 'number', line.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers, keywords, types, functions
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < line.length && isIdentPart(line[j]!)) j += 1;
      const word = line.slice(i, j);
      const lookup = isSql ? word.toLowerCase() : word;

      if (isJson && (word === 'true' || word === 'false' || word === 'null')) {
        pushToken(tokens, 'keyword', word);
      } else if (!isJson && keywords.has(lookup)) {
        pushToken(tokens, 'keyword', word);
      } else if (line[j] === '(') {
        pushToken(tokens, 'function', word);
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        pushToken(tokens, 'type', word);
      } else {
        pushToken(tokens, 'plain', word);
      }
      i = j;
      continue;
    }

    pushToken(tokens, 'plain', ch);
    i += 1;
  }

  return tokens;
}

export type CalloutVariant = 'note' | 'tip' | 'warning' | 'verdict' | 'spoiler';

export interface NormalizedCalloutData {
  readonly variant: CalloutVariant;
  readonly title: string;
  readonly text: string;
  readonly defaultOpen: boolean;
  readonly label: string;
}

const CALLOUT_LABELS: Record<CalloutVariant, string> = {
  note: 'Editorial Note',
  tip: 'Pro Tip',
  warning: 'Advisory Warning',
  verdict: 'Editor Verdict',
  spoiler: 'Spoiler Disclosure',
};

export function normalizeCalloutData(raw?: Record<string, unknown>): NormalizedCalloutData {
  const data = raw ?? {};
  const rawVariant = typeof data.variant === 'string' ? data.variant.trim().toLowerCase() : 'note';
  const variant: CalloutVariant =
    rawVariant === 'tip' ||
    rawVariant === 'warning' ||
    rawVariant === 'verdict' ||
    rawVariant === 'spoiler'
      ? rawVariant
      : 'note';

  const label = CALLOUT_LABELS[variant];
  const title =
    typeof data.title === 'string' && data.title.trim().length > 0 ? data.title.trim() : label;
  const text = typeof data.text === 'string' ? data.text : '';
  const defaultOpen = typeof data.defaultOpen === 'boolean' ? data.defaultOpen : variant !== 'spoiler';

  return {
    variant,
    title,
    text,
    defaultOpen,
    label,
  };
}

export interface NormalizedTableData {
  readonly caption: string;
  readonly headers: string[];
  readonly rows: string[][];
  readonly striped: boolean;
  readonly compact: boolean;
}

export function normalizeTableData(raw?: Record<string, unknown>): NormalizedTableData {
  const data = raw ?? {};
  const caption = typeof data.caption === 'string' ? data.caption.trim() : '';

  const rawHeaders = Array.isArray(data.headers)
    ? data.headers.map((h) => (typeof h === 'string' ? h : String(h ?? '')))
    : ['Specification', 'Details'];

  const rawRows: string[][] = Array.isArray(data.rows)
    ? data.rows
        .filter((r): r is unknown[] => Array.isArray(r))
        .map((r) => r.map((c) => (typeof c === 'string' ? c : String(c ?? ''))))
    : [];

  const colCount = Math.max(
    1,
    rawHeaders.length,
    rawRows.reduce((max, row) => Math.max(max, row.length), 0)
  );

  const headers = Array.from({ length: colCount }, (_, idx) => {
    const val = rawHeaders[idx]?.trim();
    return val || `Column ${idx + 1}`;
  });

  const rows = rawRows.map((row) =>
    Array.from({ length: colCount }, (_, idx) => row[idx] ?? '')
  );

  return {
    caption,
    headers,
    rows,
    striped: data.striped !== false,
    compact: data.compact === true,
  };
}

const NUMERIC_CELL_RE =
  /^[+-]?(?:[$€£¥]?\s*)?\d{1,3}(?:,\d{3})*(?:\.\d+)?(?:\s*(?:%|ms|s|hz|khz|ghz|fps|wh|w|mah|gb|tb|px|mm|kg|x|\/10|\/100))?$/i;

export function isNumericCellValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return NUMERIC_CELL_RE.test(trimmed);
}

const ARTICLE_FORMAT_DISPLAY_LABELS: Record<ValdevraArticleFormat, string> = {
  review: 'Critic Review',
  movie: 'Cinema & Film Review',
  product: 'Product & Affiliate Guide',
  tutorial: 'Video Tutorial & Guide',
  comparison: 'Head-to-Head Comparison',
};

/**
 * Prevents non-review editorial dispatches from being mislabeled as "Critic Review"
 * when viewed in review-capable themes like CineReview Pro.
 */
export function resolveArticleFormatDisplayLabel(
  review: Pick<ResolvedReviewData, 'enabled' | 'hasExplicitNiche' | 'articleFormat'>,
  category?: string
): string {
  if (!review.enabled && !review.hasExplicitNiche) {
    const cleanCategory = typeof category === 'string' ? category.trim() : '';
    return cleanCategory || 'Editorial Feature';
  }
  return ARTICLE_FORMAT_DISPLAY_LABELS[review.articleFormat] ?? 'Critic Review';
}
