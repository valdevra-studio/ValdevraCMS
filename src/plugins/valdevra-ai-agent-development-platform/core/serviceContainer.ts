interface RegisteredServiceEntry {
  key: string;
  ownerModuleId: string;
  implementation: unknown;
}

export class AiServiceContainer {
  private readonly services = new Map<string, RegisteredServiceEntry>();

  register<T>(ownerModuleId: string, key: string, implementation: T): void {
    const existing = this.services.get(key);
    if (existing && existing.ownerModuleId !== ownerModuleId) {
      throw new Error(
        `Service "${key}" is already registered by module "${existing.ownerModuleId}".`
      );
    }
    this.services.set(key, { key, ownerModuleId, implementation });
  }

  get<T>(key: string): T | undefined {
    const entry = this.services.get(key);
    return entry ? (entry.implementation as T) : undefined;
  }

  has(key: string): boolean {
    return this.services.has(key);
  }

  listKeys(): string[] {
    return Array.from(this.services.keys()).sort();
  }

  listByOwner(ownerModuleId: string): string[] {
    return Array.from(this.services.values())
      .filter((entry) => entry.ownerModuleId === ownerModuleId)
      .map((entry) => entry.key);
  }

  disposeOwner(ownerModuleId: string): string[] {
    const removed: string[] = [];
    for (const [key, entry] of this.services.entries()) {
      if (entry.ownerModuleId === ownerModuleId) {
        this.services.delete(key);
        removed.push(key);
      }
    }
    return removed;
  }

  clear(): void {
    this.services.clear();
  }
}
