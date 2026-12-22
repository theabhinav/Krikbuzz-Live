import http from 'node:http';
import { config } from './config.js';
import { getDb, getStorageStatus } from './db.js';
import { MatchPubSub } from './pubsub.js';
import { MatchWebSocketHub } from './wsHub.js';
import { MatchSimulator } from './simulator.js';
import { createApp } from './app.js';

async function main() {
  // Initialize DB schema & defaults (PostgreSQL if DATABASE_URL is set, SQLite WAL otherwise)
  await getDb();

  // Initialize pub/sub bus (Redis / Upstash when configured, local fallback otherwise)
  const pubsub = new MatchPubSub();
  await pubsub.init();

  const simulator = new MatchSimulator(pubsub);
  const server = http.createServer();
  const wsHub = new MatchWebSocketHub(server, pubsub);
  const app = createApp({ pubsub, simulator, wsHub });

  server.on('request', app);

  server.listen(config.port, async () => {
    console.log(
      `\n🏏 Krikbuzz Live [${config.instanceId}] running on http://localhost:${config.port}`
    );
    console.log(`   WebSocket: ws://localhost:${config.port}/ws?matchId=demo`);
    console.log(`   Storage:   ${getStorageStatus().dialect}`);
    console.log(`   Pub/Sub:   ${pubsub.getStatus().mode}`);
    console.log(
      `   AI Engine: ${config.geminiApiKey ? `Google AI Studio (${config.geminiModel})` : 'Grounded fallback (set GEMINI_API_KEY in .env for Gemini)'}`
    );
    console.log(`   Admin:     ${config.adminEmail} (seeded from env/default)\n`);
    await simulator.start({ demandDriven: false });
  });

  const shutdown = async () => {
    console.log(`\n[${config.instanceId}] Shutting down gracefully...`);
    simulator.stop();
    wsHub.close();
    await pubsub.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 3000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
