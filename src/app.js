import express from 'express';
import generateRouter from './routes/generate.js';
import billingRouter from './routes/billing.js';
import usageRouter from './routes/usage.js';
import stripeWebhookRouter from './webhooks/stripeWebhook.js';

const app = express();

// Raw body ONLY for the Stripe webhook (needed for signature verification) —
// must be mounted before the general express.json() below.
app.use('/webhooks/stripe', express.raw({ type: 'application/json' }));
app.use(stripeWebhookRouter);

app.use(express.json());
app.use(generateRouter);
app.use(billingRouter);
app.use(usageRouter);

app.get('/health', (req, res) => res.json({ ok: true }));

export default app;
