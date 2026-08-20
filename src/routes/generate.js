import { Router } from 'express';
import { recordUsage } from '../services/meterService.js';

const router = Router();

router.post('/generate', async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'];
  const { tenantId, type, quantity, tokenBreakdown } = req.body || {};

  if (!idempotencyKey) {
    return res.status(400).json({ error: 'Idempotency-Key header is required' });
  }
  if (!tenantId || !type || !quantity) {
    return res.status(400).json({ error: 'tenantId, type, and quantity are required in the body' });
  }
  if (!['api_call', 'ai_tokens'].includes(type)) {
    return res.status(400).json({ error: "type must be 'api_call' or 'ai_tokens'" });
  }

  try {
    const result = await recordUsage(tenantId, type, quantity, idempotencyKey, tokenBreakdown || null);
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
