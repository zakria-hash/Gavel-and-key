# Code Style

> A formatter handles syntax. This document records the decisions that keep the codebase consistent: where logic lives, which patterns to reuse, and what to avoid. Update the "Real examples" section with real file paths as soon as code exists.

## Tools

- **Language / framework:** TypeScript (strict mode) everywhere. Next.js App Router + React for `apps/web`; NestJS for `apps/api`; shared Zod schemas and types in `packages/contracts`. Node.js 22 LTS or newer (pin in `.nvmrc` and `engines` in `package.json`). npm workspaces.
- **Formatter and linter:** Prettier (`.prettierrc`: single quotes, semicolons, trailing commas all, print width 100, 2 spaces) and ESLint 9 flat config (`eslint.config.mjs`) with `@typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-plugin-import` (or `import-x`), `eslint-config-next`, `eslint-plugin-prettier/recommended`. Accessibility lint rules run on all web files.
- **Type checking:** `tsc --noEmit` per workspace through the root script.
- **Root scripts (must exist and be documented in `AGENTS.md`):**

| Purpose | Command |
| --- | --- |
| Install | `npm ci` |
| Dev (web + api) | `npm run dev` |
| Unit + integration tests | `npm test` |
| Web unit tests (Vitest) | `npm run test:web` |
| API tests (Vitest) | `npm run test:api` |
| Smoke through web origin (needs servers running) | `npm run smoke` |
| Lint | `npm run lint` |
| Type check | `npm run typecheck` |
| Build | `npm run build` |
| Prisma migrate (dev) | `npm run db:migrate` |
| Seed | `npm run db:seed` |

## Project conventions

- **Naming:**
  - Files: `kebab-case.ts` / `kebab-case.tsx`; React components `PascalCase.tsx`; NestJS files `*.controller.ts`, `*.service.ts`, `*.module.ts`, `*.dto.ts`, `*.mapper.ts`, `*.spec.ts`; tests `*.test.ts` / `*.spec.ts`.
  - Variables and functions: `camelCase`; types, enums, interfaces, React components: `PascalCase`; constants: `UPPER_SNAKE_CASE` only for true constants.
  - Database: tables and columns `snake_case` (mapped in Prisma with `@map`/`@@map`); Prisma models `PascalCase`.
  - Booleans start with `is`/`has`/`can`/`should`. Money fields end with `_pence` (DB) or `Pence` (TS), always integers. Dates end with `At` and are UTC.
  - Route folders in Next.js: `kebab-case`; route groups `(auth)`, `(dashboard)` as needed.
- **Imports:** package imports first, then workspace packages (`@auction/contracts`), then local relative imports; `import type` for types. No deep relative imports across domains (`../../listings/...`); import through a module's public `index.ts` or alias (`@/`). Path aliases `@/` for `apps/web/src` and `apps/api/src`. `packages/contracts` is imported by both apps and must not import from either app.
- **Types:** `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`. No `any`; use `unknown` and narrow with Zod. Do not use `as` casts to silence errors (only at validated boundaries, with a comment). Use discriminated unions for results that can fail. Export explicit return types on public service and controller methods.
- **Errors:**
  - API: throw domain errors from services, e.g. `new DomainError('BID_TOO_LOW', 400, 'Your bid is below the minimum.', { minimumBidPence })`. A global exception filter maps them to the error shape in `ARCHITECTURE.md`. Built-in Nest exceptions are allowed only for auth (`UnauthorizedException`) and not-found where a domain code is unnecessary. Never return raw Prisma errors, stack traces or SQL. Validate at the controller boundary with DTOs/Zod, not inside services; services still enforce business invariants.
  - Web: the API client throws a typed `ApiError` with `status`, `code`, `message`, `fields`. Forms show `fields` next to inputs and `message` in an error summary; unexpected errors show a generic message plus a retry, never a blank screen.
- **Async and logging:**
  - `async/await` only; no floating promises (ESLint `no-floating-promises`); background tasks use NestJS schedulers with `try/catch`, or `void` with an explicit comment only after handling errors.
  - Logging: NestJS `Logger` (or `pino` if added by agreement) with request id. Log at boundaries: request errors, state transitions, job summaries. Never log passwords, session tokens, cookies, full emails, Stripe secrets, or full request bodies. Use structured fields (`{ auctionId, userId }`), not string concatenation.
