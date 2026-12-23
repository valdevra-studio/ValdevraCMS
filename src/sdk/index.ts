export {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  PLUGIN_CACHE_MAX_ENTRIES,
  PLUGIN_JOBS_DEFAULT_CONCURRENCY,
  PLUGIN_JOBS_MAX_CONCURRENCY,
  PLUGIN_JOBS_MAX_QUEUED,
  PLUGIN_SCHEDULER_MAX_DELAY_MS,
  PLUGIN_SCHEDULER_MAX_TIMERS,
  PLUGIN_SCHEDULER_MIN_INTERVAL_MS,
  PLUGIN_STORAGE_MAX_BYTES,
  SUPPORTED_LOCALES,
  VALDEVRA_ERROR_CODES,
  ValdevraError,
  ValdevraPermissionError,
  ValdevraValidationError,
  isSemVerCompatible,
} from './types';
export type { ValdevraErrorCode } from './types';
export {
  isNativeValdevraSchema,
  safeParseSettingsSchema,
} from './schemaCompat';
export type {
  InferValdevraSettings,
  ValdevraJsonSchemaLike,
  ValdevraNativeSchemaLike,
  ValdevraSchemaIssue,
  ValdevraSchemaSafeParseResult,
  ValdevraSettingsSchema,
} from './schemaCompat';
export type {
  IValdevraDataAdapter,
  ValdevraAdminMenuItem,
  ValdevraBlockDefinition,
  ValdevraBlockEditorProps,
  ValdevraBlockInstance,
  ValdevraBlockRenderProps,
  ValdevraCacheStats,
  ValdevraCatalogDashboardThemeEntry,
  ValdevraCatalogPluginEntry,
  ValdevraCatalogThemeEntry,
  ValdevraCommandConfig,
  ValdevraComplianceCheckItem,
  ValdevraComplianceReport,
  ValdevraContentEntry,
  ValdevraContentQueryFilter,
  ValdevraContentRevision,
  ValdevraContentSortField,
  ValdevraContentStatus,
  ValdevraContentTypeSchema,
  ValdevraDashboardAppearance,
  ValdevraDashboardDensity,
  ValdevraDashboardHeaderStyle,
  ValdevraDashboardHomePreset,
  ValdevraDashboardNavStyle,
  ValdevraDashboardPluginDependency,
  ValdevraDashboardPluginMeta,
  ValdevraDashboardPreferences,
  ValdevraDashboardTheme,
  ValdevraDashboardThemeConfig,
  ValdevraDashboardThemeManifest,
  ValdevraDashboardThemeTokens,
  ValdevraDashboardWidgetLayoutItem,
  ValdevraDiagnosticLog,
  ValdevraDisposablesAPI,
  ValdevraEventBusAPI,
  ValdevraFieldDefinition,
  ValdevraFieldTypeDefinition,
  ValdevraFieldTypeProps,
  ValdevraExternalApiConfig,
  ValdevraExternalApiMethod,
  ValdevraExternalPluginBlockFeature,
  ValdevraExternalPluginPackage,
  ValdevraExternalPluginSettingField,
  ValdevraExternalPluginSlotFeature,
  ValdevraExternalThemeLayoutConfig,
  ValdevraExternalThemePackage,
  ValdevraJobEnqueueOptions,
  ValdevraJobHandle,
  ValdevraJobQueueAPI,
  ValdevraJobQueueStats,
  ValdevraJobRecord,
  ValdevraJobStatus,
  ValdevraLazyPluginLoader,
  ValdevraLazyThemeLoader,
  ValdevraLocale,
  ValdevraLocaleDictionary,
  ValdevraMediaItem,
  ValdevraMenu,
  ValdevraMenuItem,
  ValdevraPackageSignatureVerifyResult,
  ValdevraPaginatedQueryOptions,
  ValdevraPaginatedResult,
  ValdevraPermission,
  ValdevraPersistedState,
  ValdevraPlugin,
  ValdevraPluginAPI,
  ValdevraPluginDiagnostics,
  ValdevraPluginLogger,
  ValdevraPluginManifest,
  ValdevraPublisherSignatureEnvelope,
  ValdevraRateLimitResult,
  ValdevraRateLimiter,
  ValdevraReadingTimeResult,
  ValdevraResponsiveContract,
  ValdevraResponsiveViewport,
  ValdevraRetryOptions,
  ValdevraRole,
  ValdevraRouteCollision,
  ValdevraRouteConfig,
  ValdevraRouteProps,
  ValdevraSchedulerAPI,
  ValdevraScopedCacheAPI,
  ValdevraSettingsConfig,
  ValdevraSiteBackup,
  ValdevraSiteSettings,
  ValdevraSlotComponentProps,
  ValdevraSlotContext,
  ValdevraSlotName,
  ValdevraSlotRegistration,
  ValdevraTheme,
  ValdevraThemeManifest,
  ValdevraThemeShellProps,
  ValdevraThemeTemplateProps,
  ValdevraThemeTemplates,
  ValdevraThemeTokens,
  ValdevraToast,
  ValdevraTranslatorFn,
  ValdevraTypedHookToken,
  ValdevraTypedServiceToken,
  ValdevraTypedStorageKey,
  ValdevraUser,
  ValdevraWebhookSignatureResult,
  ValdevraWebhookVerifyResult,
} from './types';

