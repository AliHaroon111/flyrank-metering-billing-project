// Pinned pricing tests: hand-calculated expected totals against src/config/pricing.js.
// api_call: 0.001/call | ai_token input: 0.000003 | cached_input: 0.00000075 | output: 0.000015
// (reasoning bills at the output rate, on purpose — no separate constant)
import pool from '../src/db/pool.js';
import { recordUsage } from '../src/services/meterService.js';
import { calculateUsage } from '../src/services/costService.js';

let tenantId;

beforeAll(async () => {
  const plan = await pool.query(`SELECT id FROM plans WHERE name = 'pro'`);
  const tenant = await pool.query(`INSERT INTO tenants (name) VALUES ('Test Tenant - Cost') RETURNING id`);
  tenantId = tenant.rows[0].id;
  await pool.query(
    `INSERT INTO subscriptions (tenant_id, plan_id, status) VALUES ($1, $2, 'active')`,
    [tenantId, plan.rows[0].id]
  );
});

test('api_call cost is quantity * apiCallCostPerUnit', async () => {
  // 50 calls * 0.001 = 0.05
  await recordUsage(tenantId, 'api_call', 50, 'cost-test-api-calls');
  const usage = await calculateUsage(tenantId);
  expect(usage.cost.api_call).toBeCloseTo(0.05, 6);
  expect(usage.api_call.used).toBe(50);
});

test('ai_tokens cost applies cached-input pricing and bills reasoning at the output rate', async () => {
  const breakdown = { input: 1000, cached_input: 500, output: 200, reasoning: 100 };
  const totalTokens = 1000 + 500 + 200 + 100; // 1800

  await recordUsage(tenantId, 'ai_tokens', totalTokens, 'cost-test-tokens', breakdown);

  // 1000*0.000003 + 500*0.00000075 + 200*0.000015 + 100*0.000015 (reasoning @ output rate)
  // = 0.003 + 0.000375 + 0.003 + 0.0015 = 0.007875
  const usage = await calculateUsage(tenantId);
  expect(usage.cost.ai_tokens).toBeCloseTo(0.007875, 6);
  expect(usage.ai_tokens.used).toBe(1800);
});

test('total cost is the sum of api_call and ai_tokens cost', async () => {
  const usage = await calculateUsage(tenantId);
  expect(usage.cost.total).toBeCloseTo(usage.cost.api_call + usage.cost.ai_tokens, 6);
});
