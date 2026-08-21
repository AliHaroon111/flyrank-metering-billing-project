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
- [ ] Pricing tests pinned and passing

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