// Boundary tests: under / at / over the plan limit.
import pool from '../src/db/pool.js';
import { recordUsage } from '../src/services/meterService.js';

let tenantId;

beforeAll(async () => {
  const plan = await pool.query(`SELECT id FROM plans WHERE name = 'free'`); // api_call_limit = 1000
  const tenant = await pool.query(`INSERT INTO tenants (name) VALUES ('Test Tenant - Quota') RETURNING id`);
  tenantId = tenant.rows[0].id;
  await pool.query(
    `INSERT INTO subscriptions (tenant_id, plan_id, status) VALUES ($1, $2, 'active')`,
    [tenantId, plan.rows[0].id]
  );
  // Pre-load 999/1000 so the next call lands exactly at the boundary.
  await pool.query(
    `INSERT INTO usage_events (tenant_id, type, quantity, idempotency_key)
     VALUES ($1, 'api_call', 999, 'quota-test-bulk-preload')`,
    [tenantId]
  );
});

test('the request landing exactly at the limit is allowed', async () => {
  const result = await recordUsage(tenantId, 'api_call', 1, 'quota-test-at-limit');
  expect(result.replayed).toBe(false);
});

test('the next request, now over the limit, is rejected with 429', async () => {
  await expect(
    recordUsage(tenantId, 'api_call', 1, 'quota-test-over-limit')
  ).rejects.toMatchObject({ status: 429 });
});
