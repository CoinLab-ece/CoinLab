import { createServer } from 'node:http';
import { config, readWebhookSecret, stripeEnabled } from './config.js';
import { migrate } from './migrate.js';
import { seed } from './seed.js';
import { createApp } from './app.js';
import { attachWs } from './ws.js';
import { startMarket } from './market.js';
import { listenEvents } from './events.js';

const app = createApp();
const server = createServer(app);
attachWs(server);

await migrate();
if (config.seed) await seed();

if (stripeEnabled() && !readWebhookSecret()) {
  const timer = setInterval(() => {
    if (!readWebhookSecret()) return;
    console.log('Secret de webhook Stripe lu depuis le volume partagé.');
    clearInterval(timer);
  }, 2000);
  timer.unref();
}

server.listen(config.port, () => {
  console.log(`API CoinLab sur le port ${config.port}`);
});

startMarket().catch((err) => console.error('cours', err.message));
listenEvents().catch((err) => console.error('temps réel', err.message));
