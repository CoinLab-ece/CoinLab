import { randomUUID } from 'node:crypto';
import { pool, withTx } from './db.js';
import { httpError } from './errors.js';
import { config } from './config.js';
import { quoteBuy, quoteSell, isExpired } from './money.js';
import { getPrice } from './market.js';
import { postTrade } from './ledger.js';
import { assertCanBuy, assertCanFund } from './auth.js';

const MIN_EUR = 1000n;

function presentQuote(row) {
  const cash = BigInt(row.cash_eur);
  const fee = BigInt(row.fee_eur);
  return {
    id: row.id,
    side: row.side,
    asset: row.asset,
    priceCents: BigInt(row.price_cents).toString(),
    cashEur: cash.toString(),
    feeEur: fee.toString(),
    netEur: (cash - fee).toString(),
    cryptoAmount: BigInt(row.crypto_amount).toString(),
    status: row.status,
    expiresAt: row.expires_at,
  };
}

export function presentTrade(row) {
  const cash = BigInt(row.cash_eur);
  const fee = BigInt(row.fee_eur);
  return {
    id: row.id,
    side: row.side,
    asset: row.asset,
    cryptoAmount: BigInt(row.crypto_amount).toString(),
    cashEur: cash.toString(),
    feeEur: fee.toString(),
    netEur: (cash - fee).toString(),
    priceCents: BigInt(row.price_cents).toString(),
    createdAt: row.created_at,
  };
}

export async function createQuote({ user, side, asset, amountMinor }) {
  if (user.frozen) {
    throw httpError(403, 'FROZEN', 'Ce compte est gelé. Les dépôts et les ordres sont bloqués.');
  }
  if (side === 'buy') assertCanBuy(user);
  else assertCanFund(user);

  const price = getPrice(asset);
  if (!price) throw httpError(503, 'PRICE_UNAVAILABLE', 'Cours indisponible pour le moment.');

  const quoted = side === 'buy'
    ? quoteBuy({ budgetCents: amountMinor, priceCents: price.cents, feeBps: config.feeBps })
    : quoteSell({ cryptoAmount: amountMinor, priceCents: price.cents, feeBps: config.feeBps });

  if (quoted.cashEur < MIN_EUR) {
    throw httpError(400, 'AMOUNT_TOO_SMALL', 'Montant minimum : 10 €.');
  }
  if (quoted.cryptoAmount <= 0n || quoted.netEur <= 0n) {
    throw httpError(400, 'AMOUNT_TOO_SMALL', 'Le montant est trop petit pour ce cours.');
  }

  const id = randomUUID();
  const expiresAt = new Date(Date.now() + config.quoteTtlSeconds * 1000);
  const { rows } = await pool.query(
    `INSERT INTO quotes (id, user_id, side, asset, price_cents, cash_eur, fee_eur, crypto_amount, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      id,
      user.id,
      side,
      asset,
      price.cents.toString(),
      quoted.cashEur.toString(),
      quoted.feeEur.toString(),
      quoted.cryptoAmount.toString(),
      expiresAt,
    ],
  );
  return presentQuote(rows[0]);
}

async function insertTrade(client, { userId, side, asset, cashEur, feeEur, cryptoAmount, priceCents, ledgerTxId }) {
  const id = randomUUID();
  const { rows } = await client.query(
    `INSERT INTO trades (id, user_id, side, asset, crypto_amount, cash_eur, fee_eur, price_cents, ledger_tx_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      id,
      userId,
      side,
      asset,
      cryptoAmount.toString(),
      cashEur.toString(),
      feeEur.toString(),
      priceCents.toString(),
      ledgerTxId,
    ],
  );
  return rows[0];
}

export async function recordTrade(client, args) {
  const ledgerTxId = await postTrade(client, args);
  return insertTrade(client, { ...args, ledgerTxId });
}

export async function executeQuote({ user, quoteId }) {
  if (typeof quoteId !== 'string') {
    throw httpError(400, 'VALIDATION', 'Identifiant de cours manquant.');
  }
  return withTx(async (client) => {
    const { rows } = await client.query('SELECT * FROM quotes WHERE id = $1 FOR UPDATE', [quoteId]);
    const quote = rows[0];
    if (!quote || quote.user_id !== user.id) {
      throw httpError(404, 'NOT_FOUND', 'Cours garanti introuvable.');
    }
    if (quote.status === 'used') {
      throw httpError(409, 'QUOTE_USED', 'Ce cours a déjà été utilisé.');
    }
    if (quote.status !== 'open' || isExpired(quote.expires_at)) {
      await client.query(`UPDATE quotes SET status = 'expired' WHERE id = $1 AND status = 'open'`, [quote.id]);
      throw httpError(409, 'QUOTE_EXPIRED', 'Le cours garanti a expiré. Demandez un nouveau cours.');
    }
    const fresh = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [user.id]);
    const current = fresh.rows[0];
    if (quote.side === 'buy') assertCanBuy(current);
    else assertCanFund(current);

    const trade = await recordTrade(client, {
      userId: user.id,
      side: quote.side,
      asset: quote.asset,
      cashEur: BigInt(quote.cash_eur),
      feeEur: BigInt(quote.fee_eur),
      cryptoAmount: BigInt(quote.crypto_amount),
      priceCents: BigInt(quote.price_cents),
    });
    await client.query(`UPDATE quotes SET status = 'used' WHERE id = $1`, [quote.id]);
    return presentTrade(trade);
  });
}

// Les devis verrouillent le prix et les frais pendant une duree limitee avant execution.

