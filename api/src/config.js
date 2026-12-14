import { existsSync, readFileSync } from 'node:fs';

const stripeKey = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_API_KEY || '';
const webhookSecretFile = process.env.STRIPE_WEBHOOK_SECRET_FILE || '/secrets/stripe_webhook_secret';

if (stripeKey.startsWith('sk_live_')) {
  console.error('Refus de démarrer : une clé Stripe live est interdite. Utiliser une clé sk_test_.');
  process.exit(1);
}

export const config = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://coinlab:coinlab@localhost:5432/coinlab',
  appUrl: (process.env.APP_URL || 'http://localhost:8080').replace(/\/$/, ''),
  feeBps: Number(process.env.FEE_BPS || 100),
  quoteTtlSeconds: Number(process.env.QUOTE_TTL_SECONDS || 10),
  stripeKey,
  stripeWebhookSecretFile: webhookSecretFile,
  allowDevDeposit: (process.env.ALLOW_DEV_DEPOSIT || 'true') === 'true',
  smtpHost: process.env.SMTP_HOST || '127.0.0.1',
  smtpPort: Number(process.env.SMTP_PORT || 1025),
  mailFrom: process.env.MAIL_FROM || 'CoinLab <noreply@coinlab.local>',
  seed: (process.env.SEED || 'true') === 'true',
  marketPollMs: Number(process.env.MARKET_POLL_MS || 15000),
};

export function stripeEnabled() {
  return config.stripeKey.startsWith('sk_test_');
}

export function devDepositEnabled() {
  return config.allowDevDeposit && !stripeEnabled();
}

export function readWebhookSecret() {
  const fromEnv = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  try {
    if (!existsSync(config.stripeWebhookSecretFile)) return '';
    const text = readFileSync(config.stripeWebhookSecretFile, 'utf8').trim();
    return text.startsWith('whsec_') ? text : '';
  } catch {
    return '';
  }
}
