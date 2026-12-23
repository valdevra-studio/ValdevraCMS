# Package Dependency Graph & Topological Layering

Every `@valdevra-cms/*` package follows a strict **directed acyclic graph (DAG)** verified automatically on every build via `npm run deps:check` (`node tools/scripts/build-packages.mjs --check-cycles`).

```text
Layer 0 (Zero Internal Deps)
  └── @valdevra-cms/shared

Layer 1 (Shared Only)
  ├── @valdevra-cms/cache        ──▶ shared
  ├── @valdevra-cms/logger       ──▶ shared
  ├── @valdevra-cms/permissions  ──▶ shared
  ├── @valdevra-cms/scheduler    ──▶ shared
  ├── @valdevra-cms/seo          ──▶ shared
  └── @valdevra-cms/validation   ──▶ shared (+ @valdevra/core)

Layer 2 (Storage & Config)
  ├── @valdevra-cms/config        ──▶ shared, validation
  ├── @valdevra-cms/content-types ──▶ shared, validation
  ├── @valdevra-cms/storage       ──▶ shared, validation
  └── @valdevra-cms/themes        ──▶ shared, validation

Layer 3 (Domain Services)
  ├── @valdevra-cms/extensions   ──▶ shared, validation, cache, scheduler
  ├── @valdevra-cms/media        ──▶ shared, storage
  ├── @valdevra-cms/navigation   ──▶ shared, storage
  ├── @valdevra-cms/users        ──▶ shared, permissions, storage
  └── @valdevra-cms/content      ──▶ shared, content-types, storage

Layer 4 (Microkernel)
  └── @valdevra-cms/core         ──▶ all domain/foundation packages + @valdevra/core

Layer 5 (Transport & API Contracts)
  └── @valdevra-cms/api          ──▶ core, shared, validation, domain services

Layer 6 (Valdevra.js Runtime Adapter)
  └── @valdevra-cms/valdevra     ──▶ core, api, shared, content, seo, @valdevra/core, @valdevra/server
```

## Graph Invariants

1. **Zero Circular Dependencies:** No package in a lower layer may import from a higher layer or sibling at the same layer if a cycle could form.
2. **No React/DOM Lock-In in Core Packages:** Layers 0–6 (`packages/cms/*`) compile as pure headless ESM modules with zero `react`, `react-dom`, `next`, or Express hard dependencies (`express` is accepted only as a duck-typed structural target in `@valdevra-cms/valdevra/express`).
3. **Subpath Export Discipline:** Subpaths (`./disposal`, `./proxy`, `./runtime`, `./endpoints`, `./proxy`, `./pages`, `./fetch`, `./express`, `./audit`) are declared explicitly in `package.json#exports` and resolved identically in NodeNext, Vite, Vitest, and TypeScript.
4. **Build Order Guarantee:** `npm run build:packages` builds `@valdevra/{types,core,server}` first and then compiles all 19 `@valdevra-cms/*` packages in exact topological order.
