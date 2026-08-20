// Checks a tenant's current-month usage against their plan limit.
// Accepts either a pg Pool or an in-transaction Client as `db` so meterService
// can call this from inside its transaction (same view of uncommitted rows).
import pool from '../db/pool.js';

export async function checkQuota(db, tenantId, type, requestedQty) {
  const conn = db || pool;

  const planRes = await conn.query(
    `SELECT p.api_call_limit, p.ai_token_limit, s.status
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.tenant_id = $1
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [tenantId]
  );

  if (planRes.rows.length === 0) {
    return { allowed: false, status: 402, reason: 'No active subscription for this tenant' };
  }

  const { api_call_limit, ai_token_limit, status } = planRes.rows[0];

  if (status !== 'active') {
    return {
      allowed: false,
      status: 402,
      reason: `Subscription status is '${status}' — payment or upgrade required`,
    };
  }

  const limit = type === 'api_call' ? api_call_limit : ai_token_limit;

  const usageRes = await conn.query(
    `SELECT COALESCE(SUM(quantity), 0) AS used
     FROM usage_events
     WHERE tenant_id = $1 AND type = $2
       AND date_trunc('month', created_at) = date_trunc('month', now())`,
    [tenantId, type]
  );

  const used = parseInt(usageRes.rows[0].used, 10);

  // Boundary rule (docs/DESIGN.md §5): the call that would push usage OVER the
  // limit is rejected. Landing exactly ON the limit is allowed.
  if (used + requestedQty > limit) {
    return {
      allowed: false,
      status: 429,
      reason: `Usage quota exceeded for ${type}: ${used}/${limit} used this month, ${requestedQty} requested`,
    };
  }

  return { allowed: true };
}
