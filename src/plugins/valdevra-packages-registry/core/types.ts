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

export type PackageRuntimeState =
  | 'available'
  | 'installed'
  | 'active'
  | 'inactive'
  | 'failed'
  | 'incompatible'
  | 'disabled-by-policy';

export type CompatibilityStatus =
  | 'compatible'
  | 'compatible-with-warnings'
  | 'requires-update'
  | 'incompatible'
  | 'deprecated'
  | 'unverified';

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

export interface PackageRollbackSnapshot {
  version: string;
  config: Record<string, string | boolean | number>;
  savedAt: string;
  reason: string;
}

export interface PackageHealthReport {
  status: 'healthy' | 'degraded' | 'failed' | 'inactive';
  checkedAt: string;
  message: string;
  checks: readonly { name: string; ok: boolean; detail: string }[];
}

export interface ProjectPackageRecord {
  packageId: string;
  installed: boolean;
  active: boolean;
  state: PackageRuntimeState;
  installedVersion: string | null;
  config: Record<string, string | boolean | number>;
  grantedPermissions: readonly string[];
  rollbackSnapshots: readonly PackageRollbackSnapshot[];
  circuitBreakerOpen: boolean;
  failureCount: number;
  lastError: string | null;
  lastHealth: PackageHealthReport | null;
  installedAt: string | null;
  activatedAt: string | null;
  updatedAt: string;
}

export interface RegistryInternalModuleDescriptor {
  id: string;
  order: number;
  name: string;
  contract: string;
  responsibility: string;
  status: 'implemented' | 'integrated';
}

export interface DependencyResolutionResult {
  ok: boolean;
  activationOrder: string[];
  missing: { packageId: string; dependencyId: string }[];
  circular: string[][];
  conflicts: { packageId: string; dependencyId: string; reason: string }[];
  optionalSuggested: string[];
  warnings: string[];
}

export interface SecurityFinding {
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  code: string;
  message: string;
}

export interface SecurityScanReport {
  packageId: string;
  passed: boolean;
  checksumValid: boolean;
  signatureStatus: 'verified' | 'integrity-only' | 'unverified';
  unsafeApiDetected: boolean;
  pathTraversalSafe: boolean;
  secretRiskDetected: boolean;
  permissionsTier: 'low' | 'elevated' | 'sensitive';
  requiresApproval: boolean;
  findings: SecurityFinding[];
  scannedAt: string;
}

export interface CompatibilityReport {
  packageId: string;
  status: CompatibilityStatus;
  targetFramework: string;
  requiredRange: string;
  reason: string;
}

export interface RegistryHistoryEntry {
  id: string;
  projectId: string;
  packageId: string;
  action: 'install' | 'activate' | 'deactivate' | 'update' | 'rollback' | 'uninstall' | 'configure' | 'publish';
  fromVersion?: string | null;
  toVersion?: string | null;
  status: 'succeeded' | 'failed' | 'denied';
  detail: string;
  timestamp: string;
}

export interface RegistryAuditEntry {
  id: string;
  projectId: string;
  actor: string;
  action: string;
  target: string;
  outcome: 'allowed' | 'denied' | 'failed' | 'rolled-back';
  detail: string;
  timestamp: string;
}

export interface ProjectPackageEnvironment {
  projectId: string;
  label: string;
  disabledByPolicyIds: string[];
  packages: Record<string, ProjectPackageRecord>;
  lastError: string | null;
  updatedAt: string;
}

export interface GeneratedPackageFile {
  path: string;
  content: string;
}

export interface PackageFactoryDraft {
  id: string;
  name: string;
  category: PackageCategoryId;
  description: string;
  version: string;
  requiredDeps: string[];
  permissions: string[];
  duplicateMatches: { id: string; name: string; score: number; reason: string }[];
  files: GeneratedPackageFile[];
  checksum: string;
  validationPassed: boolean;
  securityReport: SecurityScanReport;
  approved: boolean;
  published: boolean;
  createdAt: string;
}

export interface RegistrySnapshot {
  activeProjectId: string;
  projects: Record<string, ProjectPackageEnvironment>;
  customPackages: RegistryPackageSpec[];
  taskOverrides: Record<string, Record<string, boolean>>;
  history: RegistryHistoryEntry[];
  audit: RegistryAuditEntry[];
  factoryDrafts: PackageFactoryDraft[];
  aiPlatformConnected: boolean;
  updatedAt: string;
}

export interface BuilderPackageRecommendation {
  packageId: string;
  name: string;
  category: PackageCategoryId;
  reason: string;
  requiredDeps: string[];
  compatibility: CompatibilityStatus;
  alreadyActiveInProject: boolean;
}

export interface PackageActionResult {
  ok: boolean;
  error?: string;
  code?:
    | 'NOT_FOUND'
    | 'UNAUTHORIZED'
    | 'DEPENDENCY_ERROR'
    | 'SECURITY_BLOCKED'
    | 'INCOMPATIBLE'
    | 'POLICY_DISABLED'
    | 'APPROVAL_REQUIRED'
    | 'DATA_RETENTION_CONFIRM_REQUIRED'
    | 'ACTIVATION_ROLLED_BACK'
    | 'CIRCUIT_BREAKER_OPEN'
    | 'NO_ROLLBACK_AVAILABLE'
    | 'INVALID_INPUT'
    | 'DUPLICATE_PACKAGE';
  detail?: string;
}

export interface RegistryActorContext {
  actor: string;
  canManage: boolean;
  canApproveSensitive?: boolean;
  allowedProjects?: readonly string[];
}
