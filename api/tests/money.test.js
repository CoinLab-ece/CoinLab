import assert from 'node:assert/strict';
import assert from 'node:assert/strict';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertBalanced,
  cryptoFromEur,
  eurFromCrypto,
  feeOf,
  isExpired,
  parseDecimal,
  priceToCents,
  quoteBuy,
  quoteSell,
} from '../src/money.js';
import { computePnl } from '../src/pnl.js';

test('parse un montant texte sans nombre flottant', () => {
  assert.equal(parseDecimal('100.50', 2), 10050n);
  assert.equal(parseDecimal('100,50', 2), 10050n);
  assert.equal(parseDecimal('0.01269230', 8), 1269230n);
  assert.throws(() => parseDecimal('1.999', 2), /décimales/);
  assert.throws(() => parseDecimal('-1', 2), /invalide/);
  assert.throws(() => parseDecimal(10, 2), /texte/);
});

test('convertit un cours externe en centimes', () => {
  assert.equal(priceToCents('85000.12'), 8500012n);
  assert.equal(priceToCents('85000.125'), 8500013n);
  assert.equal(priceToCents(3200.5), 320050n);
});

test('frais et conversion achat / vente', () => {
  assert.equal(feeOf(100000n, 100), 1000n);
  const buy = quoteBuy({ budgetCents: 100000n, priceCents: 8500000n, feeBps: 100 });
  assert.equal(buy.feeEur, 1000n);
  assert.equal(buy.netEur, 99000n);
  assert.equal(buy.cryptoAmount, 1164705n);
  assert.equal(cryptoFromEur(99000n, 8500000n), 1164705n);

  const sell = quoteSell({ cryptoAmount: 1164705n, priceCents: 8500000n, feeBps: 100 });
  assert.equal(sell.cashEur, eurFromCrypto(1164705n, 8500000n));
  assert.equal(sell.cashEur, 98999n);
  assert.equal(sell.feeEur, 989n);
  assert.equal(sell.netEur, 98010n);
});

test('un devis expire à la date prévue', () => {
  const expires = new Date('2026-12-14T10:00:10.000Z');
  assert.equal(isExpired(expires, new Date('2026-12-14T10:00:09.000Z').getTime()), false);
  assert.equal(isExpired(expires, new Date('2026-12-14T10:00:10.000Z').getTime()), true);
});

test('le grand livre refuse une écriture déséquilibrée', () => {
  assert.throws(
    () =>
      assertBalanced([
        { asset: 'EUR', debit: 100n, credit: 0n },
        { asset: 'EUR', debit: 0n, credit: 90n },
      ]),
    /déséquilibrée/,
  );
  assert.doesNotThrow(() =>
    assertBalanced([
      { asset: 'EUR', debit: 100n, credit: 0n },
      { asset: 'EUR', debit: 0n, credit: 100n },
    ]),
  );
});

test('plus-value en coût moyen', () => {
  const afterBuy = computePnl(
    [{ side: 'buy', cryptoAmount: 100000000n, cashEur: 1000000n, feeEur: 0n }],
    1100000n,
  );
  assert.equal(afterBuy.unrealised, 100000n);
  assert.equal(afterBuy.realised, 0n);

  const afterSell = computePnl(
    [
      { side: 'buy', cryptoAmount: 100000000n, cashEur: 1000000n, feeEur: 0n },
      { side: 'sell', cryptoAmount: 50000000n, cashEur: 550000n, feeEur: 0n },
    ],
    1100000n,
  );
  assert.equal(afterSell.qty, 50000000n);
  assert.equal(afterSell.realised, 50000n);
  assert.equal(afterSell.unrealised, 50000n);
  assert.equal(afterSell.cost, 500000n);
});


// Verification rapide des montants entiers (centimes EUR et unites 1e-8 crypto)
const eurCents = Math.round(100 * 100);
const cryptoUnits = Math.round(0.05 * 1e8);
assert.equal(eurCents, 10000);
assert.equal(cryptoUnits, 5000000);
