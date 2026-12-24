# Valdevra Packages Registry (`valdevra-packages-registry`)

## Overview
**Valdevra Packages Registry** is a first-party master plugin built strictly on `@cmsvaldevra/sdk` and native Valdevra.js helpers (`@/src/valdevra/*`). It manages a catalog of **150 independent application-feature package specifications** across **14 categories (A–N)** and organizes its architecture into **34 internal Registry modules** inside one maintainable master plugin.

It does **not** replace the ValdevraCMS microkernel, `@cmsvaldevra/sdk`, theme infrastructure, plugin catalog, or Valdevra Studio dashboard.

## Architectural Layers
- **Layer A — Valdevra.js Framework**: `@valdevra/*` workspaces (v1.1.0 compatibility target).
- **Layer B — ValdevraCMS Infrastructure**: Existing `@valdevra-cms/*` packages and SDK contracts.
- **Layer C — Valdevra Packages Registry**: Independent application-feature packages managed per project through this master plugin.

## Implementation Honesty
- **Executable Reference Runtime Modules (11 / 150)**: All 10 Category A (Application Foundation) packages (`app-core-services`, `app-configuration`, `app-module-manager`, `app-lifecycle`, `app-feature-flags`, `app-event-manager`, `app-service-registry`, `app-health-manager`, `app-permissions`, `app-environment-profiles`) plus `data-validation-manager`. Each exposes real project-scoped callable actions accessible via `controller.invokeRuntimeAction()` and the interactive **Runtime** tab inside Package Details.
- **Tracked Specifications (139 / 150)**: Audited against existing ValdevraCMS and plugin implementations (`AUDITING`, `SPECIFICATION_READY`, or `NOT_STARTED`). None are falsely marked `RELEASED` or given fabricated ratings/downloads.
- **Default State**: All 150 packages start **uninstalled and inactive**. `installPackage()` and `activatePackage()` are strictly separated actions.

## Key Capabilities
1. **34 Internal Modules**: Documented with explicit contracts in `src/plugins/valdevra-packages-registry/catalog/internalModules.ts`.
2. **DAG Dependency Resolver**: Kahn topological ordering, DFS cycle detection, missing dependency detection, and strict separation of optional dependencies (never auto-installed or auto-activated).
3. **Strict Project Isolation**: Independent `ProjectPackageEnvironment` maps per project ID (`root`, `project-a`, `project-b`, etc.) isolating installs, activations, configs, policy restrictions, circuit breakers, and rollback snapshots.
4. **Transactional Activation Rollback**: Disposes partial runtime mounts and restores pre-transaction state if any package fails during activation.
5. **Per-Package Circuit Breakers**: Repeated runtime faults isolate only the failing package without disabling unrelated active packages.
6. **Integrity & Static Security Scanner**: Deterministic checksum verification (`vdr-...`) clearly separated from publisher signatures, plus checks for `eval()`, `new Function()`, `innerHTML`, `dangerouslySetInnerHTML`, path traversal, hardcoded secret patterns, and least-privilege permission tiers.
7. **Package Factory & AI Builder Discovery**: Duplicate detection, native TypeScript bundle generation (`manifest.ts`, `contracts.ts`, `settings.ts`, `index.ts`, `package.test.ts`, `README.md`), explicit approval gate before publishing, and minimal-set recommendation API via SDK service `packages-registry:core`.
8. **Backup & Recovery**: Schema-validated JSON export and restore (`schemaVersion: 1`).
