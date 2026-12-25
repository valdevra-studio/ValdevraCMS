# AI Web Builder Pro — Valdevra Studio Administration Theme

- **Theme Identifier:** `ai-web-builder-pro`
- **Category:** Studio Administration Theme / Developer Workspace Presentation
- **Platform:** Valdevra Studio (`Valdevra.js` / `@cmsvaldevra/sdk`)
- **Contract Used:** Verified native **Dashboard Theme** contract (`ValdevraDashboardTheme` in `src/catalog/dashboardThemesCatalog.ts` and validated by `DashboardThemeManifestSchema` / `DashboardThemeConfigSchema` in `packages/cms/validation/src/schemas.ts`).

> **Visual Reference Note:** The request refers to two visual references (Reference A — Developer Workspace and Reference B — AI Builder), however **no screenshot files were attached**. All layouts, surfaces, hierarchy, and interactions were implemented faithfully from the written specifications in Section 3 and Section 4 of the brief.

## 1. Repository Audit Summary

Before writing code, the repository was inspected to verify the real supported Studio administration theming mechanism:

1. **Separate CMS Website Theme Contract:** `src/themes/<id>/` contains storefront/frontend CMS themes (`data-valdevra-theme`). It was **not** modified or replaced.
2. **Existing Dashboard Theme Contract:** Valdevra Studio already provides a dedicated, versioned administration theme contract:
   - Registry: `BUILTIN_DASHBOARD_THEMES` and `DASHBOARD_THEME_CATALOG_DATABASE` in `src/catalog/dashboardThemesCatalog.ts`
   - Kernel lifecycle: `registerCatalogDashboardTheme`, `addDashboardThemeToAccount`, `switchDashboardTheme`, `rollbackDashboardTheme`, `removeDashboardThemeFromAccount`, `updateDashboardThemeConfig`, `resetDashboardThemeConfig`, `getDashboardThemeConfig`
   - Shell scoping: `AdminShell.tsx` sets `data-valdevra-surface="admin"`, `data-dashboard-theme="<id>"`, `data-dashboard-mode`, `data-dashboard-density`, `data-dashboard-nav`, and CSS variables `--dash-*`
   - Safe Mode fallback: `DEFAULT_DASHBOARD_THEME_ID` (`dashboard-classic-cms`) always overrides during Safe Mode.
3. **Existing Routes & Plugins Reused (No Duplicated Engines):**
   - Studio Home: `/admin`
   - Projects: `/admin/projects`, `/admin/projects/new`, `/admin/projects/:id`
   - Valdevra Web AI Master Plugin: `/admin/web-ai` (`valdevra-web-ai`)
   - AI Software Engineering Master Plugin: `/admin/ai-engineering` (`valdevra-ai-software-engineering`)
   - AI Agent Platform: `/admin/ai-platform` (`valdevra-ai-agent-development-platform`)
   - Package Registry: `/admin/packages-registry` (`valdevra-packages-registry`)
   - Developer API & SDK: `/admin/api/builder`
   - Catalogs: `/admin/catalog/plugins`, `/admin/catalog/dashboard-themes`, `/admin/catalog/themes`
   - Theme Settings: `/admin/dashboard-theme`, `/admin/themes/dashboard`

## 2. Design System & CSS Isolation

All styling is strictly scoped to `[data-valdevra-surface="admin"][data-dashboard-theme="ai-web-builder-pro"]` with zero global `!important` inversion overrides.

| Token | Default Value | Role |
|---|---|---|
| `--dash-bg` | `#070b14` | Near-black navy application background |
| `--dash-surface` | `#0d1526` | Deep navy primary surface |
| `--dash-surface-muted` | `#131d33` | Dark blue secondary surface |
| `--dash-surface-hover` | `#1a2744` | Elevated blue-gray navy card/hover surface |
| `--dash-border` | `#1e2d4a` | Subtle dark blue border |
| `--dash-text` | `#f1f5f9` | Near-white primary text |
| `--dash-text-muted` | `#94a3b8` | Cool gray secondary text |
| `--dash-accent` | `#06b6d4` | Electric cyan primary accent |
| `--awbp-accent-2` | `#8b5cf6` | Violet secondary accent |
| `--awbp-success` | `#10b981` | Emerald success accent |
| `--awbp-warning` | `#f59e0b` | Amber warning accent |

## 3. Workspace Environments & Routes

| Environment | Route | Notes |
|---|---|---|
| Studio Home | `/admin` | Active when `ai-web-builder-pro` is the selected Dashboard Theme (other themes remain untouched) |
| Developer Workspace | `/admin/workspace` | Responsive 11-tool card grid with project selector & explanatory disabled states |
| AI Builder Workspace | `/admin/ai-builder` | Reference B toolbar, templates, conversation history, code/content preview cards, inspector panel, fixed bottom composer |
| Agent & Workflow Studio | `/admin/agent-studio` | Presentation wrapper delegating directly to installed Valdevra AI/Agent/Workflow plugins |
| Project Administration | `/admin/projects/:id` | Preserves strict project isolation and explicit **Back to Valdevra Studio** navigation |

