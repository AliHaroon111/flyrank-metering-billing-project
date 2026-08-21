import 'dotenv/config';
import { Router } from 'express';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const router = Router();

router.post('/billing/checkout', async (req, res) => {
  const { tenantId } = req.body || {};
  if (!tenantId) {
    return res.status(400).json({ error: 'tenantId is required' });
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: process.env.STRIPE_PRO_PRICE_ID, quantity: 1 }],
      success_url: 'http://localhost:3000/billing/success',
      cancel_url: 'http://localhost:3000/billing/cancel',
      client_reference_id: tenantId,
      metadata: { tenantId },
    });
    return res.json({ url: session.url });
  } catch (err) {
    console.error('Checkout session creation failed:', err.message);
    return res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

export default router;
