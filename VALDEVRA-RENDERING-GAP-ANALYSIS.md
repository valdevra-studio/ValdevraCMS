# Valdevra.js Rendering Engine — Gap Analysis

**Audit Date:** 2026-12-22
**Target:** Native Valdevra.js Rendering Engine (`src/valdevra/*`, `packages/core`, `packages/server`, `packages/react`, `packages/types`)
**Status Vocabulary:** `VERIFIED` | `PARTIAL` | `EXPERIMENTAL` | `DOCUMENTATION-ONLY` | `PLANNED` | `MISSING` | `UNKNOWN`

---

## 1. Executive Summary

Valdevra.js already ships a substantial, zero-React native rendering engine (`src/valdevra/view.ts`, 2,932 lines) paired with push-pull zero-glitch reactive signals (`src/valdevra/signals.ts`, 1,796 lines), SSR/document/cache helpers (`src/valdevra/ssr.ts`, 634 lines), SSG/ISR (`src/valdevra/staticRender.ts`, 956 lines), streaming SSR (`src/valdevra/streaming.ts`, 550 lines), an optional React/RSC adapter (`src/valdevra/rsc.ts`, 594 lines; `src/valdevra/rscClient.tsx`, 322 lines; `packages/react/`), styling/asset pipelines (`src/valdevra/styles.ts`, 1,528 lines), SEO/WCAG auditing (`src/valdevra/seoA11y.ts`, 2,080 lines), compiler/HMR (`src/valdevra/compiler.ts`, 2,836 lines), forms (`src/valdevra/form.ts`, 2,550 lines), and router (`src/valdevra/router.ts`, 4,153 lines).

**Current Verified Baseline:**
- `packages/core/src/core.test.ts`: **41/41 pass** (2,668 ms)
- `packages/server/src/server.test.ts`: **39/39 pass** (2,420 ms)
- `packages/react/src/react.test.tsx`: **2/2 pass** (782 ms)
- `runValdevraBenchmarks({ warmup: true })`: `view-ssr` **28,657 ops/s (34.90 µs/op)**, `signals-propagation` **370,089 ops/s (2.70 µs/op)**, `signals-batch` **636,276 ops/s (1.57 µs/op)**, `isr-engine-hit` **65,216 ops/s (15.33 µs/op)**, `router-match` **108,949 ops/s (9.18 µs/op)**.

However, inspecting the actual code reveals concrete architectural, correctness, security, and integration gaps that prevent Valdevra's renderer from meeting full enterprise production specifications:
1. **Monolithic module structure:** All native rendering (descriptor creation, component model, control flow, HTML SSR, streaming SSR, DOM mounting, keyed LIS, and hydration) lives in a single 2,932-line file (`src/valdevra/view.ts`).
2. **Module-global execution stacks:** `contextStack`, `componentFrameStack`, and `idScopeStack` (`view.ts:276-278`) are module globals — unsafe across interleaved async/concurrent streaming renders, and `renderViewToStream` invokes `boundary.renderResolved()` (`view.ts:1137`) **outside** root context/ID scopes.
3. **Host adapter limits:** `DomDocumentAdapter` (`view.ts:1225-1229`) lacks `createElementNS`, `setAttributeNS`, `DocumentFragment`, `replaceChild`, class/style/property operations, and form-property sync beyond `value` (`checked`, `selected`, `indeterminate`, `multiple`).
4. **Incomplete hydration & activation:** `Suspense` hydration (`view.ts:2675-2680`) skips fallback/pending recovery and `vwf-b-<id>` markers; no selective/progressive hydration triggers (interaction, visibility, idle, priority); `For` keyed reuse (`view.ts:1733-1745`) moves nodes via LIS without updating changed props/content under the same key; markerless `For` hydration assumes single-root items (`view.ts:2591-2625`).
5. **Security hardening gaps in `view.ts`:** Unescaped `options.styles` in `<style>` (`view.ts:1181`), unescaped `JSON.stringify` edge cases (`BigInt`, circular refs, `\u2028`/`\u2029`) in `renderValdevraPage` (`view.ts:1170`) and island props (`view.ts:853,1020`), missing `</template` neutralization in `renderViewToStream` (`view.ts:1138`) despite existing in `streaming.ts:72`, and raw `errObj.message` emission in production stream errors (`view.ts:985`).
6. **Missing framework integration:** `src/valdevra/router.ts` has **zero** imports or bindings to `src/valdevra/view.ts`; `view.ts` does not consume `StyleRegistry` (`styles.ts`), `serializeWireData` (`data.ts`), or `sanitizeUrl` (`security.ts`).

