# Math & Physics Task Studio

A web workspace for solving image-based physics and mathematics problems and for creating or reviewing AI evaluation tasks.

- **Solve a Problem:** enter a problem and optionally upload an image. Claude lists what it sees (labels, values, units, axes, arrows, relationships) separately from its assumptions. You correct those observations, then get a structured step-by-step solution with equations, substitutions, units, a clearly marked final answer for every part, and an AI self-review.
- **Create or Review an Evaluation Task:** turn a draft prompt into a polished task with a subdomain suggestion, image description, golden solution, final answer, five distractors and quality notes. Paste model responses to get specific errors and a draft failure justification.

All AI output is labelled as a suggestion to review. Every section is editable and can be copied as Markdown or downloaded as `.md` / `.txt`.

> **Payments run in Razorpay TEST MODE only.** The app refuses live keys (`rzp_live_…`). Credit packs and INR prices in `src/config/billing.ts` are **sample/demo values**, not final pricing.

## Stack

| Concern | Choice |
|---|---|
| App | Next.js 16 (App Router, TypeScript), Tailwind CSS v4 |
| Auth + DB | Supabase Auth (email/password, optional Google) and Postgres with Row Level Security |
| AI | Anthropic Claude via `@anthropic-ai/sdk`, model `claude-opus-5-5`, effort `medium`, server-side only |
| Payments | Razorpay Standard Checkout (one-time credit packs, test mode) |
| Math | KaTeX (`react-markdown` + `remark-math` + `rehype-katex`) |
| Tests | Vitest + PGlite (runs the real SQL migration in-process) |

## Quick start

```bash
npm install
cp .env.example .env.local   # then fill in values (see below)
npm run dev                  # http://localhost:3000
```

