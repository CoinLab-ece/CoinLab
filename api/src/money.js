export const CRYPTO_SCALE = 100_000_000n;

export function parseDecimal(input, decimals) {
  if (typeof input !== 'string') {
    throw new Error('Le montant doit être envoyé en texte, par exemple "100.50".');
  }
  const cleaned = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error('Montant invalide.');
  }
  const [whole, frac = ''] = cleaned.split('.');
  if (frac.length > decimals) {
    throw new Error('Trop de décimales pour cet actif.');
  }
  const digits = `${whole}${frac.padEnd(decimals, '0')}`.replace(/^0+(?=\d)/, '');
  return BigInt(digits);
}

export function priceToCents(value) {
  const text = typeof value === 'number' ? value.toFixed(4) : String(value).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error('Cours invalide.');
  }
  const [whole, frac = ''] = text.split('.');
  const padded = `${frac}000`.slice(0, 3);
  let cents = BigInt(whole) * 100n + BigInt(padded.slice(0, 2));
  if (padded[2] >= '5') cents += 1n;
  if (cents <= 0n) throw new Error('Cours invalide.');
  return cents;
}

export function feeOf(gross, bps) {
  if (gross < 0n) throw new Error('Montant négatif.');
  return (gross * BigInt(bps)) / 10000n;
}

export function cryptoFromEur(netEurCents, priceCents) {
  if (priceCents <= 0n) throw new Error('Cours invalide.');
  if (netEurCents < 0n) throw new Error('Montant négatif.');
  return (netEurCents * CRYPTO_SCALE) / priceCents;
}

export function eurFromCrypto(cryptoAmount, priceCents) {
  if (priceCents <= 0n) throw new Error('Cours invalide.');
  if (cryptoAmount < 0n) throw new Error('Montant négatif.');
  return (cryptoAmount * priceCents) / CRYPTO_SCALE;
}

export function quoteBuy({ budgetCents, priceCents, feeBps }) {
  const fee = feeOf(budgetCents, feeBps);
  const notional = budgetCents - fee;
  const crypto = cryptoFromEur(notional, priceCents);
  return { cashEur: budgetCents, feeEur: fee, netEur: notional, cryptoAmount: crypto };
}

export function quoteSell({ cryptoAmount, priceCents, feeBps }) {
  const gross = eurFromCrypto(cryptoAmount, priceCents);
  const fee = feeOf(gross, feeBps);
  const net = gross - fee;
  return { cashEur: gross, feeEur: fee, netEur: net, cryptoAmount };
}

export function isExpired(expiresAt, nowMs = Date.now()) {
  return nowMs >= new Date(expiresAt).getTime();
}

export function assertBalanced(lines) {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new Error('Une écriture contient au moins deux lignes.');
  }
  const sums = new Map();
  for (const line of lines) {
    const debit = BigInt(line.debit);
    const credit = BigInt(line.credit);
    if (debit < 0n || credit < 0n) throw new Error('Montant négatif interdit.');
    if ((debit === 0n) === (credit === 0n)) {
      throw new Error('Chaque ligne a soit un débit, soit un crédit.');
    }
    const prev = sums.get(line.asset) ?? 0n;
    sums.set(line.asset, prev + credit - debit);
  }
  for (const [asset, sum] of sums) {
    if (sum !== 0n) throw new Error(`Écriture déséquilibrée sur ${asset}.`);
  }
}

export function formatMinor(amount, decimals, { trim = false, signed = false } = {}) {
  let value = BigInt(amount);
  const negative = value < 0n;
  if (negative) value = -value;
  const raw = value.toString().padStart(decimals + 1, '0');
  const whole = raw.slice(0, raw.length - decimals);
  let frac = raw.slice(raw.length - decimals);
  if (trim) frac = frac.replace(/0+$/, '');
  const wholeFmt = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  const body = frac ? `${wholeFmt},${frac}` : wholeFmt;
  const sign = negative ? '-' : signed && BigInt(amount) > 0n ? '+' : '';
  return sign + body;
}

export function formatEur(cents, options) {
  return `${formatMinor(cents, 2, options)} €`;
}

// Montants manipules en entiers (BIGINT) pour eviter les erreurs d'arrondi flottant.

