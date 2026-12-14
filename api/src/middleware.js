import { config } from './config.js';
import { userFromRequest } from './auth.js';
import { httpError } from './errors.js';

const attempts = new Map();

export async function attachUser(req, _res, next) {
  try {
    req.user = await userFromRequest(req);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireUser(req, _res, next) {
  if (!req.user) {
    next(httpError(401, 'UNAUTHENTICATED', 'Connexion requise.'));
    return;
  }
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    next(httpError(403, 'FORBIDDEN', 'Réservé aux administrateurs.'));
    return;
  }
  next();
}

export function checkOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  if (req.path === '/api/stripe/webhook') return next();
  const origin = req.get('origin');
  if (!origin) return next();
  let allowed = origin === config.appUrl;
  try {
    const host = new URL(origin).hostname;
    if (host === 'localhost' || host === '127.0.0.1') allowed = true;
  } catch {
    allowed = false;
  }
  if (!allowed) {
    res.status(403).json({ error: { code: 'CSRF', message: 'Origine refusée.' } });
    return;
  }
  next();
}

export function noteLoginFailure(ip) {
  const now = Date.now();
  const row = attempts.get(ip) ?? { n: 0, reset: now + 10 * 60 * 1000 };
  if (now > row.reset) {
    row.n = 0;
    row.reset = now + 10 * 60 * 1000;
  }
  row.n += 1;
  attempts.set(ip, row);
  if (row.n > 30) {
    throw httpError(429, 'RATE_LIMIT', 'Trop de tentatives. Réessayez dans quelques minutes.');
  }
}
