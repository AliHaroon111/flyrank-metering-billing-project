import { Router } from 'express';
import { calculateUsage } from '../services/costService.js';

const router = Router();

router.get('/usage', async (req, res) => {
  const { tenantId } = req.query;
  if (!tenantId) {
    return res.status(400).json({ error: 'tenantId query parameter is required' });
  }

  try {
    const usage = await calculateUsage(tenantId);
    return res.json(usage);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
