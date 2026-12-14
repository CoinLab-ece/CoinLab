import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { pool } from '../db.js';
import { wrap } from '../errors.js';
import { requireUser } from '../middleware.js';
import { buildPortfolio } from '../portfolio.js';
import { createCheckout, devDeposit, presentDeposit } from '../billing.js';
import { requireDepositCents, requireCrypto, parseMoneyInput } from '../validate.js';
import { presentNotification } from '../events.js';

export const walletRouter = Router();

walletRouter.use(requireUser);

walletRouter.get('/portfolio', wrap(async (req, res) => {
  res.json(await buildPortfolio(req.user.id));
}));

walletRouter.get('/deposits', wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
    [req.user.id],
  );
  res.json({ deposits: rows.map(presentDeposit) });
}));

walletRouter.post('/deposits/checkout', wrap(async (req, res) => {
  const amount = requireDepositCents(req.body?.amount);
  const result = await createCheckout(req.user, amount);
  res.status(201).json(result);
}));

walletRouter.post('/deposits/dev', wrap(async (req, res) => {
  const amount = requireDepositCents(req.body?.amount);
  const result = await devDeposit(req.user, amount);
  res.status(201).json(result);
}));

walletRouter.get('/alerts', wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM alerts WHERE user_id = $1 ORDER BY created_at DESC',
    [req.user.id],
  );
  res.json({ alerts: rows.map(presentAlert) });
}));

walletRouter.post('/alerts', wrap(async (req, res) => {
  const asset = requireCrypto(req.body?.asset);
  const direction = req.body?.direction;
  if (direction !== 'above' && direction !== 'below') {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Sens du seuil invalide.' } });
    return;
  }
  const threshold = parseMoneyInput(req.body?.threshold, 2);
  const id = randomUUID();
  const { rows } = await pool.query(
    `INSERT INTO alerts (id, user_id, asset, direction, threshold_cents)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [id, req.user.id, asset, direction, threshold.toString()],
  );
  res.status(201).json({ alert: presentAlert(rows[0]) });
}));

walletRouter.delete('/alerts/:id', wrap(async (req, res) => {
  const result = await pool.query(
    'DELETE FROM alerts WHERE id = $1 AND user_id = $2 AND triggered_at IS NULL',
    [req.params.id, req.user.id],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Alerte introuvable.' } });
    return;
  }
  res.json({ ok: true });
}));

walletRouter.get('/notifications', wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30',
    [req.user.id],
  );
  res.json({ notifications: rows.map(presentNotification) });
}));

walletRouter.post('/notifications/read', wrap(async (req, res) => {
  await pool.query(
    'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
    [req.user.id],
  );
  res.json({ ok: true });
}));

function presentAlert(row) {
  return {
    id: row.id,
    asset: row.asset,
    direction: row.direction,
    thresholdCents: BigInt(row.threshold_cents).toString(),
    active: row.active,
    triggeredAt: row.triggered_at,
    createdAt: row.created_at,
  };
}
