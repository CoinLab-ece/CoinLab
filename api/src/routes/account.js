import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { wrap, httpError } from '../errors.js';
import { requireUser } from '../middleware.js';
import { publicUser, setupTotp, totpMatches } from '../auth.js';
import { requireCode, requireString, requireBirthDate } from '../validate.js';

export const accountRouter = Router();

accountRouter.get('/me', requireUser, wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
    [req.user.id],
  );
  res.json({ user: publicUser(req.user, { unread: rows[0].n }) });
}));

accountRouter.post('/totp/setup', requireUser, wrap(async (req, res) => {
  if (req.user.totp_enabled) {
    throw httpError(409, 'TOTP_ENABLED', 'La double authentification est déjà active.');
  }
  const payload = await setupTotp(req.user);
  res.json(payload);
}));

accountRouter.post('/totp/confirm', requireUser, wrap(async (req, res) => {
  const code = requireCode(req.body?.code);
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  const user = rows[0];
  if (!user.totp_secret) {
    throw httpError(400, 'TOTP_MISSING', "Lancez d'abord la configuration du QR code.");
  }
  const valid = await totpMatches(user.totp_secret, code);
  if (!valid) throw httpError(400, 'TOTP_INVALID', 'Code incorrect.');
  await pool.query('UPDATE users SET totp_enabled = true WHERE id = $1', [user.id]);
  user.totp_enabled = true;
  res.json({ user: publicUser(user) });
}));

accountRouter.get('/kyc', requireUser, wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM kyc_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [req.user.id],
  );
  res.json({ status: req.user.kyc_status, request: rows[0] ? presentKyc(rows[0]) : null });
}));

accountRouter.post('/kyc', requireUser, wrap(async (req, res) => {
  if (req.user.kyc_status === 'approved') {
    throw httpError(409, 'KYC_APPROVED', 'Identité déjà vérifiée.');
  }
  if (req.user.kyc_status === 'pending') {
    throw httpError(409, 'KYC_PENDING', 'Un dossier est déjà en attente de validation.');
  }
  const body = req.body ?? {};
  const firstName = requireString(body.firstName, 'Le prénom', { min: 2, max: 80 });
  const lastName = requireString(body.lastName, 'Le nom', { min: 2, max: 80 });
  const birthDate = requireBirthDate(body.birthDate);
  const addressLine = requireString(body.addressLine, "L'adresse", { min: 4, max: 160 });
  const postcode = requireString(body.postcode, 'Le code postal', { min: 3, max: 12 });
  const city = requireString(body.city, 'La ville', { min: 2, max: 80 });
  const country = requireString(body.country, 'Le pays', { min: 2, max: 80 });
  if (body.docType !== 'cni' && body.docType !== 'passeport') {
    throw httpError(400, 'VALIDATION', 'Type de document invalide.');
  }
  const docNumber = requireString(body.docNumber, 'Le numéro de document', { min: 5, max: 40 });
  const id = randomUUID();
  await pool.query(
    `INSERT INTO kyc_requests
      (id, user_id, first_name, last_name, birth_date, address_line, postcode, city, country, doc_type, doc_number)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, req.user.id, firstName, lastName, birthDate, addressLine, postcode, city, country, body.docType, docNumber],
  );
  await pool.query(`UPDATE users SET kyc_status = 'pending' WHERE id = $1`, [req.user.id]);
  res.status(201).json({ status: 'pending' });
}));

function presentKyc(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    birthDate: row.birth_date,
    addressLine: row.address_line,
    postcode: row.postcode,
    city: row.city,
    country: row.country,
    docType: row.doc_type,
    docNumber: row.doc_number,
    status: row.status,
    createdAt: row.created_at,
  };
}
