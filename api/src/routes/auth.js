import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { pool, withTx } from '../db.js';
import { wrap, httpError } from '../errors.js';
import { requireEmail, requirePassword, requireCode, requireString } from '../validate.js';
import {
  hashPassword,
  verifyPassword,
  publicUser,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  destroySession,
  createLoginChallenge,
  userFromChallenge,
  consumeChallenge,
  totpMatches,
} from '../auth.js';
import { ensureUserAccounts } from '../ledger.js';
import { config } from '../config.js';
import { noteLoginFailure, requireUser } from '../middleware.js';

export const authRouter = Router();

authRouter.post('/register', wrap(async (req, res) => {
  const email = requireEmail(req.body?.email);
  const password = requirePassword(req.body?.password);
  const displayName = requireString(req.body?.displayName, 'Le nom', { min: 2, max: 80 });
  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await withTx(async (client) => {
      const id = randomUUID();
      const inserted = await client.query(
        `INSERT INTO users (id, email, password_hash, display_name)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [id, email, passwordHash, displayName],
      );
      await ensureUserAccounts(client, id);
      return inserted.rows[0];
    });
  } catch (err) {
    if (err.code === '23505') {
      throw httpError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cet email.');
    }
    throw err;
  }
  const token = await createSession(user.id);
  setSessionCookie(res, token, config.appUrl);
  res.status(201).json({ user: publicUser(user) });
}));

authRouter.post('/login', wrap(async (req, res) => {
  const email = requireEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  const ok = user && (await verifyPassword(password, user.password_hash));
  if (!ok) {
    noteLoginFailure(req.ip);
    throw httpError(401, 'INVALID_CREDENTIALS', 'Identifiants incorrects.');
  }
  if (user.totp_enabled) {
    const challengeToken = await createLoginChallenge(user.id);
    res.json({ totpRequired: true, challengeToken });
    return;
  }
  const token = await createSession(user.id);
  setSessionCookie(res, token, config.appUrl);
  res.json({ user: publicUser(user) });
}));

authRouter.post('/totp', wrap(async (req, res) => {
  const code = requireCode(req.body?.code);
  const challengeToken = req.body?.challengeToken;
  const user = await userFromChallenge(challengeToken);
  if (!user || !user.totp_secret) {
    throw httpError(401, 'CHALLENGE_EXPIRED', 'La vérification a expiré. Reconnectez-vous.');
  }
  const valid = await totpMatches(user.totp_secret, code);
  if (!valid) {
    noteLoginFailure(req.ip);
    throw httpError(401, 'TOTP_INVALID', 'Code incorrect.');
  }
  await consumeChallenge(challengeToken);
  const token = await createSession(user.id);
  setSessionCookie(res, token, config.appUrl);
  res.json({ user: publicUser(user) });
}));

authRouter.post('/logout', requireUser, wrap(async (req, res) => {
  await destroySession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
}));