## 4. Reusable Component Architecture

### Developer Workspace (`src/catalog/dashboard-themes/ai-web-builder-pro/components/DeveloperWorkspace.tsx`)
`DeveloperWorkspace`, `ProjectCard`, `DeveloperToolCard`, `ToolCategory`, `ProjectSelector`, `AgentBuilderCard`, `WorkflowBuilderCard`, `SDKCard`, `CodeEditorPanel`, `FileExplorerPanel`, `TerminalPanel`, `GitControlPanel`, `APIManagerPanel`, `SettingsCard`.

### AI Builder (`src/catalog/dashboard-themes/ai-web-builder-pro/components/AIBuilderWorkspace.tsx`)
`AIBuilderHeader`, `AIBuilderBanner`, `ModelSelector`, `BuildModeSelector`, `ConversationHistory`, `ChatWorkspace`, `ChatMessage`, `AssistantMessage`, `UserMessage`, `PromptComposer`, `AttachmentToolbar`, `SuggestedPrompt`, `TemplateCard`, `GeneratedContentCard`, `CodePreviewCard`, `PreviewWorkspace`, `InspectorPanel`.

## 5. Theme-Level Customization

In addition to the standard Dashboard Theme contract controls (`accentColor`, `appearanceOverride`, `densityOverride`, `navStyleOverride`, `cornerRadius`, `showBreadcrumbs`, `showQuickStats`, `showRecoveryBanner`, `welcomeMessage`), `ai-web-builder-pro` stores scoped presentation preferences in `localStorage` (`ai-web-builder-pro:prefs:v1`):
- Secondary accent preset (Violet / Indigo / Emerald / Amber / Cyan)
- Surface tone (`obsidian-navy`, `midnight-slate`, `deep-indigo`)
- Sidebar width (`compact`, `standard`, `wide`) and compact navigation toggle
- Card density (`compact`, `comfortable`, `spacious`)
- Typography preset (`modern-grotesk`, `technical-mono`, `editorial-clean`)

No API keys or secrets are stored in theme preferences.

## 6. Honesty & Functional Scope

- **Voice input** is rendered as a clearly labeled presentation control indicating browser microphone transcription is unavailable until explicitly configured.
- **Model indicator** reflects actual active `valdevra-web-ai` / Studio availability without fabricating live LLM weights or fake inference telemetry.
- **Git Control, Terminal, and Code Editor panels** operate cleanly on real project metadata, routes, and declared Studio APIs, clearly distinguishing live Studio records from external CLI/repo integrations that require server-side provider setup.

## 7. Responsive & Contrast Verification (2026-12-25)

- **Adaptive Light/Dark Contrast Tokens (`src/index.css`):** Added scoped `--awbp-cyan-text`, `--awbp-violet-text`, `--awbp-emerald-text`, `--awbp-amber-text`, and `--awbp-code-*` variables on `[data-valdevra-surface="admin"]` (with dark-mode overrides) so accent labels, badges, and code previews remain readable in both Light Mode and Dark Mode.
- **Sidebar Search Contrast (`AdminShell.tsx`):** Switched the `Search studio...` input background to `color-mix(in srgb, ${navText} 8%, ${navBg})` with `navMuted` icon contrast so it matches the dark navy sidebar even when the main canvas is switched to Light Mode.
- **Developer Workspace & AI Builder Polish:**
  - Balanced `ToolCategory` grids (2-column exact row for 2-tool `WORKSPACE`, 3-column desktop rows for 3-tool categories) and mobile full-width project selector with 2-up action buttons.
  - Refined `AIBuilderHeader` mobile layout (clean row 1 header + full-width row 2 `BuildModeSelector`), exposed the compact `Build` button on mobile `PromptComposer`, eliminated placeholder clipping (`Describe your app...` at `min-h-[40px]`), improved disabled `Send` button visibility, and prevented awkward wrapping on `AI Builder Plan` message headers.
  - Updated `AgentWorkflowStudio.tsx` to resolve plugin launch routes via `resolveProjectPluginRoute(...)` so project scope is preserved.
