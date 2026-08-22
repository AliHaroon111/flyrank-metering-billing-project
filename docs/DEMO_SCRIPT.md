# Demo Script — rehearse this twice before submitting

Run `npm run demo:reset` before EVERY rehearsal — it gives you a clean, known-state
tenant so the numbers below always match exactly.

```powershell
docker start billing-db
npm start          # in its own terminal, leave running
stripe listen --forward-to localhost:3000/webhooks/stripe   # in its own terminal, leave running
npm run demo:reset
```

Copy the printed tenant id — you'll use it as `$id` for every command below.

```powershell
$id = "<paste the demo tenant id here>"
```

---

## 1. Drive to the quota boundary, show the clean refusal

```powershell
# This is the 1000th call — lands EXACTLY on the limit, so it's allowed (per docs/DESIGN.md §5)
Invoke-RestMethod -Uri http://localhost:3000/generate -Method Post `
  -Headers @{ "Idempotency-Key" = "demo-boundary-1000" } `
  -ContentType "application/json" `
  -Body (@{ tenantId = $id; type = "api_call"; quantity = 1 } | ConvertTo-Json)
```
**Expected:** 201, a usage event returned.

```powershell
# This is the 1001st — now over the limit
try {
  Invoke-RestMethod -Uri http://localhost:3000/generate -Method Post `
    -Headers @{ "Idempotency-Key" = "demo-boundary-1001" } `
    -ContentType "application/json" `
    -Body (@{ tenantId = $id; type = "api_call"; quantity = 1 } | ConvertTo-Json)
} catch {
  $_.ErrorDetails.Message
}
```
**Expected:** `{"error":"Usage quota exceeded for api_call: 1000/1000 used this month, 1 requested"}`

**Say out loud:** "The boundary rule is: landing exactly on the limit is allowed, the call that would push you over is rejected with 429 and an explanation."

---

## 2. Retry with the same idempotency key — no double-count

```powershell
$r1 = Invoke-RestMethod -Uri http://localhost:3000/generate -Method Post `
  -Headers @{ "Idempotency-Key" = "demo-retry-1" } `
  -ContentType "application/json" `
  -Body (@{ tenantId = $id; type = "ai_tokens"; tokenBreakdown = @{ input=100; cached_input=0; output=50; reasoning=0 } } | ConvertTo-Json)

$r2 = Invoke-RestMethod -Uri http://localhost:3000/generate -Method Post `
  -Headers @{ "Idempotency-Key" = "demo-retry-1" } `
  -ContentType "application/json" `
  -Body (@{ tenantId = $id; type = "ai_tokens"; tokenBreakdown = @{ input=100; cached_input=0; output=50; reasoning=0 } } | ConvertTo-Json)

"First call id:  $($r1.id)"
"Second call id: $($r2.id)  (replayed: $($r2.replayed))"
```
**Expected:** same `id` both times, `replayed: True` on the second.

```powershell
docker exec -it billing-db psql -U postgres -d billing_engine -c "\pset pager off" -c "SELECT COUNT(*) FROM usage_events WHERE tenant_id = '$id' AND idempotency_key = 'demo-retry-1';"
```
**Expected:** `1` — one row, despite two identical requests.

**Say out loud:** "The unique constraint on (tenant, idempotency key) is what actually guarantees this — not app-side checking, which would race under real concurrency."

---

## 3. Stripe Checkout flips Free → Pro live

```powershell
$checkout = Invoke-RestMethod -Uri http://localhost:3000/billing/checkout -Method Post `
  -ContentType "application/json" -Body (@{ tenantId = $id } | ConvertTo-Json)
Start-Process $checkout.url
```
Pay with `4242 4242 4242 4242`, any future expiry, any CVC.

**Watch the `stripe listen` terminal** — show `checkout.session.completed [evt_...] -> 200`.

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/usage?tenantId=$id"
```
**Expected:** `ai_tokens.limit` jumps from `100000` to `5000000` (Free → Pro).

**Say out loud:** "Payment truth lives at Stripe — my database only mirrors it through a verified, signed webhook."

---

## 4. Forged webhook rejected; replay ignored

```powershell
$body = '{"id":"evt_demo_forged","type":"checkout.session.completed","data":{"object":{}}}'
try {
  Invoke-RestMethod -Uri http://localhost:3000/webhooks/stripe -Method Post `
    -ContentType "application/json" -Headers @{ "Stripe-Signature" = "t=1,v1=deadbeef" } -Body $body
} catch {
  "Status: $($_.Exception.Response.StatusCode.value__)"
}
```
**Expected:** `Status: 400`.

Then re-run `npm test` on screen and point at `tests/webhook.test.js` passing — that's the automated proof for the replay-ignored case (harder to fake live without a second real Stripe event).

---

## 5. Finish on GET /usage with the pinned cost tests green

```powershell
npm test
Invoke-RestMethod -Uri "http://localhost:3000/usage?tenantId=$id"
```

**Closing line:** "Usage, money, and customer access stay correct under retries, failures, and real-world conditions."
