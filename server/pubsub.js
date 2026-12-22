import { EventEmitter } from 'node:events';
import { createClient } from 'redis';
import { Redis as UpstashRedis } from '@upstash/redis';
import { config } from './config.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

export class MatchPubSub {
  constructor() {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(1000);
    this.pubClient = null;
    this.subClient = null;
    this.upstash = null;
    this.mode = 'local';
    this.connected = false;
  }

  async init() {
    // 1. Optional Upstash Redis REST client (stateless rate limits & distributed leases on Vercel)
    if (config.upstashRedisRestUrl && config.upstashRedisRestToken) {
      try {
        this.upstash = new UpstashRedis({
          url: config.upstashRedisRestUrl,
          token: config.upstashRedisRestToken,
        });
        console.log(`[pubsub:${config.instanceId}] Upstash Redis REST configured.`);
      } catch (err) {
        console.warn(`[pubsub:${config.instanceId}] Upstash REST init failed:`, err.message);
      }
    }

    // 2. TCP Redis Pub/Sub (for low-latency cross-instance WebSocket fan-out)
    if (!config.redisUrl) {
      this.mode = this.upstash ? 'upstash-rest+local' : 'local';
      this.connected = true;
      return;
    }

    try {
      this.pubClient = createClient({
        url: config.redisUrl,
        socket: { connectTimeout: 5000, reconnectStrategy: (retries) => Math.min(retries * 200, 3000) },
      });
      this.subClient = this.pubClient.duplicate();

      this.pubClient.on('error', (err) => {
        console.warn(`[pubsub:${config.instanceId}] Redis pub error:`, err.message);
      });
      this.subClient.on('error', (err) => {
        console.warn(`[pubsub:${config.instanceId}] Redis sub error:`, err.message);
      });

      await this.pubClient.connect();
      await this.subClient.connect();

      await this.subClient.pSubscribe(`${CHANNEL_PREFIX}*`, (raw, channel) => {
        try {
          const matchId = channel.slice(CHANNEL_PREFIX.length);
          const payload = JSON.parse(raw);
          this.emitter.emit(matchId, payload);
        } catch (err) {
          console.warn(`[pubsub:${config.instanceId}] Malformed Redis payload:`, err.message);
        }
      });

      this.mode = 'redis';
      this.connected = true;
      console.log(`[pubsub:${config.instanceId}] Connected to Redis Pub/Sub.`);
    } catch (err) {
      console.warn(
        `[pubsub:${config.instanceId}] Redis unavailable (${err.message}); falling back to local in-memory bus.`
      );
      this.mode = this.upstash ? 'upstash-rest+local' : 'local';
      this.connected = true;
    }
  }

  async publish(matchId, message) {
    const envelope = {
      ...message,
      _instanceId: config.instanceId,
      _publishedAt: Date.now(),
    };

    if (this.mode === 'redis' && this.pubClient?.isReady) {
      await this.pubClient.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(envelope));
    } else {
      this.emitter.emit(matchId, envelope);
    }
  }

  subscribe(matchId, handler) {
    this.emitter.on(matchId, handler);
    return () => {
      this.emitter.off(matchId, handler);
    };
  }

  /**
   * Distributed sliding-window rate limit backed by Upstash Redis REST when available.
   * Returns null if Upstash isn't configured (caller falls back to local memory limiter).
   */
  async checkDistributedRateLimit(key, maxMessages, windowMs) {
    if (!this.upstash) return null;
    const now = Date.now();
    const minScore = now - windowMs;
    const redisKey = `krikbuzz:rl:${key}`;
    try {
      const pipe = this.upstash.pipeline();
      pipe.zremrangebyscore(redisKey, 0, minScore);
      pipe.zcard(redisKey);
      const [, currentCount] = await pipe.exec();
      const count = Number(currentCount || 0);
      if (count >= maxMessages) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.ceil(windowMs / 2),
        };
      }
      const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;
      const writePipe = this.upstash.pipeline();
      writePipe.zadd(redisKey, { score: now, member });
      writePipe.pexpire(redisKey, windowMs + 2000);
      await writePipe.exec();
      return {
        allowed: true,
        remaining: Math.max(0, maxMessages - count - 1),
        retryAfterMs: 0,
      };
    } catch {
      return null;
    }
  }

  /**
   * Acquire a short distributed lease so only one serverless instance drives a match tick.
   * Falls back to `true` when no shared Redis is configured (Postgres UNIQUE(match_id, seq) protects integrity).
   */
  async tryAcquireSimLease(matchId, ttlMs = 3500) {
    const key = `krikbuzz:sim:lease:${matchId}`;
    const value = `${config.instanceId}:${Date.now()}`;
    if (this.upstash) {
      try {
        const res = await this.upstash.set(key, value, { nx: true, px: ttlMs });
        return res === 'OK';
      } catch {
        return true;
      }
    }
    if (this.mode === 'redis' && this.pubClient?.isReady) {
      try {
        const res = await this.pubClient.set(key, value, { NX: true, PX: ttlMs });
        return res === 'OK';
      } catch {
        return true;
      }
    }
    return true;
  }

  getStatus() {
    return {
      mode: this.mode,
      instanceId: config.instanceId,
      redisConfigured: Boolean(config.redisUrl),
      upstashConfigured: Boolean(this.upstash),
      connected: this.connected,
    };
  }

  async close() {
    try {
      if (this.subClient?.isOpen) await this.subClient.quit();
      if (this.pubClient?.isOpen) await this.pubClient.quit();
    } catch {
      // ignore during shutdown
    }
  }
}
