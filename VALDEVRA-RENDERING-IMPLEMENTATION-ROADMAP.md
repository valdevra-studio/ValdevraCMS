# Valdevra.js Rendering Engine — Implementation Roadmap

**Companion Documents:** `VALDEVRA-RENDERING-GAP-ANALYSIS.md`, `docs/rendering/RENDERING-ARCHITECTURE.md`, `docs/rendering/RENDERING-IMPLEMENTATION-STATUS.md`

Each phase is decomposed into steps and independently verifiable tasks (`R<phase>.<step>.<task>`). No existing working API is replaced; `src/valdevra/view.ts` remains the backward-compatible public barrel while internals modularize progressively under `src/valdevra/rendering/`.

---

## Phase R1 — Rendering Architecture & Contracts (`IN PROGRESS`)

### Step R1.1 — Architecture Evaluation & Boundaries
- **R1.1.1** Audit existing rendering files, exports, tests, and benchmarks. — `VERIFIED` (this session)
- **R1.1.2** Write ADR-001 comparing Direct DOM, Compiler-Assisted, VDOM, Incremental, Fine-Grained Reactive, and Hybrid strategies. — `VERIFIED` (`docs/rendering/RENDERING-ARCHITECTURE.md`)
- **R1.1.3** Create `VALDEVRA-RENDERING-GAP-ANALYSIS.md` and `VALDEVRA-RENDERING-IMPLEMENTATION-ROADMAP.md`. — `VERIFIED` (this session)
- **R1.1.4** Define typed `RenderMode`, `RenderStrategy`, `RenderExecutionContext`, `RendererInstance`, and `RendererConfig` contracts in `src/valdevra/rendering/contracts.ts`. — `PLANNED` (next)

### Step R1.2 — Eliminate Module-Global Render Stacks
- **R1.2.1** Replace module-global `contextStack`, `componentFrameStack`, and `idScopeStack` (`view.ts:276-278`) with per-render `RenderExecutionContext` (keeping sync stack fallback for standalone `provideContext`/`useId` compatibility).
- **R1.2.2** Capture and restore `RenderExecutionContext` inside `renderViewToStream`'s `boundary.renderResolved()` (`view.ts:1137`).
- **R1.2.3** Add concurrent/interleaved SSR + streaming context isolation regression tests.

**Acceptance Criteria:** Two overlapping stream renders with different `idPrefix` and `provideContext` values never bleed context or IDs into each other.

---

## Phase R2 — Native Rendering Core & Host Abstraction (`PARTIAL`)

### Step R2.1 — Complete Host Adapter Contract
- **R2.1.1** Extend `DomDocumentAdapter` / `DomElementLike` (`view.ts:1194-1229`) with optional `createElementNS`, `setAttributeNS`, `removeAttributeNS`, `createDocumentFragment`, `replaceChild`, `classList`, and `style` operations.
- **R2.1.2** Provide canonical browser, SSR/string, and in-memory test host adapters (`src/valdevra/rendering/host.ts`).
- **R2.1.3** Add SVG & MathML namespace tracking (`http://www.w3.org/2000/svg`, `http://www.w3.org/1998/Math/MathML`).

### Step R2.2 — Renderer Instance Lifecycle & Modular Extraction
- **R2.2.1** Extract `createRenderer(config)` factory managing isolated stats, host adapter, error handlers, diagnostics hook, and idempotent `dispose()`.
- **R2.2.2** Keep `mountView`, `hydrateView`, and `renderViewToString` as thin wrappers over the default renderer instance.

**Acceptance Criteria:** All 41 existing `@valdevra/core` tests pass unchanged; SVG elements mount with correct namespace URI on mock and real DOM hosts.

---

## Phase R3 — Component Rendering System (`PARTIAL`)

### Step R3.1 — Component Instance Model & Lifecycle Guards
- **R3.1.1** Define explicit instance state machine (`created → setup → mounted → updating → deactivated → destroyed`).
- **R3.1.2** Add `onBeforeUpdate`, `onAfterUpdate`, and `onDeactivate` hooks alongside existing `onMount`, `onCleanup`, and `onErrorCaptured`.
- **R3.1.3** Guard browser-only hooks (`onMount`) against accidental execution during SSR with dev-mode warnings.
- **R3.1.4** Wire `VWF_MEMO` (`view.ts:15`) or deprecate it cleanly to eliminate dead symbol exports.