---

## 2. Existing Package & File Inventory

| Area | Primary File(s) | Lines | Re-exports / Consumers |
|---|---|---:|---|
| Native View Engine | `src/valdevra/view.ts` | 2,932 | `packages/core/src/view.ts`, `packages/core/src/index.ts`, `packages/server/src/index.ts`, `packages/types/src/index.ts` |
| Signals / Reactivity | `src/valdevra/signals.ts` | 1,796 | `packages/core/src/signals.ts`, `src/valdevra/view.ts` |
| SSR Core & RenderCache | `src/valdevra/ssr.ts` | 634 | `src/valdevra/index.ts`, `src/valdevra/staticRender.ts`, `src/valdevra/streaming.ts`, `packages/react/src/server.tsx` |
| SSG / ISR Engine | `src/valdevra/staticRender.ts` | 956 | `src/valdevra/index.ts`, `src/valdevra/benchmarks.ts` |
| Streaming SSR & SSE | `src/valdevra/streaming.ts` | 550 | `src/valdevra/index.ts` |
| RSC Flight Server/Client | `src/valdevra/rsc.ts`, `src/valdevra/rscClient.tsx` | 594 + 322 | `packages/react/src/server.tsx` (optional React adapter) |
| Compiler & HMR | `src/valdevra/compiler.ts` | 2,836 | `packages/core/src/compiler.ts` |
| Router | `src/valdevra/router.ts` | 4,153 | `packages/core/src/router.ts` (no `view.ts` integration) |
| Data / SafeWire | `src/valdevra/data.ts` | — | `serializeWireData`, loaders/actions (not consumed by `view.ts`) |
| Forms | `src/valdevra/form.ts` | 2,550 | `packages/core/src/form.ts` |
| Styles & Assets | `src/valdevra/styles.ts` | 1,528 | `StyleRegistry`, `scopeCss`, `compileCssModule`, `buildAssetManifest` |
| SEO & Accessibility | `src/valdevra/seoA11y.ts` | 2,080 | `renderSeoHeadTags`, `auditAccessibilityHtml`, `createFocusTrap` |
| Security | `src/valdevra/security.ts` | — | `sanitizeHtmlSubset` (used by `view.ts`), `sanitizeUrl` (unused by `view.ts`) |
| Benchmarks | `src/valdevra/benchmarks.ts` | 506 | 10 suites including `view-ssr` |
| React Optional Adapter | `packages/react/src/index.tsx`, `server.tsx` | — + 39 | Optional React 18/19 bindings |

---

## 3. Complete Feature Inventory & Status Classification

