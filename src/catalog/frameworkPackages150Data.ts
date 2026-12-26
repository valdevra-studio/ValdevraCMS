import { API_VERSION } from '@cmsvaldevra/sdk';

export type PackageCategoryId =
  | 'foundation'
  | 'ui'
  | 'content'
  | 'identity'
  | 'data'
  | 'api'
  | 'communication'
  | 'ecommerce'
  | 'business'
  | 'media'
  | 'search-seo'
  | 'security'
  | 'analytics'
  | 'i18n';

export interface PackageCategoryMeta {
  id: PackageCategoryId;
  code: string;
  name: string;
  description: string;
  icon: string;
}

export type PackageDevStatus =
  | 'NOT_STARTED'
  | 'AUDITING'
  | 'SPECIFICATION_READY'
  | 'DEVELOPMENT'
  | 'TESTING'
  | 'VALIDATION_FAILED'
  | 'VALIDATED'
  | 'READY_FOR_RELEASE'
  | 'RELEASED'
  | 'MAINTENANCE'
  | 'DEPRECATED';

export type AuditClassification =
  | 'reusable-exists'
  | 'partial-extend'
  | 'missing-build'
  | 'native-framework';

export interface PackageConfigField {
  key: string;
  label: string;
  type: 'string' | 'boolean' | 'number' | 'select' | 'secret';
  defaultValue: string | boolean | number;
  required?: boolean;
  options?: readonly string[];
  description: string;
}

export interface PackageVerificationTask {
  id: string;
  label: string;
  done: boolean;
}

export interface PackageChangelogEntry {
  version: string;
  date: string;
  summary: string;
}

export interface RegistryPackageSpec {
  ordinal: number;
  id: string;
  name: string;
  category: PackageCategoryId;
  description: string;
  version: string;
  publisher: string;
  license: string;
  icon: string;
  devStatus: PackageDevStatus;
  auditClassification: AuditClassification;
  existingOverlapNote?: string;
  frameworkRange: string;
  sdkApiVersion: string;
  requiredDeps: readonly string[];
  optionalDeps: readonly string[];
  permissions: readonly string[];
  capabilities: readonly string[];
  services: readonly string[];
  events: readonly string[];
  routes: readonly string[];
  features: readonly string[];
  configFields: readonly PackageConfigField[];
  requiresApprovalOnInstall?: boolean;
  requiresApprovalReason?: string;
  documentationSummary: string;
  changelog: readonly PackageChangelogEntry[];
  tasks: readonly PackageVerificationTask[];
  hasExecutableRuntime: boolean;
  checksum: string;
  signatureVerified: boolean;
  updatedAt: string;
}

export const PACKAGE_CATEGORIES: readonly PackageCategoryMeta[] = [
  { id: 'foundation', code: 'A', name: 'Application Foundation', description: 'Core services, config, modules, lifecycle, feature flags, events, health, permissions, and profiles.', icon: 'Layers' },
  { id: 'ui', code: 'B', name: 'Native UI Components', description: 'Accessible native Valdevra.js UI primitives, editors, tables, calendars, galleries, charts, and tokens.', icon: 'LayoutGrid' },
  { id: 'content', code: 'C', name: 'Content & Publishing', description: 'Structured content, page/block builders, blogs, articles, taxonomies, versioning, and workflows.', icon: 'FileText' },
  { id: 'identity', code: 'D', name: 'Identity & Access', description: 'Users, registration, sessions, password recovery, 2FA, OAuth, RBAC, teams, and multi-tenancy.', icon: 'KeyRound' },
  { id: 'data', code: 'E', name: 'Database & Data', description: 'Schema design, admin, import/export, query builder, validation, backups, migrations, and reporting.', icon: 'Database' },
  { id: 'api', code: 'F', name: 'APIs & Integrations', description: 'REST, GraphQL, OpenAPI, webhooks, connectors, keys, rate limits, validation, and transforms.', icon: 'Webhook' },
  { id: 'communication', code: 'G', name: 'Communication', description: 'Email, templates, SMS, push, in-app notifications, realtime messaging, chat, video, and automation.', icon: 'MessageSquare' },
  { id: 'ecommerce', code: 'H', name: 'E-commerce', description: 'Store core, catalog, variants, cart, checkout, payments, orders, inventory, shipping, and coupons.', icon: 'ShoppingBag' },
  { id: 'business', code: 'I', name: 'Business Applications', description: 'CRM, customers, leads, projects, tasks, workflows, bookings, appointments, invoices, and billing.', icon: 'Store' },
  { id: 'media', code: 'J', name: 'Files & Media', description: 'Files, documents, image/video/audio processing, conversion, PDFs, optimization, cloud storage, DAM.', icon: 'Image' },
  { id: 'search-seo', code: 'K', name: 'Search & SEO', description: 'Search engine, full-text, facets, SEO metadata, sitemaps, JSON-LD, redirects, and discovery.', icon: 'SearchCheck' },
  { id: 'security', code: 'L', name: 'Security & Compliance', description: 'Security dashboard, audit trail, secrets, file ACLs, sessions, privacy, consent, retention, recovery.', icon: 'ShieldCheck' },
  { id: 'analytics', code: 'M', name: 'Analytics & Monitoring', description: 'App/user analytics, event tracking, performance, errors, health, BI, reporting, telemetry, activity.', icon: 'BarChart3' },
  { id: 'i18n', code: 'N', name: 'i18n & Accessibility', description: 'Translations, multilingual content, locales, currency, timezones, a11y tools, RTL, formatting, audits.', icon: 'Globe' },
];

type RawPkg = [
  number, // ordinal 1..150
  string, // id
  string, // name
  PackageCategoryId,
  string, // description
  readonly string[], // features (4-6 key capabilities)
  readonly string[], // requiredDeps
  readonly string[], // optionalDeps
  readonly string[], // permissions
  AuditClassification,
  string?, // existingOverlapNote
];

