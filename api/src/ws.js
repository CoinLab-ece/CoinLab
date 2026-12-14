import { WebSocketServer } from 'ws';
import { userFromToken, readCookie } from './auth.js';

const sockets = new Set();
const byUser = new Map();

export function attachWs(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    try {
      const token = readCookie(req.headers.cookie, 'coinlab_session');
      const user = await userFromToken(token);
      ws.userId = user?.id ?? null;
    } catch {
      ws.userId = null;
    }
    sockets.add(ws);
    if (ws.userId) {
      if (!byUser.has(ws.userId)) byUser.set(ws.userId, new Set());
      byUser.get(ws.userId).add(ws);
    }
    ws.on('close', () => {
      sockets.delete(ws);
      if (ws.userId) byUser.get(ws.userId)?.delete(ws);
    });
    ws.send(JSON.stringify({ type: 'hello' }));
  });
  return wss;
}

export function broadcastPrices(payload) {
  const raw = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === 1) ws.send(raw);
  }
}

export function pushUser(userId, payload) {
  const raw = JSON.stringify(payload);
  for (const ws of byUser.get(userId) ?? []) {
    if (ws.readyState === 1) ws.send(raw);
  }
}

export function socketCount() {
  return sockets.size;
}
