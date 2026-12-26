import http from 'node:http';
import { config } from './config/index.js';
import { getDb } from './db/index.js';
import { MatchPubSub } from './realtime/pubsub.js';
import { MatchWebSocketHub } from './realtime/wsHub.js';
import { MatchSimulator } from './services/simulator.js';
import { createApp } from './app.js';

async function main() {
  // Initialize SQLite schema & defaults
  getDb();

  // Initialize pub/sub bus (Redis when REDIS_URL is configured, local fallback otherwise)
  const pubsub = new MatchPubSub();
  await pubsub.init();

  const simulator = new MatchSimulator(pubsub);
  const server = http.createServer();
  const wsHub = new MatchWebSocketHub(server, pubsub);
  simulator.setHasViewersFn((matchId) => wsHub.getConnectionCount(matchId) > 0);
  const app = createApp({ pubsub, simulator, wsHub });

  server.on('request', app);

  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `\n[error] Port ${config.port} is already in use.\n` +
          `        Another server instance is already running on http://localhost:${config.port}.\n` +
          `        Stop that process, or run with a different port: node server/index.js --port=4001\n`
      );
    } else {
      console.error('\n[error] Server failed to start:', err);
    }
    simulator.stop();
    wsHub.close();
    await pubsub.close();
    process.exit(1);
  });

  server.listen(config.port, () => {
    console.log(
      `\n🏏 Krikbuzz Live [${config.instanceId}] running on http://localhost:${config.port}`
    );
    console.log(`   WebSocket: ws://localhost:${config.port}/ws?matchId=demo`);
    console.log(`   Pub/Sub:   ${pubsub.getStatus().mode}`);
    console.log(
      `   AI Engine: ${config.geminiApiKey ? `Google AI Studio (${config.geminiModel})` : 'Grounded fallback (set GEMINI_API_KEY in .env for Gemini)'}`
    );
    console.log(`   Admin:     ${config.adminEmail} (seeded from env/default)\n`);
    if (config.nodeEnv === 'production') {
      if (config.jwtSecret.includes('dev-secret-change-in-production')) {
        console.warn('[security] WARNING: JWT_SECRET is using the default dev secret. Set a strong secret in production.');
      }
      if (config.adminPassword === 'Admin@12345') {
        console.warn('[security] WARNING: ADMIN_PASSWORD is using the default password. Change it before public launch.');
      }
    }
    simulator.start();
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
