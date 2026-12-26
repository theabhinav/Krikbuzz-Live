import { EventEmitter } from 'node:events';
import { createClient } from 'redis';
import { config } from '../config/index.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

export class MatchPubSub {
  constructor() {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(1000);
    this.pubClient = null;
    this.subClient = null;
    this.mode = 'local';
    this.connected = false;
    this.lastErrorLogAt = 0;
  }

  logRedisError(kind, message) {
    const now = Date.now();
    if (now - this.lastErrorLogAt < 15_000) return;
    this.lastErrorLogAt = now;
    console.warn(`[pubsub:${config.instanceId}] Redis ${kind} error: ${message}`);
  }

  async init() {
    if (!config.redisUrl) {
      this.mode = 'local';
      this.connected = true;
      return;
    }

    try {
      this.pubClient = createClient({ url: config.redisUrl });
      this.subClient = this.pubClient.duplicate();

      this.pubClient.on('error', (err) => {
        this.connected = false;
        this.logRedisError('pub', err.message);
      });
      this.subClient.on('error', (err) => {
        this.connected = false;
        this.logRedisError('sub', err.message);
      });
      this.pubClient.on('ready', () => {
        if (this.subClient?.isReady) this.connected = true;
      });
      this.subClient.on('ready', () => {
        if (this.pubClient?.isReady) this.connected = true;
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
      let safeTarget = 'redis';
      try {
        const parsed = new URL(config.redisUrl);
        safeTarget = `${parsed.protocol}//${parsed.host}`;
      } catch {
        safeTarget = 'redis';
      }
      console.log(`[pubsub:${config.instanceId}] Connected to Redis Pub/Sub (${safeTarget})`);
    } catch (err) {
      console.warn(
        `[pubsub:${config.instanceId}] Redis unavailable (${err.message}); falling back to local in-memory bus.`
      );
      this.mode = 'local';
      this.connected = true;
    }
  }

  async publish(matchId, message, options = {}) {
    const { localOnly = false } = options;
    const envelope = {
      ...message,
      _instanceId: config.instanceId,
      _publishedAt: Date.now(),
    };

    if (!localOnly && this.mode === 'redis' && this.pubClient?.isReady) {
      try {
        await this.pubClient.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(envelope));
        return;
      } catch (err) {
        this.connected = false;
        this.logRedisError('publish', err.message);
      }
    }
    this.emitter.emit(matchId, envelope);
  }

  subscribe(matchId, handler) {
    this.emitter.on(matchId, handler);
    return () => {
      this.emitter.off(matchId, handler);
    };
  }

  getStatus() {
    return {
      mode: this.mode,
      instanceId: config.instanceId,
      redisConfigured: Boolean(config.redisUrl),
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
