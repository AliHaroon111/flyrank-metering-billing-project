// The most important test in this repo.
import pool from '../src/db/pool.js';
import { recordUsage } from '../src/services/meterService.js';

let tenantId;

beforeAll(async () => {
  const plan = await pool.query(`SELECT id FROM plans WHERE name = 'pro'`); // high limit, keeps this test only about idempotency
  const tenant = await pool.query(`INSERT INTO tenants (name) VALUES ('Test Tenant - Meter') RETURNING id`);
  tenantId = tenant.rows[0].id;
  await pool.query(
    `INSERT INTO subscriptions (tenant_id, plan_id, status) VALUES ($1, $2, 'active')`,
    [tenantId, plan.rows[0].id]
  );
});

test('records exactly one usage event when the same request is retried', async () => {
  const key = 'test-retry-key-001';

  const first = await recordUsage(tenantId, 'api_call', 1, key);
  const second = await recordUsage(tenantId, 'api_call', 1, key);

  expect(first.replayed).toBe(false);
  expect(second.replayed).toBe(true);
  expect(second.event.id).toBe(first.event.id);

  const rows = await pool.query(
    `SELECT * FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2`,
    [tenantId, key]
  );
  expect(rows.rows.length).toBe(1);
});
