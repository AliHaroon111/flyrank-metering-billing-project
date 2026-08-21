# Usage Metering & Billing Engine

> FlyRank Backend Track — Capstone Project

## What this does (so far)
Meters billable actions per tenant with idempotency guaranteed at the DB level, enforces per-plan monthly quotas, and syncs subscription plan/status from Stripe test-mode Checkout + webhooks (signature-verified, deduped).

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
1. Create a free Stripe account, switch to **test mode** (dashboard toggle).
2. Dashboard → Developers → API keys → copy the **Secret key** (`sk_test_...`) into `.env` as `STRIPE_SECRET_KEY`.
3. Dashboard → Product catalog → create a product "Pro Plan" with a recurring monthly price → copy its **Price ID** (`price_...`) into `.env` as `STRIPE_PRO_PRICE_ID`.
4. Install the Stripe CLI, then `stripe login`.
5. Run `stripe listen --forward-to localhost:3000/webhooks/stripe` — it prints a `whsec_...` value. Put that in `.env` as `STRIPE_WEBHOOK_SECRET`, then restart `npm start`.
6. Keep `stripe listen` running in its own terminal whenever you're testing checkout locally.

## API so far

| Method | Path | Purpose |
|---|---|---|
| POST | /generate | Records one usage event. Requires `Idempotency-Key` header + `{ tenantId, type, quantity }` body. Returns 429 over quota. |
| POST | /billing/checkout | Body: `{ tenantId }`. Returns `{ url }` — a Stripe test-mode Checkout link. |
| POST | /webhooks/stripe | Stripe-only. Verifies signature, dedupes by event id, syncs the tenant's subscription. |
| GET | /health | Liveness check. |

More endpoints (usage rollup/cost) and the full limitations section come in later phases.
