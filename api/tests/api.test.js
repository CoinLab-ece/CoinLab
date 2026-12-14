import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { generate } from 'otplib';
import { createApp } from '../src/app.js';
import { closePool, pool, withTx } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { hashPassword } from '../src/auth.js';
import { ensureUserAccounts, ledgerNets } from '../src/ledger.js';
import { rememberPrice } from '../src/market.js';
import { randomUUID } from 'node:crypto';

const databaseUrl = process.env.DATABASE_URL || '';
if (!databaseUrl.includes('coinlab_test')) {
  throw new Error('DATABASE_URL doit viser la base coinlab_test');
}

async function resetDb() {
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  await pool.query('GRANT ALL ON SCHEMA public TO public');
  await migrate();
}

async function netsAreZero() {
  const nets = await ledgerNets();
  assert.deepEqual(nets, { EUR: '0', BTC: '0', ETH: '0', SOL: '0' });
}

let app;

before(async () => {
  await resetDb();
  app = createApp();
  rememberPrice('BTC', 8500000n);
  rememberPrice('ETH', 320000n);
  rememberPrice('SOL', 18000n);
});

after(async () => {
  await closePool();
});

test('dépôt, achat, vente et solde calculé depuis le livre', async () => {
  const email = `lea.${Date.now()}@coinlab.fr`;
  const userAgent = request.agent(app);
  const password = 'Essai1234';

  const registered = await userAgent.post('/api/auth/register').send({
    email,
    password,
    displayName: 'Léa Martin',
  });
  assert.equal(registered.status, 201);

  const setup = await userAgent.post('/api/totp/setup').send({});
  assert.equal(setup.status, 200);
  const token = await generate({ secret: setup.body.secret });
  const confirmed = await userAgent.post('/api/totp/confirm').send({ code: token });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.user.totpEnabled, true);

  const blocked = await userAgent.post('/api/quotes').send({ side: 'buy', asset: 'BTC', amount: '20.00' });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'KYC_REQUIRED');

  const kyc = await userAgent.post('/api/kyc').send({
    firstName: 'Léa',
    lastName: 'Martin',
    birthDate: '2000-05-02',
    addressLine: '8 avenue des Champs',
    postcode: '75008',
    city: 'Paris',
    country: 'France',
    docType: 'passeport',
    docNumber: 'AB123456',
  });
  assert.equal(kyc.status, 201);

  const adminId = randomUUID();
  const adminHash = await hashPassword('Admin1234!');
  await withTx(async (client) => {
    await client.query(
      `INSERT INTO users (id, email, password_hash, display_name, role, totp_enabled)
       VALUES ($1, 'admin-test@coinlab.fr', $2, 'Admin Test', 'admin', false)`,
      [adminId, adminHash],
    );
    await ensureUserAccounts(client, adminId);
  });

  const admin = request.agent(app);
  const adminLogin = await admin.post('/api/auth/login').send({
    email: 'admin-test@coinlab.fr',
    password: 'Admin1234!',
  });
  assert.equal(adminLogin.status, 200);

  const userId = registered.body.user.id;
  const approved = await admin.post(`/api/admin/kyc/${userId}/approve`).send({});
  assert.equal(approved.status, 200);

  const me = await userAgent.get('/api/me');
  assert.equal(me.body.user.kycStatus, 'approved');

  const deposit = await userAgent.post('/api/deposits/dev').send({ amount: '1000.00' });
  assert.equal(deposit.status, 201);

  const quote = await userAgent.post('/api/quotes').send({ side: 'buy', asset: 'BTC', amount: '400.00' });
  assert.equal(quote.status, 201);
  assert.equal(quote.body.quote.feeEur, '400');
  assert.ok(new Date(quote.body.quote.expiresAt).getTime() > Date.now());

  const bought = await userAgent.post('/api/orders').send({ quoteId: quote.body.quote.id });
  assert.equal(bought.status, 201);

  const replay = await userAgent.post('/api/orders').send({ quoteId: quote.body.quote.id });
  assert.equal(replay.status, 409);

  const expiredQuote = await userAgent.post('/api/quotes').send({ side: 'buy', asset: 'ETH', amount: '20.00' });
  await pool.query(`UPDATE quotes SET expires_at = now() - interval '5 seconds' WHERE id = $1`, [
    expiredQuote.body.quote.id,
  ]);
  const expired = await userAgent.post('/api/orders').send({ quoteId: expiredQuote.body.quote.id });
  assert.equal(expired.status, 409);
  assert.equal(expired.body.error.code, 'QUOTE_EXPIRED');

  const portfolio = await userAgent.get('/api/portfolio');
  assert.equal(portfolio.status, 200);
  const btc = portfolio.body.positions.find((row) => row.asset === 'BTC');
  assert.ok(BigInt(btc.amount) > 0n);

  const half = (BigInt(btc.amount) / 2n).toString().padStart(9, '0');
  const whole = half.slice(0, -8);
  const frac = half.slice(-8);
  const sellAmount = `${whole}.${frac}`;
  const sellQuote = await userAgent.post('/api/quotes').send({ side: 'sell', asset: 'BTC', amount: sellAmount });
  assert.equal(sellQuote.status, 201);
  const sold = await userAgent.post('/api/orders').send({ quoteId: sellQuote.body.quote.id });
  assert.equal(sold.status, 201);

  await netsAreZero();

  const tooMuch = await userAgent.post('/api/quotes').send({ side: 'sell', asset: 'BTC', amount: '5' });
  if (tooMuch.status === 201) {
    const refused = await userAgent.post('/api/orders').send({ quoteId: tooMuch.body.quote.id });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.error.code, 'INSUFFICIENT_FUNDS');
  }
  await netsAreZero();

  const frozen = await admin.post(`/api/admin/users/${userId}/freeze`).send({});
  assert.equal(frozen.status, 200);
  const blockedDeposit = await userAgent.post('/api/deposits/dev').send({ amount: '50.00' });
  assert.equal(blockedDeposit.status, 403);
  await admin.post(`/api/admin/users/${userId}/unfreeze`).send({});

  const ledger = await admin.get('/api/admin/ledger');
  assert.equal(ledger.body.balanced, true);

  const loggedOut = await userAgent.post('/api/auth/logout').send({});
  assert.equal(loggedOut.status, 200);
  const relog = await userAgent.post('/api/auth/login').send({ email, password });
  assert.equal(relog.body.totpRequired, true);
  const code = await generate({ secret: setup.body.secret });
  const second = await userAgent.post('/api/auth/totp').send({
    challengeToken: relog.body.challengeToken,
    code,
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.user.email, email);
});
