import 'dotenv/config';
import express from 'express';
import generateRouter from './routes/generate.js';

const app = express();
app.use(express.json());
app.use(generateRouter);

app.get('/health', (req, res) => res.json({ ok: true }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Billing engine listening on port ${port}`));
