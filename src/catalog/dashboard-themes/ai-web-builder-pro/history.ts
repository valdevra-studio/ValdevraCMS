import { AI_BUILDER_MODES, type AiBuilderModeId } from './catalog';

export const AWBP_HISTORY_STORAGE_PREFIX = 'ai-web-builder-pro:history:v1:';
export const AWBP_MAX_CONVERSATIONS = 25;
export const AWBP_MAX_MESSAGES_PER_CONVERSATION = 60;

export interface StoredBuilderMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: AiBuilderModeId;
  stack?: string;
  codeSnippet?: { filename: string; language: string; code: string };
  files?: Array<{ filename: string; language: string; code: string; description?: string }>;
  checklist?: string[];
  previewCard?: { title: string; summary: string; route?: string };
}

export interface StoredBuilderConversation {
  id: string;
  title: string;
  updatedAt: string;
  mode: AiBuilderModeId;
  stack: string;
  messages: StoredBuilderMessage[];
}

const VALID_MODES = new Set<AiBuilderModeId>(AI_BUILDER_MODES.map((m) => m.id));

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bghp_[A-Za-z0-9]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi,
  /((?:api[_-]?key|secret|password|access[_-]?token)\s*[:=]\s*["']?)[^\s"',;]{8,}/gi,
];

/**
 * Redacts common secret/credential token patterns before persisting prompt text locally.
 */
export function redactBuilderText(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match, prefix?: string) => {
      if (prefix && pattern.source.startsWith('((?:api')) {
        return `${prefix}[REDACTED]`;
      }
      return '[REDACTED]';
    });
  }
  return out;
}

/**
 * Sanitizes a project identifier into a strict storage key so global Studio
 * and each independent project maintain isolated AI Builder histories.
 */
export function getConversationStorageKey(projectId: string | null | undefined): string {
  const raw = typeof projectId === 'string' ? projectId.trim() : '';
  if (!raw || raw === 'new' || raw.includes('..') || raw.includes('/') || raw.includes('\\')) {
    return `${AWBP_HISTORY_STORAGE_PREFIX}studio-global`;
  }
  const safe = raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  return `${AWBP_HISTORY_STORAGE_PREFIX}${safe || 'studio-global'}`;
}

function getSafeStorage(explicit?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) {
  if (explicit) return explicit;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidMessage(value: unknown): value is StoredBuilderMessage {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || typeof v.content !== 'string' || typeof v.timestamp !== 'string') {
    return false;
  }
  if (v.role !== 'user' && v.role !== 'assistant') return false;
  if (v.mode !== undefined && (typeof v.mode !== 'string' || !VALID_MODES.has(v.mode as StoredBuilderConversation['mode']))) {
    return false;
  }
  if (v.stack !== undefined && typeof v.stack !== 'string') return false;
  if (v.codeSnippet !== undefined) {
    const cs = v.codeSnippet as Record<string, unknown>;
    if (!cs || typeof cs.filename !== 'string' || typeof cs.language !== 'string' || typeof cs.code !== 'string') {
      return false;
    }
  }
  if (v.files !== undefined) {
    if (!Array.isArray(v.files)) return false;
    for (const f of v.files) {
      if (!f || typeof f !== 'object') return false;
      const rec = f as Record<string, unknown>;
      if (typeof rec.filename !== 'string' || typeof rec.language !== 'string' || typeof rec.code !== 'string') {
        return false;
      }
      if (rec.description !== undefined && typeof rec.description !== 'string') return false;
    }
  }
  if (v.checklist !== undefined) {
    if (!Array.isArray(v.checklist) || !v.checklist.every((item) => typeof item === 'string')) {
      return false;
    }
  }
  if (v.previewCard !== undefined) {
    const pc = v.previewCard as Record<string, unknown>;
    if (!pc || typeof pc.title !== 'string' || typeof pc.summary !== 'string') {
      return false;
    }
    if (pc.route !== undefined && typeof pc.route !== 'string') return false;
  }
  return true;
}

function isValidConversation(value: unknown): value is StoredBuilderConversation {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || typeof v.title !== 'string' || typeof v.updatedAt !== 'string') {
    return false;
  }
  if (typeof v.mode !== 'string' || !VALID_MODES.has(v.mode as StoredBuilderConversation['mode'])) {
    return false;
  }
  if (typeof v.stack !== 'string' || !Array.isArray(v.messages)) return false;
  return v.messages.every(isValidMessage);
}

export function loadBuilderConversations(
  projectId: string | null | undefined,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
): StoredBuilderConversation[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  const key = getConversationStorageKey(projectId);
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidConversation)
      .slice(0, AWBP_MAX_CONVERSATIONS)
      .map((conv) => ({
        ...conv,
        messages: conv.messages.slice(-AWBP_MAX_MESSAGES_PER_CONVERSATION),
      }));
  } catch {
    return [];
  }
}

export function saveBuilderConversations(
  projectId: string | null | undefined,
  conversations: StoredBuilderConversation[],
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  const key = getConversationStorageKey(projectId);
  const sanitized = conversations.slice(0, AWBP_MAX_CONVERSATIONS).map((conv) => ({
    ...conv,
    title: redactBuilderText(conv.title).slice(0, 80),
    messages: conv.messages.slice(-AWBP_MAX_MESSAGES_PER_CONVERSATION).map((msg) => ({
      ...msg,
      content: redactBuilderText(msg.content),
      codeSnippet: msg.codeSnippet
        ? {
            ...msg.codeSnippet,
            code: redactBuilderText(msg.codeSnippet.code),
          }
        : undefined,
      files: msg.files
        ? msg.files.slice(0, 6).map((file) => ({
            ...file,
            code: redactBuilderText(file.code),
          }))
        : undefined,
      checklist: msg.checklist
        ? msg.checklist.slice(0, 12).map((item) => redactBuilderText(item))
        : undefined,
    })),
  }));
  try {
    store.setItem(key, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or restricted-mode errors gracefully.
  }
}

export function clearBuilderConversations(
  projectId: string | null | undefined,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.removeItem(getConversationStorageKey(projectId));
  } catch {
    // Ignore storage access errors gracefully.
  }
}
