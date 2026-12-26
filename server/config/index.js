import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

function parseCliArg(flag) {
  const prefix = `--${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

const portFromArg = parseCliArg('port');
const instanceFromArg = parseCliArg('instance');
const simFromArg = parseCliArg('simulator');

export const config = {
  rootDir: ROOT_DIR,
  port: Number(portFromArg || process.env.PORT) || 4000,
  instanceId: instanceFromArg ?? process.env.INSTANCE_ID ?? 'hub-1',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  jwtSecret:
    process.env.JWT_SECRET ?? 'krikbuzz-dev-secret-change-in-production-9f8e7d6c5b4a',
  jwtExpiresIn: '7d',
  dbPath: process.env.DB_PATH
    ? path.resolve(ROOT_DIR, process.env.DB_PATH)
    : path.join(ROOT_DIR, 'data', 'krikbuzz.db'),
  adminEmail: (process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? 'Admin@12345',
  adminName: process.env.ADMIN_NAME ?? 'Match Director',
  simulatorEnabled:
    simFromArg !== undefined
      ? simFromArg !== 'false'
      : (process.env.SIMULATOR_ENABLED ?? 'true') !== 'false',
  simulatorIntervalMs: Math.max(
    800,
    Number(process.env.SIMULATOR_INTERVAL_MS ?? 2600)
  ),
  geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
  geminiModel: (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite').trim(),
  redisUrl: (process.env.REDIS_URL ?? '').trim(),
  chatRateLimit: {
    maxMessages: 5,
    windowMs: 10_000,
  },
  maxOversPerInnings: 20,
  wicketsPerInnings: 10,
  demoMatchId: 'demo',
};
