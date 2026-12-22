import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function parseCliArg(flag) {
  const prefix = `--${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

const portFromArg = parseCliArg('port');
const instanceFromArg = parseCliArg('instance');
const simFromArg = parseCliArg('simulator');

const isVercel = Boolean(process.env.VERCEL);
const databaseUrl = (
  process.env.DATABASE_URL_POOLED ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  ''
).trim();

const redisUrl = (process.env.REDIS_URL || process.env.KV_URL || '').trim();
const upstashRedisRestUrl = (
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.KV_REST_API_URL ||
  ''
).trim();
const upstashRedisRestToken = (
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.KV_REST_API_TOKEN ||
  ''
).trim();

const defaultDbPath = isVercel
  ? '/tmp/krikbuzz.db'
  : path.join(ROOT_DIR, 'data', 'krikbuzz.db');

export const config = {
  rootDir: ROOT_DIR,
  isVercel,
  port: Number(portFromArg ?? process.env.PORT ?? 4000),
  instanceId:
    instanceFromArg ??
    process.env.INSTANCE_ID ??
    process.env.VERCEL_REGION ??
    (isVercel ? 'vercel-fn' : 'hub-1'),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  jwtSecret:
    process.env.JWT_SECRET ?? 'krikbuzz-dev-secret-change-in-production-9f8e7d6c5b4a',
  jwtExpiresIn: '7d',
  databaseUrl,
  dbPath: process.env.DB_PATH
    ? path.resolve(ROOT_DIR, process.env.DB_PATH)
    : defaultDbPath,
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
  geminiModel: (process.env.GEMINI_MODEL ?? 'gemini-2.5-flash').trim(),
  redisUrl,
  upstashRedisRestUrl,
  upstashRedisRestToken,
  chatRateLimit: {
    maxMessages: 5,
    windowMs: 10_000,
  },
  maxOversPerInnings: 20,
  wicketsPerInnings: 10,
  demoMatchId: 'demo',
};
