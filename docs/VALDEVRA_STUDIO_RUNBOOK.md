# Valdevra Studio — Production Operations Runbook

This runbook covers configuration, security, backups, DNS/TLS verification, and multi-database cutover for **ValdevraCMS Studio** in production.

---

## 1. Environment Variables & Configuration Platform (Studio vs Project)

Valdevra Studio includes a **Dashboard-First Configuration Platform** in **Studio Settings → Environment** (`/admin/settings/environment`) and each project's **Settings** tab (`/admin/projects/:id/settings`). All **non-secret configuration variables** — built-in identifiers plus custom typed variables across `development`, `testing`, `staging`, `production`, and custom profiles — are managed in the dashboard (persisted atomically to `.valdevra-data/studio-env-config.json`, v2 schema with automatic v1 migration), with version history/rollback, validation reports, profile diffing/copying, production confirmation guards, plugin/theme contracts, and safe JSON import/export. `process.env` always takes precedence when set. All **private secrets** (API keys, bearer tokens, passcodes, signing secrets, credentials) and **process boot variables** remain strictly in server environment variables and are surfaced in the dashboard as read-only **Configured / Missing** status indicators. See `.env.example` for the complete placeholder list:

| Variable | Scope | Editable in Dashboard? | Purpose |
| :--- | :--- | :--- | :--- |
| `VALDEVRA_ROOT_DOMAIN` | Studio | Yes (`Settings → Environment`) | Primary Studio domain hosting the protected Root Project (defaults to `domain.com`). |
| `OLLAMA_BASE_URL` | Studio | Yes (`Settings → Environment`) | Optional local/private Ollama AI endpoint URL. |
| `FIRESTORE_EMULATOR_HOST` | Studio | Yes (`Settings → Environment`) | Loopback `host:port` for local Firestore emulator connections. |
| `PORT`, `NODE_ENV`, `DISABLE_HMR` | Studio | Read-only (Boot) | Process startup settings controlled by the hosting runtime. |
| `VALDEVRA_CONFIG_MASTER_KEY` | Studio | Read-only (Secret) | External AES-256-GCM master key (16+ chars or 64-char hex) for server vault envelope encryption. |
| `VALDEVRA_ADMIN_PASSCODE` | Studio | Read-only (Secret) | Primary Studio superadmin passcode (overrides claimed fallback hash). |
| `VALDEVRA_SESSION_SECRET` | Studio | Read-only (Secret) | HMAC-SHA256 signing secret (16+ bytes; ephemeral random key if unset). |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` | Studio | Read-only (Secret) | Server credentials enabling optional external AI provider routes. |
| `VALDEVRA_CLOUDFLARE_ZONE_ID` | Project | Yes (`Project → Settings`) | Per-project Cloudflare hex Zone ID for DNS record syncing. |
| `VALDEVRA_ROUTE53_ZONE_ID` | Project | Yes (`Project → Settings`) | Per-project AWS Route 53 hosted zone ID. |
| `VALDEVRA_CLOUDFLARE_API_TOKEN` | Project | Read-only (Secret) | Server Cloudflare API token scoped to DNS Edit. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Project | Read-only (Secret) | Optional AWS credentials for Route 53 detection. |
| `VALDEVRA_DIGITALOCEAN_TOKEN` | Project | Read-only (Secret) | Optional DigitalOcean DNS token placeholder. |
| `VALDEVRA_DB_POSTGRES_URL` | Project | Read-only (Secret) | PostgreSQL connection URL referenced by Multi-Database bindings. |
| `VALDEVRA_FIRESTORE_ACCESS_TOKEN` | Project | Read-only (Secret) | Server-side Firestore REST access token. |

---

## 2. Authentication & Multi-User Access

- **Admin setup:** Set `VALDEVRA_ADMIN_PASSCODE` in production. For local/first-run setups without the env var, claim a password once via the Studio sign-in panel (stored as a salted `scrypt` hash in `.valdevra-data/studio-auth.json`, mode `0600`).
- **Member accounts:** Sign in as `superadmin` and open **Project → Users → Studio Member Sign-In Credentials** to issue email + password accounts for project members.
- **Session security:** Browser tokens are held strictly in JavaScript memory (`studioAuthClient.ts`) and sent via `Authorization: Bearer`. Password resets, disabling an account, or deleting an account increment the monotonic `tokenVersion` / record a `revokedUsers` tombstone so existing tokens are rejected immediately with HTTP `401`.
- **RBAC:** Every project endpoint checks authentication (`401`) before project existence checks (`404`) and verifies project-scoped role permissions (`403`).

---

## 3. Server-Persisted Project Backups & Recovery

- **Storage:** Atomic JSON persistence at `.valdevra-data/studio-projects.json` (excluding API key hashes, plaintext tokens, and member password hashes).
- **Retention:** Default retention keeps the last `10` snapshots per project (configurable `1..100` in **Project → Backups**). Lowering the retention count immediately prunes oldest snapshots.
- **Integrity:** Every snapshot stores a SHA-256 checksum verified in constant time before download or restore. If a snapshot is corrupted or modified on disk, the server aborts with HTTP `409 CHECKSUM_MISMATCH`.
- **Offsite backups:** Offsite encrypted storage is not configured out of the box; use the **Download** action (or replicate `.valdevra-data/` via encrypted host volume snapshots) for disaster recovery.

---

## 4. Domains, DNS & On-Demand TLS Probing

- **TXT Ownership Verification:** `POST /api/studio/projects/:id/domains/:domainId/verify` performs a real `node:dns/promises` `resolveTxt` lookup against `_valdevra-verify.<hostname>`. It never fabricates verification or SSL statuses.
- **On-Demand TLS Probe:** `POST /api/studio/projects/:id/domains/:domainId/probe-tls` resolves the domain, rejects loopback/private/link-local/metadata/CGNAT/ULA/IPv4-mapped IPv6 addresses, pins the resolved public IP to prevent DNS rebinding, and checks the peer certificate on port `443`.
- **Cloudflare DNS Sync:** When both `VALDEVRA_CLOUDFLARE_API_TOKEN` and `VALDEVRA_CLOUDFLARE_ZONE_ID` are set on the server, **Sync to Cloudflare** in **Project → DNS** calls the Cloudflare v4 API. When unset, the endpoint honestly returns HTTP `409 ADAPTER_NOT_CONFIGURED`.

---

## 5. Multi-Database (PostgreSQL & Firebase Firestore) Verification

1. Attach a project-scoped PostgreSQL or Firestore connection inside **MULTI-DATABASE** (studio global scope is blocked via `STUDIO_SCOPE_FORBIDDEN`).
2. Run **CMS Status & Dry-Run Sync** under **Routing & Ownership** to preview diff counts before applying writes.
3. Verify parity via `dual-read` before switching any module to `database` read cutover (`confirmCutover: true`).
4. Keep backups of `.valdevra-data/` alongside database backups before cutover.

---

## 6. Verification Checklist Before Release

```bash
npm test
npx tsx --test packages/cms/projects/src/projects.test.ts
npm run typecheck
npm run lint
npm run build
```
