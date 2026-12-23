import type { AiEventEnvelope } from './contracts';

type AiEventHandler = (envelope: AiEventEnvelope) => void;

export class AiEventBus {
  private readonly listeners = new Map<string, Set<AiEventHandler>>();
  private readonly history: AiEventEnvelope[] = [];
  private readonly maxHistory: number;

  constructor(maxHistory = 200) {
    this.maxHistory = maxHistory;
  }

  on(eventType: string, handler: AiEventHandler): () => void {
    let set = this.listeners.get(eventType);
    if (!set) {
      set = new Set();
      this.listeners.set(eventType, set);
    }
    set.add(handler);
    return () => {
      const current = this.listeners.get(eventType);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) this.listeners.delete(eventType);
    };
  }

  emit(eventType: string, source: string, payload?: unknown): AiEventEnvelope {
    const envelope: AiEventEnvelope = {
      id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      type: eventType,
      timestamp: new Date().toISOString(),
      source,
      payload,
    };

    this.history.unshift(envelope);
    if (this.history.length > this.maxHistory) {
      this.history.length = this.maxHistory;
    }

    const targets = [
      ...(this.listeners.get(eventType) ?? []),
      ...(this.listeners.get('*') ?? []),
    ];

    for (const handler of targets) {
      try {
        handler(envelope);
      } catch {
        // Error-isolate individual listeners so a faulty handler never breaks platform flow
      }
    }

    return envelope;
  }

  getHistory(limit = 50): AiEventEnvelope[] {
    return this.history.slice(0, limit);
  }

  clearHistory(): void {
    this.history.length = 0;
  }

  clear(): void {
    this.listeners.clear();
    this.history.length = 0;
  }
}
