import 'dotenv/config';
import { Router } from 'express';
import Stripe from 'stripe';
import pool from '../db/pool.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const router = Router();

// Mounted with express.raw({ type: 'application/json' }) in src/app.js —
// this route must see the raw body, not JSON-parsed, or signature verification fails.
router.post('/webhooks/stripe', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Dedup: has this exact Stripe event id already been processed? If so, do nothing.
  const already = await pool.query(
    `SELECT id FROM webhook_events WHERE stripe_event_id = $1`,
    [event.id]
  );
  if (already.rows.length > 0) {
    return res.status(200).json({ received: true, deduped: true });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        let session = event.data.object;

        // The webhook payload should carry these, but as a defensive fallback —
        // and because payment truth lives at Stripe, not in whatever arrived on
        // the wire — re-fetch the authoritative session if either is missing.
        if (!session.customer || !session.subscription) {
          session = await stripe.checkout.sessions.retrieve(session.id);
        }
        
        const tenantId = session.metadata?.tenantId || session.client_reference_id;
        const proPlan = await pool.query(`SELECT id FROM plans WHERE name = 'pro'`);

        await pool.query(
          `INSERT INTO subscriptions (tenant_id, plan_id, stripe_customer_id, stripe_subscription_id, status)
           VALUES ($1, $2, $3, $4, 'active')
           ON CONFLICT (tenant_id) DO UPDATE SET
             plan_id = EXCLUDED.plan_id,
             stripe_customer_id = EXCLUDED.stripe_customer_id,
             stripe_subscription_id = EXCLUDED.stripe_subscription_id,
             status = 'active',
             updated_at = now()`,
          [tenantId, proPlan.rows[0].id, session.customer, session.subscription]
        );
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object;
        await pool.query(
          `UPDATE subscriptions SET status = $1, updated_at = now() WHERE stripe_subscription_id = $2`,
          [sub.status, sub.id]
        );
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        const freePlan = await pool.query(`SELECT id FROM plans WHERE name = 'free'`);
        await pool.query(
          `UPDATE subscriptions SET status = 'canceled', plan_id = $1, updated_at = now() WHERE stripe_subscription_id = $2`,
          [freePlan.rows[0].id, sub.id]
        );
        break;
      }

      default:
        break; // other event types are ignored on purpose
    }

    await pool.query(`INSERT INTO webhook_events (stripe_event_id) VALUES ($1)`, [event.id]);
    return res.status(200).json({ received: true });
  } catch (err) {
    console.error('Webhook handling failed:', err);
    return res.status(500).json({ error: 'Webhook handling failed' });
  }
});

export default router;
