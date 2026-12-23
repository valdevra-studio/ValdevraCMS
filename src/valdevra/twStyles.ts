/**
 * Valdevra Styles — Native utility-class parser & conflict resolution engine.
 * Complements src/valdevra/styles.ts (CSS scoping/tokens/modules) and replaces `tailwind-merge`.
 */
import { cx, type ClassValue } from './classes.ts';

export interface ParsedUtilityToken {
  raw: string;
  modifiers: string[];
  modifierKey: string;
  important: boolean;
  negative: boolean;
  utility: string;
  group: string | null;
}

export interface ClassConflictRecord {
  group: string;
  modifierKey: string;
  winner: string;
  overridden: string[];
}

export interface ClassConflictReport {
  input: string;
  output: string;
  tokens: ParsedUtilityToken[];
  conflicts: ClassConflictRecord[];
  removedCount: number;
}

export interface StyleMergerConfig {
  /** Override or extend prefix -> conflict group mappings. */
  customGroups?: Record<string, string>;
  /** Parent groups overridden by child groups (e.g., `p` overrides `px`, `py`, `pt`, `pr`, `pb`, `pl`). */
  conflicts?: Record<string, readonly string[]>;
}

const DISPLAY_UTILITIES = new Set([
  'block',
  'inline-block',
  'inline',
  'flex',
  'inline-flex',
  'table',
  'inline-table',
  'table-caption',
  'table-cell',
  'table-column',
  'table-column-group',
  'table-footer-group',
  'table-header-group',
  'table-row-group',
  'table-row',
  'flow-root',
  'grid',
  'inline-grid',
  'contents',
  'list-item',
  'hidden',
]);

const POSITION_UTILITIES = new Set(['static', 'fixed', 'absolute', 'relative', 'sticky']);
const VISIBILITY_UTILITIES = new Set(['visible', 'invisible', 'collapse']);
const FONT_WEIGHT_SET = new Set([
  'thin',
  'extralight',
  'light',
  'normal',
  'medium',
  'semibold',
  'bold',
  'extrabold',
  'black',
]);
const TEXT_SIZE_SET = new Set([
  'xs',
  'sm',
  'base',
  'lg',
  'xl',
  '2xl',
  '3xl',
  '4xl',
  '5xl',
  '6xl',
  '7xl',
  '8xl',
  '9xl',
]);
const TEXT_ALIGN_SET = new Set(['left', 'center', 'right', 'justify', 'start', 'end']);
const TEXT_WRAP_SET = new Set(['wrap', 'nowrap', 'balance', 'pretty']);
const FONT_STYLE_SET = new Set(['italic', 'not-italic']);
const BORDER_STYLE_SET = new Set(['solid', 'dashed', 'dotted', 'double', 'hidden', 'none']);
const SHADOW_SIZE_SET = new Set(['none', '2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', 'inner']);
const BLUR_SIZE_SET = new Set(['none', 'sm', 'md', 'lg', 'xl', '2xl', '3xl']);
const FLEX_DIR_SET = new Set(['row', 'row-reverse', 'col', 'col-reverse']);
const FLEX_WRAP_SET = new Set(['wrap', 'wrap-reverse', 'nowrap']);
const BREAK_SET = new Set(['normal', 'words', 'all', 'keep']);
const WHITESPACE_SET = new Set(['normal', 'nowrap', 'pre', 'pre-line', 'pre-wrap', 'break-spaces']);
const TRUNCATE_SET = new Set(['truncate', 'text-ellipsis', 'text-clip']);
const DECORATION_SET = new Set(['underline', 'overline', 'line-through', 'no-underline']);
const CASE_SET = new Set(['uppercase', 'lowercase', 'capitalize', 'normal-case']);
const POINTER_SET = new Set(['pointer-events-none', 'pointer-events-auto']);
const SR_SET = new Set(['sr-only', 'not-sr-only']);
const ANTIALIAS_SET = new Set(['antialiased', 'subpixel-antialiased']);

