import { Router } from 'express';
import { wrap } from '../errors.js';
import { requireUser } from '../middleware.js';
import { requireSide, requireCrypto, parseMoneyInput } from '../validate.js';
import { ASSETS } from '../assets.js';
import { createQuote, executeQuote } from '../trading.js';

export const tradeRouter = Router();

tradeRouter.use(requireUser);

tradeRouter.post('/quotes', wrap(async (req, res) => {
  const side = requireSide(req.body?.side);
  const asset = requireCrypto(req.body?.asset);
  const decimals = side === 'buy' ? 2 : ASSETS[asset].decimals;
  const amountMinor = parseMoneyInput(req.body?.amount, decimals);
  const quote = await createQuote({ user: req.user, side, asset, amountMinor });
  res.status(201).json({ quote });
}));

tradeRouter.post('/orders', wrap(async (req, res) => {
  const trade = await executeQuote({ user: req.user, quoteId: req.body?.quoteId });
  res.status(201).json({ trade });
}));