| Spec Area | Feature | Status | Evidence / Notes |
|---|---|---|---|
| 3.1 Rendering Core | `createRenderer` / isolated renderer instances / config / transactions | `MISSING` | `view.ts` exposes top-level functions backed by module globals (`contextStack`, `componentFrameStack`, `idScopeStack`). |
| 3.2 Representation | `VWF_ELEMENT`, `VWF_FRAGMENT`, `VWF_COMPONENT`, `VWF_FOR`, `VWF_PORTAL` | `VERIFIED` | `view.ts:10-15`. Note: `VWF_MEMO` (`view.ts:15`) is exported but never referenced. |
| 3.3 Host Abstraction | `DomDocumentAdapter` / `DomElementLike` / `DomTextLike` | `PARTIAL` | `view.ts:1194-1229`. Missing `createElementNS`, `setAttributeNS`, `DocumentFragment`, `replaceChild`, classList/style/property setters, form props. |
| 3.4 DOM Engine | Initial mount, fine-grained text/attr updates, keyed LIS moves, cleanup | `PARTIAL` | `mountView` (`view.ts:2821`), `computeLisIndexSet` (`view.ts:1289`). Missing SVG namespace, form props sync (`checked`/`selected`/`indeterminate`), keyed-item prop update. |
| 4.1–4.2 Components | `defineComponent`, `defaultProps`, `propsSchema`, `memoComponent`, `shallowEqualProps` | `VERIFIED` | `view.ts:181-241`. Instance state object/lifecycle FSM (`before-render`, `before-update`, `after-update`, `suspend`, `resume`) is `MISSING`. |
| 4.3–4.4 Props & Slots | Safe prop merge, `useSlots`, `Slot`, scoped slots, fallback | `VERIFIED` | `view.ts:105-124, 283-344`. Development prop diagnostics beyond Zod/Schema error message are `PARTIAL`. |
| 4.5 Lifecycle | `onMount`, `onCleanup`, `onErrorCaptured`, `useId` | `PARTIAL` | `view.ts:346-392`. Missing `onBeforeUpdate`, `onAfterUpdate`, `onDeactivate`, env guards against calling `onMount` during SSR. |
| 4.6 Communication | `createComponentContext`, `provideContext`, `useComponentContext` | `PARTIAL` | `view.ts:247-371`. Uses module-global stack; breaks across async boundaries in `renderViewToStream`. |
| 4.7 Dynamic / Lazy | `Dynamic`, `lazyComponent` with `preload()` | `VERIFIED` | `view.ts:445-523`. Missing retry/reset on rejected `lazyComponent`. |
| 5.1–5.3 Primitives | `h`, `Fragment`, text escaping, `trustedHtml`/`sanitizedHtml` | `VERIFIED` | SVG/namespaced elements and custom element property mapping are `MISSING`. |
| 5.4 Conditional | `Show` with `when` accessor & `fallback` | `VERIFIED` | `view.ts:398-412`. Multi-branch `Switch`/`Match` primitive is `MISSING`. |
| 5.5 Lists | `For` with `keyFn`, `fallback`, keyed LIS reconciliation | `PARTIAL` | `view.ts:414-428, 1557-1791`. Virtualization/windowing and same-key prop updates are `MISSING`. |
| 5.6 Templates | Native compiler template lowering + SourceMap v3 | `PARTIAL` | `compiler.ts` has template lowering & HMR; no runtime `defineTemplate` contract integrated directly with `view.ts`. |
| 5.7 Portals | `Portal` with `target` & `ssrFallback` | `VERIFIED` | `view.ts:430-443, 2054-2071, 2551-2569`. Dynamic target switching & overlay focus coordination are `MISSING`. |
| 5.8 Refs | `createRef`, ref assignment & cleanup on unmount | `VERIFIED` | `view.ts:39-45, 1461-1467`. Component imperative refs are `PARTIAL`. |
| 6.1–6.2 Reactivity | Push-pull zero-glitch DAG (`signal`, `computed`, `effect`, `effectScope`, `batch`, `untrack`) | `VERIFIED` | `signals.ts` verified by core tests #30 and benchmark suites. |
| 6.3–6.4 Scheduling | Batched/microtask/frame/priority rendering scheduler & transactions | `PARTIAL` | `batch` and `nextTick` exist in `signals.ts`; no dedicated priority/frame/deduplicated render scheduler or rollback transactions. |
| 7 Events | `on*` listener attach/remove on unmount | `PARTIAL` | `view.ts:1494-1500`. Missing delegation, `capture`/`passive`/`once` modifiers, dynamic handler swap without remount, typed component emit. |
| 8.1 CSR | `mountView` + `unmount` + `getStats` | `VERIFIED` | `view.ts:2821-2850`. |
| 8.2 SSR | `renderViewToString`, `renderValdevraPage`, `renderSsrDocument`, `createRenderCache` | `PARTIAL` | Works and tested, but `renderValdevraPage` duplicates `renderSsrDocument` and has raw `<style>` / JSON edge issues. |
| 8.3 Static / ISR | `defineStaticRoute`, `buildStaticSite`, `createIsrEngine` | `VERIFIED` | `staticRender.ts` tested in core/server suites and benchmarked (`65k ops/s`). |
| 8.4 Hybrid | Route/component rendering mode selection | `PARTIAL` | `staticRender.ts` supports `'ssg' | 'isr' | 'ssr'`; no unified `'csr' | 'island' | 'streaming'` contract shared with `router.ts`. |
| 8.5 Streaming | `renderViewToStream` (AbortSignal, timeout, nonce) + `renderStreamingSsr` + SSE | `PARTIAL` | `view.ts:910-1151` loses root context/idScope on resolved boundaries, omits `</template` neutralization, lacks explicit backpressure `pull()`. |
| 9.1–9.2 Hydration | `hydrateView`, marker & markerless hydration, mismatch reporting/recovery/throw | `VERIFIED` | `view.ts:2252-2882`. Tested in core Phase 37. |
| 9.3–9.5 Selective/Partial/Progressive | `hydrateIslands` (`mode: 'auto' | 'hydrate' | 'remount'`) | `PARTIAL` | `view.ts:2884-2931`. No interaction/visibility/idle/priority triggers or cancellation handles. |
| 9.6 Serialization | Island props JSON + `serializeWireData` | `PARTIAL` | `view.ts:853,1020,1170` uses plain `JSON.stringify` instead of SafeWire/safe serializer. |
| 10 Server/Client Boundaries | Compiler `'use client'`/`'use server'` + optional RSC Flight | `PARTIAL` | Exists in `compiler.ts` and `rsc.ts`; no native non-React server-only runtime guard in `view.ts`. |
| 11 Async / Suspense | `Suspense` in CSR, SSR fallback, streaming | `PARTIAL` | Hydration path (`view.ts:2675-2680`) skips async/fallback/marker adoption; no retry/timeout policy per boundary. |
| 12 Error Boundaries | `ErrorBoundary` with `fallback`, `onError`, `reset()`, `onErrorCaptured` | `VERIFIED` | `view.ts:525-536, 1793-1925`. Production message redaction in stream errors is `MISSING`. |
| 13–14 Layouts & Router | Root/nested layouts, router-aware native view rendering | `MISSING` | `src/valdevra/router.ts` does not integrate with `src/valdevra/view.ts`. |
| 15 Data-Aware | Native view <-> `data.ts` SSR dehydration/rehydration bridge | `MISSING` | `data.ts` exists independently; no automatic request-scoped wire transfer into `renderValdevraPage`. |
| 16 Forms | Native form rendering helpers synced with `form.ts` | `PARTIAL` | `form.ts` has DOM bindings; `view.ts` only syncs `el.value`, omitting `checked`/`selected`/`indeterminate`. |
| 17 Styling & Assets | `StyleRegistry`, `scopeCss`, `compileCssModule`, `buildPreloadLinks` | `PARTIAL` | Modules exist and pass tests; not automatically collected during `renderViewToString`/`renderViewToStream`. |
| 18 Advanced | Transitions, virtualization, offscreen/deferred, Web Components interop | `MISSING` | No implementation found in `src/valdevra/view.ts`. |
| 19 Accessibility | `auditAccessibilityHtml`, `computeContrastRatio`, `createFocusTrap`, `createRovingTabindex` | `VERIFIED` | Standalone in `seoA11y.ts` (Phases 40C, 44, 48, 49, 61); not yet hooked into dev-time `view.ts` warnings. |
| 20 Security | HTML/attr escaping, URL check, `sanitizeHtmlSubset`, prototype guards | `PARTIAL` | Several specific hardening gaps documented in Section 6 below. |
| 21 Performance | `runValdevraBenchmarks`, `MountStats`, `evaluateBenchmarkBudgets` | `PARTIAL` | `view-ssr` benchmarked; missing CSR mount, keyed list reorder, streaming TTFB, hydration, and memory-leak benchmarks. |
| 22 Render Cache | `createRenderCache` (LRU, tag invalidation) | `VERIFIED` | `ssr.ts:526-632`, tested in server suite Phase 34 & 58. |
| 23 Resource Coordination | `buildPreloadLinks`, `buildAssetManifest`, `renderAssetPreloadTags` | `VERIFIED` | Available in `streaming.ts` & `styles.ts`; not yet unified with `renderViewToString`/`renderViewToStream`. |
| 24 Diagnostics | `MountStats`, `onReactiveTrace` | `PARTIAL` | No component render counter, slow-component profiler, rendering tree inspector, or dev overlay. |

