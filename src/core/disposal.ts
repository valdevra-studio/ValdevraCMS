export type Disposer = () => void;

export interface TrackedDisposalEntry {
  id: string;
  extensionId: string;
  category:
    | 'hook'
    | 'filter'
    | 'slot'
    | 'adminMenu'
    | 'adminRoute'
    | 'publicRoute'
    | 'command'
    | 'contentType'
    | 'block'
    | 'fieldType'
    | 'settingsSchema'
    | 'service'
    | 'permission'
    | 'cssToken'
    | 'event'
    | 'cache'
    | 'timer'
    | 'job'
    | 'disposable';
  label: string;
  dispose: Disposer;
}

export class DisposalRegistry {
  private entries = new Map<string, TrackedDisposalEntry[]>();
  private seq = 0;

  track(
    extensionId: string,
    category: TrackedDisposalEntry['category'],
    label: string,
    dispose: Disposer
  ): Disposer {
    const entryId = `${extensionId}:${category}:${++this.seq}`;
    const record: TrackedDisposalEntry = {
      id: entryId,
      extensionId,
      category,
      label,
      dispose,
    };

    const list = this.entries.get(extensionId) ?? [];
    list.push(record);
    this.entries.set(extensionId, list);

    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      try {
        record.dispose();
      } finally {
        const current = this.entries.get(extensionId);
        if (current) {
          const next = current.filter((item) => item.id !== entryId);
          if (next.length === 0) {
            this.entries.delete(extensionId);
          } else {
            this.entries.set(extensionId, next);
          }
        }
      }
    };
  }

  disposeExtension(extensionId: string): number {
    const list = this.entries.get(extensionId);
    if (!list || list.length === 0) {
      return 0;
    }

    // Dispose in LIFO order for clean teardown
    const snapshot = [...list].reverse();
    this.entries.delete(extensionId);

    let disposedCount = 0;
    for (const item of snapshot) {
      try {
        item.dispose();
      } catch {
        // Isolated cleanup: individual disposer errors never halt rollback
      }
      disposedCount += 1;
    }
    return disposedCount;
  }

  getCount(extensionId?: string): number {
    if (extensionId) {
      return this.entries.get(extensionId)?.length ?? 0;
    }
    let total = 0;
    for (const list of this.entries.values()) {
      total += list.length;
    }
    return total;
  }

  listByExtension(extensionId: string): TrackedDisposalEntry[] {
    return [...(this.entries.get(extensionId) ?? [])];
  }

  clear(): void {
    for (const extensionId of [...this.entries.keys()]) {
      this.disposeExtension(extensionId);
    }
  }
}