const DEFAULT_CONFLICT_MAP: Record<string, readonly string[]> = {
  p: ['px', 'py', 'ps', 'pe', 'pt', 'pr', 'pb', 'pl'],
  px: ['pl', 'pr'],
  py: ['pt', 'pb'],
  m: ['mx', 'my', 'ms', 'me', 'mt', 'mr', 'mb', 'ml'],
  mx: ['ml', 'mr'],
  my: ['mt', 'mb'],
  inset: ['inset-x', 'inset-y', 'top', 'right', 'bottom', 'left', 'start', 'end'],
  'inset-x': ['left', 'right', 'start', 'end'],
  'inset-y': ['top', 'bottom'],
  gap: ['gap-x', 'gap-y'],
  size: ['w', 'h'],
  rounded: [
    'rounded-t',
    'rounded-r',
    'rounded-b',
    'rounded-l',
    'rounded-tl',
    'rounded-tr',
    'rounded-br',
    'rounded-bl',
  ],
  'rounded-t': ['rounded-tl', 'rounded-tr'],
  'rounded-b': ['rounded-bl', 'rounded-br'],
  'rounded-l': ['rounded-tl', 'rounded-bl'],
  'rounded-r': ['rounded-tr', 'rounded-br'],
  'border-w': ['border-x-w', 'border-y-w', 'border-t-w', 'border-r-w', 'border-b-w', 'border-l-w'],
  'border-x-w': ['border-l-w', 'border-r-w'],
  'border-y-w': ['border-t-w', 'border-b-w'],
  overflow: ['overflow-x', 'overflow-y'],
  scroll: ['scroll-x', 'scroll-y'],
  'space-x': [],
  'space-y': [],
};

const EXACT_PREFIX_GROUPS: readonly [string, string][] = [
  ['min-w-', 'min-w'],
  ['max-w-', 'max-w'],
  ['min-h-', 'min-h'],
  ['max-h-', 'max-h'],
  ['inset-x-', 'inset-x'],
  ['inset-y-', 'inset-y'],
  ['inset-', 'inset'],
  ['top-', 'top'],
  ['right-', 'right'],
  ['bottom-', 'bottom'],
  ['left-', 'left'],
  ['start-', 'start'],
  ['end-', 'end'],
  ['gap-x-', 'gap-x'],
  ['gap-y-', 'gap-y'],
  ['gap-', 'gap'],
  ['space-x-', 'space-x'],
  ['space-y-', 'space-y'],
  ['px-', 'px'],
  ['py-', 'py'],
  ['ps-', 'ps'],
  ['pe-', 'pe'],
  ['pt-', 'pt'],
  ['pr-', 'pr'],
  ['pb-', 'pb'],
  ['pl-', 'pl'],
  ['p-', 'p'],
  ['mx-', 'mx'],
  ['my-', 'my'],
  ['ms-', 'ms'],
  ['me-', 'me'],
  ['mt-', 'mt'],
  ['mr-', 'mr'],
  ['mb-', 'mb'],
  ['ml-', 'ml'],
  ['m-', 'm'],
  ['size-', 'size'],
  ['w-', 'w'],
  ['h-', 'h'],
  ['z-', 'z'],
  ['order-', 'order'],
  ['basis-', 'basis'],
  ['col-span-', 'col-span'],
  ['col-start-', 'col-start'],
  ['col-end-', 'col-end'],
  ['row-span-', 'row-span'],
  ['row-start-', 'row-start'],
  ['row-end-', 'row-end'],
  ['grid-cols-', 'grid-cols'],
  ['grid-rows-', 'grid-rows'],
  ['items-', 'items'],
  ['self-', 'self'],
  ['justify-items-', 'justify-items'],
  ['justify-self-', 'justify-self'],
  ['justify-', 'justify'],
  ['content-', 'content'],
  ['place-content-', 'place-content'],
  ['place-items-', 'place-items'],
  ['place-self-', 'place-self'],
  ['overflow-x-', 'overflow-x'],
  ['overflow-y-', 'overflow-y'],
  ['overflow-', 'overflow'],
  ['rounded-tl-', 'rounded-tl'],
  ['rounded-tr-', 'rounded-tr'],
  ['rounded-br-', 'rounded-br'],
  ['rounded-bl-', 'rounded-bl'],
  ['rounded-t-', 'rounded-t'],
  ['rounded-r-', 'rounded-r'],
  ['rounded-b-', 'rounded-b'],
  ['rounded-l-', 'rounded-l'],
  ['rounded-', 'rounded'],
  ['bg-', 'bg'],
  ['opacity-', 'opacity'],
  ['leading-', 'leading'],
  ['tracking-', 'tracking'],
  ['duration-', 'duration'],
  ['delay-', 'delay'],
  ['ease-', 'ease'],
  ['transition-', 'transition'],
  ['animate-', 'animate'],
  ['scale-x-', 'scale-x'],
  ['scale-y-', 'scale-y'],
  ['scale-', 'scale'],
  ['rotate-', 'rotate'],
  ['translate-x-', 'translate-x'],
  ['translate-y-', 'translate-y'],
  ['skew-x-', 'skew-x'],
  ['skew-y-', 'skew-y'],
  ['origin-', 'origin'],
  ['cursor-', 'cursor'],
  ['select-', 'select'],
  ['resize-', 'resize'],
  ['object-', 'object'],
  ['aspect-', 'aspect'],
  ['outline-offset-', 'outline-offset'],
  ['ring-offset-', 'ring-offset'],
  ['ring-', 'ring'],
  ['stroke-', 'stroke'],
  ['fill-', 'fill'],
  ['shrink-', 'shrink'],
  ['grow-', 'grow'],
  ['flex-', 'flex-prop'],
  ['divide-x-', 'divide-x'],
  ['divide-y-', 'divide-y'],
  ['divide-', 'divide-color'],
  ['underline-offset-', 'underline-offset'],
  ['decoration-', 'decoration'],
  ['indent-', 'indent'],
  ['accent-', 'accent'],
  ['caret-', 'caret'],
  ['scroll-m-', 'scroll-m'],
  ['scroll-p-', 'scroll-p'],
];

