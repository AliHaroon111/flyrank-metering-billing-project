# Usage Metering & Billing Engine

> FlyRank Backend Track — Capstone Project

## What this does (so far)
Meters billable actions per tenant with idempotency guaranteed at the DB level, and enforces per-plan monthly quotas before allowing the action.

## Setup

```powershell
Copy-Item .env.example .env
docker compose up -d db
npm install
npm run migrate
npm run seed
npm test
npm start
```

> Note: Postgres runs on host port **5433** here (not 5432) to avoid clashing with other local Postgres containers.

## API so far

| Method | Path | Purpose |
|---|---|---|
| POST | /generate | Records one usage event. Requires `Idempotency-Key` header + `{ tenantId, type, quantity }` body. `type` is `api_call` or `ai_tokens`. Returns 429 if it would exceed the monthly quota. |
| GET | /health | Liveness check. |

More endpoints and the README's full setup/limitations sections will be filled in as they're built.
