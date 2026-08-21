# Evidence — Definition of Done

Paste one proof (test output, curl transcript, or log line) per box as it's completed.

## Metering
- [x] Duplicate idempotency key -> exactly one usage event
```
  PASS tests/meter.test.js
    ✓ records exactly one usage event when the same request is retried
```

## Quotas
- [x] Over-limit request rejected with correct status + message
```
  PASS tests/quota.test.js
    ✓ the request landing exactly at the limit is allowed
    ✓ the next request, now over the limit, is rejected with 429
```

## Cost calculation
- [x] Pricing tests pinned and passing
```
  PASS tests/cost.test.js
    ✓ api_call cost is quantity * apiCallCostPerUnit
    ✓ ai_tokens cost applies cached-input pricing and bills reasoning at the output rate
    ✓ total cost is the sum of api_call and ai_tokens cost

  Live check (tenant already at api_call quota — correctly rejected):
  {
    "error": "Usage quota exceeded for api_call: 1000/1000 used this month, 10 requested"
  }

  GET /usage?tenantId=9e03dc68-744f-4cd1-a37e-1386b92a7c54
  {
    "api_call":  { "used": 1000, "limit": 1000 },
    "ai_tokens": { "used": 1550, "limit": 100000 },
    "cost":      { "api_call": 1, "ai_tokens": 0.0084, "total": 1.0084 }
  }

  Hand-check: 1000*0.001 = 1.00
              1000*0.000003 + 200*0.00000075 + 300*0.000015 + 50*0.000015 = 0.0084
              1.00 + 0.0084 = 1.0084 ✓
```

## Stripe integration
- [x] Checkout -> webhook -> plan flips Free -> Pro
```
  $ docker exec -it billing-db psql -U postgres -d billing_engine -c "\pset pager off" -c "SELECT tenant_id, stripe_customer_id, stripe_subscription_id, status, updated_at FROM subscriptions ORDER BY updated_at DESC LIMIT 3;"

  tenant_id                             | stripe_customer_id  | stripe_subscription_id       | status | updated_at
  9a441e0a-4a0a-4486-a3db-9c4a8583c29d  | cus_V6zBnOIgR662Az  | sub_1U6lCtGBKuKvLSRfpzqSlOnQ | active | 2026-08-21 05:41:39.999432+00
```
- [x] Forged webhook rejected (400); duplicate event processed once
```
  PASS tests/webhook.test.js
    ✓ rejects a forged signature with 400
    ✓ processes a valid checkout.session.completed once, ignores an exact replay
```

## Data model & tests
- [x] Full test suite green
```
  Test Suites: 3 passed, 3 total
  Tests:       5 passed, 5 total
```