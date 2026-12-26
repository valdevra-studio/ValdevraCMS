export type ValdevraSyncEventType =
  | 'STATE_UPDATED'
  | 'THEME_CHANGED'
  | 'PLUGIN_TOGGLED'
  | 'CONTENT_SAVED';

export interface ValdevraSyncMessage {
  type: ValdevraSyncEventType;
  senderId: string;
  timestamp: number;
  detail?: string;
  projectId?: string | null;
}

const CHANNEL_NAME = 'cmsvaldevra-live-sync';

export class CrossTabSync {
  private channel: BroadcastChannel | null = null;
  private readonly tabId: string;
  private listeners = new Set<(msg: ValdevraSyncMessage) => void>();

  constructor() {
    this.tabId = `tab-${Math.random().toString(36).slice(2, 10)}`;
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<ValdevraSyncMessage>) => {
        const msg = event.data;
        if (!msg || msg.senderId === this.tabId) return;
        for (const listener of this.listeners) {
          listener(msg);
        }
      };
    }
  }

  publish(type: ValdevraSyncEventType, detail?: string, projectId?: string | null): void {
    if (!this.channel) return;
    const msg: ValdevraSyncMessage = {
      type,
      senderId: this.tabId,
      timestamp: Date.now(),
      detail,
      projectId: projectId ?? null,
    };
    this.channel.postMessage(msg);
  }

  subscribe(listener: (msg: ValdevraSyncMessage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  close(): void {
    this.listeners.clear();
    this.channel?.close();
    this.channel = null;
  }
}