/** Split modifiers respecting bracketed arbitrary variants like `[&_svg]:h-4`. */
function splitModifiers(token: string): { modifiers: string[]; body: string } {
  const modifiers: string[] = [];
  let current = '';
  let bracketDepth = 0;

  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i]!;
    if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;

    if (ch === ':' && bracketDepth === 0) {
      if (current) modifiers.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  return { modifiers, body: current };
}

function isArbitraryLength(val: string): boolean {
  return /^\[\d+(\.\d+)?(px|rem|em|%|vw|vh|ch|vmin|vmax)\]$/.test(val);
}

function resolveGroup(utility: string, customGroups?: Record<string, string>): string | null {
  if (customGroups) {
    for (const [prefix, grp] of Object.entries(customGroups)) {
      if (utility === prefix || utility.startsWith(prefix)) return grp;
    }
  }

  if (DISPLAY_UTILITIES.has(utility)) return 'display';
  if (POSITION_UTILITIES.has(utility)) return 'position';
  if (VISIBILITY_UTILITIES.has(utility)) return 'visibility';
  if (FONT_STYLE_SET.has(utility)) return 'font-style';
  if (TRUNCATE_SET.has(utility)) return 'text-overflow';
  if (DECORATION_SET.has(utility)) return 'text-decoration';
  if (CASE_SET.has(utility)) return 'text-transform';
  if (POINTER_SET.has(utility)) return 'pointer-events';
  if (SR_SET.has(utility)) return 'sr';
  if (ANTIALIAS_SET.has(utility)) return 'font-smoothing';
  if (utility === 'rounded') return 'rounded';
  if (utility === 'shadow') return 'shadow';
  if (utility === 'blur') return 'blur';
  if (utility === 'border') return 'border-w';
  if (utility === 'transition') return 'transition';
  if (utility === 'shrink') return 'shrink';
  if (utility === 'grow') return 'grow';
  if (utility === 'ring') return 'ring';
  if (utility === 'outline' || utility === 'outline-none') return 'outline';

  if (utility.startsWith('text-')) {
    const rest = utility.slice(5);
    if (TEXT_SIZE_SET.has(rest) || isArbitraryLength(rest) || /^\[length:/.test(rest)) {
      return 'font-size';
    }
    if (TEXT_ALIGN_SET.has(rest)) return 'text-align';
    if (TEXT_WRAP_SET.has(rest)) return 'text-wrap';
    return 'text-color';
  }

  if (utility.startsWith('font-')) {
    const rest = utility.slice(5);
    if (FONT_WEIGHT_SET.has(rest) || /^\[\d+\]$/.test(rest)) return 'font-weight';
    return 'font-family';
  }

  if (utility.startsWith('border-')) {
    const rest = utility.slice(7);
    if (BORDER_STYLE_SET.has(rest)) return 'border-style';
    if (/^(t|r|b|l|x|y)$/.test(rest)) return `border-${rest}-w`;
    if (/^(t|r|b|l|x|y)-(\d+|\[.+\])$/.test(rest)) {
      return `border-${rest[0]}-w`;
    }
    if (/^\d+$/.test(rest) || isArbitraryLength(rest)) return 'border-w';
    if (/^(t|r|b|l|x|y)-/.test(rest)) return `border-${rest[0]}-color`;
    return 'border-color';
  }

  if (utility.startsWith('shadow-')) {
    const rest = utility.slice(7);
    if (SHADOW_SIZE_SET.has(rest)) return 'shadow';
    return 'shadow-color';
  }

  if (utility.startsWith('blur-')) {
    const rest = utility.slice(5);
    if (BLUR_SIZE_SET.has(rest) || isArbitraryLength(rest)) return 'blur';
    return 'blur';
  }

  if (utility.startsWith('flex-')) {
    const rest = utility.slice(5);
    if (FLEX_DIR_SET.has(rest)) return 'flex-direction';
    if (FLEX_WRAP_SET.has(rest)) return 'flex-wrap';
    return 'flex-prop';
  }

  if (utility.startsWith('whitespace-')) {
    const rest = utility.slice(11);
    if (WHITESPACE_SET.has(rest)) return 'whitespace';
  }

  if (utility.startsWith('break-')) {
    const rest = utility.slice(6);
    if (BREAK_SET.has(rest)) return 'word-break';
  }

  for (let i = 0; i < EXACT_PREFIX_GROUPS.length; i += 1) {
    const [prefix, group] = EXACT_PREFIX_GROUPS[i]!;
    if (utility.startsWith(prefix)) return group;
  }

  return null;
}

export function parseUtilityToken(
  raw: string,
  customGroups?: Record<string, string>
): ParsedUtilityToken {
  const { modifiers, body } = splitModifiers(raw);
  const important = body.startsWith('!');
  const withoutImportant = important ? body.slice(1) : body;
  const negative = withoutImportant.startsWith('-');
  const utility = negative ? withoutImportant.slice(1) : withoutImportant;
  const sortedMods = [...modifiers].sort();
  const modifierKey = `${sortedMods.join(':')}${important ? '!' : ''}`;
  const group = resolveGroup(utility, customGroups);

  return {
    raw,
    modifiers,
    modifierKey,
    important,
    negative,
    utility,
    group,
  };
}

export function createStyleMerger(config: StyleMergerConfig = {}) {
  const conflictMap: Record<string, readonly string[]> = {
    ...DEFAULT_CONFLICT_MAP,
    ...(config.conflicts ?? {}),
  };

  function resolveWithReport(...inputs: ClassValue[]): ClassConflictReport {
    const input = cx(...inputs);
    if (!input) {
      return { input: '', output: '', tokens: [], conflicts: [], removedCount: 0 };
    }

    const rawTokens = input.split(/\s+/).filter(Boolean);
    const tokens = rawTokens.map((t) => parseUtilityToken(t, config.customGroups));

    const kept = new Array<boolean>(tokens.length).fill(true);
    const seenGroups = new Map<string, string>();
    const overriddenByWinner = new Map<string, { group: string; modifierKey: string; winner: string; overridden: string[] }>();

    for (let i = tokens.length - 1; i >= 0; i -= 1) {
      const tok = tokens[i]!;
      if (!tok.group) {
        const literalKey = `lit:${tok.modifierKey}:${tok.raw}`;
        if (seenGroups.has(literalKey)) {
          kept[i] = false;
        } else {
          seenGroups.set(literalKey, tok.raw);
        }
        continue;
      }

      const key = `${tok.modifierKey}::${tok.group}`;
      if (seenGroups.has(key)) {
        kept[i] = false;
        const winner = seenGroups.get(key)!;
        const rec = overriddenByWinner.get(key) ?? {
          group: tok.group,
          modifierKey: tok.modifierKey,
          winner,
          overridden: [],
        };
        rec.overridden.unshift(tok.raw);
        overriddenByWinner.set(key, rec);
        continue;
      }

      seenGroups.set(key, tok.raw);

      const childGroups = conflictMap[tok.group];
      if (childGroups) {
        for (let c = 0; c < childGroups.length; c += 1) {
          const childKey = `${tok.modifierKey}::${childGroups[c]}`;
          if (!seenGroups.has(childKey)) {
            seenGroups.set(childKey, tok.raw);
          }
        }
      }
    }

    const result: string[] = [];
    let removedCount = 0;
    for (let i = 0; i < tokens.length; i += 1) {
      if (kept[i]) result.push(tokens[i]!.raw);
      else removedCount += 1;
    }

    return {
      input,
      output: result.join(' '),
      tokens,
      conflicts: Array.from(overriddenByWinner.values()),
      removedCount,
    };
  }

  return {
    merge: (...inputs: ClassValue[]) => resolveWithReport(...inputs).output,
    inspect: resolveWithReport,
  };
}

const defaultMerger = createStyleMerger();

/** Merge class names and resolve conflicting utility classes (last write wins). */
export function mergeClasses(...inputs: ClassValue[]): string {
  return defaultMerger.merge(...inputs);
}

/** Return detailed conflict resolution metadata for Design System Studio & debugging. */
export function inspectClassConflicts(...inputs: ClassValue[]): ClassConflictReport {
  return defaultMerger.inspect(...inputs);
}

export const twMerge = mergeClasses;