- **Business logic belongs in `apps/api/src/<domain>/<domain>.service.ts`; route handlers and UI remain focused on their responsibilities.** Controllers: validate → call service → map response, ideally 5–15 lines per handler. React components never calculate fees, minimum bids or extensions as the source of truth; they render server values and server errors.
- **Reuse existing components, utilities, and patterns before adding alternatives.** Shared UI from `apps/web/src/components/ui/`; shared formatting from `apps/web/src/lib/format.ts` (`formatMoneyPence`, `formatDateTime`); shared Zod schemas from `@auction/contracts`. Check for an existing helper before writing a new one.
- **Money and time helpers:** `formatMoneyPence(pence: number): string` → `£150,000`; `parsePoundsToPence(input: string): number | null` rejects more than 2 decimals, negative values and non-numeric text; `formatDateTime(iso: string): string` renders in `Europe/London` for display. All comparisons (auction start/end, payment deadline) use server/database time.
- **Database access:** Prisma only inside services/repositories; never in controllers or UI. Transactions for multi-step invariants (`prisma.$transaction`), lock auction rows with `SELECT id FROM auctions WHERE id = $1 FOR UPDATE` (via `$queryRaw` inside the transaction) before validating and writing bids or ending an auction. Do not call external services (Stripe) while holding a transaction.
- **React/Next.js:** Server Components by default; add `'use client'` only for state/effects/events (forms, dialog, countdown). Fetch data on the server where possible; the API client is the only data path. No `useEffect` data fetching for page load (use server components or React Query only if added by agreement). Use `next/image` for images, `next/link` for links, real `<button>`/`<a>` elements for actions. All images need `alt` (empty `alt=""` only for decorative). Every form control has a `<label>`. Run accessibility lint; no colour-only states.
- **Tests:** Vitest units in `apps/api/test/rules.spec.ts` and colocated `apps/web/src/**/*.test.ts`; HTTP smoke in `scripts/smoke.mjs`. (Playwright/axe suites are planned, not built in V1.) Test names describe behaviour ("rejects a bid below the minimum"), tests use one behaviour per test, and each failure has a clear message. See `TESTING.md`.
- **Commits:** small, one story step at a time; imperative message ("add bid validation service"). Do not commit `.env`, secrets, generated build output, or `node_modules`.

## Real examples

> Replace the entries below with real file paths and short snippets when the scaffold exists. Until then these are the target patterns, and `AGENTS.md` requires updating this section in the first build task.

- Naming and money type → `packages/contracts/src/money.ts` — `parsePoundsToPence` returns `number | null` and is used by both web and API; this is the only place pounds text becomes pence.
- Validation at the boundary → `apps/api/src/bids/bids.dto.ts` — Zod schema `PlaceBidSchema` with `amountPence` as positive integer; the controller uses the parsed value; no raw body access after it.
- Business rule in a service with a transaction → `apps/api/src/bids/bids.service.ts` — `placeBid` locks the auction row, checks state/time/minimum, inserts the bid, marks the old leader OUTBID, updates the auction, and writes the audit entry in one transaction.
- Domain error shape → `apps/api/src/common/errors/domain-error.ts` and the global filter — thrown from services, mapped once to the standard error JSON.
- Design tokens only → `apps/web/src/components/ui/button.tsx` — uses `var(--color-brand-600)` etc. from `tokens.css`; no hex values in components.
- Accessible form field pattern → `apps/web/src/components/ui/text-field.tsx` — label, help text, error message, `aria-describedby` and `aria-invalid` wired together; all forms reuse it.
- Server time offset and countdown → `apps/web/src/components/features/countdown.tsx` — uses server-provided `serverNow` and only renders; milestones announced once.

## Exceptions

- Propose a deviation in a short issue or note (or the PR description): the rule, why it does not fit, what you propose instead, and the risk. Only an approved exception is added to this file and to `AGENTS.md` if it changes agent rules. No silent exceptions. Record the approver (builder is fine for demo decisions) and the date.
