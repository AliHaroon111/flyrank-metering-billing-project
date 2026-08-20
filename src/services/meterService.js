// The heart of the capstone: idempotent usage recording.
//
// Correctness comes from the DB, not app-side checking:
// - the quota check and the insert happen in the SAME transaction
// - the UNIQUE(tenant_id, idempotency_key) constraint (migrations/001_init.sql)
//   is what actually prevents a double-count under concurrent retries — a
//   SELECT-then-INSERT in app code alone would have a race condition here.
import pool from '../db/pool.js';
import { checkQuota } from './quotaService.js';

export async function recordUsage(tenantId, type, quantity, idempotencyKey, tokenBreakdown = null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const quota = await checkQuota(client, tenantId, type, quantity);
    if (!quota.allowed) {
      await client.query('ROLLBACK');
      const err = new Error(quota.reason);
      err.status = quota.status;
      throw err;
    }

    try {
      const inserted = await client.query(
        `INSERT INTO usage_events (tenant_id, type, quantity, token_breakdown, idempotency_key)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [tenantId, type, quantity, tokenBreakdown, idempotencyKey]
      );
      await client.query('COMMIT');
      return { event: inserted.rows[0], replayed: false };
    } catch (insertErr) {
      // 23505 = unique_violation -> this exact (tenant, idempotency_key) already
      // exists. That's a retry, not an error: return the original row unchanged.
      if (insertErr.code === '23505') {
        await client.query('ROLLBACK');
        const existing = await pool.query(
          `SELECT * FROM usage_events WHERE tenant_id = $1 AND idempotency_key = $2`,
          [tenantId, idempotencyKey]
        );
        return { event: existing.rows[0], replayed: true };
      }
      throw insertErr;
    }
  } finally {
    client.release();
  }
}
