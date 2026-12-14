import { randomUUID } from 'node:crypto';
import { pool } from './db.js';
import { ASSETS } from './assets.js';
import { formatEur } from './money.js';
import { sendAlertEmail } from './mailer.js';

async function waitReady() {
  for (let attempt = 1; attempt <= 60; attempt += 1) {
    try {
      await pool.query('SELECT 1 FROM alerts LIMIT 1');
      return;
    } catch {
      console.log('Worker en attente de la base...');
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("La base n'est pas prête.");
}

async function triggerAlert(alert, price) {
  const client = await pool.connect();
  let note = null;
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE alerts SET active = false, triggered_at = now()
       WHERE id = $1 AND active = true AND triggered_at IS NULL
       RETURNING *`,
      [alert.id],
    );
    if (!updated.rowCount) {
      await client.query('ROLLBACK');
      return;
    }
    const name = ASSETS[alert.asset]?.name ?? alert.asset;
    const direction = alert.direction === 'above' ? 'au-dessus de' : 'en dessous de';
    const title = `Alerte ${alert.asset}`;
    const body = `${name} est passé ${direction} ${formatEur(alert.threshold_cents)}. Cours actuel : ${formatEur(price)}.`;
    const id = randomUUID();
    const inserted = await client.query(
      `INSERT INTO notifications (id, user_id, title, body) VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, alert.user_id, title, body],
    );
    note = inserted.rows[0];
    await client.query(`SELECT pg_notify('coinlab_events', $1)`, [
      JSON.stringify({ type: 'notification', userId: alert.user_id, id }),
    ]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('alerte', err.message);
    return;
  } finally {
    client.release();
  }

  await sendAlertEmail({
    to: alert.email,
    name: alert.display_name,
    title: note.title,
    body: note.body,
  });
  console.log(`alerte déclenchée pour ${alert.email} (${alert.asset})`);
}

async function tick() {
  const prices = await pool.query('SELECT asset, price_cents FROM price_cache');
  const map = new Map(prices.rows.map((row) => [row.asset, BigInt(row.price_cents)]));
  const { rows } = await pool.query(
    `SELECT a.*, u.email, u.display_name
     FROM alerts a
     JOIN users u ON u.id = a.user_id
     WHERE a.active = true AND a.triggered_at IS NULL`,
  );
  for (const alert of rows) {
    const price = map.get(alert.asset);
    if (price == null) continue;
    const threshold = BigInt(alert.threshold_cents);
    const hit = alert.direction === 'above' ? price >= threshold : price <= threshold;
    if (hit) await triggerAlert(alert, price);
  }
}

await waitReady();
console.log('Worker des alertes démarré');
await tick();
setInterval(() => {
  tick().catch((err) => console.error('tick', err.message));
}, 10_000);
