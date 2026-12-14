import pg from 'pg';
import { config } from './config.js';
import { pool } from './db.js';
import { pushUser } from './ws.js';

export function presentNotification(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export async function listenEvents() {
  const client = new pg.Client({ connectionString: config.databaseUrl });
  client.on('error', (err) => console.error('écoute postgres', err.message));
  await client.connect();
  await client.query('LISTEN coinlab_events');
  client.on('notification', async (msg) => {
    try {
      const payload = JSON.parse(msg.payload);
      if (payload.type !== 'notification') return;
      const { rows } = await pool.query('SELECT * FROM notifications WHERE id = $1', [payload.id]);
      if (!rows[0]) return;
      pushUser(payload.userId, {
        type: 'notification',
        notification: presentNotification(rows[0]),
      });
    } catch (err) {
      console.error('notification', err.message);
    }
  });
  console.log('Écoute des alertes en temps réel');
}
