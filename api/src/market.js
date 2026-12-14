import { pool } from './db.js';
import { ASSETS, CRYPTO_CODES, FALLBACK_CENTS } from './assets.js';
import { priceToCents } from './money.js';
import { broadcastPrices } from './ws.js';

const prices = new Map();
const candleCache = new Map();

function headers() {
  return { 'User-Agent': 'CoinLab/1.0 (projet ECE)', Accept: 'application/json' };
}

export function getPrice(asset) {
  return prices.get(asset) ?? null;
}

export function rememberPrice(asset, cents, source = 'test') {
  prices.set(asset, { cents: BigInt(cents), source, updatedAt: new Date() });
}

export function publicPrices() {
  const out = {};
  for (const asset of CRYPTO_CODES) {
    const row = prices.get(asset);
    if (!row) continue;
    out[asset] = {
      priceCents: row.cents.toString(),
      changeBps: row.changeBps == null ? null : row.changeBps.toString(),
      source: row.source,
      updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : new Date(row.updatedAt).toISOString(),
    };
  }
  return out;
}

export function broadcastNow() {
  broadcastPrices({ type: 'prices', prices: publicPrices() });
}

function parseChangeBps(raw) {
  if (raw == null || raw === '') return null;
  const text = String(raw).trim();
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  if (!/^\d+(\.\d+)?$/.test(body)) return null;
  const [whole, frac = ''] = body.split('.');
  const bps = BigInt(whole) * 100n + BigInt(`${frac}00`.slice(0, 2));
  return negative ? -bps : bps;
}

async function fetchBinance(asset) {
  const symbol = ASSETS[asset].binance;
  const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}`, {
    headers: headers(),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  return { cents: priceToCents(body.lastPrice), changeBps: parseChangeBps(body.priceChangePercent) };
}

async function fetchCoinGecko() {
  const ids = CRYPTO_CODES.map((code) => ASSETS[code].coingeckoId).join(',');
  const res = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=eur&include_24hr_change=true`,
    { headers: headers(), signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  const out = {};
  for (const code of CRYPTO_CODES) {
    const row = body[ASSETS[code].coingeckoId];
    if (row?.eur == null) continue;
    out[code] = {
      cents: priceToCents(row.eur),
      changeBps: row.eur_24h_change == null ? null : parseChangeBps(Number(row.eur_24h_change).toFixed(2)),
    };
  }
  return out;
}

export async function loadCachedPrices() {
  const { rows } = await pool.query('SELECT asset, price_cents, source, updated_at FROM price_cache');
  for (const row of rows) {
    prices.set(row.asset, {
      cents: BigInt(row.price_cents),
      source: row.source,
      updatedAt: row.updated_at,
    });
  }
}

function applyFallback() {
  for (const asset of CRYPTO_CODES) {
    if (prices.has(asset)) continue;
    prices.set(asset, { cents: FALLBACK_CENTS[asset], source: 'secours', updatedAt: new Date() });
  }
}

async function savePrice(asset, cents, source, changeBps) {
  const previous = prices.get(asset);
  prices.set(asset, {
    cents,
    source,
    changeBps: changeBps === undefined ? previous?.changeBps ?? null : changeBps,
    updatedAt: new Date(),
  });
  await pool.query(
    `INSERT INTO price_cache (asset, price_cents, source, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (asset) DO UPDATE
     SET price_cents = EXCLUDED.price_cents, source = EXCLUDED.source, updated_at = now()`,
    [asset, cents.toString(), source],
  );
}

export async function refreshPrices() {
  const found = {};
  for (const asset of CRYPTO_CODES) {
    try {
      const quote = await fetchBinance(asset);
      found[asset] = { cents: quote.cents, changeBps: quote.changeBps, source: 'binance' };
    } catch (err) {
      console.error(`Binance ${asset} : ${err.message}`);
    }
  }
  const missing = CRYPTO_CODES.filter((asset) => !found[asset]);
  if (missing.length) {
    try {
      const gecko = await fetchCoinGecko();
      for (const asset of missing) {
        if (gecko[asset]) {
          found[asset] = { cents: gecko[asset].cents, changeBps: gecko[asset].changeBps, source: 'coingecko' };
        }
      }
    } catch (err) {
      console.error(`CoinGecko : ${err.message}`);
    }
  }
  if (Object.keys(found).length === 0 && prices.size === 0) {
    await loadCachedPrices();
    applyFallback();
    for (const asset of CRYPTO_CODES) {
      const row = prices.get(asset);
      await savePrice(asset, row.cents, row.source);
    }
  } else {
    for (const asset of Object.keys(found)) {
      await savePrice(asset, found[asset].cents, found[asset].source, found[asset].changeBps);
    }
  }
  broadcastNow();
}

