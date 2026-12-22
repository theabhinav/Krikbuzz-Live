import http from 'node:http';
import { getDb } from '../server/db.js';
import { MatchPubSub } from '../server/pubsub.js';
import { MatchWebSocketHub } from '../server/wsHub.js';
import { MatchSimulator } from '../server/simulator.js';
import { createApp } from '../server/app.js';

const pubsub = new MatchPubSub();
const simulator = new MatchSimulator(pubsub);

let initPromise = null;
function ensureReady() {
  if (!initPromise) {
    initPromise = (async () => {
      await getDb();
      await pubsub.init();
      await simulator.start({ demandDriven: true });
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

const server = http.createServer();
const wsHub = new MatchWebSocketHub(server, pubsub, {
  ensureReady,
  onActiveChange: (count) => simulator.handleViewerActivity(count),
});
const app = createApp({ pubsub, simulator, wsHub });

server.on('request', (req, res) => {
  ensureReady()
    .then(() => app(req, res))
    .catch((err) => {
      console.error('[vercel-init-error]', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Server initialization failed.' }));
    });
});

export default server;