export {
  BlockInstanceSchema,
  ContentEntrySchemaZod,
  ContentRevisionSchema,
  ContentStatusSchema,
  ContentTypeSchemaZod,
  DashboardAppearanceSchema,
  DashboardDensitySchema,
  DashboardHomePresetSchema,
  DashboardNavStyleSchema,
  DashboardPreferencesSchema,
  DashboardThemeConfigSchema,
  DashboardThemeManifestSchema,
  DashboardWidgetLayoutItemSchema,
  ExternalApiConfigSchemaZod,
  ExternalApiMethodSchemaZod,
  ExternalLocalesMapSchema,
  ExternalPluginBlockFeatureSchema,
  ExternalPluginPackageSchema,
  ExternalPluginSettingFieldSchema,
  ExternalPluginSlotFeatureSchema,
  ExternalPluginSlotNameSchema,
  ExternalThemeLayoutSchema,
  ExternalThemePackageSchema,
  FieldDefinitionSchema,
  PermissionZodSchema,
  PluginManifestSchema,
  ResponsiveContractSchema,
  ResponsiveViewportSchema,
  SafeThemeTokensSchema,
  SemVerSchema,
  SiteBackupSchemaZod,
  SiteSettingsSchemaZod,
  ThemeManifestSchema,
  ThemeTokensSchema,
  ValdevraPermissionEnum,
  isSafeCssValue,
  isSafeExternalApiUrl,
  isUrlAllowedByExternalApis,
  normalizeExternalApiBaseUrl,
} from './schemas';

export {
  definePluginBlock,
  definePluginManifest,
  definePluginSettings,
  defineThemeCustomizer,
  defineThemeManifest,
  defineTypedHook,
  defineTypedService,
  defineTypedStorageKey,
  defineValdevraPlugin,
  defineValdevraTheme,
  validateExternalPlugin,
  validateExternalTheme,
} from './standard';
export type {
  ExternalContractValidationResult,
  ValdevraPluginHookBindings,
  ValdevraPluginSettingsDefinition,
  ValdevraPluginSlotBinding,
  ValdevraStandardPlugin,
  ValdevraStandardPluginContext,
  ValdevraStandardPluginDefinition,
  ValdevraStandardThemeDefinition,
} from './standard';

export {
  buildValdevraPluginFromPackage,
  buildValdevraThemeFromPackage,
  createStarterExternalPluginPackage,
  createStarterExternalThemePackage,
  parseExternalExtensionPackage,
} from './packages';
export type { ParsedExternalPackageResult } from './packages';

export {
  MANDATORY_EXTENSION_NOTICE,
  STANDARD_CMS_HOOKS,
  STANDARD_CSS_TOKENS,
  STANDARD_ERROR_CODES_DOCS,
  STANDARD_PLUGIN_API_DOCS,
  STANDARD_PLUGIN_SLOTS,
  STANDARD_PLUGIN_STRUCTURE,
  STANDARD_SDK_REFERENCE,
  STANDARD_THEME_PROPS_DOCS,
  STANDARD_THEME_STRUCTURE,
  VALDEVRA_SDK_TYPE_CONTRACTS,
  buildCatalogRegistrationSnippet,
  buildCompleteSdkHandbookMarkdown,
  buildExternalBuilderPromptMarkdown,
  buildFolderStructureSpecMarkdown,
  buildMandatoryComplianceNoticeMarkdown,
  buildPluginIntegrationGuideMarkdown,
  buildSingleFileExternalPluginSnippet,
  buildSingleFileExternalThemeSnippet,
  buildThemeIntegrationGuideMarkdown,
  formatExtensionBundleAsText,
  generateStarterPluginFiles,
  generateStarterThemeFiles,
  resolvePluginStarterPermissions,
} from './standards';
export type {
  ApiNamespaceDoc,
  CommonRejectionDoc,
  ComplianceRulePillar,
  CssTokenReference,
  ErrorCodeDoc,
  GeneratedFileSpec,
  PreInstallGateDoc,
  StandardFolderEntry,
  StarterPluginOptions,
  StarterThemeOptions,
  ThemePropDoc,
} from './standards';

