import {
  DEFAULT_PRIMARY_DOMAIN,
  RESERVED_PLATFORM_PREFIXES,
  RESERVED_PROJECT_SLUGS,
  type DnsAdapterDescriptor,
  type HostingAdapterDescriptor,
  type ProjectRouteResolution,
  type ValdevraProject,
} from './types.js';

export const DNS_ADAPTER_REGISTRY: readonly DnsAdapterDescriptor[] = [
  {
    id: 'manual',
    name: 'Manual DNS',
    description: 'Configure A, CNAME, and TXT verification records directly with any registrar.',
    supportedRecords: ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV'],
    supportsAutoVerification: false,
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare DNS',
    description: 'Edge DNS management with proxy support, CAA rules, and rapid propagation checks.',
    supportedRecords: ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV'],
    supportsAutoVerification: true,
  },
  {
    id: 'route53',
    name: 'Amazon Route 53',
    description: 'AWS hosted zone synchronization and health-checked alias routing.',
    supportedRecords: ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV'],
    supportsAutoVerification: true,
  },
  {
    id: 'digitalocean',
    name: 'DigitalOcean DNS',
    description: 'Managed domain zones integrated with Droplets and App Platform targets.',
    supportedRecords: ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV'],
    supportsAutoVerification: true,
  },
];

export const HOSTING_ADAPTER_REGISTRY: readonly HostingAdapterDescriptor[] = [
  {
    id: 'valdevra-cloud',
    name: 'Valdevra Runtime',
    description: 'Integrated single-cluster Node.js runtime serving Studio and isolated project contexts.',
    supportsRollback: true,
    supportsZeroDowntime: true,
  },
  {
    id: 'container',
    name: 'Container Hosting',
    description: 'OCI container deployments with isolated environment configuration and health probes.',
    supportsRollback: true,
    supportsZeroDowntime: true,
  },
  {
    id: 'vps',
    name: 'Dedicated VPS',
    description: 'Self-managed Linux server target with reverse-proxy TLS termination.',
    supportsRollback: true,
    supportsZeroDowntime: false,
  },
  {
    id: 'edge',
    name: 'Edge Runtime',
    description: 'Web-standard fetch adapter deployment for globally distributed read workloads.',
    supportsRollback: true,
    supportsZeroDowntime: true,
  },
];

export function normalizeProjectSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 64);
}

export function normalizeHostname(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
}

export function normalizePath(raw: string | undefined | null): string {
  const cleaned = (raw || '/').trim().split('?')[0]?.split('#')[0] || '/';
  const withSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  if (withSlash.length > 1 && withSlash.endsWith('/')) {
    return withSlash.replace(/\/+$/, '') || '/';
  }
  return withSlash;
}

export function isReservedPlatformPath(pathname: string): boolean {
  const norm = normalizePath(pathname);
  return RESERVED_PLATFORM_PREFIXES.some(
    (prefix) => norm === prefix || norm.startsWith(`${prefix}/`) || (prefix.startsWith('/@') && norm.startsWith(prefix))
  );
}

export function validateProjectSlug(
  rawSlug: string,
  existingProjects: readonly ValdevraProject[] = [],
  ignoreProjectId?: string
): { valid: boolean; slug: string; error?: string } {
  const slug = normalizeProjectSlug(rawSlug);
  if (!slug || slug.length < 2) {
    return { valid: false, slug, error: 'Project slug must be at least 2 characters (letters, numbers, hyphens).' };
  }
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug)) {
    return { valid: false, slug, error: 'Project slug must start and end with a letter or number.' };
  }
  if (RESERVED_PROJECT_SLUGS.has(slug)) {
    return {
      valid: false,
      slug,
      error: `Slug "${slug}" is reserved by ValdevraCMS Studio and cannot be claimed by a project.`,
    };
  }
  const conflict = existingProjects.find((p) => p.slug === slug && p.id !== ignoreProjectId);
  if (conflict) {
    return {
      valid: false,
      slug,
      error: `Slug "${slug}" is already used by project "${conflict.name}".`,
    };
  }
  return { valid: true, slug };
}

export function buildProjectPublicUrl(
  project: ValdevraProject,
  primaryRootDomain: string = DEFAULT_PRIMARY_DOMAIN
): string {
  const rootDomain = normalizeHostname(primaryRootDomain) || DEFAULT_PRIMARY_DOMAIN;
  if (project.isRootProject) {
    return '/';
  }
  if (project.domainStrategy === 'path') {
    return `/${project.slug}`;
  }
  if (project.domainStrategy === 'custom' && project.primaryDomain) {
    return `https://${normalizeHostname(project.primaryDomain)}/`;
  }
  if (project.domainStrategy === 'subdomain') {
    const host = normalizeHostname(project.primaryDomain) || `${project.slug}.${rootDomain}`;
    return `https://${host}/`;
  }
  return `/${project.slug}`;
}

