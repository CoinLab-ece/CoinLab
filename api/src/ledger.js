import { randomUUID } from 'node:crypto';
import { pool } from './db.js';
import { httpError } from './errors.js';
import { assertBalanced } from './money.js';
import { CRYPTO_CODES } from './assets.js';

export async function ensureUserAccounts(client, userId) {
  for (const asset of ['EUR', ...CRYPTO_CODES]) {
    await client.query(
      `INSERT INTO ledger_accounts (code, user_id, asset, kind)
       VALUES ($1, $2, $3, 'user')
       ON CONFLICT (code) DO NOTHING`,
      [`user:${userId}:${asset}`, userId, asset],
    );
  }
}

async function lockUser(client, userId) {
  const { rows } = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!rows[0]) throw httpError(404, 'NOT_FOUND', 'Utilisateur introuvable.');
  return rows[0];
}

async function lockAccounts(client, codes) {
  const { rows } = await client.query(
    'SELECT * FROM ledger_accounts WHERE code = ANY($1::text[]) ORDER BY id FOR UPDATE',
    [codes],
  );
  const map = new Map(rows.map((row) => [row.code, row]));
  for (const code of codes) {
    if (!map.has(code)) throw new Error(`Compte manquant : ${code}`);
  }
  return map;
}

export async function balanceOf(client, accountId) {
  const { rows } = await client.query(
    'SELECT COALESCE(SUM(credit - debit), 0)::bigint AS amount FROM ledger_lines WHERE account_id = $1',
    [accountId],
  );
  return BigInt(rows[0].amount);
}

async function postLedger(client, { kind, ref, meta, lines }) {
  assertBalanced(lines);
  const txId = randomUUID();
  await client.query('INSERT INTO ledger_tx (id, kind, ref, meta) VALUES ($1, $2, $3, $4)', [
    txId,
    kind,
    ref ?? null,
    JSON.stringify(meta ?? {}),
  ]);
  for (const line of lines) {
    await client.query(
      `INSERT INTO ledger_lines (tx_id, account_id, asset, debit, credit)
       VALUES ($1, $2, $3, $4, $5)`,
      [txId, line.accountId, line.asset, line.debit.toString(), line.credit.toString()],
    );
  }
  return txId;
}

export async function creditEurDeposit(client, { userId, amountCents, ref }) {
  const amount = BigInt(amountCents);
  if (amount <= 0n) throw httpError(400, 'VALIDATION', 'Montant invalide.');
  const holder = await lockUser(client, userId);
  if (holder.frozen) {
    throw httpError(403, 'FROZEN', 'Ce compte est gelé. Les dépôts et les ordres sont bloqués.');
  }
  await ensureUserAccounts(client, userId);
  const accounts = await lockAccounts(client, [`user:${userId}:EUR`, 'external:stripe:EUR']);
  return postLedger(client, {
    kind: 'deposit',
    ref,
    meta: { userId },
    lines: [
      { accountId: accounts.get('external:stripe:EUR').id, asset: 'EUR', debit: amount, credit: 0n },
      { accountId: accounts.get(`user:${userId}:EUR`).id, asset: 'EUR', debit: 0n, credit: amount },
    ],
  });
}

export async function postTrade(client, { userId, side, asset, cashEur, feeEur, cryptoAmount }) {
  const cash = BigInt(cashEur);
  const fee = BigInt(feeEur);
  const crypto = BigInt(cryptoAmount);
  if (fee < 0n || fee > cash) throw httpError(400, 'VALIDATION', 'Frais invalides.');
  if (crypto <= 0n || cash <= 0n) throw httpError(400, 'VALIDATION', 'Montant invalide.');

  const holder = await lockUser(client, userId);
  if (holder.frozen) {
    throw httpError(403, 'FROZEN', 'Ce compte est gelé. Les dépôts et les ordres sont bloqués.');
  }
  await ensureUserAccounts(client, userId);
  const codes = [`user:${userId}:EUR`, `user:${userId}:${asset}`, 'house:EUR', 'fees:EUR', `house:${asset}`];
  const accounts = await lockAccounts(client, codes);
  const userEur = accounts.get(`user:${userId}:EUR`);
  const userCrypto = accounts.get(`user:${userId}:${asset}`);
  const houseEur = accounts.get('house:EUR');
  const fees = accounts.get('fees:EUR');
  const houseCrypto = accounts.get(`house:${asset}`);

  if (side === 'buy') {
    const eurBalance = await balanceOf(client, userEur.id);
    if (eurBalance < cash) {
      throw httpError(400, 'INSUFFICIENT_FUNDS', 'Solde en euros insuffisant.');
    }
    const lines = [{ accountId: userEur.id, asset: 'EUR', debit: cash, credit: 0n }];
    const toHouse = cash - fee;
    if (toHouse > 0n) lines.push({ accountId: houseEur.id, asset: 'EUR', debit: 0n, credit: toHouse });
    if (fee > 0n) lines.push({ accountId: fees.id, asset: 'EUR', debit: 0n, credit: fee });
    lines.push(
      { accountId: houseCrypto.id, asset, debit: crypto, credit: 0n },
      { accountId: userCrypto.id, asset, debit: 0n, credit: crypto },
    );
    return postLedger(client, { kind: 'trade_buy', ref: null, meta: { userId, asset }, lines });
  }

  const cryptoBalance = await balanceOf(client, userCrypto.id);
  if (cryptoBalance < crypto) {
    throw httpError(400, 'INSUFFICIENT_FUNDS', 'Solde crypto insuffisant.');
  }
  const net = cash - fee;
  const lines = [{ accountId: houseEur.id, asset: 'EUR', debit: cash, credit: 0n }];
  if (net > 0n) lines.push({ accountId: userEur.id, asset: 'EUR', debit: 0n, credit: net });
  if (fee > 0n) lines.push({ accountId: fees.id, asset: 'EUR', debit: 0n, credit: fee });
  lines.push(
    { accountId: userCrypto.id, asset, debit: crypto, credit: 0n },
    { accountId: houseCrypto.id, asset, debit: 0n, credit: crypto },
  );
  return postLedger(client, { kind: 'trade_sell', ref: null, meta: { userId, asset }, lines });
}

export async function userBalances(userId) {
  const { rows } = await pool.query(
    `SELECT a.asset, COALESCE(SUM(l.credit - l.debit), 0)::bigint AS amount
     FROM ledger_accounts a
     LEFT JOIN ledger_lines l ON l.account_id = a.id
     WHERE a.user_id = $1
     GROUP BY a.asset`,
    [userId],
  );
  const map = { EUR: 0n, BTC: 0n, ETH: 0n, SOL: 0n };
  for (const row of rows) map[row.asset] = BigInt(row.amount);
  return map;
}

export async function ledgerNets() {
  const { rows } = await pool.query(
    'SELECT asset, COALESCE(SUM(credit - debit), 0)::bigint AS net FROM ledger_lines GROUP BY asset',
  );
  const nets = { EUR: '0', BTC: '0', ETH: '0', SOL: '0' };
  for (const row of rows) nets[row.asset] = BigInt(row.net).toString();
  return nets;
}

// Chaque ecriture du grand livre respecte l'equilibre debit = credit dans une transaction SQL.