const RAW_150_SPECS: readonly RawPkg[] = [
  // A — Application Foundation (001–010)
  [1, 'app-core-services', 'Application Core Services', 'foundation', 'Central application service facade, DI discovery, scoped instances, health checks, and diagnostics.', ['Service facade', 'Scoped DI registration', 'Service discovery', 'Health checks', 'Diagnostics'], [], ['app-health-manager'], ['services:register', 'services:consume'], 'partial-extend', 'Extends existing SDK service container'],
  [2, 'app-configuration', 'Application Configuration', 'foundation', 'Typed application settings registry, profiles, versioning, safe migrations, import/export, and validation.', ['Typed settings registry', 'Configuration profiles', 'Versioned history', 'Import/export JSON', 'Secret references'], [], [], ['settings:read', 'settings:write'], 'partial-extend', 'Complements @valdevra-cms/config'],
  [3, 'app-module-manager', 'Application Module Manager', 'foundation', 'Discover, validate, configure, and toggle optional application modules via dependency graphs.', ['Module manifests', 'DAG validation', 'Per-project activation', 'Module health', 'Install history'], ['app-core-services'], [], ['services:register', 'settings:read'], 'partial-extend', 'Reuses kernel plugin lifecycle'],
  [4, 'app-lifecycle', 'Application Lifecycle Manager', 'foundation', 'Coordinate startup/shutdown hooks, readiness/liveness checks, graceful shutdown, and recovery.', ['Startup/shutdown hooks', 'Readiness checks', 'Graceful shutdown', 'Init ordering', 'Error reporting'], ['app-core-services'], ['app-health-manager'], ['hooks:read', 'services:register'], 'native-framework', 'Builds on microkernel boot lifecycle'],
  [5, 'app-feature-flags', 'Application Feature Flags', 'foundation', 'Boolean and multivariate feature flags with role targeting, percentage rollout, and kill switches.', ['Boolean & multivariate flags', 'Role/project targeting', 'Percentage rollout', 'Kill switches', 'Audit trail'], [], ['app-event-manager'], ['settings:read', 'settings:write'], 'missing-build'],
  [6, 'app-event-manager', 'Application Event Manager', 'foundation', 'Typed application-domain event registration, scoped channels, replay, filtering, and listener diagnostics.', ['Typed event contracts', 'Scoped channels', 'Event history', 'Replay & filters', 'Listener diagnostics'], [], [], ['hooks:read', 'services:register'], 'partial-extend', 'Extends Valdevra hooks bus'],
  [7, 'app-service-registry', 'Application Service Registry', 'foundation', 'Directory of public application service contracts, version compatibility, capabilities, and deprecations.', ['Service directory', 'Contract inspector', 'Version checks', 'Deprecation notices', 'Scoped lookup'], ['app-core-services'], [], ['services:consume'], 'partial-extend', 'Wraps SDK service map'],
  [8, 'app-health-manager', 'Application Health Manager', 'foundation', 'Readiness, liveness, dependency, database, storage, and background job health diagnostics.', ['Readiness & liveness', 'Dependency checks', 'DB & storage probes', 'Error summaries', 'Alert hooks'], ['app-core-services'], ['app-event-manager'], ['services:consume', 'settings:read'], 'partial-extend', 'Integrates with Studio /health endpoint'],
  [9, 'app-permissions', 'Application Permissions Manager', 'foundation', 'Application-specific permission definitions, role mappings, resource policies, and access audits.', ['Permission definitions', 'Role matrix', 'Ownership policies', 'Policy evaluation', 'Access audit'], ['app-core-services'], [], ['settings:read', 'settings:write'], 'partial-extend', 'Extends @valdevra-cms/permissions'],
  [10, 'app-environment-profiles', 'Application Environment Profiles', 'foundation', 'Development, testing, staging, and production application config profiles with safe promotion.', ['Dev/Test/Stage/Prod profiles', 'Profile comparison', 'Safe promotion', 'Secret refs', 'Typed validation'], ['app-configuration'], [], ['settings:read', 'settings:write'], 'partial-extend', 'Aligns with Studio environment settings'],

  // B — Native UI Components (011–030)
  [11, 'ui-component-library', 'UI Component Extensions', 'ui', 'Reusable native Valdevra.js buttons, badges, avatars, cards, tooltips, progress, and empty states.', ['Buttons & controls', 'Status badges & avatars', 'Tooltips & progress', 'Empty & loading states', 'Theme tokens'], [], ['design-system-manager'], ['ui:slots'], 'reusable-exists', 'Overlaps valdevra-ui-studio'],
  [12, 'responsive-layout', 'Responsive Layout Components', 'ui', 'Responsive grids, split panels, sidebar shells, breakpoint containers, and layout persistence.', ['Responsive grids', 'Split panels', 'Sidebar shells', 'Breakpoint containers', 'Mobile reflow'], [], ['ui-component-library'], ['ui:slots'], 'partial-extend', 'Complements native layout styles'],
  [13, 'navigation-components', 'Advanced Navigation', 'ui', 'Nested menus, breadcrumbs, mega menus, mobile drawers, active indicators, and nav search.', ['Nested menus', 'Breadcrumbs', 'Mega menus', 'Permission-aware nav', 'Searchable links'], ['ui-component-library'], [], ['ui:menus', 'ui:slots'], 'partial-extend', 'Extends @valdevra-cms/navigation'],
  [14, 'dashboard-components', 'Dashboard Widgets', 'ui', 'KPI cards, summary tiles, activity feeds, task summaries, configurable widget grids, and refresh.', ['KPI cards', 'Activity feeds', 'Configurable grids', 'Widget permissions', 'Auto refresh'], ['ui-component-library'], ['chart-data-visualization'], ['ui:slots'], 'reusable-exists', 'Extends Admin dashboard widget slots'],
  [15, 'advanced-data-tables', 'Advanced Data Tables', 'ui', 'Sortable, filterable, paginated, resizable tables with row selection, bulk actions, and CSV export.', ['Sorting & filtering', 'Pagination', 'Column resize/visibility', 'Row selection & bulk', 'Export CSV/JSON'], ['ui-component-library'], ['data-import-export'], ['ui:slots'], 'missing-build'],
  [16, 'advanced-form-components', 'Advanced Form Controls', 'ui', 'Selectors, multi-select, async autocomplete, date/time, conditional and repeatable field groups.', ['Multi-select & autocomplete', 'Conditional fields', 'Repeatable groups', 'Validation feedback', 'Accessible errors'], ['ui-component-library'], ['data-validation-manager'], ['ui:slots'], 'reusable-exists', 'Overlaps valdevra-form-builder'],
  [17, 'modal-dialog-manager', 'Modal and Dialog Manager', 'ui', 'Modals, confirmation/alert dialogs, drawers, focus trapping, Escape handling, and scroll locking.', ['Modals & drawers', 'Confirm/alert dialogs', 'Focus trapping', 'Nested policies', 'ARIA semantics'], ['ui-component-library'], [], ['ui:slots', 'ui:notify'], 'missing-build'],
  [18, 'notification-toast', 'Notification and Toast System', 'ui', 'Accessible toast queues, severity states, durations, persistent notices, actions, and grouping.', ['Success/error/warn/info', 'Toast queue', 'Action buttons', 'Grouping', 'ARIA live announcements'], ['ui-component-library'], [], ['ui:notify'], 'partial-extend', 'Extends runtime toast bridge'],
  [19, 'dropdown-context-menus', 'Dropdown and Context Menus', 'ui', 'Keyboard-navigable dropdown and nested context menus with collision handling and shortcuts.', ['Dropdown menus', 'Context menus', 'Nested submenus', 'Keyboard navigation', 'Collision handling'], ['ui-component-library'], [], ['ui:slots'], 'missing-build'],
  [20, 'tabs-accordions', 'Tabs and Accordion Components', 'ui', 'Horizontal/vertical/nested tabs, lazy panels, accessible accordions, and persisted selections.', ['Horizontal & vertical tabs', 'Lazy panels', 'Accordion groups', 'Keyboard navigation', 'Persisted state'], ['ui-component-library'], [], ['ui:slots'], 'reusable-exists', 'Overlaps valdevra-faq-accordion'],
  [21, 'advanced-search-ui', 'Advanced Search Interface', 'ui', 'Search bar with suggestions, autocomplete, history, faceted filters, highlighting, and shortcuts.', ['Suggestions & autocomplete', 'Search history', 'Filter controls', 'Highlighting', 'Keyboard shortcuts'], ['ui-component-library'], ['application-search-engine'], ['ui:slots'], 'missing-build'],
  [22, 'drag-drop-interface', 'Drag and Drop Interface', 'ui', 'Sortable lists, reorderable cards, grid zones, multi-item moves, touch, and keyboard alternatives.', ['Sortable lists', 'Reorderable grids', 'Drop zone validation', 'Touch support', 'Keyboard reorder'], ['ui-component-library'], [], ['ui:slots'], 'missing-build'],
  [23, 'rich-text-editor', 'Rich Text Editor', 'ui', 'Structured rich formatting toolbar, tables, links, images, embeds, undo/redo, and paste sanitization.', ['Formatting toolbar', 'Tables & embeds', 'Undo/redo stack', 'Paste sanitization', 'Structured output'], ['ui-component-library'], ['file-management-engine'], ['ui:slots'], 'missing-build'],
  [24, 'markdown-editor', 'Markdown Editor', 'ui', 'Split Markdown editor with live sanitized preview, syntax highlighting, tables, and import/export.', ['Live split preview', 'Toolbar & shortcuts', 'Table support', 'Import/export', 'Sanitized rendering'], ['ui-component-library'], [], ['ui:slots'], 'missing-build'],
  [25, 'code-editor-components', 'Code Editor Components', 'ui', 'Syntax-highlighted code editor with line numbers, search/replace, diagnostics, and diff viewer.', ['Line numbers', 'Search & replace', 'Inline diagnostics', 'Read-only & diff view', 'Valdevra.js integration'], ['ui-component-library'], [], ['ui:slots'], 'missing-build'],
  [26, 'calendar-date-picker', 'Calendar Components', 'ui', 'Date and range pickers with month/week/day/agenda views, event markers, locale, and timezone support.', ['Date & range picker', 'Month/week/day views', 'Agenda view', 'Locale & timezone', 'Keyboard accessible'], ['ui-component-library'], ['timezone-management'], ['ui:slots'], 'reusable-exists', 'Extends valdevra-booking-scheduler UI'],
  [27, 'file-upload-interface', 'File Upload Interface', 'ui', 'Multi-file drag/drop uploader with progress, cancel, retry, size/type checks, and previews.', ['Drag & drop zone', 'Multi-file queue', 'Progress & cancel', 'Type/size validation', 'Previews'], ['ui-component-library'], ['file-management-engine'], ['storage:write', 'ui:slots'], 'missing-build'],
  [28, 'image-gallery-components', 'Image Gallery', 'ui', 'Responsive grid and masonry gallery with lightbox, zoom, captions, lazy loading, and keyboard nav.', ['Grid & masonry', 'Lightbox & zoom', 'Captions & metadata', 'Lazy loading', 'Keyboard navigation'], ['ui-component-library'], ['digital-asset-management'], ['ui:slots'], 'missing-build'],
  [29, 'chart-data-visualization', 'Chart and Visualization Components', 'ui', 'Bar, line, area, pie, donut, scatter, and time-series charts with tooltips, legends, and data tables.', ['Bar/line/area/pie charts', 'Time-series', 'Tooltips & legends', 'Accessible table view', 'Data export'], ['ui-component-library'], [], ['ui:slots'], 'partial-extend', 'Extends valdevra-analytics-widget visuals'],
  [30, 'design-system-manager', 'Application Design System', 'ui', 'Design tokens, color systems, typography, spacing, light/dark variants, contrast checks, and export.', ['Design tokens', 'Color & typography', 'Light/dark variants', 'Contrast checks', 'Token export'], [], [], ['ui:slots', 'settings:read', 'settings:write'], 'reusable-exists', 'Overlaps valdevra-design-system-studio'],

  // C — Content & Publishing (031–040)
  [31, 'content-management-engine', 'Content Management Engine', 'content', 'Structured content entities, schemas, draft/publish lifecycle, revisions, relationships, and APIs.', ['Content schemas', 'Draft/publish lifecycle', 'Relationships', 'Editorial permissions', 'Audit history'], [], ['content-versioning'], ['content:read', 'storage:write'], 'reusable-exists', 'Core provided by @valdevra-cms/content'],
  [32, 'page-builder', 'Page Builder', 'content', 'Visual page composition with reusable sections, responsive templates, previews, and SEO metadata.', ['Visual composition', 'Reusable sections', 'Layout templates', 'Preview & drafts', 'Page SEO'], ['content-management-engine'], ['block-editor'], ['content:read', 'ui:slots'], 'partial-extend', 'Extends Core Pro block engine'],
  [33, 'block-editor', 'Block Editor', 'content', 'Reusable nested content blocks with categories, validation, templates, and safe serialization.', ['Block categories', 'Nested blocks', 'Validation', 'Templates', 'Custom block registry'], ['content-management-engine'], [], ['content:read', 'ui:slots'], 'reusable-exists', 'Core Pro block engine exists'],
  [34, 'blog-management', 'Blog Management', 'content', 'Posts, authors, categories, tags, scheduling, featured stories, RSS, SEO, and blog analytics.', ['Posts & authors', 'Categories & tags', 'Scheduling', 'RSS feed', 'SEO & analytics'], ['content-management-engine'], ['content-categories', 'tags-management'], ['content:read'], 'partial-extend', 'Extends CMS editorial content types'],
  [35, 'article-management', 'Article Management', 'content', 'Editorial articles with reviews, revisions, related links, reading time, scheduling, and metadata.', ['Editorial review', 'Related articles', 'Reading time', 'Featured images', 'SEO metadata'], ['content-management-engine'], ['content-versioning'], ['content:read'], 'partial-extend', 'Pairs with valdevra-reading-time & valdevra-author-bio'],
  [36, 'content-categories', 'Content Categories', 'content', 'Hierarchical nested categories with slugs, descriptions, images, ordering, and analytics.', ['Hierarchical trees', 'Slugs & media', 'Reordering', 'Search', 'Permissions'], ['content-management-engine'], [], ['content:read'], 'missing-build'],
  [37, 'tags-management', 'Tag Management', 'content', 'Tag creation, editing, merging, duplicate detection, suggestions, usage stats, and moderation.', ['Tag CRUD & merge', 'Duplicate detection', 'Suggestions', 'Usage stats', 'Moderation'], ['content-management-engine'], [], ['content:read'], 'missing-build'],
  [38, 'content-versioning', 'Content Versioning', 'content', 'Revision history, side-by-side diffs, restore, author logs, retention, and conflict detection.', ['Revision history', 'Diff comparison', 'Safe restore', 'Conflict detection', 'Retention'], ['content-management-engine'], [], ['content:read'], 'partial-extend', 'Extends CMS entry revisions'],
  [39, 'content-scheduling', 'Content Scheduling', 'content', 'Scheduled publish/unpublish with timezone awareness, queues, retries, and failure alerts.', ['Scheduled publish/unpublish', 'Timezone rules', 'Job queue', 'Retries', 'Failure alerts'], ['content-management-engine'], [], ['content:read', 'hooks:read'], 'partial-extend', 'Reuses @valdevra-cms/scheduler'],
  [40, 'content-approval-workflow', 'Content Approval Workflow', 'content', 'Multi-stage editorial approvals, reviewer assignment, rejection notes, and auto-scheduled release.', ['Multi-stage approvals', 'Reviewer routing', 'Revision requests', 'Approval history', 'Notifications'], ['content-management-engine'], ['in-app-notifications'], ['content:read', 'ui:notify'], 'missing-build'],

  // D — Identity & Access (041–050)
  [41, 'user-management', 'User Management Extensions', 'identity', 'User directory, profiles, status lifecycle, search, bulk actions, activity, and org membership.', ['User directory', 'Account status', 'Search & filters', 'Bulk actions', 'Activity history'], [], ['organization-teams'], ['storage:read'], 'reusable-exists', 'Extends @valdevra-cms/users & StudioAuth'],
  [42, 'user-registration', 'User Registration', 'identity', 'Registration forms, email verification, invite flows, duplicate checks, approval, and terms.', ['Registration forms', 'Email verification', 'Invite onboarding', 'Duplicate checks', 'Terms audit'], ['user-management'], ['email-communication'], ['storage:write'], 'missing-build'],
  [43, 'login-session-management', 'Login and Session Management', 'identity', 'Login views, active session inspection, revocation, expiry policies, and suspicious alerts.', ['Login UI', 'Session inspector', 'Revocation', 'Expiry policies', 'Login history'], ['user-management'], ['session-security-manager'], ['storage:read', 'storage:write'], 'partial-extend', 'Reuses StudioAuth scrypt + HMAC tokens'],
  [44, 'password-recovery', 'Password Recovery', 'identity', 'Single-use expiring recovery tokens, password policy checks, notifications, and abuse protection.', ['Single-use tokens', 'Token expiration', 'Policy validation', 'Abuse protection', 'Audit trail'], ['user-management'], ['email-communication'], ['storage:write'], 'missing-build'],
  [45, 'two-factor-authentication', 'Two-Factor Authentication', 'identity', 'Authenticator TOTP enrollment, recovery codes, backup methods, policies, and encrypted secrets.', ['TOTP enrollment', 'Recovery codes', 'Backup methods', 'Policy enforcement', 'Secret storage'], ['user-management'], ['secret-credential-manager'], ['storage:write'], 'missing-build'],
  [46, 'social-auth-connectors', 'Social Authentication Connectors', 'identity', 'OAuth/OIDC provider config, state/nonce checks, account linking, unlinking, and audit logs.', ['OAuth/OIDC adapters', 'State & nonce checks', 'Account linking', 'Scope policies', 'Auth audit'], ['user-management'], [], ['storage:write'], 'missing-build'],
  [47, 'role-management', 'Role Management', 'identity', 'Custom role CRUD, templates, hierarchy, assignments, comparisons, and delete protection.', ['Role CRUD', 'Templates', 'Assignments', 'Comparison view', 'Delete protection'], ['user-management'], [], ['settings:read', 'settings:write'], 'reusable-exists', 'Extends @valdevra-cms/permissions'],
  [48, 'permission-management', 'Permission Management', 'identity', 'Resource/action permission definitions, role mappings, policy evaluation, and simulation.', ['Resource permissions', 'Role mappings', 'Policy evaluator', 'Policy simulator', 'Access audit'], ['role-management'], [], ['settings:read', 'settings:write'], 'reusable-exists', 'Extends @valdevra-cms/permissions'],
  [49, 'organization-teams', 'Organization and Teams', 'identity', 'Organizations, nested teams, invitations, team roles, ownership transfers, and activity feeds.', ['Organizations & teams', 'Invitations', 'Team roles', 'Ownership transfer', 'Activity feed'], ['user-management'], [], ['storage:read', 'storage:write'], 'missing-build'],
  [50, 'multi-tenant-app-tools', 'Multi-Tenant Application Tools', 'identity', 'Tenant registration, resolution, scoped data access, quotas, isolation checks, and lifecycle.', ['Tenant registry', 'Tenant scoping', 'Isolation checks', 'Usage limits', 'Lifecycle audit'], ['organization-teams', 'permission-management'], [], ['storage:read', 'storage:write'], 'partial-extend', 'Aligns with @valdevra-cms/projects'],

  // E — Database & Data Management (051–060)
  [51, 'database-schema-designer', 'Database Schema Designer', 'data', 'Visual schema modeling for tables, fields, relations, indexes, constraints, and migration previews.', ['Visual tables/fields', 'Relations & indexes', 'Constraints', 'Diff comparison', 'Migration preview'], [], ['database-migration-manager'], ['storage:read', 'storage:write'], 'missing-build'],
  [52, 'database-admin-interface', 'Database Administration Interface', 'data', 'Connection status, schema browsing, health checks, query diagnostics, and migration inspection.', ['Connection status', 'Schema browser', 'Health diagnostics', 'Index inspector', 'Migration status'], [], [], ['storage:read'], 'partial-extend', 'Pairs with valdevra-multi-database'],
  [53, 'data-import-export', 'Data Import and Export', 'data', 'CSV/JSON import and export with field mapping, previews, validation, dedupe, and batch errors.', ['CSV & JSON pipelines', 'Field mapping', 'Preview & dedupe', 'Batch error report', 'Retry recovery'], [], ['data-validation-manager'], ['storage:read', 'storage:write'], 'missing-build'],
  [54, 'advanced-query-builder', 'Advanced Query Builder', 'data', 'Parameterized visual query construction with filters, sorting, joins, aggregates, and saved views.', ['Filter/sort/join builder', 'Aggregations', 'Parameterized output', 'Saved queries', 'Permissions'], ['database-admin-interface'], [], ['storage:read'], 'missing-build'],
  [55, 'data-validation-manager', 'Data Validation Manager', 'data', 'Reusable schema, conditional, and cross-field validation rules with normalized error contracts.', ['Schema rules', 'Conditional rules', 'Cross-field checks', 'Normalized errors', 'Custom rule registry'], [], [], ['services:register'], 'partial-extend', 'Built on native Valdevra validator'],
  [56, 'database-backup-manager', 'Database Backup Manager', 'data', 'Scheduled and manual DB backups with SHA-256 verification, retention, and confirmation restore.', ['Manual/scheduled backups', 'Integrity checksums', 'Retention policies', 'Restore preview', 'Failure alerts'], ['database-admin-interface'], [], ['storage:read', 'storage:write'], 'partial-extend', 'Aligns with Studio ServerBackupsPanel'],
  [57, 'database-migration-manager', 'Database Migration Manager', 'data', 'Migration discovery, version tracking, dry-run previews, execution, rollback, and compatibility.', ['Discovery & tracking', 'Dry-run previews', 'Execution & rollback', 'Failure recovery', 'History'], ['database-admin-interface'], [], ['storage:read', 'storage:write'], 'partial-extend', 'Complements valdevra-db-postgres / firestore'],
  [58, 'data-relationship-manager', 'Data Relationship Manager', 'data', 'Model 1:1, 1:N, and N:N relationships with referential integrity, delete rules, and visualization.', ['1:1, 1:N, N:N relations', 'Integrity checks', 'Delete policies', 'Visual graph', 'Dependency check'], ['database-schema-designer'], [], ['storage:read'], 'missing-build'],
  [59, 'data-synchronization', 'Data Synchronization', 'data', 'Source/destination mapping, incremental sync schedules, conflict policies, retries, and logs.', ['Field mapping', 'Incremental sync', 'Conflict policies', 'Retry handling', 'Sync logs'], ['data-import-export'], [], ['storage:read', 'storage:write'], 'partial-extend', 'Aligns with Multi-DB dry-run sync'],
  [60, 'data-reporting-engine', 'Data Reporting Engine', 'data', 'Reusable report definitions, aggregations, grouping, scheduling, exports, and saved reports.', ['Report builder', 'Aggregations & grouping', 'Scheduled runs', 'CSV/JSON export', 'Permissions'], ['advanced-query-builder'], ['chart-data-visualization'], ['storage:read'], 'missing-build'],

  // F — APIs & Integrations (061–070)
  [61, 'rest-api-builder', 'REST API Builder', 'api', 'Declarative endpoint definitions, schemas, auth policies, pagination, filtering, and versioning.', ['Endpoint definitions', 'Request/response schemas', 'Pagination & filter', 'Auth policies', 'Versioning'], [], ['api-request-validation'], ['routes:admin', 'services:register'], 'partial-extend', 'Extends @valdevra-cms/api'],
  [62, 'graphql-app-tools', 'GraphQL Application Tools', 'api', 'Typed schema extensions, resolvers, mutations, query complexity limits, and normalized errors.', ['Schema extensions', 'Typed resolvers', 'Complexity limits', 'Auth policies', 'Error normalization'], ['api-request-validation'], [], ['services:register'], 'missing-build'],
  [63, 'openapi-documentation', 'OpenAPI Documentation', 'api', 'Generate and validate versioned OpenAPI specs with auth docs, examples, and export.', ['Spec generation', 'Endpoint discovery', 'Auth & examples', 'Versioning', 'Export JSON'], ['rest-api-builder'], [], ['routes:admin'], 'missing-build'],
  [64, 'webhook-manager', 'Webhook Manager', 'api', 'Signed outbound webhooks with event subscriptions, retries, secret rotation, replay, and tests.', ['Event subscriptions', 'HMAC signatures', 'Retries & replay', 'Secret rotation', 'Delivery logs'], [], ['app-event-manager'], ['storage:write'], 'missing-build'],
  [65, 'external-api-connector', 'External API Connectors', 'api', 'Typed connector manifests with auth adapters, retries, timeouts, mapping, and connection tests.', ['Connector manifests', 'Auth adapters', 'Retries & timeouts', 'Response mapping', 'Health testing'], [], [], ['services:register'], 'missing-build'],
  [66, 'api-key-management', 'API Key Management', 'api', 'Project-scoped hashed API keys with expiration, scopes, rotation, revocation, and audit logs.', ['Scoped keys', 'Expiration & rotation', 'Revocation', 'Usage history', 'Audit trail'], [], ['api-rate-limiting'], ['storage:write'], 'partial-extend', 'Reuses Studio crypto SHA-256 key model'],
  [67, 'api-rate-limiting', 'API Rate Limiting', 'api', 'Per-user, per-key, per-tenant, and per-endpoint rate-limit policies with burst control and reporting.', ['User/key/tenant limits', 'Burst controls', 'Policy simulation', 'Abuse alerts', 'Reports'], [], [], ['services:register'], 'partial-extend', 'Uses native sliding-window quota'],
  [68, 'api-request-validation', 'API Request Validation', 'api', 'Header, query, path, and body validation schemas with type-safe errors and contract testing.', ['Header/query/path/body', 'Type-safe errors', 'Security rules', 'Reusable schemas', 'Contract tests'], ['data-validation-manager'], [], ['services:register'], 'partial-extend', 'Uses native Valdevra validator'],
  [69, 'api-response-transformation', 'API Response Transformation', 'api', 'Response mapping, field selection, envelopes, versioning, and sensitive-field redaction.', ['Field mapping', 'Consistent envelopes', 'Secret redaction', 'Versioning', 'Output validation'], ['api-request-validation'], [], ['services:register'], 'missing-build'],
  [70, 'third-party-integrations', 'Third-Party Service Integration', 'api', 'Registry of external service adapters with credential refs, health checks, mapping, and retries.', ['Integration registry', 'Credential refs', 'Health probes', 'Event mapping', 'Retry diagnostics'], ['external-api-connector'], [], ['storage:write'], 'missing-build'],

  // G — Communication (071–080)
  [71, 'email-communication', 'Email Communication', 'communication', 'Provider-agnostic transactional email orchestration, queues, retries, bounces, and delivery logs.', ['Provider adapters', 'Transactional queues', 'Retries & bounces', 'Event triggers', 'Delivery logs'], [], ['email-template-manager'], ['storage:write'], 'missing-build'],
  [72, 'email-template-manager', 'Email Template Manager', 'communication', 'Reusable versioned email templates with variables, conditionals, localization, and test renders.', ['Template editor', 'Variables & blocks', 'Localization', 'Versioning', 'Test render'], [], [], ['storage:write'], 'missing-build'],
  [73, 'sms-integration', 'SMS Integration', 'communication', 'SMS provider adapters, phone validation, templates, consent checks, rate limits, and history.', ['Provider adapters', 'Phone validation', 'Consent checks', 'Templates', 'Delivery logs'], [], ['notification-preferences'], ['storage:write'], 'missing-build'],
  [74, 'push-notifications', 'Push Notifications', 'communication', 'Device registration, targeting, scheduling, preferences, delivery tracking, and retry handling.', ['Device subscriptions', 'Targeting', 'Scheduling', 'Retry policies', 'Delivery history'], [], ['notification-preferences'], ['storage:write'], 'missing-build'],
  [75, 'in-app-notifications', 'In-App Notifications', 'communication', 'Notification center with read/unread states, categories, priority, grouping, and bulk dismissal.', ['Notification center', 'Categories & priority', 'Grouping', 'Bulk dismiss', 'Realtime updates'], [], ['app-event-manager'], ['ui:notify', 'storage:write'], 'missing-build'],
  [76, 'realtime-messaging', 'Real-Time Messaging', 'communication', 'Scoped realtime channels, presence, reconnect lifecycle, access control, and delivery monitoring.', ['Scoped channels', 'Presence', 'Reconnect handling', 'Channel ACLs', 'Delivery stats'], [], ['app-event-manager'], ['services:register'], 'partial-extend', 'Aligns with ws runtime infrastructure'],
  [77, 'chat-application-engine', 'Chat Application Engine', 'communication', 'Direct/group conversations, history, attachments, reactions, read receipts, search, and moderation.', ['DMs & group rooms', 'History & search', 'Reactions & receipts', 'Typing indicators', 'Moderation & blocks'], ['realtime-messaging'], ['file-management-engine'], ['storage:write', 'ui:slots'], 'partial-extend', 'Extends valdevra-live-support / social'],
  [78, 'video-communication', 'Video Communication Integration', 'communication', 'Video provider adapters, meeting creation, invites, access rules, scheduling, and diagnostics.', ['Meeting creation', 'Invites & ACLs', 'Scheduling', 'Secure links', 'Diagnostics'], [], [], ['services:register'], 'missing-build'],
  [79, 'notification-preferences', 'Notification Preferences', 'communication', 'Per-channel and category preferences, quiet hours, digests, locale settings, and consent logs.', ['Channel controls', 'Quiet hours', 'Digests', 'Locale preferences', 'Consent history'], [], [], ['storage:write'], 'missing-build'],
  [80, 'communication-automation', 'Communication Automation', 'communication', 'Trigger-based messaging workflows with branching, scheduling, approvals, retries, and analytics.', ['Trigger workflows', 'Conditional routing', 'Templates & channels', 'Approval gates', 'Delivery analytics'], ['email-communication', 'app-event-manager'], [], ['storage:write', 'hooks:read'], 'missing-build'],

  // H — E-commerce (081–090)
  [81, 'ecommerce-core', 'E-commerce Core', 'ecommerce', 'Store configuration, currency setup, commerce domain contracts, events, permissions, and overview.', ['Store settings', 'Currency setup', 'Domain contracts', 'Commerce events', 'Sales overview'], [], ['currency-management'], ['settings:read', 'settings:write', 'services:register'], 'reusable-exists', 'Overlaps valdevra-commerce-pro'],
  [82, 'product-catalog', 'Product Catalog', 'ecommerce', 'Products, descriptions, attributes, categories, media, pricing, SEO, bulk edits, and imports.', ['Product CRUD', 'Attributes & media', 'Pricing & status', 'Search & filters', 'Bulk import/export'], ['ecommerce-core'], ['product-variants'], ['storage:write', 'content:read'], 'reusable-exists', 'Extends valdevra-commerce-pro catalog'],
  [83, 'product-variants', 'Product Variants', 'ecommerce', 'Option combinations, SKUs, variant pricing/media, availability, validation, and bulk import.', ['Option combinations', 'SKU tracking', 'Variant pricing', 'Variant media', 'Validation'], ['product-catalog'], [], ['storage:write'], 'missing-build'],
  [84, 'shopping-cart', 'Shopping Cart', 'ecommerce', 'Guest & authenticated carts, quantities, totals, coupons, tax hooks, merging, and recovery.', ['Cart sessions', 'Totals & tax hooks', 'Coupon hooks', 'Guest/auth merge', 'Abandoned recovery'], ['product-catalog'], ['discount-coupon-engine'], ['storage:write'], 'reusable-exists', 'Extends valdevra-commerce-pro cart'],
  [85, 'checkout-manager', 'Checkout Manager', 'ecommerce', 'Idempotent checkout sessions, addresses, shipping, tax, payment orchestration, and confirmations.', ['Checkout sessions', 'Address & shipping', 'Tax integration', 'Idempotent submit', 'Abandoned recovery'], ['shopping-cart'], ['payment-gateway-connectors', 'shipping-management'], ['storage:write'], 'reusable-exists', 'Extends valdevra-commerce-pro checkout'],
  [86, 'payment-gateway-connectors', 'Payment Gateway Adapters', 'ecommerce', 'Tokenized payment intents, confirmation, refunds, signed webhooks, idempotency, and sandboxes.', ['Tokenized intents', 'Refunds', 'Signed webhooks', 'Idempotency', 'Sandbox testing'], ['ecommerce-core'], ['webhook-manager'], ['storage:write'], 'missing-build'],
  [87, 'order-management', 'Order Management', 'ecommerce', 'Order lifecycle transitions, items, payment/shipping status, returns, search, bulk actions, audit.', ['Order lifecycle', 'Status transitions', 'Returns hooks', 'Search & bulk', 'Audit history'], ['ecommerce-core'], ['checkout-manager'], ['storage:write'], 'reusable-exists', 'Extends valdevra-commerce-pro orders'],
  [88, 'inventory-management', 'Inventory Management', 'ecommerce', 'Stock levels, warehouses, reservations, adjustments, movements, low-stock alerts, and reports.', ['Multi-warehouse stock', 'Reservations', 'Adjustments & log', 'Low-stock alerts', 'Reorder rules'], ['product-catalog'], [], ['storage:write'], 'missing-build'],
  [89, 'shipping-management', 'Shipping Management', 'ecommerce', 'Shipping methods, zones, rules, carrier adapters, rate calculation, labels, and tracking.', ['Methods & zones', 'Carrier adapters', 'Rate calculator', 'Tracking', 'Notifications'], ['ecommerce-core'], [], ['storage:write'], 'missing-build'],
  [90, 'discount-coupon-engine', 'Discount and Coupon Engine', 'ecommerce', 'Fixed/percent coupons, eligibility, stacking rules, auto-promotions, limits, and redemption logs.', ['Fixed & % discounts', 'Product/category rules', 'Usage & expiry limits', 'Stacking rules', 'Redemption log'], ['ecommerce-core'], [], ['storage:write'], 'reusable-exists', 'Extends valdevra-commerce-pro coupons'],

  // I — Business Applications (091–100)
  [91, 'crm-engine', 'CRM Application Engine', 'business', 'Sales pipeline, relationships, opportunities, activities, notes, custom fields, and dashboards.', ['Sales pipeline', 'Opportunities', 'Activities & notes', 'Custom fields', 'CRM dashboards'], ['customer-management'], ['lead-management'], ['storage:write'], 'partial-extend', 'Extends valdevra-contact-leads'],
  [92, 'customer-management', 'Customer Management', 'business', 'Customer profiles, contacts, orgs, addresses, segmentation, history, imports, and privacy.', ['Customer profiles', 'Organizations', 'Segmentation', 'Import/export', 'Privacy controls'], [], [], ['storage:write'], 'partial-extend', 'Extends valdevra-contact-leads inbox'],
  [93, 'lead-management', 'Lead Management', 'business', 'Lead capture, sources, qualification, scoring, pipeline stages, follow-ups, and conversion.', ['Lead capture', 'Scoring & stages', 'Assignment', 'Follow-up tasks', 'Conversion analytics'], ['customer-management'], [], ['storage:write'], 'reusable-exists', 'Overlaps valdevra-contact-leads'],
  [94, 'project-management', 'Project Management', 'business', 'Workspaces, members, milestones, status, progress tracking, files, discussions, and reporting.', ['Project workspaces', 'Milestones', 'Progress tracking', 'Member ACLs', 'Reporting'], [], ['task-management'], ['storage:write'], 'partial-extend', 'Distinct from Studio host Projects'],
  [95, 'task-management', 'Task Management', 'business', 'Tasks, assignments, priorities, subtasks, dependencies, labels, due dates, recurring rules.', ['Subtasks & deps', 'Priorities & labels', 'Assignments', 'Recurring tasks', 'Notifications'], [], ['project-management'], ['storage:write'], 'missing-build'],
  [96, 'business-workflow-management', 'Business Workflow Management', 'business', 'Workflow designer with triggers, conditions, actions, approvals, branching, retries, and history.', ['Triggers & conditions', 'Branching actions', 'Approvals', 'Retry policies', 'Execution history'], [], ['app-event-manager'], ['storage:write', 'hooks:read'], 'missing-build'],
  [97, 'booking-reservations', 'Booking and Reservations', 'business', 'Resource availability, bookings, confirmations, capacity, timezones, waitlists, and history.', ['Resource capacity', 'Availability engine', 'Waitlists', 'Timezone rules', 'History'], [], ['calendar-date-picker'], ['storage:write'], 'reusable-exists', 'Overlaps valdevra-booking-scheduler'],
  [98, 'appointment-management', 'Appointment Management', 'business', 'Appointment types, staff availability, calendar sync, rescheduling, reminders, and reports.', ['Staff availability', 'Reschedule/cancel', 'Reminders', 'Recurring bookings', 'Reports'], ['booking-reservations'], [], ['storage:write'], 'reusable-exists', 'Extends valdevra-booking-scheduler'],
  [99, 'invoice-management', 'Invoice Management', 'business', 'Invoice numbering, line items, taxes, discounts, due dates, payment states, PDFs, credit notes.', ['Sequential numbering', 'Line items & tax', 'Discounts & totals', 'Payment status', 'Credit notes & PDF'], ['customer-management'], ['pdf-document-tools'], ['storage:write'], 'reusable-exists', 'Overlaps valdevra-invoice-quote'],
  [100, 'subscription-management', 'Subscription Management', 'business', 'Plans, billing intervals, trials, renewals, upgrades/downgrades, entitlements, and dunning.', ['Plans & intervals', 'Trials & renewals', 'Upgrade/downgrade', 'Entitlements', 'Dunning flows'], ['customer-management'], ['payment-gateway-connectors'], ['storage:write'], 'missing-build'],

  // J — Files & Media (101–110)
  [101, 'file-management-engine', 'File Management', 'media', 'File records, folders, upload/download, metadata, permissions, versions, search, and retention.', ['Folders & metadata', 'Versioning', 'Permissions', 'Storage adapters', 'Retention'], [], [], ['storage:read', 'storage:write'], 'partial-extend', 'Extends @valdevra-cms/media'],
  [102, 'document-management', 'Document Management', 'media', 'Document records, metadata, versions, permissions, review/approval flows, and sharing rules.', ['Document versions', 'Review workflows', 'Sharing policies', 'Search', 'Audit history'], ['file-management-engine'], [], ['storage:read', 'storage:write'], 'missing-build'],
  [103, 'image-processing', 'Image Processing', 'media', 'Resizing, cropping, format conversion, metadata extraction, thumbnails, and batch presets.', ['Resize & crop', 'Format conversion', 'Thumbnails', 'EXIF extraction', 'Batch presets'], ['file-management-engine'], [], ['storage:write'], 'missing-build'],
  [104, 'video-processing', 'Video Processing', 'media', 'Video metadata, transcoding adapters, thumbnails, validation, processing jobs, and playback.', ['Transcode adapters', 'Thumbnail extract', 'Processing queue', 'Playback metadata', 'Failure recovery'], ['file-management-engine'], [], ['storage:write'], 'reusable-exists', 'Pairs with valdevra-video-studio'],
  [105, 'audio-management', 'Audio Management', 'media', 'Audio metadata, upload, playback hooks, waveform data, transcoding adapters, and collections.', ['Audio metadata', 'Waveforms', 'Collections', 'Transcode adapters', 'Secure access'], ['file-management-engine'], [], ['storage:write'], 'missing-build'],
  [106, 'file-conversion', 'File Conversion', 'media', 'Conversion profiles, format registry, job progress, output storage, retries, and error logs.', ['Format registry', 'Conversion profiles', 'Job queue', 'Retries', 'Error logs'], ['file-management-engine'], [], ['storage:write'], 'missing-build'],
  [107, 'pdf-document-tools', 'PDF Tools', 'media', 'PDF generation, metadata, merge/split, form fill, text extraction, and secure downloads.', ['PDF generation', 'Merge & split', 'Form filling', 'Text extraction', 'Secure download'], ['file-management-engine'], [], ['storage:write'], 'missing-build'],
  [108, 'media-optimization', 'Media Optimization', 'media', 'Responsive image profiles, compression, format selection, batch queues, and savings reports.', ['Responsive profiles', 'Compression', 'Batch queues', 'Format selection', 'Reports'], ['image-processing'], [], ['storage:write'], 'missing-build'],
  [109, 'cloud-storage-connectors', 'Cloud Storage Adapters', 'media', 'Object storage provider adapters, bucket config, signed URLs, health checks, and retention.', ['Provider adapters', 'Bucket config', 'Signed URLs', 'Health checks', 'Retention'], ['file-management-engine'], [], ['storage:write'], 'partial-extend', 'Extends @valdevra-cms/storage'],
  [110, 'digital-asset-management', 'Digital Asset Management', 'media', 'Asset library, tags, collections, rights tracking, versions, usage refs, and approvals.', ['Collections & tags', 'Rights tracking', 'Asset versions', 'Usage refs', 'Approvals'], ['file-management-engine'], [], ['storage:read', 'storage:write'], 'missing-build'],

  // K — Search & SEO (111–120)
  [111, 'application-search-engine', 'Application Search', 'search-seo', 'Search provider contracts, indexing, query execution, filters, ranking, ACLs, and analytics.', ['Provider contracts', 'Indexing', 'Filters & ranking', 'Search ACLs', 'Suggestions'], [], [], ['services:register', 'content:read'], 'missing-build'],
  [112, 'full-text-search', 'Full-Text Search Extensions', 'search-seo', 'Language-aware full-text indexing, relevance ranking, query operators, highlighting, diagnostics.', ['Full-text indexing', 'Query operators', 'Highlighting', 'Relevance tuning', 'Diagnostics'], ['application-search-engine'], [], ['content:read'], 'missing-build'],
  [113, 'search-filters-facets', 'Search Filters and Facets', 'search-seo', 'Facet definitions, range/multi-select filters, dynamic counts, saved filters, and validation.', ['Facet definitions', 'Range & multi-select', 'Dynamic counts', 'Saved filters', 'Validation'], ['application-search-engine'], [], ['content:read'], 'missing-build'],
  [114, 'seo-management', 'SEO Extensions', 'search-seo', 'SEO metadata, page audits, canonicals, robots, Open Graph, social previews, and diagnostics.', ['SEO metadata', 'Page audits', 'Canonicals & robots', 'Open Graph previews', 'Diagnostics'], [], [], ['content:read', 'settings:read'], 'reusable-exists', 'Overlaps valdevra-seo-pro & @valdevra-cms/seo'],
  [115, 'sitemap-manager', 'Sitemap Management', 'search-seo', 'Sitemap and index generation, inclusion rules, lastmod, exclusions, validation, submissions.', ['Sitemap generator', 'Index files', 'Inclusion/exclusion', 'Validation', 'Submissions'], ['seo-management'], [], ['content:read'], 'partial-extend', 'Extends @valdevra-cms/seo'],
  [116, 'structured-data-manager', 'Structured Data Extensions', 'search-seo', 'Schema.org JSON-LD definitions, validation, entity graphs, rich previews, and diagnostics.', ['JSON-LD builder', 'Schema validation', 'Entity links', 'Rich previews', 'Diagnostics'], ['seo-management'], [], ['content:read'], 'reusable-exists', 'Overlaps valdevra-schema-jsonld'],
  [117, 'metadata-manager', 'Metadata Management', 'search-seo', 'Dynamic page, content, and social metadata definitions with validation and live previews.', ['Dynamic metadata', 'Social tags', 'Validation', 'Live preview', 'Fallbacks'], ['seo-management'], [], ['content:read'], 'reusable-exists', 'Extends valdevra-seo-pro'],
  [118, 'url-redirect-manager', 'URL and Redirect Management', 'search-seo', '301/302 rules, chain/loop detection, bulk imports, conflict checks, and redirect analytics.', ['301/302 rules', 'Loop detection', 'Bulk import', 'Conflict checks', 'Analytics'], [], [], ['routes:admin', 'storage:write'], 'reusable-exists', 'Overlaps valdevra-redirect-manager'],
  [119, 'search-analytics', 'Search Analytics', 'search-seo', 'Query terms, frequency, zero-result reports, CTR tracking, trends, and privacy controls.', ['Top queries', 'Zero-result gaps', 'CTR trends', 'Exports', 'Privacy controls'], ['application-search-engine'], [], ['storage:read'], 'missing-build'],
  [120, 'content-discovery-engine', 'Content Discovery', 'search-seo', 'Related items, popular/recent lists, taxonomy recommendations, explanations, and analytics.', ['Related content', 'Popular & recent', 'Taxonomy scoring', 'Explanations', 'Analytics'], ['content-management-engine'], ['application-search-engine'], ['content:read'], 'missing-build'],

  // L — Security & Compliance (121–130)
  [121, 'application-security-dashboard', 'Application Security Dashboard', 'security', 'Security posture summary, config checks, permission diagnostics, findings, and remediation.', ['Security summary', 'Config checks', 'Permission audit', 'Findings tracker', 'Remediation log'], [], ['audit-trail-manager'], ['settings:read', 'storage:read'], 'partial-extend', 'Aligns with valdevra-content-guard'],
  [122, 'audit-trail-manager', 'Audit Trail', 'security', 'Tamper-evident user/admin activity logs with filters, resource IDs, exports, and retention.', ['Activity logs', 'Actor/resource filters', 'JSON/CSV export', 'Retention', 'Tamper checks'], [], [], ['storage:read', 'storage:write'], 'partial-extend', 'Extends Studio & governance audit logs'],
  [123, 'secret-credential-manager', 'Secret and Credential Management', 'security', 'Secret references, metadata, access policies, rotation schedules, redaction, and usage audit.', ['Secret refs only', 'Rotation tracking', 'Access policies', 'Redaction guards', 'Usage audit'], [], ['audit-trail-manager'], ['settings:read', 'settings:write'], 'partial-extend', 'Uses server env secretRef model'],
  [124, 'file-access-control', 'File Access Control', 'security', 'Scoped file ACLs, ownership checks, expiring share links, upload guards, and access audits.', ['Scoped ACLs', 'Ownership rules', 'Expiring links', 'Upload guards', 'Access audit'], ['file-management-engine'], [], ['storage:read', 'storage:write'], 'missing-build'],
  [125, 'session-security-manager', 'Session Security Manager', 'security', 'Session TTL, revocation, concurrent limits, device views, suspicious alerts, and audit.', ['Session TTL', 'Revocation', 'Concurrent rules', 'Device inspector', 'Security alerts'], [], ['audit-trail-manager'], ['storage:read', 'storage:write'], 'partial-extend', 'Complements StudioAuth tokenVersion'],
  [126, 'data-privacy-tools', 'Data Privacy Tools', 'security', 'Personal data classification, DSAR access/export/erasure flows, minimization, and audits.', ['PII classification', 'Export requests', 'Erasure workflows', 'Minimization', 'Privacy audit'], [], ['audit-trail-manager'], ['storage:read', 'storage:write'], 'missing-build'],
  [127, 'consent-management', 'Consent Management', 'security', 'Versioned consent categories, preferences, withdrawals, timestamps, and compliance audits.', ['Consent categories', 'Versioned text', 'Withdrawal log', 'Timestamps', 'Audit export'], [], [], ['storage:write'], 'reusable-exists', 'Overlaps valdevra-cookie-consent'],
  [128, 'data-retention-manager', 'Data Retention Management', 'security', 'Retention policies, expiration rules, archiving, legal holds, dry-runs, and deletion logs.', ['Retention rules', 'Legal holds', 'Dry-run preview', 'Archiving', 'Audit trail'], [], ['audit-trail-manager'], ['storage:write'], 'missing-build'],
  [129, 'security-event-monitoring', 'Security Event Monitoring', 'security', 'Event classification, severity levels, alert rules, correlation, and investigation history.', ['Event classification', 'Severity levels', 'Alert rules', 'Correlation', 'Investigation log'], ['audit-trail-manager'], [], ['storage:read'], 'missing-build'],
  [130, 'application-backup-recovery', 'Application Backup and Recovery', 'security', 'App config and package-state backups, checksum checks, restore previews, and history.', ['Config backups', 'Checksum checks', 'Restore previews', 'Retention', 'Recovery log'], [], [], ['storage:read', 'storage:write'], 'partial-extend', 'Pairs with Studio ServerBackupsPanel'],

  // M — Analytics & Monitoring (131–140)
  [131, 'application-analytics', 'Application Analytics', 'analytics', 'Application events, usage dashboards, custom metrics, conversions, segments, and exports.', ['Usage dashboards', 'Custom metrics', 'Conversions', 'Segmentation', 'Privacy controls'], [], ['event-tracking'], ['storage:read'], 'reusable-exists', 'Overlaps valdevra-analytics-widget'],
  [132, 'user-analytics', 'User Analytics', 'analytics', 'Aggregated activity, journeys, retention cohorts, segments, and privacy-aware dashboards.', ['Retention cohorts', 'User journeys', 'Segments', 'Privacy filters', 'Exports'], ['event-tracking'], [], ['storage:read'], 'missing-build'],
  [133, 'event-tracking', 'Event Tracking', 'analytics', 'Typed event schemas, collection, validation, filtering, aggregation, and history.', ['Typed schemas', 'Validation', 'Aggregation', 'History', 'Privacy controls'], [], ['app-event-manager'], ['storage:write'], 'missing-build'],
  [134, 'performance-monitoring', 'Performance Monitoring', 'analytics', 'Response times, runtime metrics, slow-operation detection, trends, and diagnostic reports.', ['Latency metrics', 'Slow op detector', 'Trends', 'Alerts', 'Reports'], [], ['app-health-manager'], ['storage:read'], 'partial-extend', 'Extends runtime diagnostics console'],
  [135, 'error-monitoring', 'Error Monitoring', 'analytics', 'Error capture, grouping, stack traces, severity, regression flags, and resolution workflow.', ['Error grouping', 'Stack traces', 'Regression flags', 'Resolution status', 'Privacy scrubbing'], [], ['app-event-manager'], ['storage:read', 'storage:write'], 'missing-build'],
  [136, 'application-health-monitoring', 'Application Health Monitoring', 'analytics', 'Service, DB, storage, job, and dependency health timelines with readiness and alerting.', ['Service probes', 'DB/storage checks', 'Job health', 'Health history', 'Alerting'], ['app-health-manager'], [], ['services:consume'], 'partial-extend', 'Integrates with Studio LiveHealthPanel'],
  [137, 'business-intelligence', 'Business Intelligence', 'analytics', 'Business metrics, calculated measures, aggregations, scheduled reports, and permissions.', ['Metric modeling', 'Calculated measures', 'Scheduled BI', 'Permissions', 'Exports'], ['data-reporting-engine'], ['chart-data-visualization'], ['storage:read'], 'missing-build'],
  [138, 'dashboard-reporting', 'Dashboard Reporting', 'analytics', 'Custom report widgets, date ranges, saved layouts, sharing permissions, and exports.', ['Custom widgets', 'Date ranges', 'Saved layouts', 'Share ACLs', 'Exports'], ['dashboard-components'], ['data-reporting-engine'], ['ui:slots', 'storage:read'], 'missing-build'],
  [139, 'metrics-telemetry', 'Metrics and Telemetry', 'analytics', 'Counters, gauges, histograms, time-series aggregation, trace hooks, and export adapters.', ['Counters & gauges', 'Histograms', 'Trace hooks', 'Export adapters', 'Resource caps'], [], [], ['services:register'], 'missing-build'],
  [140, 'activity-monitoring', 'Activity Monitoring', 'analytics', 'User, resource, and project activity feeds with filters, timelines, and audit integration.', ['Activity feeds', 'Timeline view', 'Filters', 'Audit link', 'Retention'], [], ['audit-trail-manager'], ['storage:read'], 'missing-build'],

  // N — Internationalization & Accessibility (141–150)
  [141, 'translation-management', 'Translation Management', 'i18n', 'Translation catalogs, key editing, missing-key detection, import/export, reviews, and status.', ['Key catalogs', 'Missing detector', 'Import/export', 'Review workflow', 'Coverage status'], [], ['locale-management'], ['storage:write'], 'missing-build'],
  [142, 'multi-language-content', 'Multi-Language Content', 'i18n', 'Localized content variants, translation links, localized SEO, fallbacks, and permissions.', ['Language variants', 'Fallback rules', 'Localized SEO', 'Revision links', 'Permissions'], ['content-management-engine', 'locale-management'], [], ['content:read', 'storage:write'], 'missing-build'],
  [143, 'locale-management', 'Locale Management', 'i18n', 'Locale definitions, selection, fallback chains, language-region rules, and formatting config.', ['Locale registry', 'Fallback chains', 'Region rules', 'Validation', 'Config'], [], [], ['settings:read', 'settings:write'], 'missing-build'],
  [144, 'currency-management', 'Currency Management', 'i18n', 'Currency definitions, precision, formatting, selection, exchange adapters, and rounding rules.', ['Precision & formatting', 'Rounding rules', 'Rate adapters', 'Verified timestamps', 'History'], [], [], ['settings:read', 'settings:write'], 'missing-build'],
  [145, 'timezone-management', 'Timezone Management', 'i18n', 'Timezone selection, conversion, user/app defaults, DST handling, and schedule compatibility.', ['TZ conversion', 'DST handling', 'User/app defaults', 'Validation', 'Schedule compat'], [], [], ['settings:read', 'settings:write'], 'missing-build'],
  [146, 'accessibility-tools', 'Accessibility Extensions', 'i18n', 'Focus management, keyboard helpers, live announcements, semantic helpers, and contrast checks.', ['Focus helpers', 'Keyboard traps', 'ARIA announcements', 'Contrast checks', 'Accessible forms'], [], [], ['ui:slots'], 'reusable-exists', 'Overlaps valdevra-accessibility-kit'],
  [147, 'rtl-layout-support', 'RTL Layout Support', 'i18n', 'RTL direction switching, logical spacing, mirrored navigation, typography, and bidi testing.', ['Logical CSS', 'Mirrored nav', 'Bidi content', 'RTL typography', 'RTL checks'], [], ['locale-management'], ['ui:slots'], 'missing-build'],
  [148, 'regional-formatting', 'Regional Formatting', 'i18n', 'Locale-aware numbers, dates, addresses, postal codes, phone numbers, and measurements.', ['Numbers & dates', 'Addresses & postal', 'Phone formats', 'Units', 'Region rules'], ['locale-management'], [], ['services:register'], 'missing-build'],
  [149, 'language-detection', 'Language Detection', 'i18n', 'Language identification adapters with confidence scores, user overrides, and fallbacks.', ['Detection adapters', 'Confidence scores', 'User override', 'Fallbacks', 'Privacy rules'], ['locale-management'], [], ['services:register'], 'missing-build'],
  [150, 'accessibility-auditing', 'Accessibility Auditing', 'i18n', 'Automated semantic, keyboard, form, contrast, heading, and alt-text checks with remediation.', ['Semantic checks', 'Keyboard audit', 'Contrast checks', 'Heading/alt checks', 'Remediation guide'], [], ['accessibility-tools'], ['ui:slots', 'content:read'], 'partial-extend', 'Extends valdevra-accessibility-kit'],
];