export {
  hasCoreBoundaryViolation,
  hasSiblingExtensionImport,
  validateExtensionFolderFiles,
} from './folderValidator';
export type {
  ExtensionFolderFileInput,
  ExtensionFolderValidationReport,
} from './folderValidator';

export {
  DEFAULT_ZIP_MAX_FILES,
  DEFAULT_ZIP_MAX_FILE_BYTES,
  DEFAULT_ZIP_MAX_TOTAL_BYTES,
  createZipArchive,
  extractZipArchive,
  sanitizeArchiveEntryPath,
} from './archive';
export type {
  ExtractedZipFile,
  ZipEntryInput,
  ZipExtractionLimits,
} from './archive';

export {
  canonicalJsonStringify,
  computePackageIntegrity,
  createIsolatedEventBus,
  createScopedMemoryCache,
  createScopedScheduler,
  createTranslator,
  escapeHtml,
  paginateContentEntries,
  slugify,
  verifyPackageIntegrity,
} from './utils';
export type { EventBusInstance, ScopedSchedulerHandle } from './utils';

export { auditPluginSourceCode } from './auditor';
export type {
  PluginAuditFinding,
  PluginAuditRiskLevel,
  PluginAuditSourceFile,
  PluginPermissionAuditReport,
} from './auditor';

export {
  auditThemeTokens,
  formatThemeTokensCssBlock,
  getContrastRatio,
  themeTokensToCssVars,
} from './themeAudit';
export type {
  ThemeAuditFinding,
  ThemeContrastCheck,
  ThemeTokenAuditReport,
} from './themeAudit';

export {
  computeReadingTime,
  createRateLimiter,
  extractPlainTextFromBlocks,
  resolvePluginLoadOrder,
  withRetry,
} from './resilience';
export type {
  PluginDependencyIssue,
  PluginLoadOrderReport,
} from './resilience';

export { createScopedTaskQueue } from './jobs';
export type { ScopedTaskQueueHandle } from './jobs';

export {
  signExtensionPackage,
  signWebhookPayload,
  timingSafeEqualHex,
  verifyExtensionPackageSignature,
  verifyWebhookSignature,
} from './signing';

export {
  buildGithubActionsCiWorkflow,
  certifyExternalExtension,
} from './certify';
export type {
  CertificationGateResult,
  CertificationGateStatus,
  CertificationSignatureStatus,
  CertificationVerdict,
  ExtensionCertificationInput,
  ExtensionCertificationReport,
} from './certify';

export {
  scanPayloadSecurity,
  verifyExtensionBeforeInstall,
} from './installGuard';
export type {
  ExtensionInstallVerificationReport,
  InstallCheckItem,
  InstallCheckStatus,
  PayloadSecurityScanResult,
  VerifyExtensionBeforeInstallInput,
} from './installGuard';

export { createMockPluginAPI, testValdevraPlugin } from './testing';
export type {
  MockPluginApiHarness,
  MockPluginApiOptions,
  MockPluginApiState,
  MockPluginLogRecord,
  PluginTestSession,
} from './testing';

export {
  buildExternalPluginPackageJsonSchema,
  buildExternalThemePackageJsonSchema,
} from './jsonSchema';

export { buildSdkLlmsTxt, buildSdkOpenApiSpec } from './openapi';

export {
  ThemeBlockRenderer,
  ValdevraLink,
  buildThemeSlotContext,
  getLocalizedContent,
  navigateValdevra,
} from './helpers';
export type { ThemeBlockRendererProps, ValdevraLinkProps } from './helpers';

export { ValdevraSlot } from './ValdevraSlot';
export type { ValdevraSlotProps } from './ValdevraSlot';
export { ValdevraErrorBoundary } from './ValdevraErrorBoundary';
export { ValdevraSdkContext, useValdevraSdk } from './context';
export type { ValdevraSdkBridge } from './context';

