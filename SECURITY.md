# Security Policy

## Supported Versions

Security fixes are applied to the active `1.x` release line of **ValdevraCMS** on the default branch.

## Security Architecture

- **Capability-Enforced Extension Boundary:** Extensions communicate exclusively through the frozen `@cmsvaldevra/sdk` API proxy and must declare granular permissions in their manifest.
- **Pre-Install Static & Sandbox Verification:** External packages (`.valdevra.json`) and folder extensions undergo strict Zod schema validation, boundary AST/source scanning, network-call blocking (`fetch`, `XMLHttpRequest`, `WebSocket`, `axios`), unsafe-sink blocking (`eval`, `new Function`, unsanitized `innerHTML`), and isolated dry-run verification prior to activation.
- **HTML/URL Sanitization:** Rich content, block attributes, and metadata pass through `sanitizeHtml()`, `sanitizeUrl()`, and `sanitizeMetaText()` before DOM injection.
- **Server Security Middleware:** Express endpoints run behind Valdevra.js middleware (`requestId`, `securityHeaders`, `cors`, `rateLimit`, strict schema validation, and redacted production error responses).

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately rather than opening a public GitHub issue:

- **Contact:** `vyeron.com@gmail.com`
- **Include:** Affected version/commit, reproduction steps, potential impact, and any suggested mitigation.

We aim to acknowledge reports within 48 hours and coordinate a verified fix and release advisory promptly.
