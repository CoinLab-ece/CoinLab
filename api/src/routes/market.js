import { Router } from 'express';
import { wrap, httpError } from '../errors.js';
import { requireCrypto } from '../validate.js';
import { publicPrices, getCandles } from '../market.js';

export const marketRouter = Router();

marketRouter.get('/prices', wrap(async (_req, res) => {
  res.json({ prices: publicPrices() });
}));

marketRouter.get('/candles', wrap(async (req, res) => {
  const asset = requireCrypto(req.query.asset);
  const interval = typeof req.query.interval === 'string' ? req.query.interval : '1h';
  try {
    const data = await getCandles(asset, interval);
    res.json(data);
  } catch (err) {
    throw httpError(502, 'CANDLES', err.message || 'Historique indisponible.');
  }
}));
