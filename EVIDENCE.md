# Evidence — Definition of Done

Paste one proof (test output, curl transcript, or log line) per box as it's completed.

## Metering
- [ ] Duplicate idempotency key -> exactly one usage event

## Quotas
- [ ] Over-limit request rejected with correct status + message

## Cost calculation
- [ ] Pricing tests pinned and passing

## Stripe integration
- [ ] Checkout -> webhook -> plan flips Free -> Pro
- [ ] Forged webhook rejected (400); duplicate event processed once

## Data model & tests
- [ ] Full test suite green
