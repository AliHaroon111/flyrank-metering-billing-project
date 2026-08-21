import pool from '../db/pool.js';
import { pricing } from '../config/pricing.js';

// Reasoning tokens bill at the OUTPUT rate — that's why there's no separate
// constant for them. Categories are never summed at one blended rate.
function tokenCost(breakdown) {
  if (!breakdown) return 0;
  const { input = 0, cached_input = 0, output = 0, reasoning = 0 } = breakdown;
  return (
    input * pricing.aiToken.input +
    cached_input * pricing.aiToken.cachedInput +
    output * pricing.aiToken.output +
    reasoning * pricing.aiToken.output
  );
}

function round(n) {
  // Token costs are fractions of a cent — keep 6 decimal places, not 2.
  return Math.round(n * 1e6) / 1e6;
}

export async function calculateUsage(tenantId) {
  const planRes = await pool.query(
    `SELECT p.api_call_limit, p.ai_token_limit
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.tenant_id = $1
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [tenantId]
  );

  if (planRes.rows.length === 0) {
    const err = new Error('No active subscription for this tenant');
    err.status = 404;
    throw err;
  }

  const { api_call_limit, ai_token_limit } = planRes.rows[0];

  const eventsRes = await pool.query(
    `SELECT type, quantity, token_breakdown
     FROM usage_events
     WHERE tenant_id = $1
       AND date_trunc('month', created_at) = date_trunc('month', now())`,
    [tenantId]
  );

  let apiCallUsed = 0;
  let aiTokenUsed = 0;
  let apiCallCost = 0;
  let aiTokenCost = 0;

  for (const row of eventsRes.rows) {
    if (row.type === 'api_call') {
      apiCallUsed += row.quantity;
      apiCallCost += row.quantity * pricing.apiCallCostPerUnit;
    } else if (row.type === 'ai_tokens') {
      aiTokenUsed += row.quantity;
      aiTokenCost += tokenCost(row.token_breakdown);
    }
  }

  return {
    api_call: { used: apiCallUsed, limit: api_call_limit },
    ai_tokens: { used: aiTokenUsed, limit: ai_token_limit },
    cost: {
      api_call: round(apiCallCost),
      ai_tokens: round(aiTokenCost),
      total: round(apiCallCost + aiTokenCost),
    },
  };
}