function mapKline(row) {
  return {
    time: new Date(row[0]).toISOString(),
    open: priceToCents(row[1]).toString(),
    high: priceToCents(row[2]).toString(),
    low: priceToCents(row[3]).toString(),
    close: priceToCents(row[4]).toString(),
  };
}

function synthesize(asset, interval) {
  const step = interval === '1d' ? 86_400_000 : interval === '15m' ? 900_000 : 3_600_000;
  let seed = asset.split('').reduce((sum, char) => sum + char.charCodeAt(0), interval.length * 17);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  let cursor = prices.get(asset)?.cents ?? FALLBACK_CENTS[asset];
  const closes = [];
  for (let i = 0; i < 120; i += 1) {
    closes.push(cursor);
    const bps = BigInt(Math.round((rand() - 0.48) * 180));
    cursor += (cursor * bps) / 10000n;
    if (cursor < 1n) cursor = 1n;
  }
  closes.reverse();
  const end = Date.now() - (Date.now() % step);
  return closes.map((close, index) => {
    const open = index === 0 ? close : closes[index - 1];
    const high = open > close ? open : close;
    const low = open < close ? open : close;
    return {
      time: new Date(end - (closes.length - 1 - index) * step).toISOString(),
      open: open.toString(),
      high: high.toString(),
      low: low.toString(),
      close: close.toString(),
    };
  });
}

async function storeCandles(asset, interval, candles) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM candles WHERE asset = $1 AND interval = $2', [asset, interval]);
    for (const candle of candles) {
      await client.query(
        `INSERT INTO candles (asset, interval, open_time, open_cents, high_cents, low_cents, close_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [asset, interval, candle.time, candle.open, candle.high, candle.low, candle.close],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('chandeliers', err.message);
  } finally {
    client.release();
  }
}

export async function getCandles(asset, interval) {
  const allowed = new Set(['15m', '1h', '1d']);
  const bucket = allowed.has(interval) ? interval : '1h';
  const key = `${asset}:${bucket}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
    return { asset, interval: bucket, source: cached.source, candles: cached.candles };
  }
  try {
    const symbol = ASSETS[asset].binance;
    const res = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${bucket}&limit=120`,
      { headers: headers(), signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const candles = (await res.json()).map(mapKline);
    candleCache.set(key, { at: Date.now(), source: 'binance', candles });
    await storeCandles(asset, bucket, candles);
    return { asset, interval: bucket, source: 'binance', candles };
  } catch (err) {
    console.error(`chandeliers Binance ${asset} : ${err.message}`);
  }

  try {
    const days = bucket === '15m' ? '1' : bucket === '1d' ? '90' : '7';
    const res = await fetch(
      `https://api.coingecko.com/api/v3/coins/${ASSETS[asset].coingeckoId}/ohlc?vs_currency=eur&days=${days}`,
      { headers: headers(), signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('série vide');
    const candles = rows.map((row) => ({
      time: new Date(row[0]).toISOString(),
      open: priceToCents(row[1]).toString(),
      high: priceToCents(row[2]).toString(),
      low: priceToCents(row[3]).toString(),
      close: priceToCents(row[4]).toString(),
    }));
    candleCache.set(key, { at: Date.now(), source: 'coingecko', candles });
    await storeCandles(asset, bucket, candles);
    return { asset, interval: bucket, source: 'coingecko', candles };
  } catch (err) {
    console.error(`chandeliers CoinGecko ${asset} : ${err.message}`);
    if (cached) return { asset, interval: bucket, source: cached.source, candles: cached.candles };
    const candles = synthesize(asset, bucket);
    candleCache.set(key, { at: Date.now(), source: 'simule', candles });
    await storeCandles(asset, bucket, candles);
    return { asset, interval: bucket, source: 'simule', candles };
  }
}

export async function startMarket() {
  await loadCachedPrices();
  if (prices.size < CRYPTO_CODES.length) applyFallback();
  broadcastNow();
  try {
    await refreshPrices();
  } catch (err) {
    console.error('cours', err.message);
  }
  const timer = setInterval(() => {
    refreshPrices().catch((err) => console.error('cours', err.message));
  }, Number(process.env.MARKET_POLL_MS || 15000));
  timer.unref();
}
