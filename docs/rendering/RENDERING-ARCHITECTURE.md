# Valdevra.js Rendering Engine — Architecture & ADR-001

This document describes the **actual** architecture of Valdevra.js's native rendering subsystem and records **ADR-001**, evaluating candidate rendering strategies.

---

## ADR-001: Hybrid Fine-Grained Reactive Direct-DOM + Lightweight Descriptor Tree

- **Status:** Accepted
- **Date:** 2026-12-22
- **Scope:** Native rendering engine (`src/valdevra/view.ts` → future modular `src/valdevra/rendering/*`)

### Context
Valdevra.js requires an independent, lightweight, TypeScript-native rendering engine capable of CSR, SSR, SSG/ISR, streaming SSR, and partial/selective hydration with zero mandatory dependency on React or any external UI library.

### Options Evaluated

| Strategy | Strengths | Weaknesses | Verdict |
|---|---|---|---|
| **Pure Direct DOM** | Lowest memory, minimal bundle | Hard to express SSR/streaming/hydration uniformly | Rejected alone |
| **Compiler-Assisted DOM** | Very fast template clones, tiny runtime | Couples runtime tightly to compiler syntax; breaks hand-authored TS/JS views | Optional fast path, not sole model |
| **Full Virtual DOM + Diffing** | Familiar model, simple SSR/CSR symmetry | High allocation & GC pressure; re-renders subtrees unnecessarily | Rejected |
| **Incremental Reconciliation** | Decent updates without full VDOM | Complex fiber/tree bookkeeping for small gain over signals | Partial (only for keyed lists via LIS) |
| **Pure Fine-Grained Reactive** | O(1) text/attr updates, zero subtree re-render | Needs structural representation for SSR/hydration | Adopted for update engine |
| **Hybrid (Descriptors + Fine-Grained Signals + Keyed LIS)** | Unified SSR/CSR/hydration descriptors (`ValdevraElement`), O(1) signal slots in browser, minimal DOM moves via LIS, zero VDOM diffing | Requires careful context/hydration marker coordination | **Selected** |

### Decision
Valdevra.js uses a **Hybrid Rendering Architecture**:
1. **Lightweight Descriptor Layer (`ValdevraElement`)** created via `h()` / `defineComponent()` — purely for component tree construction, SSR HTML serialization, streaming, and hydration walking.
2. **Fine-Grained Reactive Direct-DOM Layer** powered by `signals.ts` push-pull zero-glitch DAG — dynamic text accessors (`() => count.get()`), attributes, styles, and control-flow regions bind directly to DOM nodes and mutate in O(1) without diffing a virtual tree.
3. **Keyed LIS Reconciliation** (`computeLisIndexSet`) strictly for `<For>` collections to minimize DOM `insertBefore` operations.
4. **Host Adapter Boundary** (`DomDocumentAdapter`) separating browser DOM operations from server/test execution.
5. **Optional External Adapters** (`@valdevra/react` + RSC Flight) kept strictly separate and non-mandatory.

### Consequences
- Existing `view.ts` APIs (`h`, `defineComponent`, `Show`, `For`, `Portal`, `ErrorBoundary`, `Suspense`, `renderViewToString`, `renderViewToStream`, `mountView`, `hydrateView`, `hydrateIslands`) remain valid and aligned with this ADR.
- Next structural improvements focus on: (a) extracting `src/valdevra/rendering/` submodules behind the `view.ts` barrel, (b) replacing module-global stacks with per-render `RenderExecutionContext`, (c) completing the host adapter for SVG/forms/events, and (d) hardening SSR/stream/serialization security.

---

## Current Module Layout & Measured Baseline

| Module | Role | Status |
|---|---|---|
| `src/valdevra/view.ts` (2,932 lines) | Elements, components, slots, context, control flow, SSR, streaming, DOM engine, hydration | Implemented (`PARTIAL` for full spec) |
| `src/valdevra/signals.ts` (1,796 lines) | Push-pull zero-glitch reactive DAG, `effectScope`, `batch`, collections | `VERIFIED` (370k ops/s) |
| `src/valdevra/ssr.ts` (634 lines) | `renderSsrDocument`, `compileAppRoutes`, `mountEndpoints`, `createRenderCache` | `VERIFIED` |
| `src/valdevra/staticRender.ts` (956 lines) | `buildStaticSite`, `createIsrEngine`, SSG/ISR manifests | `VERIFIED` (65k ops/s HIT) |
| `src/valdevra/streaming.ts` (550 lines) | `buildPreloadLinks`, `defineIsland`, `renderStreamingSsr`, SSE | `VERIFIED` (separate island format) |
| `src/valdevra/styles.ts` (1,528 lines) | `scopeCss`, `compileCssModule`, `StyleRegistry`, `buildAssetManifest`, SRI | `VERIFIED` (unwired to `view.ts`) |
| `src/valdevra/seoA11y.ts` (2,080 lines) | SEO head/JSON-LD, WCAG 2.1 HTML audit, `createFocusTrap`, `createRovingTabindex` | `VERIFIED` (unwired to `view.ts`) |
| `src/valdevra/benchmarks.ts` (506 lines) | 10-suite benchmark runner + budget evaluation | `VERIFIED` (`view-ssr`: 28.6k ops/s) |
| `packages/react/` | Optional React 18/19 + RSC Flight adapter | `VERIFIED` (2/2 tests pass) |

## Target Modular Structure (Progressive Decomposition)

```
src/valdevra/rendering/
  contracts.ts       # RenderMode, RenderConfig, RenderExecutionContext, Host contracts
  security.ts        # Shared escaping, safe JSON, template/style neutralization, URL guard
  host.ts            # Browser DOM (SVG/MathML/forms), SSR, and Test host adapters
  components.ts      # defineComponent, memo, slots, lifecycle FSM, context, refs
  primitives.ts      # h, Fragment, Show, Switch/Match, For, Portal, Dynamic, Lazy
  scheduler.ts       # sync / microtask / frame / priority queue & renderTransaction
  ssr.ts             # Unified sync + streaming tree serializer & document shell
  dom.ts             # Direct-DOM mount, reactive bindings, keyed LIS, event options
  hydration.ts       # hydrateView, Suspense markers, selective/progressive hydrateIslands
  diagnostics.ts     # Dev-only counters, mismatch summaries, tree inspector
src/valdevra/view.ts # Backward-compatible public barrel re-exporting all rendering APIs
```
