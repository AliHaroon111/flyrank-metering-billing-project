// Signature verification only needs the webhook secret — no network call to
// Stripe is required, so this runs fully offline against your local Postgres.
import 'dotenv/config';
import request from 'supertest';
import Stripe from 'stripe';
import app from '../src/app.js';
import pool from '../src/db/pool.js';

const secret = process.env.STRIPE_WEBHOOK_SECRET;

function sign(payloadObj) {
  const payloadString = JSON.stringify(payloadObj);
  const header = Stripe.webhooks.generateTestHeaderString({ payload: payloadString, secret });
  return { payloadString, header };
}

test('rejects a forged signature with 400', async () => {
  const payload = { id: 'evt_test_forged', type: 'checkout.session.completed', data: { object: {} } };

  const res = await request(app)
    .post('/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', 't=1,v1=deadbeefdeadbeef')
    .send(JSON.stringify(payload));

  expect(res.status).toBe(400);
});

test('processes a valid checkout.session.completed once, ignores an exact replay', async () => {
  const tenant = await pool.query(
    `INSERT INTO tenants (name) VALUES ('Test Tenant - Webhook') RETURNING id`
  );
  const tenantId = tenant.rows[0].id;

  const payload = {
    id: 'evt_test_checkout_' + tenantId,
    type: 'checkout.session.completed',
    data: {
      object: {
        customer: 'cus_test123',
        subscription: 'sub_test123',
        metadata: { tenantId },
        client_reference_id: tenantId,
      },
    },
  };
  const { payloadString, header } = sign(payload);

  const first = await request(app)
    .post('/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', header)
    .send(payloadString);
  expect(first.status).toBe(200);

  const subRes = await pool.query(`SELECT * FROM subscriptions WHERE tenant_id = $1`, [tenantId]);
  expect(subRes.rows.length).toBe(1);
  expect(subRes.rows[0].status).toBe('active');

  // Exact replay of the same event — must not double-process
  const second = await request(app)
    .post('/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', header)
    .send(payloadString);
  expect(second.status).toBe(200);

  const subAfter = await pool.query(`SELECT * FROM subscriptions WHERE tenant_id = $1`, [tenantId]);
  expect(subAfter.rows.length).toBe(1); // still one row — replay was a no-op
});
