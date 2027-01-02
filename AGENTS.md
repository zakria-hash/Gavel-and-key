# Agent Instructions

> Applies to every AI coding assistant working in this repository (and to the human builder using it). Read this file first. Keep it short enough to follow and specific enough to be useful.

## Project in one paragraph

Auction House Demo is a working demo of a UK (England) property auction website for a boss review, not a live business. The live site is 29 plain HTML pages at the repo root (no build step) with plain CSS/JS; the API is NestJS + TypeScript; PostgreSQL + Prisma; optional Redis; Stripe test mode. One builder. The final name and several business rules are not decided yet and are marked as assumptions in `PRD.md`. Never invent business rules or project details; ask when a decision is missing and would change what gets built.

## Before working

- Read `PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `CODE_STYLE.md`, and `TESTING.md` as relevant to the task. For any UI task, read `DESIGN_SYSTEM.md`. For any route, schema or permission task, read `SECURITY.md` and `DATABASE.md`.
- Summarize back: the task, the user story it belongs to, the applicable rules, and any assumptions. Ask when requirements or permissions are unclear.
- Work on one user story at a time (PRD stories 1–9). Do not add features outside the agreed scope. Do not "improve" unrelated code in the same change.
- Check the current state of the repo before editing; existing files and patterns win over memory.

## Code map (graphify)

A code graph is saved in `graphify-out/` (not committed). Use it before reading big files: it saves context. Run `graphify` commands from the repo root.

- `graphify query "<question>"` — find the symbols and files for a topic.
- `graphify def NAME`, `graphify callers NAME`, `graphify outline FILE` — terse `file:line` lookups.
- `graphify god-nodes` — the most connected symbols.

After code changes, run `graphify update .` (local, no API cost). The graph covers code files only, not docs or HTML pages.

## Always

- Follow the documented architecture and reuse established patterns and design tokens. Follow `CODE_STYLE.md` naming, error shape, money handling (`_pence` integers), and time handling (UTC, server clock).
- Protect secrets and apply the security and access rules: authenticate, authorize the specific record, validate input on the server, deny by default. Never put `reserve_price_pence` in a public or buyer response. Never trust a client id or amount.
- Build with accessibility in mind: WCAG 2.2 AA target, real labels, keyboard reachability, visible focus, no colour-only states, 44 px main controls (minimum 24 px), errors with text. Follow `DESIGN_SYSTEM.md`.
- Run relevant tests and lint; run the documented full checks before merge. Report what passed, failed, or could not be run — honestly, with the exact command and output.
- Verify changes against the story's "Done when" criteria and report remaining risks.
- Update the documents when a decision changes: a new token, schema table, route, dependency, command, or rule goes into the matching file in the same change. Keep `AGENTS.md` commands accurate.
- Keep the demo honest: anything with sample data, placeholder names, or example fees must be labelled as such in the UI. Never write fake statistics, fake reviews or trade-body logos the business does not hold.
- Use plain, simple English in UI text: short sentences, clear errors with the next step, British spelling (property, organise, licence where noun).

## Design skills in this repo

Installed under `.agents/skills/` with the open skills CLI (run `npx skills list` to check). Read each `SKILL.md` before use; they are extra guidance and never override `DESIGN_SYSTEM.md`, `PRD.md` or `SECURITY.md`.

- `frontend-design`: use when designing a new screen or section. Ground choices in the subject (property auction), keep one bold element (lot plate and saleroom clock), avoid generic AI design tells listed in `DESIGN_SYSTEM.md`.
- `impeccable`: use in Phase 6 for critique/polish (hierarchy, type, spacing, states, UX copy). Its scripts live in `.agents/skills/impeccable/scripts/`; on Windows use `scripts/impeccable.cmd`. Do not let it replace the approved design direction.
- `web-design-guidelines`: use in Phase 6 to audit UI files against the bundled Web Interface Guidelines (`references/command.md`). Report findings as `file:line`.
- Do not install or enable more design skills (for example ui-ux-pro-max or design-taste) without asking; conflicting palettes and layout systems break the tokens.

## Ask first

- Adding or changing a dependency (state the package, publisher, why it is needed and what it replaces).
- Changing the schema, security model, authentication, roles, architecture, or agreed scope.
- Changing or adding a fee, price rule, auction rule, or legal wording.
- Running destructive commands (`prisma migrate reset` outside local dev, deleting rows), deploying, or accessing preview or production data.
- Anything that touches real money, real customer data, or a live Stripe key.

## Never

- Commit secrets, expose server secrets in client code, or use production credentials in tests. Never prefix a secret with `NEXT_PUBLIC_`.
- Use a live Stripe key (`sk_live_…`). Stripe is test mode only; the API must refuse to start with a live key.
- Silently skip failing checks, weaken tests to make them pass, or claim unrun checks passed.
- Make destructive production changes without explicit approval.
- Bypass authorization, hide access checks in the UI only, or return raw Prisma rows.
- Invent facts about the company's existing website (it has not been shared), iamsold, or legal requirements. If you need a fact, look it up and cite the source.
- Copy iamsold or competitor photos, text, or brand assets. Use sample images and write original copy.

## Workflow for each story

1. Confirm the story, its "Done when" criteria and edge cases in `PRD.md`.
2. Write or update failing tests for the rules first (bid logic, permissions, payment checks — see `TESTING.md`).
3. Implement the smallest change that makes the story work, following `ARCHITECTURE.md` and `CODE_STYLE.md`.
4. Run the relevant tests, then the documented full checks before calling it done.
5. Update docs (`PRD.md`, `DATABASE.md`, `API` notes, `AGENTS.md` commands) if anything changed, and report what was verified and what was not.

## Project commands

- Install: `npm ci`
- Dev (site + API): `npm run dev`
- Test (all): `npm test`
- API tests: `npm run test:api`
- Smoke (golden journey; needs API + site server running, resets dev DB): `npm run smoke`
- Lint: `npm run lint`
- Type check: `npm run typecheck`
- Build: `npm run build`
- Migrate (local dev): `npm run db:migrate`
- Seed: `npm run db:seed`
- Local database (embedded Postgres, no Docker): `npm run db:up`
- Reset + reseed dev DB: `npm run db:reset`

If a command does not exist yet (before scaffolding), say so instead of inventing output; add the script in the scaffold task.

## Current state and assumptions (update as they change)

- Name: **Gavel & Key** (taken from the existing repo brand; the docs originally used the placeholder "Auction House Demo").
- Model assumption: direct sellers list on our site; public buyers register themselves. The boss has not confirmed the model.
- Fee assumption: "Buyer reservation fee (example)" = 4.8% of the winning bid including VAT, min £6,000 — **example only**, labelled everywhere in the UI.
- Market: England, GBP, English only.
- Auth: email + password, cookie sessions, roles BUYER / SELLER / AGENCY / ADMIN; admin only via seed. Password policy: 8+ characters with upper case, lower case, a number and a special character (enforced in API `passwordSchema` and as a live checklist in the site). Agency accounts register and log in on `agency.html`; staff see private reserves and bidder emails in the staff panel and on lot pages.
- Build order: golden journey first (list → approve → bid → extend → end → test deposit), then polish, docs and report.
- Known gaps that must stay in the report: real payments, email sending, AML/identity checks, legal pages, real photo uploads, hosting costs, final name and fees.
- See `PROGRESS.md` for what V1 actually implements, the deviations from the docs (bcryptjs fallback, demo test checkout when Stripe keys are empty, embedded Postgres, Vitest instead of Jest, plain global CSS, no Playwright yet) and the checks that passed.
