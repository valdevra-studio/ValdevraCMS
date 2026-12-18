# Official Valdevra.js Framework Verification (`valdevra-studio/valdevra.js`)

This document records the directly verified capabilities, architecture, and conventions of the authoritative Valdevra.js framework repository at [https://github.com/valdevra-studio/valdevra.js](https://github.com/valdevra-studio/valdevra.js), inspected from the official source checkout (`main` / `v1.1.0`).

---

## 1. Framework Version and Release

- **Authoritative Source:** `https://github.com/valdevra-studio/valdevra.js`
- **Latest Stable Tag / Release:** `v1.1.0` (`VALDEVRA_RELEASE = '1.1.0'`, `VALDEVRA_SDK_VERSION = '1.1.0'` in `src/valdevra/runtime.ts`)
- **Workspace Packages Used by ValdevraCMS:**
  - `@valdevra/types` (`1.1.0`) — pure TypeScript architectural contracts and adapter interfaces
  - `@valdevra/core` (`1.1.0`) — zero-dependency microkernel, DI, signals, validation, forms, compiler, styles, i18n, SEO/a11y, security, testing, router, and data primitives (`19` modular ESM subpaths)
  - `@valdevra/react` (`1.1.0`) — optional React 18/19 bindings (`.` browser-safe hooks/boundaries, `./server` for `react-dom/server` & RSC Flight)
  - `@valdevra/server` (`1.1.0`) — HTTP/Edge Fetch, routing, middleware, SQL repositories, auth/sessions/OAuth2/OIDC, storage, streaming SSR/SSG/ISR, GraphQL, OpenAPI/codegen, and `./adapters`
  - `@valdevra/cli` (`1.1.0`) — zero-dependency CLI (`create`, `dev`, `build`, `preview`, `start`, `deploy`, `inspect`, `generate`, `migrate`, `cache`, `bench`, `lint`, `typecheck`, `doctor`, `audit`)

---

## 2. Installation Requirements

- **External Runtime Dependencies in `@valdevra/*`:** `0` across all published packages (`@valdevra/types`, `@valdevra/core`, `@valdevra/react`, `@valdevra/server`, `@valdevra/cli`).
- **Optional Peer Dependencies:**
  - `@valdevra/react`: `react` (`^18.0.0 || ^19.0.0`), `react-dom` (`^18.0.0 || ^19.0.0`), `@valdevra/core` (`^1.1.0`)
  - `@valdevra/server`: `@valdevra/core` (`^1.1.0`), `express` (`^4.18.0 || ^5.0.0`, optional), `ws` (`^8.14.0`, optional)
  - `@valdevra/cli`: `@valdevra/core` (`^1.1.0`), `@valdevra/server` (`^1.1.0`)
- **Workspace Protocol:** Uses universal SemVer ranges (`^1.1.0`) with zero `workspace:*` lock-in.
- **Note on npm Registry Availability:** As verified via `COMPATIBILITY.md`, the workspace packages in `packages/*` are bundled directly in the repository and aliased via `tsconfig.json`, `vite.config.ts`, and `vitest.config.mts`.

---

## 3. Runtime Requirements

- **Framework Supported Node.js Versions:** `^20.19.0 || >=22.12.0` (`packages/*` declare `engines.node >=20.11.0`; CLI-generated Node starters running native TypeScript stripping directly declare `>=22.18.0`).
- **Verified Container Runtime:** Node.js `v22.24.0`.
- **Portable Runtime Detection:** `detectRuntimeEnvironment()` in `@valdevra/core` detects `'node' | 'deno' | 'bun' | 'edge-worker' | 'browser'` without importing platform globals.
- **Browser Isolation Boundary:**
  - `@valdevra/core` (root + all 19 subpaths) and `@valdevra/react` (root `.`) contain **zero** `node:*` built-in imports and **zero** `react-dom/server` imports.
  - Node/server APIs are strictly isolated to `@valdevra/server`, `@valdevra/cli`, and `@valdevra/react/server`.

---

## 4. Routing Architecture

Verified in `src/valdevra/router.ts`, `src/valdevra/ssr.ts`, and `src/valdevra/staticRender.ts`:

- **Declarative & File-Based Routing:** `createRouter()`, `defineRoute()`, `defineTypedRoute()`, `compileFileRoutes()`, and `generateRouteManifest()`.
- **App Route Compilation:** `compileAppRoutes(pages, endpoints)` compiles declarative `definePage()` and `defineEndpoint()` definitions into a manifest and SSR renderer.
- **Features:** Nested layouts and route groups (`(group)`), static/dynamic/optional/catch-all (`*rest`) segments, search param parsing (`parseSearchParams`, `flattenSearchParams`, `serializeSearchParams`), safe redirect validation (`isSafeRedirectTarget`), browser history binding (`bindBrowserRouter`), remote route handlers (`createRouteRequestHandler`, `createRemoteRouteClient`), and SSG/ISR (`buildStaticSite`, `createIsrEngine`).
- **ValdevraCMS Integration:** Uses `compileAppRoutes()` in `src/server/valdevraServer.ts` for declarative pages (`/`, `/archive/:type`, `/search`, `/about`, `/posts/:slug`, `/:slug`, `/admin`, `/admin/*rest`) and signal-backed client navigation (`valdevraPathnameSignal`, `valdevraSearchSignal`) in `src/core/navigation.tsx`.

---

## 5. Server Architecture

Verified in `src/valdevra/edgeHttp.ts`, `src/valdevra/ssr.ts`, `src/valdevra/realtime.ts`, `src/valdevra/storage.ts`, and `server.ts`:

- **Portable Web Fetch & Node Adapters:** `createFetchHandler()` (`Request -> Response`), `createNodeHttpRequestListener()`, and optional Express mounting via `mountEndpoints(app, endpoints)`.
- **Kernel & Request Scoping:** `createValdevraApp()` manages lifecycle phases (`idle -> initializing -> booted -> ready -> shutting_down -> stopped` / `error`), topological modules (`defineModule`), capability discovery (`registerCapability`), health probes (`registerHealthCheck`, `checkHealth`), and per-request DI scopes (`createRequestScopeMiddleware()`).
- **Graceful Shutdown:** `attachGracefulShutdown(server, { hooks, onLog, exitProcess })` handles `SIGINT`/`SIGTERM` cleanly.
- **Additional Built-In Server Subsystems:** Realtime WebSocket/SSE hub (`createRealtimeHub`, `createChannelClient`, `createSseSubscription`), unified object storage (`createStorageDisk`, `createMemoryStorageAdapter`, `createLocalStorageAdapter`, `createStorageRegistry`), background jobs/cron (`createJobQueue`, `createScheduler`, `createEventBus`), workflow DAGs (`createWorkflowEngine`), multi-tenancy (`createTenantRegistry`), GraphQL (`createGraphqlHandler`, `createDataLoader`), and RSC Flight (`createRscHandler`).
- **ValdevraCMS Server Entrypoint:** `server.ts` validates `PORT`/`NODE_ENV` with `defineEnv()`, initializes `createCmsValdevraServerRuntime()`, mounts `/api/*` endpoints and middleware pipeline on Express, attaches Vite dev middleware in development or serves `dist/` static assets in production, and attaches `attachGracefulShutdown()`.

---

## 6. Middleware Capabilities

Verified in `src/valdevra/middleware.ts` and `src/valdevra/edgeHttp.ts`:

- **Pipeline Composer:** `createPipeline().use(...)` executes ordered `NamedMiddleware` stages with short-circuiting and trace steps.
- **Built-In Middleware:**
  - `requestId()` — assigns/propagates `x-request-id`
  - `securityHeaders()` — sets `X-Content-Type-Options: nosniff`, `X-Frame-Options`, CSP, HSTS, Referrer-Policy
  - `cors()` — configurable origin/methods/headers/credentials handling
  - `rateLimit()` — sliding/fixed window rate limiting with `X-RateLimit-*` headers
  - `bearerAuth()` — token extraction and verification
  - `validateBody(schema)` & `validateQuery(schema)` — validates via `v.*`, Zod, or Standard Schema v1
  - `timeout()` & `compress()`
  - `cookieCsrfGuard()` & `responseCache()` (fail-closed `Vary`/SWR/`HEAD` response caching)
  - `sessionMiddleware()` (in `auth.ts`)
  - `tracingMiddleware()` & `errorBoundary()` (in `telemetry.ts`)
  - `healthMiddleware()` (in `telemetry.ts`)

---

## 7. Database Integration Options

Verified in `src/valdevra/repository.ts` and `src/valdevra/adapters.ts`:

- **Built-In Parameterized SQL Engine:**
  - `defineTable()` + `createRepository()` supporting `'postgres'` and `'sqlite'` dialects with parameterized SQL compilation (`compileSqlQuery`, `compileAggregateSql`, `compileInsertSql`, `compileInsertManySql`, `compileUpsertSql`, `compileUpdateWhereSql`, `compileDeleteWhereSql`).
  - `createConnectionPool()`, `createReadWriteDatabase()`, `createDatabaseRegistry()`, `createUnitOfWork()`, `createRetryableDriver()`, `createInstrumentedDriver()`, `checkDatabaseHealth()`, `createMigrationRunner()` (with transactional `rollbackOn`), and `createSeedRunner()`.
- **External SQL Pool Adapter:** `adaptSqlPool()` adapts `pg` or SQLite pools to `DatabaseDriverAdapter` with client pinning.
- **ValdevraCMS Persistence:** Preserves the CMS's client-side zero-backend persistence contract (`IValdevraDataAdapter` with `IndexedDBAdapter` and `MemoryDataAdapter` in `src/core/storage/adapter.ts`) backed by `@valdevra/core` `createMemoryCacheAdapter` and `createQueryClient` for query caching and invalidation.

---

## 8. API Implementation Patterns

Verified in `src/valdevra/ssr.ts`, `src/valdevra/openapi.ts`, `src/valdevra/codegen.ts`, and `src/valdevra/data.ts`:

- **Typed Schema-Validated Endpoints:** `defineEndpoint({ id, method, path, summary, requestSchema, querySchema, headersSchema, responseSchema, handler })` accepts Valdevra `v.*` schemas, Zod schemas, or Standard Schema v1 (`~standard`) schemas via `adaptSchema()`.
- **OpenAPI 3.1 & TypeScript Client Generation:** `generateOpenApiSpec()` and `generateTypeScriptClient()` emit OpenAPI 3.1 documents and typed fetch clients automatically from `endpoints`.
- **Isomorphic Loaders & Actions (`@valdevra/core/data` & `@valdevra/server/adapters`):** `defineDataLoader()`, `defineAction()`, `createDataClient()`, `createActionClient()`, `createActionRegistry()`, `createActionHandler()`, `createDataLoaderHandler()`, and `createActionCsrfManager()`.
- **ValdevraCMS API Endpoints:** `/api/health`, `/api/cms/runtime`, `/api/valdevra/manifest`, `/api/valdevra/openapi.json`, `/api/valdevra/sdk.ts`, `/api/valdevra/ssr`, `/robots.txt`, and `/sitemap.xml`.

---

## 9. Frontend Rendering Capabilities

Verified in `src/valdevra/view.ts`, `src/valdevra/react.tsx`, `packages/react/src/server.tsx`, `src/valdevra/streaming.ts`, and `src/valdevra/staticRender.ts`:

- **Independent Native View Engine (`@valdevra/core/view`):** Zero-React fine-grained rendering (`h`, `Fragment`, `defineComponent`, `Show`, `For`, `Dynamic`, `ErrorBoundary`, `Suspense`, `lazyComponent`, `mountView`, `hydrateView`, `hydrateIslands`, `renderViewToString`, `renderViewToStream`, `renderValdevraPage`).
- **Optional React 18/19 Adapter (`@valdevra/react` & `@valdevra/react/server`):**
  - Client hooks & components: `<ValdevraProvider>`, `useValdevraApp`, `useValdevraPhase`, `useService`, `useOptionalService`, `useSignal`, `useComputed`, `useStore`, `useDataQuery`, `useServerAction`, `useForm`, `useFormField`, `useFieldArray`, `<VwfErrorBoundary>`, `<VwfSuspenseBoundary>`, `<ValdevraIsland>`, `<ValdevraRscOutlet>`, `callRscAction()`.
  - Server rendering (`./server`): `renderReactElementToSsrDocument()`, `renderRscFlightStream()`, `createRscHandler()`, `defineClientReference()`, `defineServerAction()`.
- **ValdevraCMS Rendering:** React 19 SPA compiled by Vite with strict CSS surface isolation (`[data-valdevra-surface="admin"]` and `[data-valdevra-surface="frontend"]`), `<ValdevraProvider>` + `<VwfErrorBoundary>` fault isolation, signal-backed navigation, and `/api/valdevra/ssr` server-side rendering via `compileAppRoutes()`.

---

## 10. Authentication Integration Options

Verified in `src/valdevra/auth.ts` and `src/valdevra/edgeHttp.ts`:

- **Built-In Token, Password & MFA Primitives:**
  - `createJwtManager()` — HS256 JWT signing/verification with `jti` rotation
  - `createApiKeyStore()` — prefixed API keys with scoped verification
  - `definePolicy()`, `authenticateJwtOrApiKey()`, `requirePermission()`, `requireScopes()` — RBAC & ABAC policy evaluation
  - `createPasswordHasher()` — PBKDF2 hashing & timing-safe verification
  - `createTotpManager()`, `createAccountLockoutManager()`, `createOneTimeTokenStore()`
- **Server Sessions, OAuth2 & OIDC:**
  - `createServerSessionStore()` + `createMemorySessionBackend()` + `sessionMiddleware()` (SHA-256 hashed session IDs, idle/absolute TTLs, fixation-safe `rotate()`, multi-device revocation)
  - `verifyJwtWithJwks()` (`RS256`/`RS384`/`RS512`/`ES256`/`ES384` Web Crypto verification, rejecting `alg: 'none'`)
  - `fetchOidcDiscovery()`, `createOAuth2Client()`, `createOidcClient()`, `createGoogleOidcConfig()`, `createGitHubOAuthConfig()`, `createGenericOAuthConfig()` (PKCE S256 + CSPRNG single-use `state`/`nonce`)
- **External Auth Adapter:** `AuthProviderAdapter` in `@valdevra/core/adapters` for custom verifiers.

---

## 11. Build and Deployment Commands

Verified in `package.json`, `vite.config.ts`, `server.ts`, and `src/valdevra/deployers.ts`:

- **Development:** `npm run dev` (`tsx server.ts` — runs Express + Valdevra.js runtime + Vite middleware on port `3000`)
- **Client Production Build:** `npm run build` (`vite build` -> outputs optimized code-split ESM bundles into `dist/`)
- **Production Server Start:** `NODE_ENV=production npm start` (`node server.ts` -> serves `/api/*` and `dist/` static assets on port `3000`)
- **Valdevra CLI Commands (`npm run valdevra -- <cmd>`):**
  - `doctor` — runtime check, Universal Pro Audit (`15/15`), and static scan
  - `audit [universal|security|a11y|seo]` — built-in security, accessibility, and SEO static audits
  - `inspect [routes|modules|plugins|capabilities|config|env|all]` — project symbol and route introspection
  - `lint` — Valdevra boundary & security static checks
  - `deploy [cloudflare-workers|vercel-edge|deno-deploy|fly-io|docker-node]` — edge/cloud manifest compilation

---

## 12. Supported TypeScript and JavaScript Conventions

- **Module Format:** Pure ESM (`"type": "module"`).
- **TypeScript Configuration:** Strict mode (`strict: true`, `strictNullChecks: true`, `noImplicitAny: true`, `target: "ES2022"`, `moduleResolution: "bundler"`, `isolatedModules: true`, `allowImportingTsExtensions: true`).
- **Node Native Type-Stripping Compatibility:** Direct `node server.ts` and `node packages/cli/src/bin.ts` execution uses erasable TypeScript syntax, explicit `.ts`/`.tsx` extensions on direct relative server imports, and `import type` for type-only imports.
- **Validation Interop:** Supports both Valdevra's zero-dep `v.*` validator (`~standard` v1) and Zod schemas (`adaptSchema`).
- **No Next.js:** Zero `next` packages, zero `app/` directory, zero `next.config.*`, and zero `'use client'` Next.js app-router assumptions.

---

## 13. Testing Recommendations

- **Node Native Test Runner (`tsx --test` / `node --test`):**
  - CMS microkernel, routing, runtime, and server migration suites: `npx tsx --test src/core/__tests__/kernel.test.ts src/core/__tests__/routing.test.ts src/core/__tests__/valdevra-js-core.test.ts src/core/__tests__/valdevra-server-migration.test.ts`
  - Framework & workspace package suites: `npx tsx --test src/valdevra/valdevra.test.ts packages/types/src/types.test.ts packages/core/src/core.test.ts packages/server/src/server.test.ts packages/react/src/react.test.tsx packages/cli/src/cli.test.ts`
- **Built-In Testing Engine (`@valdevra/core/testing` & `@valdevra/server/adapters`):** `createTestSuite()`, `createSpy()`, `spyOn()`, `createFakeClock()`, `createSnapshotStore()`, `createTestDom()`, `renderTestView()`, and `createTestHttpClient()`.
- **Vitest (`npm test`):** Runs `src/core/__tests__/kernel.vitest.test.ts` and `src/core/__tests__/standard-api.test.ts` for full catalog, theme, plugin, and SDK compliance verification.
- **Static & Type Gates:** `npm run typecheck`, `npm run lint`, `npm run valdevra -- doctor`, and `npm run valdevra -- audit`.
