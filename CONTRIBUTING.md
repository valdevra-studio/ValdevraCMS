# Contributing to ValdevraCMS

Thank you for contributing to **ValdevraCMS**!

## Development Setup

- Requires **Node.js `>=20.11.0`** and npm.
- Install dependencies with `npm install`.
- Start the local development server on port `3000` with `npm run dev`.

## Architecture & Extension Boundaries

- Core microkernel logic lives under `src/core/` and `src/modules/`.
- The public extension contract lives under `src/sdk/` (`@cmsvaldevra/sdk`).
- Built-in plugins (`src/plugins/*`), Core SDK Pro modules (`src/core-plugins/*`), and themes (`src/themes/*`) **must** import exclusively from `@cmsvaldevra/sdk`, `react`, `zod`, and `lucide-react`. Never import `src/core/*`, `src/modules/*`, or sibling extensions directly.
- Never embed secrets, API keys, raw `eval()`, `new Function()`, or unsanitized HTML injection.

## Required Checks Before Opening a Pull Request

Run all checks locally and verify zero errors:

```bash
npm run typecheck
npm run lint
npm test
npx tsx --test src/core/__tests__/kernel.test.ts src/core/__tests__/routing.test.ts src/core/__tests__/valdevra-js-core.test.ts src/core/__tests__/valdevra-server-migration.test.ts packages/valdevra/valdevra.test.ts packages/valdevra/aiServerRuntime.test.ts packages/cli/src/cli.test.ts packages/core/src/core.test.ts packages/types/src/types.test.ts packages/server/src/server.test.ts packages/react/src/react.test.tsx
npm run valdevra -- doctor
npm run valdevra -- audit
npm run build
```

## Pull Request Guidelines

- Keep pull requests focused on a single feature, bugfix, or documentation improvement.
- Add or update unit tests in `src/core/__tests__/` or `packages/*/src/` for behavioral changes.
- Verify that Admin Studio (`/admin`) and the active theme storefront (`/`) build cleanly with zero console or bundler warnings.
