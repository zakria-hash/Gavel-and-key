# Deploy — public preview link (Version 2)

The demo runs locally on `127.0.0.1:3000`. This file lists the exact steps to put it on a public
URL so the boss can open it on his phone. **This was not run by the assistant: it needs your own
hosting account.** No secret is written here.

## What you need

Three things on one host (for example Render, Railway or Fly.io) — free or low-cost tiers are fine:

1. A **Postgres** database (managed).
2. The **API** service (`apps/api`, NestJS).
3. The **site** service (this repo root, `scripts/serve-site.mjs`).

You also need your host's sign-up. Nothing else: Stripe stays off and the demo test checkout is
used. Emails go to the demo outbox in the staff panel unless you add `RESEND_API_KEY`.

## Environment variables

| Variable | Where | Value |
| --- | --- | --- |
| `DATABASE_URL` | API | the Postgres URL from your host |
| `NODE_ENV` | API + site | `production` |
| `API_HOST` | API | `0.0.0.0` |
| `API_PORT` | API | `$PORT` (or the port your host gives you) |
| `TRUST_PROXY` | API | `1` — the API runs behind the host proxy; without it every visitor shares the proxy IP for rate limits |
| `WEB_URL` | API | your public site URL, e.g. `https://gavel-key.onrender.com` |
| `ADMIN_EMAIL` | API | `admin@example.com` |
| `ADMIN_PASSWORD` | API | the demo admin password you want |
| `ALLOW_DEMO_SEED` | API (seed run only) | `1` — lets the demo seed run on a demo host |
| `ALLOW_DEMO_CHECKOUT` | API | `1` — lets the labelled demo checkout work in production |
| `API_URL` | site | your public API URL, e.g. `https://gavel-key-api.onrender.com` |
| `SITE_HOST` | site | `0.0.0.0` |
| `SITE_PORT` | site | `$PORT` |
| `UPLOAD_DIR` | API | optional; default `apps/api/uploads`. On a host with a short-lived disk this is fine for a demo (files are lost on redeploy). |

Leave `STRIPE_SECRET_KEY` empty. A live key is refused on purpose. Leave `RESEND_API_KEY` empty
to keep emails in the demo outbox, or set it to send real email.

## Build and start commands

- **Contracts** (once, before the API build): `npm run build -w @auction/contracts`
- **API**: build `npm run build -w @auction/api`; start `npm run start -w @auction/api`
- **Site**: no build; start `node scripts/serve-site.mjs`
- **Database**: from `apps/api`: `npx prisma migrate deploy`, then `npx tsx prisma/seed.ts` (sample data only; 26 lots)

## After deploy — check list

1. Open `https://<site>/` — home loads with live lots and photos.
2. Open `https://<site>/api/v1/health` — `{ "status": "ok" }`.
3. Log in as the demo admin and approve a test listing in `/admin.html`.
4. Bid as a buyer, then use the demo checkout on a won lot.
5. Upload a photo and a PDF on `/sell.html`; both show on the lot page.
6. Note: uploaded files are kept on the API service disk. A host with an ephemeral disk loses
   them on the next deploy. That is acceptable for a boss review.