export function getProjectScopedCacheKey(projectId: string, key: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `proj:${safeId}:${key}`;
}

export function getProjectScopedStoragePath(projectId: string, relativePath: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleaned = relativePath
    .replace(/\\/g, '/')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/');
  return cleaned ? `projects/${safeId}/${cleaned}` : `projects/${safeId}`;
}

/**
 * Central Project & Root-Domain Routing Precedence Resolver.
 * Priority:
 *  1. Reserved Studio administration routes (/admin, /admin/*)
 *  2. Reserved platform API & system routes (/api, /assets, /robots.txt, /sitemap.xml, etc.)
 *  3. Explicit custom or subdomain project domain mappings
 *  4. Path-based project resolution (/project-slug/...)
 *  5. Active Root Project mapping for the primary domain (/)
 *  6. Validated not-found handling
 */
export function resolveProjectRequest(input: {
  pathname: string;
  hostname?: string;
  primaryRootDomain?: string;
  projects: readonly ValdevraProject[];
  rootProjectId?: string;
}): ProjectRouteResolution {
  const normPath = normalizePath(input.pathname);
  const reqHost = normalizeHostname(input.hostname);
  const primaryDomain = normalizeHostname(input.primaryRootDomain) || DEFAULT_PRIMARY_DOMAIN;

  // 1. Reserved Studio administration routes
  if (normPath === '/admin' || normPath.startsWith('/admin/')) {
    return {
      kind: 'reserved-admin',
      projectId: null,
      projectSlug: null,
      projectPath: normPath,
    };
  }

  // 2. Reserved platform API / static asset routes
  if (isReservedPlatformPath(normPath)) {
    return {
      kind: 'reserved-api',
      projectId: null,
      projectSlug: null,
      projectPath: normPath,
    };
  }

  const activeProjects = input.projects.filter((p) => p.status !== 'archived');

  // 3. Explicit custom domain or subdomain mapping (when request host differs from primary root domain)
  if (reqHost && reqHost !== primaryDomain && reqHost !== 'localhost' && reqHost !== '127.0.0.1') {
    for (const project of activeProjects) {
      for (const dom of project.domains) {
        if (dom.strategy === 'path' || dom.strategy === 'root') continue;
        if (normalizeHostname(dom.hostname) === reqHost) {
          return {
            kind: 'domain-match',
            projectId: project.id,
            projectSlug: project.slug,
            projectPath: normPath,
            matchedHostname: dom.hostname,
            matchedStrategy: dom.strategy,
          };
        }
      }
      if (
        (project.domainStrategy === 'custom' || project.domainStrategy === 'subdomain') &&
        normalizeHostname(project.primaryDomain) === reqHost
      ) {
        return {
          kind: 'domain-match',
          projectId: project.id,
          projectSlug: project.slug,
          projectPath: normPath,
          matchedHostname: project.primaryDomain,
          matchedStrategy: project.domainStrategy,
        };
      }
    }
  }

  // 4. Path-based project resolution (domain.com/:projectSlug/...)
  const firstSegment = normPath === '/' ? '' : normPath.slice(1).split('/')[0] ?? '';
  if (firstSegment && !RESERVED_PROJECT_SLUGS.has(firstSegment)) {
    const pathProject = activeProjects.find(
      (p) => !p.isRootProject && p.slug === firstSegment && p.domainStrategy === 'path'
    );
    if (pathProject) {
      const rest = normPath.slice(1 + firstSegment.length);
      return {
        kind: 'path-project',
        projectId: pathProject.id,
        projectSlug: pathProject.slug,
        projectPath: rest ? normalizePath(rest) : '/',
        matchedStrategy: 'path',
      };
    }
  }

  // 5. Active Root Project mapping for primary domain
  const rootProject =
    (input.rootProjectId ? activeProjects.find((p) => p.id === input.rootProjectId) : undefined) ??
    activeProjects.find((p) => p.isRootProject);

  if (rootProject) {
    return {
      kind: 'root-project',
      projectId: rootProject.id,
      projectSlug: rootProject.slug,
      projectPath: normPath,
      matchedHostname: primaryDomain,
      matchedStrategy: 'root',
    };
  }

  // 6. Validated not-found handling
  return {
    kind: 'not-found',
    projectId: null,
    projectSlug: null,
    projectPath: normPath,
  };
}
