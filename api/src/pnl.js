import { CRYPTO_SCALE } from './money.js';

export function computePnl(trades, priceCents) {
  let qty = 0n;
  let cost = 0n;
  let realised = 0n;

  for (const trade of trades) {
    const crypto = BigInt(trade.cryptoAmount);
    const cash = BigInt(trade.cashEur);
    const fee = BigInt(trade.feeEur);
    if (trade.side === 'buy') {
      qty += crypto;
      cost += cash;
      continue;
    }
    if (crypto > qty || qty === 0n) {
      throw new Error('Vente impossible : quantité supérieure à la position.');
    }
    const removed = (cost * crypto) / qty;
    const proceeds = cash - fee;
    realised += proceeds - removed;
    cost -= removed;
    qty -= crypto;
  }

  const price = BigInt(priceCents);
  const value = qty === 0n ? 0n : (qty * price) / CRYPTO_SCALE;
  return {
    qty,
    cost,
    realised,
    value,
    unrealised: value - cost,
  };
}
