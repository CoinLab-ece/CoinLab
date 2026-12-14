import { Router } from 'express';
import { pool } from '../db.js';
import { wrap, httpError } from '../errors.js';
import { requireAdmin } from '../middleware.js';
import { publicUser } from '../auth.js';
import { ledgerNets } from '../ledger.js';
import { presentTrade } from '../trading.js';
import { presentDeposit } from '../billing.js';

export const adminRouter = Router();

adminRouter.use(requireAdmin);

adminRouter.get('/users', wrap(async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM users ORDER BY created_at DESC LIMIT 200');
  res.json({ users: rows.map((row) => publicUser(row)) });
}));

adminRouter.get('/transactions', wrap(async (_req, res) => {
  const trades = await pool.query(
    `SELECT t.*, u.email FROM trades t JOIN users u ON u.id = t.user_id
     ORDER BY t.created_at DESC LIMIT 100`,
  );
  const deposits = await pool.query(
    `SELECT d.*, u.email FROM deposits d JOIN users u ON u.id = d.user_id
     ORDER BY d.created_at DESC LIMIT 100`,
  );
  const items = [
    ...trades.rows.map((row) => ({ ...presentTrade(row), type: row.side, email: row.email })),
    ...deposits.rows.map((row) => ({
      ...presentDeposit(row),
      type: 'deposit',
      asset: 'EUR',
      email: row.email,
    })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ transactions: items.slice(0, 100) });
}));

adminRouter.get('/ledger', wrap(async (_req, res) => {
  const nets = await ledgerNets();
  const balanced = Object.values(nets).every((value) => value === '0');
  res.json({ balanced, nets });
}));

adminRouter.post('/kyc/:userId/approve', wrap(async (req, res) => {
  await reviewKyc(req, 'approved');
  res.json({ ok: true });
}));

adminRouter.post('/kyc/:userId/reject', wrap(async (req, res) => {
  await reviewKyc(req, 'rejected');
  res.json({ ok: true });
}));

adminRouter.post('/users/:id/freeze', wrap(async (req, res) => {
  await setFrozen(req, true);
  res.json({ ok: true });
}));

adminRouter.post('/users/:id/unfreeze', wrap(async (req, res) => {
  await setFrozen(req, false);
  res.json({ ok: true });
}));

async function reviewKyc(req, status) {
  const { rows } = await pool.query(
    `SELECT * FROM kyc_requests
     WHERE user_id = $1 AND status = 'pending'
     ORDER BY created_at DESC LIMIT 1`,
    [req.params.userId],
  );
  if (!rows[0]) throw httpError(404, 'NOT_FOUND', 'Aucun dossier en attente pour cet utilisateur.');
  await pool.query(
    `UPDATE kyc_requests SET status = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1`,
    [rows[0].id, status, req.user.id],
  );
  await pool.query('UPDATE users SET kyc_status = $2 WHERE id = $1', [req.params.userId, status]);
}

async function setFrozen(req, frozen) {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
  if (!rows[0]) throw httpError(404, 'NOT_FOUND', 'Utilisateur introuvable.');
  if (rows[0].role === 'admin') {
    throw httpError(400, 'FORBIDDEN', 'On ne gèle pas un compte administrateur.');
  }
  await pool.query('UPDATE users SET frozen = $2 WHERE id = $1', [req.params.id, frozen]);
}
