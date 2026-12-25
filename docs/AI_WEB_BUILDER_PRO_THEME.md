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
