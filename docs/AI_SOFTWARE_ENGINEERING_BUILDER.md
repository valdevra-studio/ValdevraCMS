# AI-Powered Software Engineering Builder Ecosystem

Three strictly isolated layers built on `@cmsvaldevra/sdk`, without modifying the parent Valdevra Studio CMS dashboard or duplicating the existing AI Agent Development Platform (`valdevra-ai-agent-development-platform`).

## Layers & Isolation

| Layer | Identifier | Role | Status |
| --- | --- | --- | --- |
| Layer 1 — Factory Master Plugin | `valdevra-ai-software-engineering-builder` | Generates, validates, merges incrementally (preserving `customModified`), versions, releases (with human approval gate), and rolls back the ecosystem + 24 sub-plugin blueprints. | `VERIFIED` (unit + browser) |
| Layer 2 — Runtime Engineering Master Plugin | `valdevra-ai-software-engineering` | Independent of the Builder. Provides `'ai-engineering:core'` coordinating 24 capability modules, 12 specialized agents (reusing `ai-platform:core` when active), 10-stage executable app generation, incremental diffs, controlled fault debugging & verified patches, security/prompt-injection scanning, and project-isolated workspaces. | `VERIFIED` (unit + browser) |
| Layer 3 — Project Studio Theme | `valdevra-ai-software-engineering-theme` | Installable inside individual projects with 14 studio sections consuming `'ai-engineering:core'` solely via `sdk.getService()`. Preserves all project artifacts if uninstalled or deactivated. | `VERIFIED` (unit + browser desktop & mobile) |
| Isolated Backend API | `src/server/aiEngineeringRoutes.ts` | Authenticated Express routes (`401` before `404`), superadmin gate for Builder state, project RBAC for workspaces, atomic disk persistence split between `builder-state.json` and `projects/<projectId>.json`, and strict allowlist for safe commands (`ls`, `files`, `test`, `scan`, `status`). | `TESTED` (ephemeral HTTP integration suite) |

## Verification Summary

- `npm run typecheck`: 0 errors
- `npx vitest run`: 23/23 test files, 206/206 tests passing (including SDK compliance, zero core/sibling boundary violations, and backend auth/RBAC/isolation tests)
- `npm run build` (`compile_applet`) & `npm run lint` (`lint_applet`): clean
- Headless Chromium (`playwright-cli`): verified Master Plugins catalog (`AI Software Engineering Ecosystem`), Builder 16-step build (`9/9` checks passed, `102` artifacts), Master Plugin 24-module view, inactive theme fallback preserving data, active 14-section Studio (`1440×900` & `390×844` with zero horizontal overflow), and live 10-stage generation producing 11 files in `Workspace & Code`.

## Operational & Security Boundaries

- Safe command execution uses a strict server and client allowlist (`ls`, `files`, `test`, `scan`, `status`) with zero shell spawning.
- Generated security scanning flags leaked secret patterns, prompt-injection override phrases in untrusted repository text, `eval`/`new Function`, and raw `dangerouslySetInnerHTML`.
- Live external database provisioning (PostgreSQL / Firestore) and production deployments still require configured environment credentials in Valdevra Studio.
