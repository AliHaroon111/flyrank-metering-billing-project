// Seeds Free/Pro plans and one demo tenant sitting near its Free quota
// (useful for demo day: one extra call triggers the 429 boundary).
import 'dotenv/config';
import pool from './pool.js';

const PLANS = [
  { name: 'free', api_call_limit: 1000, ai_token_limit: 100000 },
  { name: 'pro', api_call_limit: 50000, ai_token_limit: 5000000 },
];

async function seed() {
  for (const p of PLANS) {
    await pool.query(
      `INSERT INTO plans (name, api_call_limit, ai_token_limit)
       VALUES ($1, $2, $3)
       ON CONFLICT (name) DO UPDATE
         SET api_call_limit = EXCLUDED.api_call_limit,
             ai_token_limit = EXCLUDED.ai_token_limit`,
      [p.name, p.api_call_limit, p.ai_token_limit]
    );
  }
  console.log('Plans seeded: free, pro');

  const tenantRes = await pool.query(
    `INSERT INTO tenants (name) VALUES ('Demo Bakery Co') RETURNING id`
  );
  const tenantId = tenantRes.rows[0].id;

  const freePlan = await pool.query(`SELECT id FROM plans WHERE name = 'free'`);
  await pool.query(
    `INSERT INTO subscriptions (tenant_id, plan_id, status) VALUES ($1, $2, 'active')`,
    [tenantId, freePlan.rows[0].id]
  );

  // Pre-load 999 of the 1000 api_call quota so the demo tenant sits right at the boundary.
  await pool.query(
    `INSERT INTO usage_events (tenant_id, type, quantity, idempotency_key)
     VALUES ($1, 'api_call', 999, 'seed-bulk-usage')`,
    [tenantId]
  );

  console.log(`Demo tenant created: ${tenantId} (999/1000 api_call usage on Free plan)`);
  await pool.end();
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
