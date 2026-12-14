import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { config, stripeEnabled, devDepositEnabled, readWebhookSecret } from './config.js';
import { ASSETS, CRYPTO_CODES } from './assets.js';
import { pool } from './db.js';
import { attachUser, checkOrigin } from './middleware.js';
import { handleStripeEvent } from './billing.js';
import { wrap } from './errors.js';
import { authRouter } from './routes/auth.js';
import { accountRouter } from './routes/account.js';
import { marketRouter } from './routes/market.js';
import { tradeRouter } from './routes/trade.js';
import { walletRouter } from './routes/wallet.js';
import { adminRouter } from './routes/admin.js';

function loadSpec() {
  const candidates = [
    fileURLToPath(new URL('../openapi.yaml', import.meta.url)),
    fileURLToPath(new URL('../../docs/openapi.yaml', import.meta.url)),
  ];
  const path = candidates.find((candidate) => existsSync(candidate));
  if (!path) return { openapi: '3.0.3', info: { title: 'CoinLab', version: '1.0.0' }, paths: {} };
  const text = readFileSync(path, 'utf8');
  return { text, doc: parse(text) };
}

const spec = loadSpec();

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json' }),
    wrap(async (req, res) => {
      const result = await handleStripeEvent(req.body, req.get('stripe-signature'));
      res.json(result);
    }),
  );
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use(checkOrigin);
  app.use(attachUser);

  app.use((req, res, next) => {
    if (req.path === '/api/health') return next();
    const started = Date.now();
    res.on('finish', () => {
      console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms`);
    });
    next();
  });

  app.get('/api/health', wrap(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  }));

  app.get('/api/config', (_req, res) => {
    res.json({
      stripeEnabled: stripeEnabled(),
      webhookConfigured: readWebhookSecret().startsWith('whsec_'),
      devDepositEnabled: devDepositEnabled(),
      feeBps: config.feeBps,
      quoteTtlSeconds: config.quoteTtlSeconds,
      assets: ['EUR', ...CRYPTO_CODES].map((code) => ({
        code,
        name: ASSETS[code].name,
        decimals: ASSETS[code].decimals,
        fiat: ASSETS[code].fiat,
      })),
    });
  });

  app.get('/api/openapi.yaml', (_req, res) => {
    res.type('text/yaml').send(spec.text || '');
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec.doc, { customSiteTitle: 'CoinLab API' }));

  app.use('/api/auth', authRouter);
  app.use('/api', accountRouter);
  app.use('/api/market', marketRouter);
  app.use('/api', tradeRouter);
  app.use('/api', walletRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route inconnue.' } });
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: {
        code: err.code || 'INTERNAL',
        message: status >= 500 ? 'Erreur interne.' : err.message,
      },
    });
  });

  return app;
}
