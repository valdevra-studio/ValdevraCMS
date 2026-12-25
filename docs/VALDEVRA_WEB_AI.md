# Valdevra Web AI — Source Audit, Architecture & Compatibility Matrix

## 1. Purpose

`valdevra-web-ai` is the **Valdevra Web AI Master Plugin** inside Valdevra Studio. It implements the independent plugin ecosystem architecture:

- **Preserves existing ValdevraCMS, Valdevra.js, `@cmsvaldevra/sdk`, and plugins** without modifying unrelated plugins' private files.
- **Owns its specialized AI/LLM runtime contracts and CPU-first Valdevra Compute Engine** (`src/valdevra/compute.ts`, public API independent of Web AI).
- **Zero WebGPU policy**: The Compute Engine uses a CPU-first execution backend (`cpu-native`) with no WebGPU foundation and no hidden WebGPU fallback. Unimplemented accelerators (GPU, NPU, CUDA, Metal, ROCm) are honestly reported as `unsupported`.
- **Three-level registry**: Global Valdevra Registry (reusing `PLUGIN_CATALOG_DATABASE` + `valdevra-packages-registry`), Master Plugin Registry (`owned` vs `external` references), and Project Registry (strictly isolated per `projectId`).
- **45 logical modules (Groups A–F)** packaged initially inside `valdevra-web-ai` with independent contracts, versions, dependencies, permissions, extraction readiness, and isolated error boundaries.

---

## 2. Phase 1 Source Audit & Compatibility Matrix

All statuses below are verified against the actual repository source tree.

| Capability / Integration | Real Source Path / ID | Classification | Notes |
| --- | --- | --- | --- |
| ValdevraCMS Plugin SDK | `@cmsvaldevra/sdk` (`defineValdevraPlugin`, `definePluginSettings`, `validateExternalPlugin`, `navigateValdevra`, `API_VERSION`) | **VERIFIED EXISTING** | Used directly for manifest, settings, lifecycle, routes, menus, slots, commands, and service registration/consumption. |
| Plugin Discovery & Catalog | `src/catalog/pluginsCatalog.tsx` (`CURATED_PLUGIN_CATALOG`, `PLUGIN_CATALOG_DATABASE`, `import.meta.glob`) | **VERIFIED EXISTING** | Curated entry added alongside automatic drop-in discovery. |
| Master Plugin Suites | `src/catalog/masterPluginsCatalog.ts` (`MASTER_PLUGIN_CATALOG`) | **VERIFIED EXISTING** | Suite `master-valdevra-web-ai` references real existing plugin IDs. |
| Global Package Registry | `src/plugins/valdevra-packages-registry` (`packages-registry:core`, `/admin/packages-registry`, 150 packages, 34 modules) | **VERIFIED EXISTING** | Reused as the Global Package Registry reference — NOT duplicated. |
| AI Engineering Master | `src/plugins/valdevra-ai-software-engineering` (`ai-engineering:core`, `/admin/ai-engineering`) | **VERIFIED EXISTING** | Reused via public contract; not duplicated or modified. |
| AI Engineering Builder | `src/plugins/valdevra-ai-software-engineering-builder` | **VERIFIED EXISTING** | Referenced as an existing factory ecosystem member. |
| AI Agent Development Platform | `src/plugins/valdevra-ai-agent-development-platform` | **VERIFIED EXISTING** | Shared platform member for RAG/MCP/guardrails. |
| Multi-Database Orchestration | `src/plugins/valdevra-multi-database`, `valdevra-db-postgres`, `valdevra-db-firestore` | **VERIFIED EXISTING** | Project-scoped DB orchestration; referenced for DB engineering guidance. |
| Native Developer Studios (7) | `valdevra-ui-studio`, `valdevra-form-builder`, `valdevra-icon-studio`, `valdevra-design-system-studio`, `valdevra-state-inspector`, `valdevra-motion-studio`, `valdevra-developer-tools` | **VERIFIED EXISTING** | Discovered by Reuse Engine; never duplicated. |
| Valdevra AI Core Contracts | `src/valdevra/ai/` (`models.ts`, `agents.ts`, `tools.ts`, `events.ts`, `context.ts`, `hitl.ts`, `evals/`, `memory/`, `protocols/`) | **VERIFIED EXISTING** | Reused for model adapters, guardrails, and SSRF validation (`validateProtocolUrl`). |
| Server AI Runtime & Routes | `src/valdevra/aiServerRuntime.ts`, `src/server/aiRoutes.ts`, `src/server/aiEngineeringRoutes.ts` | **VERIFIED WITH LIMITATIONS** | `aiRoutes.ts` supports configured external API keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) and local `OLLAMA_BASE_URL`. No bundled local GGUF/ONNX weights are shipped in the repo. |
| Project Auth & RBAC | `src/server/studioAuth.ts`, `src/server/projectRoutes.ts` (`authorizeProjectPermission`, `getProjects`, `getProjectCmsSnapshot`) | **VERIFIED EXISTING** | All project API routes enforce `401` before `404` and check `projects:read` / `projects:write`. |
| Valdevra Compute Engine | `src/valdevra/compute.ts` | **NEW IMPLEMENTATION** | Independent zero-dependency CPU-first compute runtime with hardware discovery, bounded memory allocator, priority queue, pipeline runner, cancellation, and honest capability reporting. |
| Web AI Master Plugin | `src/plugins/valdevra-web-ai/` | **NEW IMPLEMENTATION** | Orchestrates AI engine, model manager, 3-level registry, 45 logical modules, reuse engine, component generator, 13 specialist agents, 12-step workflows, security/quality engines, and 20-section dashboard. |
| Web AI Server Routes | `src/server/webAiRoutes.ts` (mounted in `server.ts`) | **NEW IMPLEMENTATION** | Hardware discovery (`node:os`), real CPU workload execution, loopback-only SSRF-guarded local inference probe, atomic `0o600`/`0o700` project-isolated persistence under `.valdevra-data/web-ai/`. |
| Local Bundled LLM Weights (GGUF/ONNX/llama.cpp) | None installed in `package.json` | **NOT SUPPORTED** | Repo has zero native LLM/GPU runtime dependencies. Local inference works through: (a) honest built-in deterministic planning engine (`builtin-deterministic-planner`), or (b) user-configured loopback-only Ollama / OpenAI-compatible local endpoints (`127.0.0.1` / `localhost` / `[::1]`). |
| GPU / NPU / WebGPU Acceleration | None | **NOT SUPPORTED** | Explicitly excluded per specification. `webgpuSupported: false`, no fallback to WebGPU. |

