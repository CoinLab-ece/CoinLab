import { pool } from './db.js';
import { ASSETS, CRYPTO_CODES } from './assets.js';
import { CRYPTO_SCALE } from './money.js';
import { userBalances } from './ledger.js';
import { computePnl } from './pnl.js';
import { getPrice } from './market.js';
import { presentTrade } from './trading.js';
import { presentDeposit } from './billing.js';

export async function buildPortfolio(userId) {
  const balances = await userBalances(userId);
  const { rows: tradeRows } = await pool.query(
    'SELECT * FROM trades WHERE user_id = $1 ORDER BY created_at ASC',
    [userId],
  );
  const grouped = { BTC: [], ETH: [], SOL: [] };
  for (const row of tradeRows) {
    grouped[row.asset].push({
      side: row.side,
      cryptoAmount: row.crypto_amount,
      cashEur: row.cash_eur,
      feeEur: row.fee_eur,
    });
  }

  let total = balances.EUR;
  let realised = 0n;
  let unrealised = 0n;
  const positions = [];

  for (const asset of CRYPTO_CODES) {
    const price = getPrice(asset)?.cents ?? 0n;
    const pnl = computePnl(grouped[asset], price);
    const qty = balances[asset];
    const value = qty === 0n || price === 0n ? 0n : (qty * price) / CRYPTO_SCALE;
    const cost = pnl.cost;
    const unreal = value - cost;
    total += value;
    realised += pnl.realised;
    unrealised += unreal;
    positions.push({
      asset,
      name: ASSETS[asset].name,
      decimals: ASSETS[asset].decimals,
      amount: qty.toString(),
      costCents: cost.toString(),
      valueCents: value.toString(),
      realisedCents: pnl.realised.toString(),
      unrealisedCents: unreal.toString(),
      avgPriceCents: qty > 0n ? ((cost * CRYPTO_SCALE) / qty).toString() : '0',
      priceCents: price.toString(),
    });
  }

  const lines = [
    {
      asset: 'EUR',
      name: 'Euro',
      decimals: 2,
      amount: balances.EUR.toString(),
      valueCents: balances.EUR.toString(),
    },
    ...positions.map((position) => ({
      asset: position.asset,
      name: position.name,
      decimals: position.decimals,
      amount: position.amount,
      valueCents: position.valueCents,
    })),
  ].map((line) => ({
    ...line,
    allocationBps: total > 0n ? ((BigInt(line.valueCents) * 10000n) / total).toString() : '0',
  }));

  const { rows: deposits } = await pool.query(
    'SELECT * FROM deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
    [userId],
  );
  const history = [
    ...tradeRows.map((row) => ({ ...presentTrade(row), type: row.side })),
    ...deposits.map((row) => ({ ...presentDeposit(row), type: 'deposit', asset: 'EUR' })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return {
    totalValueCents: total.toString(),
    realisedCents: realised.toString(),
    unrealisedCents: unrealised.toString(),
    balances: lines,
    positions,
    history,
  };
}

// Calcul des positions et plus-values base sur les soldes entiers du grand livre.