- **Verified In Real Browser (`playwright-cli` headless Chromium):** Inspected `/admin`, `/admin/workspace`, `/admin/ai-builder`, `/admin/agent-studio`, `/admin/projects/project-default`, and `/admin/projects/project-default/content` across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) in both Dark Mode and Light Mode with **0 console errors** and **0 horizontal overflow**. Verified `Install & Activate` → `Activate Theme Only` modal switches the active Dashboard Theme cleanly without forcing optional plugins.
- **Project-Scoped Persistent AI Builder History (`history.ts`):** Added sanitized per-project `localStorage` persistence with secret redaction (`redactBuilderText()`), bounded history (`25` conversations, `60` messages each), shape validation aligned to `AI_BUILDER_MODES`, scope badge & `Clear` button in `ConversationHistory`, and mode-neutral Studio Home copy (`"from one unified workspace."`).

## 8. Multi-File Blueprint Composer, History Search & Live Inspector (2026-12-25)

- **Deterministic Multi-File Blueprint Generator (`blueprints.ts`):** Generates tailored, SDK-compliant multi-file artifacts across all 4 modes (`build`, `plan`, `code`, `debug`) and 4 stacks (`Valdevra.js + React`, `Valdevra Plugin SDK`, `ValdevraCMS Blueprint`, `Express + TypeScript API`) with secret redaction, strict `postgresql`/`firestore` database provider listings, live diagnostic counters, and actionable checklists.
- **Interactive Thread & Inspector Upgrades (`AIBuilderWorkspace.tsx`):**
  - Multi-file tab bar inside `CodePreviewCard` with per-file `Copy` and safe `Blob` `Save` download controls.
  - **Implementation Checklist** rendered cleanly beneath generated code artifacts.
  - Thread toolbar with **Templates** back action and **Export .md** (`formatConversationMarkdown`) aligned cleanly on both desktop and mobile (`390×844`).
  - **ConversationHistory** live search input (`Filter history...`) and mode/stack sync when reopening saved threads.
  - **InspectorPanel** live project metrics (`Theme`, `Entries`, `Plugins`, `Diagnostics`) and **Generated Files** quick-download list.
- **Template & Contrast Alignment:** Aligned all `AI_BUILDER_TEMPLATES` stack values strictly with `AI_BUILDER_STACKS` (enforced by unit test), fixed `Launch` button contrast in `AgentWorkflowStudio.tsx`, and applied adaptive `--awbp-cyan-text` across `AIBuilderWorkspace.tsx`, `AgentWorkflowStudio.tsx`, and `DeveloperWorkspace.tsx`.

## 9. Interactive Studio Console, Live Config Viewer & Iterative Continuous Mode (2026-12-25)

- **Read-Only Studio Console & Live Config Builder (`studioConsole.ts`):** Pure, zero-core-import helper exporting `STUDIO_CONSOLE_COMMANDS`, `runStudioConsoleCommand(...)` (`help`, `status`, `projects`, `plugins`, `themes`, `routes`, `diagnostics`, `clear` backed by live Valdevra snapshot data; unknown commands return `tone: 'error'`), and `buildProjectConfigFiles(...)` (`project.json` with strict `['postgresql', 'firestore']`, `theme.config.ts`, `routes.json`).
- **Balanced Developer Workspace Cockpit (`DeveloperWorkspace.tsx`):**
  - `CodeEditorPanel` upgraded to an interactive 3-tab read-only project snapshot viewer (`project.json`, `theme.config.ts`, `routes.json`) with **Copy** and safe `Blob` **Save** actions.
  - `TerminalPanel` upgraded to an interactive **`Studio Console`** with keyboard history (`↑`/`↓`), quick-run chips, and an explicit `"Read-only local inspector · no remote shell execution"` note.
  - Balanced cockpit layout (`xl:grid-cols-3` pairing wide `CodeEditorPanel`/`TerminalPanel` with `FileExplorerPanel`/`GitControlPanel`, plus `md:grid-cols-2` for `APIManagerPanel` and `SettingsCard`).
- **Iterative Continuous Mode (`AIBuilderWorkspace.tsx`):** When `continuousMode` is enabled inside an active conversation, follow-up prompts track iteration count and prior thread files, note `(Iteration N · continuous context from ...)` in the response, and prepend a reconciliation checklist item.
- **Visual Surface Tone Picker (`ThemeCustomizationPanel.tsx`):** Replaced the plain surface-tone `<select>` with 3 live palette swatch cards (`Obsidian Navy`, `Midnight Slate`, `Deep Indigo`).
- **Density & Navigation Spacing Tokens (`src/index.css`):** Wired `--awbp-nav-item-py` and `--awbp-card-pad` under `[data-valdevra-surface="admin"][data-dashboard-theme="ai-web-builder-pro"]` so sidebar and card density preferences apply live.
- **Verified:** `npm test` (**28/28 files, 264/264 tests passed**), `npm run typecheck` (**exit 0**), live headless Chromium desktop (`1440×900`) & mobile (`390×844`) inspection with **0 console errors** and **0 horizontal overflow**.