---

## 3. Public Service Contracts

Registered via `@cmsvaldevra/sdk` `services`:

- `web-ai:compute` — Standalone `ValdevraComputeEngine` (hardware discovery, CPU backend, memory pool, work queue, pipeline execution, benchmarks, cancellation). Zero dependency on Web AI.
- `web-ai:engine` — `WebAiModelEngine` (tokenizer, context window budgeter, KV-cache estimator, model registry/router, session manager, streaming inference, specialization/training consent guard).
- `web-ai:core` — `WebAiController` (master orchestrator, 45-module registry & error boundaries, 3-level registry, reuse analyzer, component generator, specialist agents, workflows, security/quality/readiness checks).

---

## 4. Security & Isolation Model

- **Authentication first**: Every `/api/studio/web-ai/*` and `/api/studio/projects/:projectId/web-ai/*` route validates authentication (`401`) before checking project existence (`404`) or role/permission (`403`).
- **Project isolation**: Project data is stored in separate files under `.valdevra-data/web-ai/projects/<safeId>.json` with `0o600` file mode and `0o700` directory mode using atomic write-and-rename.
- **No secret leakage**: Prompt/log/audit text passes through `redactSecrets()` before storage or inference.
- **Training consent guard**: Project files and knowledge entries are blocked from training datasets unless `trainingConsent === true` is explicitly recorded.
- **Loopback SSRF guard**: Local model endpoint probing and inference strictly reject non-loopback hosts, embedded URL credentials, and unsupported schemes.
- **Prototype-pollution protection**: Inbound JSON payloads reject `__proto__`, `constructor`, and `prototype` keys recursively.
- **No WebGPU**: The compute engine explicitly refuses any `webgpu` backend request with `UNSUPPORTED_BACKEND`.

---

## 5. Honest Capability Reporting

This plugin distinguishes between:
1. **Verified real execution**: Server hardware discovery (`node:os`), CPU compute pipelines/benchmarks, tokenization, context/KV-cache math, SHA-256 integrity hashing, static validation, security scanning, plugin manifest validation, project-isolated JSON persistence, and loopback-only HTTP model server probes when running locally.
2. **Deterministic planning engine**: Built-in architecture planning, reuse recommendations, component scaffolding, workflow simulation, and code review without pretending un-loaded 7B/70B LLM weights are executing.
3. **Unsupported capabilities**: WebGPU, CUDA, Metal, ROCm, NPU, and bundled binary LLM weight inference (reported accurately as `unsupported` / `not-installed`).