---

## 4. Architectural Strengths

1. **True zero-React native independence:** `src/valdevra/view.ts` has zero React imports and zero `node:*` built-in imports — runs identically in browser, Edge, and Node.
2. **Strong reactive foundation:** `signals.ts` implements push-pull zero-glitch DAG propagation (`370k ops/s`), `effectScope`, `batch`, `createSelector`, and reactive tracing.
3. **Keyed LIS reconciliation already implemented:** `computeLisIndexSet` (`view.ts:1289-1326`) minimizes DOM `insertBefore` moves during keyed list updates.
4. **Solid SSR/hydration primitives:** Both comment-marked and markerless hydration exist with mismatch reporting and `recover` / `throw` strategies.
5. **Comprehensive sibling subsystems:** `styles.ts`, `seoA11y.ts`, `staticRender.ts`, `security.ts`, `compiler.ts`, and `data.ts` are already built and test-verified.
6. **Clean public test baseline:** 82/82 passing core/server/react tests plus automated benchmark suite with budget checks.

---

## 5. Architectural Weaknesses & Duplication

1. **Monolithic `src/valdevra/view.ts` (2,932 lines):** Couples representation, component runtime, SSR, streaming, DOM engine, and hydration in one file — harder to tree-shake, audit, and test in isolation.
2. **Module-global stacks (`view.ts:276-278`):** `contextStack`, `componentFrameStack`, and `idScopeStack` break concurrency isolation across async/interleaved renders and lose scope inside `renderViewToStream` resolved boundaries (`view.ts:1137`).
3. **Duplicated SSR node walkers:** `renderViewToString` (`view.ts:755-891`) and `renderViewToStream` (`view.ts:922-1040`) duplicate almost identical node traversal logic; changes (e.g., error handling, `errorCapturedHandlers`, island tracking) drift between them.
4. **Duplicated island contracts:** `defineIsland` in `streaming.ts:87-107` emits `<valdevra-island data-island="..." data-props="...">`, while `view.ts:854,1021` emits `<div data-vwf-island="..." data-vwf-island-id="..." data-vwf-props="...">`.
5. **Duplicated HTML escaping:** `escapeHtml` (`ssr.ts:84`) vs `escapeHtmlText` / `escapeHtmlAttr` (`view.ts:593-607`).
6. **Duplicated page shell helpers:** `renderSsrDocument` (`ssr.ts:133`) vs `renderValdevraPage` (`view.ts:1153`).
7. **Dead export:** `VWF_MEMO` (`view.ts:15`) is exported but unused.
8. **Workspace package resolution gap:** `packages/core/src/view.ts` re-exports `../../../src/valdevra/view.ts` and `@valdevra-cms/*` workspace packages rely on `tsconfig.json` path aliases; plain `node server.ts` cannot resolve `@valdevra-cms/*` without building/linking `dist/` or running via `tsx server.ts`.

