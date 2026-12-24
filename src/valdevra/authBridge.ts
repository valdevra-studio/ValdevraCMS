/**
 * Framework-level bridge allowing plugins to attach active Studio session
 * Authorization headers without importing directly from src/core/*.
 */
export type StudioAuthHeaderProvider = () => Record<string, string>;

let activeProvider: StudioAuthHeaderProvider | null = null;

export function registerStudioAuthHeaderProvider(provider: StudioAuthHeaderProvider | null): void {
  activeProvider = provider;
}

export function getStudioAuthHeaders(): Record<string, string> {
  return activeProvider ? activeProvider() : {};
}
