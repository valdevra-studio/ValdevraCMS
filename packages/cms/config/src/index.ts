import {
  SUPPORTED_LOCALES,
  ValdevraValidationError,
  type ValdevraExternalApiConfig,
  type ValdevraExternalApiMethod,
  type ValdevraLocale,
  type ValdevraSiteSettings,
} from '@valdevra-cms/shared';
import {
  ExternalApiConfigSchemaZod,
  SiteSettingsSchemaZod,
  isSafeExternalApiUrl,
  isUrlAllowedByExternalApis,
  normalizeExternalApiBaseUrl,
} from '@valdevra-cms/validation';

export const DEFAULT_SITE_SETTINGS: Readonly<ValdevraSiteSettings> = Object.freeze({
  siteTitle: 'ValdevraCMS',
  tagline: 'Modular editorial publishing powered by Valdevra.js',
  defaultLocale: 'en',
  postsPerPage: 10,
  maintenanceMode: false,
  submenuLayout: 'accordion',
});

export function normalizeSiteSettings(
  partial?: Partial<ValdevraSiteSettings> | null
): ValdevraSiteSettings {
  const raw = partial ?? {};
  const candidateLocale =
    typeof raw.defaultLocale === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(raw.defaultLocale)
      ? (raw.defaultLocale as ValdevraLocale)
      : DEFAULT_SITE_SETTINGS.defaultLocale;

  const rawPostsPerPage =
    typeof raw.postsPerPage === 'number' && Number.isFinite(raw.postsPerPage)
      ? Math.round(raw.postsPerPage)
      : DEFAULT_SITE_SETTINGS.postsPerPage;

  const postsPerPage = Math.max(1, Math.min(100, rawPostsPerPage));

  const siteTitle =
    typeof raw.siteTitle === 'string' && raw.siteTitle.trim().length > 0
      ? raw.siteTitle.trim().slice(0, 120)
      : DEFAULT_SITE_SETTINGS.siteTitle;

  const tagline =
    typeof raw.tagline === 'string'
      ? raw.tagline.trim().slice(0, 240)
      : DEFAULT_SITE_SETTINGS.tagline;

  const submenuLayout =
    raw.submenuLayout === 'external' ? 'external' : 'accordion';

  return {
    siteTitle,
    tagline,
    defaultLocale: candidateLocale,
    postsPerPage,
    maintenanceMode: Boolean(raw.maintenanceMode),
    submenuLayout,
  };
}

export function validateSiteSettings(input: unknown): {
  valid: boolean;
  value?: ValdevraSiteSettings;
  issues: string[];
} {
  const parsed = SiteSettingsSchemaZod.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      issues: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    };
  }
  return {
    valid: true,
    value: parsed.data,
    issues: [],
  };
}

export interface RegisterExternalApiInput {
  id?: string;
  name: string;
  baseUrl: string;
  allowedMethods: ValdevraExternalApiMethod[];
  description?: string;
  enabled?: boolean;
  createdAt?: string;
}

export class ExternalApiRegistry {
  private readonly entries = new Map<string, ValdevraExternalApiConfig>();

  constructor(initial: ReadonlyArray<ValdevraExternalApiConfig> = []) {
    for (const item of initial) {
      this.register(item);
    }
  }

  list(): ValdevraExternalApiConfig[] {
    return [...this.entries.values()].map((item) => ({
      ...item,
      allowedMethods: [...item.allowedMethods],
    }));
  }

  getById(id: string): ValdevraExternalApiConfig | undefined {
    const found = this.entries.get(id);
    if (!found) return undefined;
    return { ...found, allowedMethods: [...found.allowedMethods] };
  }

  register(input: RegisterExternalApiInput): ValdevraExternalApiConfig {
    const id =
      input.id?.trim() ||
      `api-${input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'endpoint'}`;

    const candidate: ValdevraExternalApiConfig = {
      id,
      name: input.name?.trim() ?? '',
      baseUrl: input.baseUrl?.trim() ?? '',
      allowedMethods: [...new Set(input.allowedMethods ?? [])],
      description: input.description?.trim() || undefined,
      enabled: input.enabled ?? true,
      createdAt: input.createdAt || new Date().toISOString(),
    };

    const parsed = ExternalApiConfigSchemaZod.safeParse(candidate);
    if (!parsed.success) {
      throw new ValdevraValidationError(
        'Invalid external API configuration.',
        parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
        '@valdevra-cms/config'
      );
    }

    const normalized: ValdevraExternalApiConfig = {
      ...parsed.data,
      baseUrl: normalizeExternalApiBaseUrl(parsed.data.baseUrl),
      allowedMethods: [...parsed.data.allowedMethods],
    };

    this.entries.set(normalized.id, normalized);
    return { ...normalized, allowedMethods: [...normalized.allowedMethods] };
  }

  update(
    id: string,
    patch: Partial<Omit<RegisterExternalApiInput, 'id' | 'createdAt'>>
  ): ValdevraExternalApiConfig | undefined {
    const existing = this.entries.get(id);
    if (!existing) return undefined;
    return this.register({
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
    });
  }

  setEnabled(id: string, enabled: boolean): boolean {
    const existing = this.entries.get(id);
    if (!existing) return false;
    this.entries.set(id, { ...existing, enabled: Boolean(enabled) });
    return true;
  }

  remove(id: string): boolean {
    return this.entries.delete(id);
  }

  clear(): void {
    this.entries.clear();
  }

  isUrlAllowed(rawUrl: string): boolean {
    return isUrlAllowedByExternalApis(rawUrl, [...this.entries.values()]);
  }

  isRequestAllowed(rawUrl: string, method: string): boolean {
    if (!isSafeExternalApiUrl(rawUrl)) return false;
    const upperMethod = method.trim().toUpperCase() as ValdevraExternalApiMethod;
    let target: URL;
    try {
      target = new URL(rawUrl.trim());
    } catch {
      return false;
    }

    for (const entry of this.entries.values()) {
      if (!entry.enabled) continue;
      if (!entry.allowedMethods.includes(upperMethod)) continue;
      if (!isSafeExternalApiUrl(entry.baseUrl)) continue;
      let allowed: URL;
      try {
        allowed = new URL(entry.baseUrl);
      } catch {
        continue;
      }
      if (target.origin !== allowed.origin) continue;
      const basePath = allowed.pathname.replace(/\/+$/, '');
      if (!basePath || target.pathname === basePath || target.pathname.startsWith(`${basePath}/`)) {
        return true;
      }
    }
    return false;
  }
}

export * from './environment.js';