export {
  BLOCKED_NPM_PACKAGE_COUNT,
  BLOCKED_NPM_PACKAGE_GROUPS,
  BUILTIN_NPM_LIBRARIES_META,
  checkNpmDependenciesCompatibility,
  extractNpmImportsFromSource,
  getRootNpmPackageName,
  isBlockedNpmPackage,
  isNpmRangeSatisfied,
  isValidNpmPackageName,
  isValidNpmRangeString,
} from './npmLibraries';
export type {
  ValdevraNpmCompatibilityEntry,
  ValdevraNpmCompatibilityReport,
  ValdevraNpmLibraryCategory,
  ValdevraNpmLibraryDescriptor,
  ValdevraNpmLibraryMeta,
  ValdevraNpmLibraryReportRow,
  ValdevraNpmRegistryReport,
  ValdevraNpmSelfTestResult,
  ValdevraPluginLibrariesAPI,
} from './npmLibraries';

export {
  REVIEW_NICHE_PRESETS,
  buildAutoplayEmbedUrl,
  clampReviewScore,
  computeDiscountPercentLabel,
  computeDiscountPercentValue,
  computeReviewAverage,
  formatScoreForScale,
  getReviewNichePreset,
  getScoreVerdictLabel,
  parseSocialVideoUrl,
  resolveEntryReviewData,
  resolveReviewCoverImage,
} from './reviewMeta';
export type {
  ParsedSocialVideo,
  ResolvedReviewData,
  ReviewResolveDefaults,
  ValdevraAffiliateButtonStyle,
  ValdevraAffiliateOffer,
  ValdevraAnimationStyle,
  ValdevraArticleFormat,
  ValdevraCoverImageSource,
  ValdevraReviewAspect,
  ValdevraReviewBoxPosition,
  ValdevraReviewNicheId,
  ValdevraReviewNichePreset,
  ValdevraReviewSpec,
  ValdevraSocialVideoPlatform,
  ValdevraVideoPosition,
} from './reviewMeta';

export {
  isNumericCellValue,
  normalizeCalloutData,
  normalizeTableData,
  resolveArticleFormatDisplayLabel,
  tokenizeCodeLine,
} from './specialRendering';
export type {
  CalloutVariant,
  CodeToken,
  CodeTokenKind,
  NormalizedCalloutData,
  NormalizedTableData,
} from './specialRendering';

// Re-export Valdevra.js Core (@valdevra/core) runtime, DI, signals, validation, config, env, telemetry, store & adapters
export {
  VALDEVRA_RELEASE,
  VALDEVRA_SDK_VERSION,
  ValdevraDIError,
  ValdevraEnvError,
  ValdevraValidationError as ValdevraCoreValidationError,
  VwfLifecycleError,
  adaptLogger,
  adaptRedisLikeCache,
  adaptSchema,
  batch,
  computed,
  createContainer,
  createLogger,
  createMemoryCacheAdapter,
  createMetricsRegistry,
  createQueryClient,
  createStore,
  createToken,
  createTracer,
  createValdevraApp,
  defineConfig,
  defineEnv,
  defineExtensionPoint,
  defineModule,
  definePlugin,
  effect,
  getSignalSnapshots,
  satisfiesSemver,
  signal,
  untrack,
  v,
} from '@valdevra/core';
export type {
  CacheAdapter,
  ComputedSignal,
  InjectionToken,
  LatencyHistogram,
  ResolvedValdevraConfig,
  Schema,
  ServiceDescriptor,
  ServiceGraphNode,
  ServiceLifetime,
  ServiceScope,
  Signal,
  SignalOptions,
  SignalSnapshot,
  StandardSchemaV1,
  StorageAdapter,
  StoreOptions,
  TraceRecord,
  TraceSpanRecord,
  ValdevraLoggerAdapter,
  ValdevraUserConfig,
  VwfApplication,
  VwfCapabilityRecord,
  VwfDiagnosticsReport,
  VwfDisposableResource,
  VwfExtensionPoint,
  VwfExtensionPointRecord,
  VwfHealthCheckResult,
  VwfHealthProbeFn,
  VwfHealthReport,
  VwfHookName,
  VwfLifecyclePhase,
  VwfModuleDefinition,
  VwfModuleRecord,
  VwfPluginContext,
  VwfPluginDefinition,
  VwfPluginRecord,
  VwfRequestScope,
  VwfRuntimeContext,
} from '@valdevra/core';