---

## 6. Mounted Express Server API (`src/server/webAiRoutes.ts`)

| Method & Path | Scope / Auth | Purpose |
| --- | --- | --- |
| `GET /api/studio/web-ai/hardware` | Authenticated | Real `node:os` CPU & RAM probe (`webgpuSupported: false`) |
| `GET /api/studio/web-ai/compute/diagnostics` | Authenticated | Live Compute Engine memory, queue, and task history diagnostics |
| `POST /api/studio/web-ai/compute/benchmark` | Superadmin | Executes real CPU Float64 matrix benchmark (refuses `webgpu`) |
| `GET /api/studio/web-ai/registry` | Authenticated | Global + Master registry overview |
| `POST /api/studio/web-ai/models/probe-local` | Superadmin | SSRF-guarded loopback-only Ollama / OpenAI-compat probe |
| `GET /api/studio/projects/:projectId/web-ai/state` | `401→404→projects:read` | Loads isolated project knowledge, artifacts, audits & registry |
| `POST /api/studio/projects/:projectId/web-ai/knowledge` | `401→404→projects:write` | Persists secret-redacted note (`trainingConsent: false`) atomically |
| `DELETE /api/studio/projects/:projectId/web-ai/knowledge/:entryId` | `401→404→projects:write` | Deletes persisted project knowledge note |
| `GET /api/studio/projects/:projectId/web-ai/artifacts` | `401→404→projects:read` | Lists persisted generated component artifacts |
| `POST /api/studio/projects/:projectId/web-ai/artifacts` | `401→404→projects:write` | Scans, redacts secrets, and saves generated artifact atomically |
| `POST /api/studio/projects/:projectId/web-ai/infer` | `401→404→projects:read` | Project-scoped secret-redacted deterministic inference |
| `POST /api/studio/projects/:projectId/web-ai/scan` | `401→404→projects:read` | Static security & policy scanner |
| `POST /api/studio/projects/:projectId/web-ai/reuse` | `401→404→projects:read` | Ecosystem Reuse-Before-Create decision engine |

---

## 7. Verified Integration Updates (2026-12-25)

- **Studio Bearer Auth Bridge Fix (`src/plugins/valdevra-web-ai/core/webAiController.ts`):** Attached `getStudioAuthHeaders()` from `@/src/valdevra/authBridge` (zero `src/core/*` imports) to all `/api/studio/*` Web AI requests so live server endpoints no longer return `401` when signed in (`studioAuth.ts` verifies `Authorization: Bearer` tokens exclusively).
- **Complete Server Lifecycle Wiring:**
  - `probeServerHardware()` tracks honest hardware source (`server-node-os` vs `browser-local`) and reports clear sign-in / error messages.
  - `runServerCpuBenchmark()` invokes `POST /api/studio/web-ai/compute/benchmark` (strictly `cpu-native`, surfaced in `ComputeAndHardwareView`).
  - `saveKnowledgeToServer()` inserts the server-returned redacted entry immediately into local project state and clears inputs on success.
  - `deleteKnowledgeFromServer()` invokes `DELETE /api/studio/projects/:projectId/web-ai/knowledge/:entryId` for server-persisted note IDs.
  - `syncKnowledgeFromServer()` also reports persisted server artifact count.
  - `loadArtifactsFromServer()` fetches `GET /api/studio/projects/:projectId/web-ai/artifacts` with Bearer auth into a per-project cache cleared on project switch; `saveArtifactToServer()` prepends newly saved artifacts immediately; surfaced in `WebAiSubViews.tsx` (`RegistryView`) via the **Server-Persisted Project Artifacts** panel.
- **Project-Scope Navigation Isolation:** Updated `WebAiWorkspace.tsx`'s project-mode header action from `Back to Studio` (`/admin/web-ai`) to `Back to Project` (`/admin/projects/:projectId`), keeping navigation inside Level 2 (`AdminShell` retains the single explicit `Back to Valdevra Studio` link).
- **Verification:** `npm test` (28/28 files, 261/261 tests passed; `web-ai-client.vitest.test.ts` covers Bearer auth propagation, `loadArtifactsFromServer()`, `saveArtifactToServer()`, and `navigationScope.ts` helpers), `npm run typecheck` (0 errors), `discoverWorkspaceExtensions` (48/48 plugins compliant, 13/13 themes compliant).


