# Design Doc — Usage Metering & Billing Engine

## 1. Problem
Every SaaS needs to answer three questions for each customer (tenant): how much have they used, what does that cost, and have they hit their plan's limit? This service meters billable actions per tenant, enforces plan quotas before allowing the action, calculates cost from usage (including tiered AI-token pricing), and keeps subscription state in sync with Stripe via verified webhooks.

## 2. Data model (ERD)

```
tenants
  id (pk)
  name
  created_at

plans
  id (pk)
  name                 -- 'free' | 'pro'
  api_call_limit        -- per month
  ai_token_limit         -- per month

subscriptions
  id (pk)
  tenant_id (fk -> tenants.id)
  plan_id (fk -> plans.id)
  stripe_customer_id
  stripe_subscription_id
  status                -- 'active' | 'past_due' | 'canceled'
  updated_at

usage_events
  id (pk)
  tenant_id (fk -> tenants.id)
  type                  -- 'api_call' | 'ai_tokens'
  quantity               -- integer; for ai_tokens this is a JSON breakdown (see below)
  token_breakdown         -- jsonb, nullable: { input, cached_input, output, reasoning }
  idempotency_key
  created_at
  UNIQUE (tenant_id, idempotency_key)   -- DB-level guarantee, not just app logic

webhook_events
  id (pk)
  stripe_event_id (unique)
  processed_at
```

Relationships: one tenant → one active subscription → one plan. One tenant → many usage_events. webhook_events has no FK; it's a pure dedup ledger keyed by Stripe's event id.

## 3. API surface
| Method | Path | Purpose |
|---|---|---|
| POST | /generate | Dummy billable action. Requires `Idempotency-Key` header + `tenantId` + `type` + `quantity` (or token breakdown) in body. |
| GET | /usage?tenantId=... | Returns `{ used, limit, cost }` for the tenant's current billing month. |
| POST | /billing/checkout | Body: `{ tenantId }`. Creates a Stripe test-mode Checkout session for the Pro plan, returns `{ url }`. |
| POST | /webhooks/stripe | Stripe-only. Raw body, signature-verified. No auth header — trust comes from the signature. |

## 4. Idempotency strategy
The client sends an `Idempotency-Key` header (any UUID it generates per logical action). Uniqueness is enforced with a **DB-level unique constraint** on `(tenant_id, idempotency_key)` — not just an app-side SELECT-then-INSERT, because that has a race condition under concurrent retries. On insert, if the constraint is violated, the service catches that specific error, re-fetches the existing row, and returns it as if it had just been created. This makes the retry path correct even under real concurrency, not just sequential retries.

## 5. Quota boundary rule
**Rule: the request that would make usage exceed the limit is rejected; a request that lands exactly on the limit is allowed.**
Concretely, for a limit of 1000: the 1000th call is allowed (usage becomes exactly 1000). The 1001st call is rejected with 429, because it would push usage to 1001, over the limit. This is checked as `currentUsage + requestedQuantity > limit` → reject.

429 vs 402: 429 is used when the tenant is on a valid, active plan but has simply used up this month's allowance (a rate/usage problem). 402 is used when the tenant's subscription itself is not in good standing (canceled/past_due) — the fix isn't "wait for next month," it's "pay/upgrade."

## 6. Layering sketch
```
routes/          <- HTTP concerns only: parse request, call a service, map result to status code
services/         <- business logic: meterService, quotaService, costService. No HTTP knowledge.
db/               <- pg.Pool, migrations, seed. Services call db, never routes directly.
webhooks/         <- Stripe-specific: signature verification + event handling, calls services/db.
config/           <- pinned constants (pricing).
```
Swapping Postgres for another store means only `db/` and the query calls inside services change — routes and business rules are untouched.

## 7. Non-goal
No invoicing UI, no proration, no overage billing in the core scope — Free and Pro are the only two plans, hard quota cutoff is the only behavior at the limit. These are documented stretch goals only (per capstone brief §7/§9), not attempted unless the core is fully green first.
