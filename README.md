# Usage Metering & Billing Engine

> FlyRank Backend Track — Capstone Project

## What this does
Meters billable actions per tenant with idempotency guaranteed at the DB level, enforces per-plan monthly quotas, calculates cost from usage (including tiered AI-token pricing), and syncs subscription plan/status from Stripe test-mode Checkout + webhooks (signature-verified, deduped).

## Setup

```powershell
Copy-Item .env.example .env
docker compose up -d db
npm install
npm run migrate
npm run seed
npm test
```

> Postgres runs on host port **5433** (not 5432) to avoid clashing with other local Postgres containers.

### Stripe test mode (one-time setup)
1. Create a free Stripe account, switch to **test mode**.
2. Dashboard → Developers → API keys → copy the Secret key into `.env` as `STRIPE_SECRET_KEY`.
3. Dashboard → Product catalog → create "Pro Plan" with a recurring monthly price → copy its Price ID into `.env` as `STRIPE_PRO_PRICE_ID`.
4. Install the Stripe CLI, `stripe login`.
5. `stripe listen --forward-to localhost:3000/webhooks/stripe` — copy the printed `whsec_...` into `.env` as `STRIPE_WEBHOOK_SECRET`, restart the server.
6. Keep `stripe listen` running whenever testing checkout locally.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | /generate | Records one usage event. Requires `Idempotency-Key` header. Body: `{ tenantId, type: 'api_call', quantity }` or `{ tenantId, type: 'ai_tokens', tokenBreakdown: { input, cached_input, output, reasoning } }`. Returns 429 over quota. |
| GET | /usage?tenantId=... | Returns `{ api_call: {used, limit}, ai_tokens: {used, limit}, cost: {api_call, ai_tokens, total} }` for the current month. |
| POST | /billing/checkout | Body: `{ tenantId }`. Returns `{ url }` — a Stripe test-mode Checkout link. |
| POST | /webhooks/stripe | Stripe-only. Verifies signature, dedupes by event id, syncs the tenant's subscription. |
| GET | /health | Liveness check. |

## Limitations
No invoicing UI, no proration, no overage billing — Free and Pro are the only two plans, and a request that would exceed quota is hard-rejected (429), not allowed through at extra cost. These are documented stretch goals, not attempted in core scope (see `docs/DESIGN.md` §7).