---

## 6. Security Risks (Verified from Code)

1. **`<style>` breakout in `renderValdevraPage` (`view.ts:1181`):** `options.styles` is interpolated raw inside `<style${nonceAttr}>${options.styles}</style>` without neutralizing `</style`.
2. **Unneutralized `</template` breakout in `renderViewToStream` (`view.ts:1138`):** Unlike `streaming.ts:72` (`neutralizeUnmatchedTemplateClose`), `view.ts` embeds `resolvedHtml` straight into `<template id="vwf-t-${boundary.id}">`.
3. **Unsafe `JSON.stringify` in `view.ts:853, 1020, 1170`:** Island props and page state do not handle `BigInt`, circular references, or `\u2028`/`\u2029` line separators; `renderValdevraPage:1170` only escapes `<`.
4. **Production error leakage in `renderViewToStream` (`view.ts:985`):** Emits raw `errObj.message` directly into `<div data-vwf-stream-error="true">` without a redaction option.
5. **Unreused URL sanitizer:** `view.ts:580-591` maintains a smaller inline `isSafeAttrUrl` instead of delegating to `security.ts`'s hardened URL sanitizer.

---

## 7. Performance Risks

1. **No CSR / hydration / streaming benchmarks:** `benchmarks.ts` only measures `view-ssr` (28,657 ops/s).
2. **Eager object allocations per intrinsic element:** `renderIntrinsicAttrsToString` calls `Object.entries(props)` and allocates `attrs[]` on every element during SSR.
3. **No static subtree hoisting inside `view.ts`:** `renderViewToString` recursively walks static subtrees on every render.
4. **No update scheduler/deduplication:** Back-to-back mutations outside `batch()` immediately execute DOM slot effects.
5. **Keyed `For` lacks in-place prop updates:** Moving nodes preserves stale props if an item's fields change without changing its key.

