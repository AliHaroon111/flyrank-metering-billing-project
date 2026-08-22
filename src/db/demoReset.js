// Resets a single, dedicated demo tenant to a known state:
// Free plan, 999/1000 api_call usage (one call away from the quota boundary).
// Safe to re-run before every rehearsal — wipes any previous demo tenant first.
import 'dotenv/config';
import pool from './pool.js';

const DEMO_NAME = 'Demo Tenant';

async function reset() {
  const existing = await pool.query(`SELECT id FROM tenants WHERE name = $1`, [DEMO_NAME]);
  for (const row of existing.rows) {
    await pool.query(`DELETE FROM usage_events WHERE tenant_id = $1`, [row.id]);
    await pool.query(`DELETE FROM subscriptions WHERE tenant_id = $1`, [row.id]);
    await pool.query(`DELETE FROM tenants WHERE id = $1`, [row.id]);
  }

  const tenant = await pool.query(`INSERT INTO tenants (name) VALUES ($1) RETURNING id`, [DEMO_NAME]);
  const tenantId = tenant.rows[0].id;

  const freePlan = await pool.query(`SELECT id FROM plans WHERE name = 'free'`);
  await pool.query(
    `INSERT INTO subscriptions (tenant_id, plan_id, status) VALUES ($1, $2, 'active')`,
    [tenantId, freePlan.rows[0].id]
  );

  await pool.query(
    `INSERT INTO usage_events (tenant_id, type, quantity, idempotency_key)
     VALUES ($1, 'api_call', 999, 'demo-reset-preload')`,
    [tenantId]
  );

  console.log(`Demo tenant ready: ${tenantId}`);
  console.log(`(Free plan, 999/1000 api_call usage — one call from the boundary)`);
  await pool.end();
}

reset().catch(err => {
  console.error('Demo reset failed:', err);
  process.exit(1);
});