The app starts without any keys. Public pages work, protected pages redirect to sign-in, and the workspace falls back to manual drafting when `ANTHROPIC_API_KEY` is missing. `GET /api/health` reports which integrations are configured (booleans only).

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm test` | Unit and integration tests (Vitest; the database tests run against PGlite, so no Supabase is needed) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen && tsc --noEmit` (generates Next's route types first) |
| `npm run check` | Lint, then typecheck, then tests |

## Environment variables

See `.env.example`. Never commit real values; `.env*` files other than `.env.example` are git-ignored.

| Variable | Where used | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Server | Base URL for auth email redirects |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Public by design; RLS protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Used only after the caller's identity is verified, for billing mutations |
| `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH` | Browser + server | `true` shows "Continue with Google" |
| `ANTHROPIC_API_KEY` | **Server only** | Claude API key |
| `CLAUDE_REFUSAL_FALLBACK` | Server | Optional. `off` disables the server-side refusal fallback (see below) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | **Server only** | Must be test keys (`rzp_test_…`). The key id is sent to the browser for Checkout; the secret never is |
| `RAZORPAY_WEBHOOK_SECRET` | **Server only** | Secret you set on the webhook in the Razorpay dashboard |
| `TRUSTED_PROXY_HOPS` | Server | Optional, default `1`. How many proxies append to `X-Forwarded-For` in front of the app (Vercel: 1). The webhook rate limit uses the IP at that position, never the client-controlled first entry |

## Authentication setup (Supabase)

1. Create a project at [supabase.com](https://supabase.com). From **Project Settings → API**, copy the project URL, the `anon` key and the `service_role` key into `.env.local`.
2. **Run the migrations:** open **SQL Editor** and run each file in `supabase/migrations/` in order (`0001_init.sql`, then `0002_usage_request_id_per_user.sql`). With the Supabase CLI you can instead run `supabase link` and then `supabase db push`.
3. **Authentication → URL Configuration:**
   - Site URL: `http://localhost:3000` (your production URL when deployed)
   - Redirect URLs: add `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm`
4. **Authentication → Providers → Email:** keep **Confirm email** enabled. The workspace API refuses unverified accounts.
5. Password reset works out of the box: the email links to `/auth/callback?next=/reset-password`.
6. *(Optional)* To use token-hash links instead of PKCE redirects, set the email templates to use `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`, or `type=recovery` for password reset.
7. *(Optional)* **Google sign-in:** enable the Google provider in Supabase with an OAuth client from Google Cloud Console, using Supabase's callback URL as the authorised redirect. Then set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.

### How authorization works

- `src/proxy.ts` refreshes the session and redirects signed-out users away from `/workspace`, `/billing` and `/account`. It is a convenience, not the security boundary.
- Every API route calls `requireApiUser()` (the AI routes through the shared `handleAiRequest()` pipeline), which checks the user server-side and requires a verified email. Two routes are public on purpose: `GET /api/health` (configuration booleans only) and `POST /api/webhooks/razorpay`, which is checked with its `X-Razorpay-Signature` instead.
- **Database:** RLS is enabled on every table. Signed-in users can only `SELECT` their own profile, payments and usage rows. They have no `INSERT`/`UPDATE`/`DELETE` rights at all. Balances and payments change only through `SECURITY DEFINER` SQL functions executable solely by `service_role`. Tests cover this in `tests/billing-db.test.ts`.

## Anthropic Claude setup

1. Create an API key at [platform.claude.com](https://platform.claude.com) and set `ANTHROPIC_API_KEY` in `.env.local`. Restart the dev server.
2. All calls are made from the server (`src/lib/ai/claude.ts`) with model `claude-opus-5-5`, adaptive thinking and `output_config.effort: "medium"`. Responses are constrained to JSON schemas (`src/lib/ai/schemas.ts`) and validated again on the server.
3. Uploaded images are sent as base64 image content blocks alongside the prompt. The prompts tell Claude to separate observations from inferences, to mark unreadable details instead of guessing, and to state missing information instead of inventing it.
4. **Refusal fallback:** requests opt into Anthropic's server-side fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). If a safety classifier declines a request, Anthropic retries it on its recommended fallback Claude model. The UI shows which model actually produced the answer. Set `CLAUDE_REFUSAL_FALLBACK=off` to disable this; a refusal is then shown as an error and not charged.
5. Errors are mapped to clear messages: missing key (503), invalid key, rate limit (429 with `Retry-After`), timeout (504), overload, refusal, truncated output, and malformed output. None of these are charged. Each call, SDK retries included, is cut off after 270 s, inside the routes' 300 s `maxDuration`, so a slow answer ends as a clean 504 with the credit hold refunded instead of a killed function.

Without a key, the workspace shows setup instructions and stays usable for manual drafting, editing, copying and downloading. Nothing fabricated is ever shown as Claude output.

## Razorpay setup (test mode)

1. Sign in to the [Razorpay Dashboard](https://dashboard.razorpay.com) and switch to **Test Mode** (toggle at the top).
2. **Account & Settings → API Keys → Generate Test Key.** Put the key id (`rzp_test_…`) in `RAZORPAY_KEY_ID` and the secret in `RAZORPAY_KEY_SECRET`.
3. **Account & Settings → Webhooks → Add New Webhook** (still in test mode):
   - URL: `https://<your-public-host>/api/webhooks/razorpay`. For local development, expose port 3000 with a tunnel such as `ngrok http 3000` or `cloudflared tunnel --url http://localhost:3000`.
   - Secret: choose a random string and set the same value as `RAZORPAY_WEBHOOK_SECRET`.
   - Events: `payment.captured`, `order.paid`, `payment.failed`.
4. Restart the app, open **Pricing**, buy a pack and pay with a Razorpay test card or test UPI ID (Razorpay docs → "Test Card Details"). No real money moves.

### Payment flow and guarantees

1. The browser sends only a **pack id** to `POST /api/billing/orders`. The server looks up the credits and price in `src/config/billing.ts`, creates the Razorpay order, and stores a `pending` payment row.
2. Razorpay Checkout opens in the browser. On success, the browser posts the order id, payment id and signature to `POST /api/billing/verify`. The server verifies the HMAC-SHA256 signature with the key secret and checks that the order belongs to the caller before granting credits.
3. The webhook verifies `X-Razorpay-Signature` over the **raw** request body. It is idempotent: grants are keyed per order in the database, and delivery ids are recorded, so retries, `payment.captured` + `order.paid` pairs, and webhook-after-verify can never grant twice. The captured amount must match the stored order amount.
4. Dismissing the checkout marks the order `cancelled`, and a failure marks it `failed`. A later successful capture can still move it to `paid`, and a paid order is never downgraded. The billing page shows `pending`, `paid`, `failed` and `cancelled` states with Razorpay ids for support and reconciliation.

## Credits

Everything is configured in **`src/config/billing.ts`**: free tier (10 credits on sign-up), packs, INR prices in paise, and per-action costs (read image 1, solve 2, evaluation task 3, response review 2).

- Credit checks and deductions happen on the server. Before calling Claude, the server **holds** the action's cost (`reserve_credits`), which fails fast when the balance is too low. On success the hold becomes a charge; on any failure it is **refunded** in full. Net effect: only successful requests cost credits.
- Each submission carries a client-generated `requestId`, which is unique per user in the database, so a double-click or resubmission can't be charged twice. A hold orphaned by a crash is not refunded on a timer: the user's next `reserve_credits` call first refunds any of their holds older than 15 minutes, then checks the balance. Until then the held credits are missing from the balance.
- If Claude answered but the charge can't be recorded (database briefly unavailable), the server retries twice and then still returns the result; the hold is left pending and is refunded the same way by the user's next request once it is 15 minutes old, so a user is never over-charged.
- Every balance change is written to `credit_ledger` for auditing.

## Privacy: what is stored

| Stored (Supabase) | Not stored |
|---|---|
| Email, profile, credit balance | Problem text, prompts, instructions |
| Payment records (order/payment ids, amount, status, failure reason) | Uploaded images |
| Usage records (action type, credits, status, time) | AI output and model responses you paste |

Uploaded images are validated on the server (PNG/JPEG/WebP/GIF, ≤ 5 MB, magic bytes must match the declared type). They are held in memory for the request, sent to Anthropic's API, and discarded. Edits you make to results live only in your browser tab. Content sent to Claude is subject to Anthropic's API data policies.

## Rate limits

`src/lib/rate-limit.ts` applies in-memory sliding windows: 10 AI requests/min per user, 20 payment calls/min per user, and 120 webhook calls/min per IP. They are per server instance; for multi-instance deployments, back it with Redis/Upstash.

## Project layout

```
src/
  config/billing.ts          # packs, prices, action costs (single source of truth)
  config/ai.ts               # model id + effort
  proxy.ts                   # session refresh + optimistic route protection
  lib/ai/                    # Claude client, prompts, schemas, route pipeline
  lib/auth/                  # guards, session helpers, route classification
  lib/billing/               # store (SQL RPC wrapper), credits, Razorpay, webhook, signatures
  lib/validation/            # image + request validation
  lib/markdown/format.ts     # structured results -> editable Markdown sections
  app/                       # pages and API routes
  components/                # UI (workspace, billing, editors, dropzone)
supabase/migrations/         # schema, RLS, billing functions
tests/                       # vitest (+ PGlite for the real SQL)
```

## Tests

`npm test` covers:

- **Auth guards:** unauthenticated and unverified callers are rejected, proxy redirects preserve `next`, and open redirects are blocked.
- **Credit accounting:** holds, charges, refunds, duplicate request ids, insufficient balance, stale-hold refunds, and ledger integrity. These run against the real SQL.
- **Payment signatures:** valid, tampered, wrong secret, and re-serialized webhook bodies.
- **Webhook idempotency:** retries, `payment.captured` + `order.paid`, webhook after verify, amount mismatch, and failures.
- **RLS:** cross-user reads, direct balance edits and direct function calls are all denied.
- **Input validation:** image type/size/magic bytes and request schemas.
- **AI route pipeline:** 401/400/402/409/429 responses, that failed Claude calls are not charged, and that a failed charge write after a successful call still returns the result.
- **Client IP and security headers:** spoofed `X-Forwarded-For` entries are ignored; every route sends clickjacking, MIME-sniffing and referrer protection.

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm run check` and `npm run build` on pushes to `main` and on pull requests.