---

## 8. Recommended Architecture (Summary — see ADR-001)

Adopt **Hybrid Fine-Grained Reactive Direct-DOM + Lightweight Descriptor Tree**:
- Keep the existing `ValdevraElement` descriptor (`h(...)`) for SSR/hydration/ergonomics — **no full Virtual DOM diffing**.
- Drive runtime updates through `signals.ts` fine-grained O(1) text/attribute/region bindings and keyed LIS movement.
- Gradually decompose `src/valdevra/view.ts` into internal, tree-shakeable modules under `src/valdevra/rendering/` (core context/scheduler, host adapter, HTML/stream serializer, DOM engine, hydration/islands, components/primitives) while preserving `src/valdevra/view.ts` as the stable public barrel.
- Unify shared security helpers (`escapeHtml*`, safe JSON, `neutralizeUnmatchedTemplateClose`), island contract, and request-scoped `RenderExecutionContext` (eliminating module globals).

---

## 9. Package Responsibilities & Dependency Graph

```
@valdevra/types   (contracts only, zero runtime deps)
      ▲
@valdevra/core    (signals, rendering core, components, primitives, router, form, styles, seoA11y, security)
      ▲
@valdevra/server  (SSR doc, render cache, streaming SSR, SSG/ISR, HTTP adapters)
      ▲
@valdevra/react   (optional React 18/19 + RSC adapter — never required by native rendering)
```

---

## 10. Top Priorities & Recommended Next Task

1. **Priority 1 (R1/R6 Security & Correctness):** Create `src/valdevra/rendering/` module structure + ADR-001, eliminate module-global stack leaks in `renderViewToStream`, neutralize `</style>` / `</template`, harden state/island JSON serialization, and redact stream error messages in production mode.
2. **Priority 2 (R2/R4 Host & DOM Correctness):** Extend `DomDocumentAdapter` with `createElementNS`/`setAttributeNS`/SVG, form properties (`checked`/`selected`/`indeterminate`), event modifiers (`capture`/`passive`/`once`), and update-capable keyed `For`.
3. **Priority 3 (R8/R9 Streaming & Hydration Parity):** Unify `renderViewToString` / `renderViewToStream` walker, implement `Suspense` hydration + progressive/selective island triggers (`visible`, `interaction`, `idle`, `immediate`), and align island contracts between `view.ts` and `streaming.ts`.
4. **Priority 4 (R10 Full-Stack Integration):** Connect `router.ts` layouts/pages to `view.ts`, integrate `StyleRegistry` & `serializeWireData`, and wire dev-mode a11y/hydration diagnostics.
5. **Priority 5 (R13 Benchmarks & Stress):** Expand `benchmarks.ts` with CSR mount, keyed reorder, streaming TTFB, hydration, and memory-stability tests.

**Exact Next Task:** **R1.1 / R6.1 — Security & Context Isolation Hardening** (create `RenderExecutionContext` to carry `contextStack`/`idScope`/`componentFrame` safely across async streaming boundaries, fix `</style>` & `</template` breakouts, harden island/state JSON serialization via safe serializer, and add `exposeErrorDetails` option for streaming errors) with targeted unit tests in `packages/core/src/core.test.ts`.
