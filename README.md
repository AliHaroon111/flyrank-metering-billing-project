# Usage Metering & Billing Engine

> FlyRank Backend Track — Capstone Project

## What this does
_TODO: fill in once the API exists._

## Setup so far (Phase 1: data layer)

```bash
cp .env.example .env
docker compose up -d db
npm install
npm run migrate
npm run seed
```

This creates the schema (`tenants`, `plans`, `subscriptions`, `usage_events`, `webhook_events`) and seeds Free/Pro plans plus one demo tenant at 999/1000 usage.

More setup steps and the API section will be added as the API is built.