### Step R3.2 — Dynamic, Lazy & Scoped Composition
- **R3.2.1** Add `retry()` / `reset()` support to `lazyComponent` (`view.ts:468-523`) after rejection.
- **R3.2.2** Add typed component event emitters (`emit` contract) and imperative `expose()` refs.
- **R3.2.3** Add dev-mode actionable prop validation diagnostics.

**Acceptance Criteria:** Invalid lifecycle transitions throw or warn predictably; rejected lazy components can recover via `retry()`.

---

## Phase R4 — Reactive Rendering & Scheduler (`PARTIAL`)

### Step R4.1 — Dedicated Update Scheduler & Transactions
- **R4.1.1** Create `src/valdevra/rendering/scheduler.ts` supporting `sync`, `microtask`, `frame` (`requestAnimationFrame` with timer fallback), and priority lanes (`immediate`, `normal`, `idle`), with deduplication and cancellation.
- **R4.1.2** Add `renderTransaction(fn)` coordinating batched signal writes with consistent flush and error rollback hooks.
- **R4.1.3** Benchmark scheduler overhead vs synchronous `effect()` flush.

### Step R4.2 — Keyed Reconciliation Updates
- **R4.2.1** Support reactive/in-place updates for reused keyed `<For>` items (instead of only moving stale DOM nodes on `view.ts:1733-1745`).
- **R4.2.2** Add regression tests verifying DOM identity preservation AND updated child state on reorder + mutate.

---

## Phase R5 — Advanced Primitives & Event Infrastructure (`PARTIAL`)

### Step R5.1 — Primitives & Control Flow
- **R5.1.1** Add `Switch` / `Match` multi-branch conditional primitive complementing `Show`.
- **R5.1.2** Sync interactive form DOM properties (`checked`, `selected`, `indeterminate`, `multiple`, numeric `value`) during mount and hydration.
- **R5.1.3** Support dynamic `Portal` target updates and clean migration without losing context/disposers.

### Step R5.2 — Event Rendering System
- **R5.2.1** Support event listener options (`capture`, `passive`, `once`) and safe modifier helpers (`preventDefault`, `stopPropagation`).
- **R5.2.2** Support dynamic event handler updates without recreating DOM nodes.
- **R5.2.3** Evaluate optional root-level event delegation for high-count lists with benchmark evidence.

---

## Phase R6 — Server Rendering Hardening & Unification (`PARTIAL`)

### Step R6.1 — Immediate Security Fixes (Priority 1)
- **R6.1.1** Neutralize `</style` breakouts inside `renderValdevraPage` (`view.ts:1181`).
- **R6.1.2** Neutralize unmatched `</template` breakouts inside `renderViewToStream` (`view.ts:1138`) by reusing `neutralizeUnmatchedTemplateClose` from `streaming.ts:72`.
- **R6.1.3** Replace raw `JSON.stringify` in `view.ts:853, 1020, 1170` with a shared safe JSON serializer (`</script>`, `\u2028`, `\u2029`, circular/BigInt handling, optional `serializeWireData` mode).
- **R6.1.4** Add `exposeErrorDetails?: boolean` to `StreamViewOptions` (default `false` in production) so `view.ts:985` does not leak raw internal error messages.
- **R6.1.5** Consolidate `escapeHtml`, `escapeHtmlText`, `escapeHtmlAttr`, and reuse `security.ts`'s `sanitizeUrl` in `view.ts`.

### Step R6.2 — Unify SSR / Stream Tree Walker
- **R6.2.1** Extract a single shared SSR serializer core parametrized by sync string collector vs async boundary collector, eliminating drift between `renderViewToString` and `renderViewToStream`.
- **R6.2.2** Reconcile `renderSsrDocument` (`ssr.ts:133`) and `renderValdevraPage` (`view.ts:1153`) around a single document shell builder.

---

## Phase R7 — Static & Hybrid Rendering (`PARTIAL`)

### Step R7.1 — Unified Route Rendering Mode Contract
- **R7.1.1** Unify mode enum (`'ssg' | 'isr' | 'ssr' | 'csr' | 'streaming' | 'hybrid'`) across `staticRender.ts`, `router.ts`, and `view.ts`.
- **R7.1.2** Emit static output validation checks (broken local assets, missing metadata, duplicate IDs) in `buildStaticSite`.

---

## Phase R8 — Streaming & Async Rendering (`PARTIAL`)

