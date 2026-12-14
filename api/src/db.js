import dns from 'node:dns';
import pg from 'pg';
import { config } from './config.js';

dns.setDefaultResultOrder('ipv4first');

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

export async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* la connexion est déjà perdue */
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}
