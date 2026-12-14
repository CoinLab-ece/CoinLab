import { randomUUID } from 'node:crypto';
import { pool, withTx } from './db.js';
import { hashPassword } from './auth.js';
import { ensureUserAccounts, creditEurDeposit } from './ledger.js';
import { recordTrade } from './trading.js';
import { FALLBACK_CENTS, CRYPTO_CODES } from './assets.js';

const DEMO = [
  {
    email: 'admin@coinlab.fr',
    password: 'Admin1234!',
    name: 'Alex Admin',
    role: 'admin',
  },
  {
    email: 'demo@coinlab.fr',
    password: 'Demo1234!',
    name: 'Camille Martin',
    role: 'user',
  },
];

async function ensureUser(account) {
  const existing = await pool.query('SELECT * FROM users WHERE email = $1', [account.email]);
  if (existing.rows[0]) return existing.rows[0];
  const passwordHash = await hashPassword(account.password);
  return withTx(async (client) => {
    const id = randomUUID();
    const { rows } = await client.query(
      `INSERT INTO users (id, email, password_hash, display_name, role)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, account.email, passwordHash, account.name, account.role],
    );
    await ensureUserAccounts(client, id);
    return rows[0];
  });
}

async function seedPrices() {
  for (const asset of CRYPTO_CODES) {
    await pool.query(
      `INSERT INTO price_cache (asset, price_cents, source)
       VALUES ($1, $2, 'secours')
       ON CONFLICT (asset) DO NOTHING`,
      [asset, FALLBACK_CENTS[asset].toString()],
    );
  }
}

async function seedDemoKyc(userId) {
  const { rows } = await pool.query('SELECT kyc_status FROM users WHERE id = $1', [userId]);
  if (rows[0].kyc_status === 'approved') return;
  await pool.query(
    `INSERT INTO kyc_requests
      (id, user_id, first_name, last_name, birth_date, address_line, postcode, city, country, doc_type, doc_number, status, reviewed_at)
     VALUES ($1, $2, 'Camille', 'Martin', '1999-04-12', '12 rue de la Bourse', '75002', 'Paris', 'France', 'cni', 'DEMO12345', 'approved', now())`,
    [randomUUID(), userId],
  );
  await pool.query(`UPDATE users SET kyc_status = 'approved' WHERE id = $1`, [userId]);
}

async function seedDemoTrades(userId) {
  const existing = await pool.query('SELECT 1 FROM trades WHERE user_id = $1 LIMIT 1', [userId]);
  if (existing.rowCount) return;
  await withTx(async (client) => {
    const txId = await creditEurDeposit(client, { userId, amountCents: 250000n, ref: 'seed-demo' });
    await client.query(
      `INSERT INTO deposits (id, user_id, amount_cents, status, provider, ledger_tx_id)
       VALUES ($1, $2, 250000, 'completed', 'dev', $3)`,
      [randomUUID(), userId, txId],
    );
    await recordTrade(client, {
      userId,
      side: 'buy',
      asset: 'BTC',
      cashEur: 100000n,
      feeEur: 1000n,
      cryptoAmount: 1269230n,
      priceCents: 7800000n,
    });
    await recordTrade(client, {
      userId,
      side: 'buy',
      asset: 'ETH',
      cashEur: 50000n,
      feeEur: 500n,
      cryptoAmount: 17678571n,
      priceCents: 280000n,
    });
  });
}

export async function seed() {
  await seedPrices();
  await ensureUser(DEMO[0]);
  const demo = await ensureUser(DEMO[1]);
  await seedDemoKyc(demo.id);
  await seedDemoTrades(demo.id);
  console.log('Comptes prêts : admin@coinlab.fr et demo@coinlab.fr (mots de passe dans le README).');
}