### Step R8.1 — Backpressure & Stream Lifecycle
- **R8.1.1** Implement pull-aware backpressure handling in `renderViewToStream` (`desiredSize` / `pull()`).
- **R8.1.2** Add per-boundary `timeoutMs`, retry policy, and fallback rendering for rejected/timed-out async boundaries.
- **R8.1.3** Guarantee pre-shell errors reject cleanly with structured diagnostics while post-shell errors emit safe inline recovery templates.

---

## Phase R9 — Hydration & Selective Activation (`PARTIAL`)

### Step R9.1 — Complete Suspense & Multi-Root `For` Hydration
- **R9.1.1** Update `Suspense` hydration (`view.ts:2675-2680`) to detect `vwf-b-<id>` markers, catch thrown promises, adopt resolved template content, and recover cleanly.
- **R9.1.2** Emit boundary markers or item wrappers for multi-root `<For>` items so markerless hydration never mis-slices sibling counts (`view.ts:2591-2625`).

### Step R9.2 — Selective, Partial & Progressive Island Hydration
- **R9.2.1** Unify the island markup contract between `streaming.ts:87-107` (`<valdevra-island>`) and `view.ts:854` (`data-vwf-island`).
- **R9.2.2** Support activation strategies in `hydrateIslands`: `'immediate'`, `'interaction'`, `'visible'` (`IntersectionObserver`), `'idle'` (`requestIdleCallback`), and `'manual'`, with priority ordering and cancellation handles.

---

## Phase R10 — Full-Stack Framework Integration (`MISSING` / `PARTIAL`)

### Step R10.1 — Router & Layout Rendering Bridge
- **R10.1.1** Create `createRouterRenderer(router, rootLayout)` binding `router.ts` matched routes, nested layouts, params, loading/error/not-found pages, and redirects directly to `view.ts` without remounting shared layouts.
- **R10.1.2** Preserve eligible layout component state across client navigations.

### Step R10.2 — Data, Forms, Styles & Assets Bridge
- **R10.2.1** Wire request-scoped `data.ts` SSR `serializeWireData` payloads into `renderValdevraPage` / `hydrateView` to prevent double-fetching.
- **R10.2.2** Automatically collect `StyleRegistry` entries (`styles.ts`), critical CSS, and `buildPreloadLinks` assets during SSR and streaming without duplication.
- **R10.2.3** Wire `seoA11y.ts` `renderSeoHeadTags` and optional dev-time WCAG warnings into page rendering.

---

## Phase R11 — Advanced Rendering (`MISSING`)

- **R11.1** Transitions (`Transition` component with enter/exit lifecycle, cancellation, `prefers-reduced-motion`).
- **R11.2** Optional virtualized list/grid primitive (`VirtualList` with visible range, overscan, dynamic measurement).
- **R11.3** Offscreen/deferred rendering helper with fallback when `IntersectionObserver`/`requestIdleCallback` are absent.
- **R11.4** Optional Web Components adapter (`customElements` attribute/property mapping + custom events).

---

## Phase R12 — Diagnostics & Developer Experience (`PARTIAL`)

- **R12.1** Component render counter, slow-render threshold warning, and DOM mutation tracer gated behind dev mode (tree-shakeable in prod).
- **R12.2** Structured rendering tree inspector and hydration mismatch summary report.
- **R12.3** Live-update / accessibility dev warning hooks.

---

## Phase R13 — Testing & Optimization (`PARTIAL`)

- **R13.1** Expand `src/valdevra/benchmarks.ts` with CSR initial mount, 1,000-row keyed reorder, streaming TTFB, hydration duration, and repeated mount/unmount memory stability benchmarks.
- **R13.2** Add stress tests: deep nesting, rapid signal churn, concurrent SSR/streaming isolation, repeated route transitions, error recovery.
- **R13.3** Add real browser DOM test suite (in addition to `DomDocumentAdapter` unit tests).

---

## Phase R14 — Production Readiness (`PLANNED`)

- **R14.1** Stabilize & document all `docs/rendering/*.md` guides matching real implemented APIs.
- **R14.2** Security audit of all HTML, URL, style, script, template, and wire serialization sinks.
- **R14.3** Verify workspace package builds (`packages/core`, `packages/server`, `packages/types`, `packages/react`, `packages/cms/*`) so both `tsx server.ts` and compiled `node server.ts` resolve cleanly.
- **R14.4** Verify tree-shaking and bundle-size budgets for minimal CSR & island hydration bundles.
