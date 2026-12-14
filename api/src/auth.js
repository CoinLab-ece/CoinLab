import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { generateSecret, generateURI, verify } from 'otplib';
import QRCode from 'qrcode';
import { pool } from './db.js';
import { httpError } from './errors.js';

const COOKIE = 'coinlab_session';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function newToken() {
  return randomBytes(32).toString('hex');
}

export function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function publicUser(row, extra = {}) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    totpEnabled: row.totp_enabled,
    kycStatus: row.kyc_status,
    frozen: row.frozen,
    createdAt: row.created_at,
    ...extra,
  };
}

export function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function setSessionCookie(res, token, appUrl) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: appUrl.startsWith('https://'),
    maxAge: WEEK_MS,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export async function createSession(userId) {
  const token = newToken();
  await pool.query(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + interval '7 days')`,
    [randomUUID(), userId, hashToken(token)],
  );
  return token;
}

export async function userFromToken(token) {
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT u.* FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function userFromRequest(req) {
  const token = readCookie(req.headers.cookie, COOKIE);
  return userFromToken(token);
}

export async function destroySession(req) {
  const token = readCookie(req.headers.cookie, COOKIE);
  if (!token) return;
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
}

export async function createLoginChallenge(userId) {
  const token = newToken();
  await pool.query(
    `INSERT INTO login_challenges (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + interval '5 minutes')`,
    [randomUUID(), userId, hashToken(token)],
  );
  return token;
}

export async function userFromChallenge(token) {
  if (!token || typeof token !== 'string') return null;
  const { rows } = await pool.query(
    `SELECT u.* FROM login_challenges c
     JOIN users u ON u.id = c.user_id
     WHERE c.token_hash = $1 AND c.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function consumeChallenge(token) {
  if (!token) return;
  await pool.query('DELETE FROM login_challenges WHERE token_hash = $1', [hashToken(token)]);
}

export async function totpMatches(secret, code) {
  const result = await verify({ secret, token: code });
  return Boolean(result?.valid);
}

export async function setupTotp(user) {
  const secret = generateSecret();
  const otpauth = generateURI({ issuer: 'CoinLab', label: user.email, secret });
  const qrDataUrl = await QRCode.toDataURL(otpauth);
  await pool.query('UPDATE users SET totp_secret = $2, totp_enabled = false WHERE id = $1', [
    user.id,
    secret,
  ]);
  return { secret, otpauth, qrDataUrl };
}

export function assertCanFund(user) {
  if (user.frozen) {
    throw httpError(403, 'FROZEN', 'Ce compte est gelé. Les dépôts et les ordres sont bloqués.');
  }
  if (!user.totp_enabled) {
    throw httpError(403, 'TOTP_REQUIRED', 'Activez la double authentification avant cette opération.');
  }
}

export function assertCanBuy(user) {
  assertCanFund(user);
  if (user.kyc_status !== 'approved') {
    throw httpError(
      403,
      'KYC_REQUIRED',
      "La vérification d'identité doit être validée avant le premier achat.",
    );
  }
}