const EXECUTABLE_RUNTIME_IDS = new Set([
  'app-core-services',
  'app-configuration',
  'app-module-manager',
  'app-lifecycle',
  'app-feature-flags',
  'app-event-manager',
  'app-service-registry',
  'app-health-manager',
  'app-permissions',
  'app-environment-profiles',
  'data-validation-manager',
]);

function deterministicHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const p3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const p4 = ((Math.imul(h1, 31) ^ h2) >>> 0).toString(16).padStart(8, '0');
  return `vdr-${p1}${p2}${p3}${p4}`;
}

function buildDefaultConfigFields(id: string, name: string): readonly PackageConfigField[] {
  const base: PackageConfigField[] = [
    {
      key: 'strictMode',
      label: 'Strict Validation Mode',
      type: 'boolean',
      defaultValue: true,
      description: `Reject invalid inputs and unverified payloads inside ${name}.`,
    },
    {
      key: 'logLevel',
      label: 'Diagnostic Log Level',
      type: 'select',
      defaultValue: 'warn',
      options: ['error', 'warn', 'info', 'debug'],
      description: 'Log verbosity scoped strictly to this package and project.',
    },
  ];
  if (id === 'app-feature-flags') {
    base.push({
      key: 'defaultFlagState',
      label: 'Default Flag Evaluation',
      type: 'boolean',
      defaultValue: false,
      description: 'Safe fallback boolean when a requested feature flag is undefined.',
    });
  } else if (id === 'app-configuration') {
    base.push({
      key: 'environmentProfile',
      label: 'Active Config Profile',
      type: 'select',
      defaultValue: 'development',
      options: ['development', 'testing', 'staging', 'production'],
      description: 'Default profile tag applied to scoped application configuration values.',
    });
  } else if (id === 'app-health-manager') {
    base.push({
      key: 'latencyWarnMs',
      label: 'Latency Warning Threshold (ms)',
      type: 'number',
      defaultValue: 250,
      description: 'Threshold before marking a package health probe degraded.',
    });
  } else if (id.includes('payment') || id.includes('secret') || id.includes('two-factor')) {
    base.push({
      key: 'providerSecretRef',
      label: 'Server Secret Env Var Name',
      type: 'secret',
      defaultValue: '',
      description: 'Environment variable key name only; never store plaintext secrets here.',
    });
  }
  return base;
}

