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
  return `${formatMinor(cents, 2, options)}\u00a0€`;
}

export function formatCrypto(amount, decimals = 8) {
  return formatMinor(amount, decimals, { trim: true });
}

export function minorToInput(amount, decimals) {
  const value = BigInt(amount);
  const raw = value.toString().padStart(decimals + 1, '0');
  const whole = raw.slice(0, raw.length - decimals);
  const frac = raw.slice(raw.length - decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

export function pnlClass(amount) {
  const value = BigInt(amount);
  if (value > 0n) return 'text-mint';
  if (value < 0n) return 'text-coral';
  return 'text-mist';
}

export function barWidth(part, total) {
  if (BigInt(total) <= 0n) return 0;
  return Number((BigInt(part) * 10000n) / BigInt(total)) / 100;
}
