import { Router } from 'express';
import { recordUsage } from '../services/meterService.js';

const router = Router();

router.post('/generate', async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'];
  const { tenantId, type } = req.body || {};

  if (!idempotencyKey) {
    return res.status(400).json({ error: 'Idempotency-Key header is required' });
  }
  if (!tenantId || !type) {
    return res.status(400).json({ error: 'tenantId and type are required in the body' });
  }
  if (!['api_call', 'ai_tokens'].includes(type)) {
    return res.status(400).json({ error: "type must be 'api_call' or 'ai_tokens'" });
  }

  let quantity;
  let tokenBreakdown = null;

  if (type === 'api_call') {
    quantity = req.body.quantity;
    if (!quantity || quantity <= 0) {
      return res.status(400).json({ error: 'quantity is required for api_call' });
    }
  } else {
    // ai_tokens: the breakdown is authoritative — quantity is derived from it
    // server-side, never trusted from the client, since it's what cost is billed on.
    tokenBreakdown = req.body.tokenBreakdown;
    if (!tokenBreakdown || typeof tokenBreakdown !== 'object') {
      return res.status(400).json({
        error: 'tokenBreakdown is required for ai_tokens: { input, cached_input, output, reasoning }',
      });
    }
    const { input = 0, cached_input = 0, output = 0, reasoning = 0 } = tokenBreakdown;
    quantity = input + cached_input + output + reasoning;
    if (quantity <= 0) {
      return res.status(400).json({ error: 'tokenBreakdown must sum to more than 0' });
    }
  }

  try {
    const result = await recordUsage(tenantId, type, quantity, idempotencyKey, tokenBreakdown);
    return res.status(result.replayed ? 200 : 201).json({ replayed: result.replayed, ...result.event });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