function buildVerificationTasks(
  id: string,
  audit: AuditClassification,
  hasRuntime: boolean
): readonly PackageVerificationTask[] {
  const audited = audit !== 'missing-build';
  return [
    { id: 'audit', label: 'Existing CMS & framework overlap audit', done: true },
    { id: 'spec', label: 'Manifest, contracts & dependency spec defined', done: true },
    { id: 'impl', label: 'Executable runtime module implemented', done: hasRuntime },
    { id: 'security', label: 'Permissions & static security review', done: hasRuntime || audited },
    { id: 'tests', label: 'Automated unit & isolation tests passing', done: hasRuntime },
    { id: 'docs', label: 'Documentation & changelog published', done: hasRuntime },
  ];
}

function deriveDevStatus(audit: AuditClassification, hasRuntime: boolean): PackageDevStatus {
  if (hasRuntime) return 'VALIDATED';
  if (audit === 'reusable-exists' || audit === 'native-framework') return 'AUDITING';
  if (audit === 'partial-extend') return 'SPECIFICATION_READY';
  return 'NOT_STARTED';
}

const CATEGORY_ICON_MAP = new Map<PackageCategoryId, string>(
  PACKAGE_CATEGORIES.map((c) => [c.id, c.icon])
);

export const PACKAGES_150_CATALOG: readonly RegistryPackageSpec[] = Object.freeze(
  RAW_150_SPECS.map(
    ([
      ordinal,
      id,
      name,
      category,
      description,
      features,
      requiredDeps,
      optionalDeps,
      permissions,
      auditClassification,
      existingOverlapNote,
    ]): RegistryPackageSpec => {
      const hasExecutableRuntime = EXECUTABLE_RUNTIME_IDS.has(id);
      const devStatus = deriveDevStatus(auditClassification, hasExecutableRuntime);
      const version = hasExecutableRuntime ? '1.0.0' : '0.1.0';
      const checksum = deterministicHex(`${id}@${version}:${requiredDeps.join(',')}:${API_VERSION}`);
      const requiresApprovalOnInstall =
        id === 'payment-gateway-connectors' ||
        id === 'secret-credential-manager' ||
        id === 'two-factor-authentication' ||
        id === 'database-migration-manager' ||
        id === 'data-retention-manager';

      return {
        ordinal,
        id,
        name,
        category,
        description,
        version,
        publisher: 'Valdevra (@valdevra)',
        license: 'MIT',
        icon: CATEGORY_ICON_MAP.get(category) ?? 'Package',
        devStatus,
        auditClassification,
        ...(existingOverlapNote ? { existingOverlapNote } : {}),
        frameworkRange: '^1.1.0',
        sdkApiVersion: API_VERSION,
        requiredDeps,
        optionalDeps,
        permissions,
        capabilities: [category, ...features.slice(0, 2).map((f) => f.toLowerCase().replace(/[^a-z0-9]+/g, '-'))],
        services: [`pkg:${id}`],
        events: [`${id}:activated`, `${id}:deactivated`],
        routes: [],
        features,
        configFields: buildDefaultConfigFields(id, name),
        ...(requiresApprovalOnInstall
          ? {
              requiresApprovalOnInstall: true,
              requiresApprovalReason:
                'Handles sensitive credentials, payment flows, destructive migrations, or data retention.',
            }
          : {}),
        documentationSummary: hasExecutableRuntime
          ? `${name} — Verified @valdevra framework package catalog entry. Inert metadata only until a project explicitly adds the repository and installs it.`
          : `${name} specification (${String(ordinal).padStart(3, '0')}/150). ${existingOverlapNote ? `Audit note: ${existingOverlapNote}. ` : ''}Inactive by default and tracked inside Catalog → Framework Packages.`,
        changelog: [
          {
            version,
            date: '2026-12-24',
            summary: hasExecutableRuntime
              ? 'Validated executable reference module with project isolation and health checks.'
              : 'Registered specification, DAG dependencies, security tier, and development tracker tasks.',
          },
        ],
        tasks: buildVerificationTasks(id, auditClassification, hasExecutableRuntime),
        hasExecutableRuntime,
        checksum,
        signatureVerified: hasExecutableRuntime,
        updatedAt: '2026-12-24',
      };
    }
  )
);

export const PACKAGES_150_BY_ID: ReadonlyMap<string, RegistryPackageSpec> = new Map(
  PACKAGES_150_CATALOG.map((pkg) => [pkg.id, pkg])
);
