# Valdevra AI Agent Development Platform

Master ValdevraCMS plugin (`valdevra-ai-agent-development-platform`) providing an enterprise AI agent engineering, orchestration, evaluation, observability, and deployment workspace inside a single CMS plugin entry.

## Architecture

- **Single master plugin:** Registered once in the ValdevraCMS Plugin Manager. None of the 25 internal modules appear as standalone CMS plugins.
- **25 internal modules:** Managed independently inside the internal Module Manager (`core`, `governance`, `development`, `orchestration`, `resources`, `automation`, `operations`, and `ecosystem` categories) with dependency checks, cascade deactivation prompts, per-module config schemas, and health checks.
- **Strict SDK boundary:** Files under `src/plugins/valdevra-ai-agent-development-platform/` import only internal plugin modules (`../core/*`, `../modules/*`), React/Lucide UI deps, and the public plugin SDK contract.
- **Zero-dependency-first runtime:** Uses native TypeScript, browser APIs, and Node.js APIs with no mandatory external AI provider or extra runtime packages.

## Server-Side Endpoints

Mounted in `server.ts` via `mountServerAiRoutes(app, ...)`:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/ai/status` | Live runtime mode, MCP tools, aligned A2A card URL, guardrail list, audit count, and boolean-only provider availability. |
| `POST` | `/api/ai/turn` | Executes either the deterministic local server coordinator or a configured server-side LLM provider (`openai`, `gemini`, `anthropic`, `ollama`) with prompt-injection blocking and PII redaction before outbound requests. |
| `POST` | `/api/ai/turn/stream` | Streams SSE events (`meta`, `delta`, `approval`, `done`, `error`) with prompt-injection blocking, PII redaction, and disconnect-safe upstream abort. |
| `POST` | `/api/ai/approve` | Resolves human-in-the-loop approval tickets for paused server coordinator turns. |
| `POST` | `/api/ai/mcp` | Live MCP JSON-RPC 2.0 endpoint (`tools/list`, `tools/call`). |
| `GET` | `/.well-known/agent.json` | Live A2A Agent Card for the CMS runtime. |
| `POST` | `/api/ai/a2a` | Live A2A JSON-RPC 2.0 task dispatch endpoint. |
| `POST` | `/api/ai/providers/test` | Safe server-side connectivity probe restricted to allowlisted environment variable names. |
| `GET` | `/api/ai/audit` | Read-only tamper-evident hash-chained audit trail with integrity verification and outcome filtering. |

## Environment Variables (Server-Side Only)

External LLM providers remain disabled until configured on the server via `.env` or runtime environment variables. Raw API keys are never sent to or stored in browser state.

- `OPENAI_API_KEY` (default model: `gpt-4.1-mini`)
- `GEMINI_API_KEY` (default model: `gemini-2.5-flash`)
- `ANTHROPIC_API_KEY` (default model: `claude-sonnet-4-0`)
- `OLLAMA_BASE_URL` (default model: `llama3.2`)

## Import / Export & Security Safeguards

- **Agent Studio & Manager:** Export single or filtered agents to `.agent.json`, import validated agent definitions (512 KB cap, prototype-pollution key rejection, embedded raw-secret blocking, model bounds validation, and unknown provider/tool/knowledge-base reference warnings), and validate Input/Output schemas with `parseSafeJson`.
- **Workflow Studio:** Export/copy workflows as `.workflow.json`, duplicate existing DAGs safely, inspect node/edge/stage counts, and import validated acyclic DAG workflows (512 KB cap, prototype-pollution key rejection, embedded secret blocking in node config, node type allowlist, self-loop rejection, and cycle detection).
- **Module Manager & Operations:** Export dependency graphs and lifecycle event histories as JSON, inspect expandable event payloads, clear event history without detaching active subscribers (`clearHistory()`), inspect execution metrics with trace/output copy actions, filter/edit automation rules, view target names and manifests across Deployment Center (including `remote-worker`), copy adapter policy JSON with safe defaults reset, and copy files or delete projects in Developer Workspace.
- **Core & Storage:** Display total record counts and sanitized backup size, copy or export full workspace snapshots (scrubbing raw secrets from provider, MCP server, and A2A peer references), and restore via paste or JSON file picker (5 MB cap, prototype-pollution key rejection, secret blocking).
- **Tool Hub:** Safe recursive-descent math evaluation (no `eval()` / `new Function`), prototype-safe JSON argument formatting/parsing, enabled/total counts, and copyable outputs.

## Key Paths

- `index.tsx` — Master plugin entry point, menu items, admin routes, dashboard widget, and settings wiring.
- `modules/catalog.ts` — Manifests and default configurations for all 25 internal modules.
- `core/platformController.ts` — State persistence, module lifecycle, CRUD, runtime execution, and workspace snapshot export/import.
- `core/eventBus.ts` — Typed lifecycle event bus with subscriber-safe `clearHistory()`.
- `core/ioValidation.ts` — Shared `parseSafeJson`, DAG cycle/tier calculator, project validator, and agent/workflow import validators.
- `core/serverApi.ts` — Native `fetch` client for `/api/ai/*` and `/.well-known/agent.json`.
- `components/` — Workspace shell, Module Manager, Platform Settings, Agent/Workflow Studios, Resource/Ops, and Extended Module views.

## Verification

Run the repository checks after changes:

```bash
npx vitest run
npm run typecheck
npm run lint
npm run build
```
