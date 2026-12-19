import type { ValdevraDiagnosticLog, ValdevraPluginLogger } from '@valdevra-cms/shared';

export type CmsLogLevel = ValdevraDiagnosticLog['level'];

export interface DiagnosticLogBufferOptions {
  maxEntries?: number;
  onRecord?: (entry: ValdevraDiagnosticLog) => void;
}

export class DiagnosticLogBuffer {
  private readonly maxEntries: number;
  private readonly onRecord?: (entry: ValdevraDiagnosticLog) => void;
  private readonly records: ValdevraDiagnosticLog[] = [];
  private seq = 0;

  constructor(options: DiagnosticLogBufferOptions = {}) {
    this.maxEntries = Math.max(10, Math.min(2000, Math.floor(options.maxEntries ?? 250)));
    this.onRecord = options.onRecord;
  }

  record(level: CmsLogLevel, source: string, message: string, details?: string): ValdevraDiagnosticLog {
    const entry: ValdevraDiagnosticLog = {
      id: `log-${++this.seq}-${Date.now()}`,
      level,
      source: source.trim() || 'core',
      message,
      ...(details !== undefined ? { details } : {}),
      timestamp: new Date().toISOString(),
    };
    this.records.unshift(entry);
    if (this.records.length > this.maxEntries) {
      this.records.length = this.maxEntries;
    }
    this.onRecord?.(entry);
    return entry;
  }

  info(source: string, message: string, details?: string): ValdevraDiagnosticLog {
    return this.record('info', source, message, details);
  }

  warn(source: string, message: string, details?: string): ValdevraDiagnosticLog {
    return this.record('warn', source, message, details);
  }

  error(source: string, message: string, details?: string): ValdevraDiagnosticLog {
    return this.record('error', source, message, details);
  }

  createLogger(source: string): ValdevraPluginLogger {
    return Object.freeze({
      info: (message: string, details?: string) => {
        this.info(source, message, details);
      },
      warn: (message: string, details?: string) => {
        this.warn(source, message, details);
      },
      error: (message: string, details?: string) => {
        this.error(source, message, details);
      },
    });
  }

  list(filter?: { level?: CmsLogLevel; source?: string; limit?: number }): ValdevraDiagnosticLog[] {
    let out = this.records;
    if (filter?.level) {
      out = out.filter((item) => item.level === filter.level);
    }
    if (filter?.source) {
      out = out.filter((item) => item.source === filter.source);
    }
    if (typeof filter?.limit === 'number' && filter.limit > 0) {
      return out.slice(0, filter.limit);
    }
    return [...out];
  }

  clear(): void {
    this.records.length = 0;
  }

  size(): number {
    return this.records.length;
  }
}

export function createCmsLogger(
  source: string,
  buffer: DiagnosticLogBuffer = new DiagnosticLogBuffer()
): ValdevraPluginLogger {
  return buffer.createLogger(source);
}
