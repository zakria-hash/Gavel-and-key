# Security

> Demo security baseline. These rules apply to all code and all environments. This is a starting point for a demo, not a security audit or certification. No secrets belong in this file or in the repository.

## Request flow

For every protected request, the API applies these steps in order and denies by default:

1. **Authenticate the caller where required.** Read the session cookie, hash the token, look up a non-revoked, non-expired session. Missing or invalid → `401`. Public routes (listings, property details, login, register, Stripe webhook) skip this step explicitly via a decorator; every other route requires it.
2. **Authorize the action and the specific record.** Check role (BUYER, SELLER, AGENCY, ADMIN) and record ownership/state. Wrong role or not owner → `403`, or `404` where hiding existence is better (draft/pending listing of another seller, another buyer's payment id). Never rely on the UI to hide a button.
3. **Validate input on the server.** Parse body, params and query with the shared Zod schema (whitelist mode: strip or reject unknown fields). Reject invalid requests with `400` and field-level messages. Never trust client-supplied `user_id`, `bidder_id`, `seller_id`, amounts to charge, auction state, `reserve_met`, or prices that the server derives.
4. **Run business logic under database controls.** Bidding and auction ending lock the auction row in a transaction; constraints and partial unique index back up the rules. Apply least-privilege database access.

## Rules

- Never trust an ID from a client without checking access to that specific record (IDOR protection). Every "get by id" runs a scoped query or an explicit ownership check.
- Store secrets in a secure secrets manager or server-side environment variables; never commit them, expose them to client code, or log them. `.env*` files are git-ignored; `.env.example` lists names only. The browser only gets public fields from the API; no secret is ever sent to the site script.
- Use least-privilege credentials and separate development from production. Separate databases and Stripe test keys per environment; never use production credentials in tests or local dev.
- Use parameterized queries (Prisma) and validate and encode data for its destination. Never build SQL with string concatenation. The site escapes every user value with `esc()` before it goes into HTML.
- Verify a package's name, publisher, maintenance and provenance before installation; request approval for new dependencies; prefer packages already in the project. Lockfile is committed; run `npm audit` before adding a dependency and review the output instead of blindly upgrading.
- Avoid exposing sensitive details in errors or logs (no stack traces to clients in preview; no emails, tokens, passwords or Stripe secrets in logs). Define a process to rotate compromised secrets.
- **Stripe:** test mode only in all environments. The API refuses to start if the Stripe secret key does not start with `sk_test_`. Webhook handler verifies `stripe-signature` against `STRIPE_WEBHOOK_SECRET` using the raw request body; invalid signature → `400`, no processing. Payment amounts are computed on the server from the auction's winning bid; the client cannot pass an amount. Checkout creation checks the caller is the auction winner. Webhook processing is idempotent (payment already PAID → return 200 without changes). Never store card numbers or CVC; Stripe Checkout handles card data. No live key ever touches the demo. **Demo test checkout (V1 exception):** when `STRIPE_SECRET_KEY` is empty and `NODE_ENV !== 'production'`, checkout returns the account page with `?payment=demo` and `POST /api/v1/payments/:id/mock-confirm` marks the payment PAID or declines it (402, stays PENDING). Stripe success and cancel URLs return to `account.html?payment=success` and `account.html?payment=cancelled`. The same endpoint returns 404 whenever a Stripe key is set or in production. Amounts are always computed on the server.
- **Sessions:** random 256-bit token (`crypto.randomBytes(32).toString('base64url')`), stored only as SHA-256 hash; cookie `ahd_session`, `HttpOnly; SameSite=Lax; Path=/; Secure` in preview (HTTP localhost is exempted), 7-day expiry, rotated on login (new token, old revoked). Sign out revokes the session row and clears the cookie. Session cookie has no personal data. Never accept a session or user id from a header or query parameter.
- **CSRF:** state-changing requests (POST/PUT/PATCH/DELETE) require same-origin `Origin`/`Referer` check on the API plus `SameSite=Lax`; reject cross-origin mutations with `403`. API accepts JSON only for mutations (except the Stripe webhook), which also blocks simple form CSRF.
- **Passwords:** Argon2id was the plan; V1 uses **bcryptjs (pure JS bcrypt) cost 12** as the documented fallback (native Argon2/bcrypt builds are awkward on this Windows machine). Policy: at least 8 characters, maximum 200, and must include an uppercase letter, a lowercase letter, a number and a special character (non-letter, non-digit). The same rules run in the site script as a live checklist and on the server in `packages/contracts` (`passwordSchema`). A short common-password block list is checked on registration; the full top-1,000 list is not implemented yet. Registration is rate-limited (default 5 per IP per hour, `REGISTER_RATE_LIMIT_PER_HOUR` overrides for local dev/smoke). Failed logins wait 250 ms and always run one bcrypt compare (a dummy hash for unknown emails); login is limited per IP+email (10 / 15 min); global limit 300 requests / min per IP. Password policy messages must be helpful. Never log passwords. Password reset (V2) sends a one-use link that expires in 1 hour; a new link cancels older unused links; a reset revokes all sessions for that account. The reset link goes by email only and never appears in the API reply; `ALLOW_DEMO_RESET_LINK=1` adds `demoResetUrl` back for local demos (never in production). Admin bootstrap is via seed with env var.
- **Registration / login abuse:** rate limit login (per IP and per email), registration (per IP), bid placement (per user), checkout creation (per user). Return generic login errors. Add a small delay on failed login. Do not reveal whether an email exists on login; registration necessarily reveals it (message "An account with this email already exists") — acceptable for the demo, noted as a tradeoff.
- **Headers (static site server and API):** Content-Security-Policy on the site (default-src 'self'; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: same-site`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, HSTS when the request arrives over HTTPS (`x-forwarded-proto: https` or TLS socket). No `unsafe-eval`. Session cookie gets `Secure` when `WEB_URL` starts with `https://` or `NODE_ENV=production`.
- **Image URLs:** accept only `https://` URLs, no `.svg`, max 2048 chars; render with a plain `<img>` with `referrerpolicy="no-referrer"`; do not fetch image URLs on the server without allowlist (avoid SSRF). Sample images come from a fixed allowlist.
- **Audit:** admin decisions, bids, auction results, payment changes and admin reads of sensitive data? (only admin decisions/bids/results/payments per PRD) written to `audit_log` without secrets or full emails. Failed access checks return 403/404 without leaking records.

## Project-specific controls

- **Authentication provider and session handling:** first-party email + password; database sessions; HttpOnly cookie `ahd_session`; token hash in `sessions`; 7-day expiry; rotate on login; revoke on sign out. No third-party identity provider in the demo. No email verification, so an unverified email can be registered; this is a stated demo limitation and a production blocker.
- **Roles and permissions:**

| Action | Visitor | Buyer | Seller | Agency | Admin (staff) | System |
| --- | --- | --- | --- | --- | --- | --- |
| Browse PUBLISHED listings, read public auction, bid history | Yes | Yes | Yes | Yes | Yes | — |
| Register (BUYER, SELLER or AGENCY via `agency.html`) | Yes | — | — | — | No | — |
| Create listing | No | No | Yes (own) | Yes (own, for clients) | No | — |
| Edit listing | No | No | Own, DRAFT/REJECTED only | Own, DRAFT/REJECTED only | No | — |
| Submit listing for review | No | No | Own, DRAFT/REJECTED | Own, DRAFT/REJECTED | No | — |
| Approve / reject listing | No | No | No | No | Yes | — |
| Place bid | No (401) | Yes | No (403) | No (403) | No (403) | — |
| See private reserve price / seller details / bidder emails | No | No | Own listing only | Own listing only | All (staff panel + staff view on lot page) | — |
| View own dashboard | No | Buyer panel (bids, won lots, watchlist, bidder checks) | Seller panel (listings) | Agency panel (agency listings) | Staff link | — |
| Start checkout for reservation fee | No | Winner only, own auction | No | No | No | — |
| View payment | No | Own | No | No | All | — |
| Read audit log | No | No | No | No | Yes | — |
| Transition auctions, expire payments | No | No | No | No | No | Yes (scheduler + lazy checks) |

Note: in the demo each account has exactly one role. A seller or agency cannot bid. If the business later needs sellers to buy, add a separate buyer account or a multi-role model; do not change roles silently. Visitors (viewers) need no account.

- **Data classification / retention:**
  - Personal data: name, email, password hash (secret), session token hashes (secret), listing addresses, bids, payment references. Payment card data: never stored (Stripe hosted checkout).
  - Public data: published listing details and images, bid amounts/times, masked bidder names. Reserve price is confidential business data — never public.
  - Demo uses sample data only; no real customer data. Retention: clear preview database after the boss review; never carry demo accounts or data into a real system. Logs: request logs 14 days max on preview host; no sensitive fields.
- **Rate limiting and abuse protection:** login 10 attempts / 15 min per IP+email, register 5 / hour per IP, bids 30 / min per user (also returns 429; server-side minimum bid still enforced), checkout 5 / min per user, global 300 requests / min per IP (in-memory fixed window in `common/http.ts`). In-memory only: fine for a single API instance; move to shared storage when the API runs more than one instance.
- **Security review and incident contact:** builder is the contact for the demo. Before the boss review, run: dependency audit, secret scan of the repo and git history, authorization test matrix, and a manual IDOR pass over every id-based route. For a real launch, a qualified security review and UK GDPR/ICO registration review are needed; both are outside the demo and listed in the report.
- **Known demo limitations (must be in the report, not hidden):**
  - No email verification. Password reset exists (V2): without `RESEND_API_KEY` the link is stored in the demo outbox and also shown on the page, so demo mode shows that an email exists.
  - No MFA for admin; admin password is set by env during seeding.
  - No real identity or AML checks (a real UK property auction business needs HMRC AML registration and customer due diligence where applicable).
  - No production monitoring, no WAF, no formal penetration test.
  - No real payment protection/dispute handling beyond Stripe test mode.

## Secret handling

- Names only in `.env.example`: `DATABASE_URL`, `SESSION_SECRET` (not needed if tokens are random and hashed; keep optional), `API_URL`, `WEB_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (test publishable key; safe for browser but still use env), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (seed only), `REDIS_URL` (optional), `NODE_ENV`.
- Local secrets live in `.env.local` or `.env` that is git-ignored. Preview secrets live in the hosting provider's environment/secret settings.
- If a secret leaks: rotate it at the provider immediately, revoke sessions (`TRUNCATE sessions`), rotate seed admin password, check logs, and record what happened. For Stripe, roll the test key and webhook secret.
