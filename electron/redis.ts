import Redis from 'ioredis';

const REDIS_PREFIX = 'pos:';

const COLLECTION_KEYS = [
  'users',
  'onCallSchedules',
  'shifts',
  'products',
  'customers',
  'orders',
  'payments',
  'deliveries',
  'batches',
  'expenses',
  'dailyLocks',
  'auditLogs',
  'settings',
] as const;

export type PosCollectionKey = (typeof COLLECTION_KEYS)[number];

export interface RedisHealth {
  connected: boolean;
  host: string;
  aofEnabled?: boolean;
  error?: string;
}

class PosRedisClient {
  private client: Redis | null = null;
  private host = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

  private ensureClient(): Redis {
    if (!this.client) {
      this.client = new Redis(this.host, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 2000,
        retryStrategy: (times) => (times > 2 ? null : Math.min(times * 200, 1000)),
      });
      this.client.on('error', () => {
        // Handled cleanly via health checks and try/catch around operations
      });
    }
    return this.client;
  }

  async connect(): Promise<RedisHealth> {
    const client = this.ensureClient();
    try {
      if (client.status !== 'ready' && client.status !== 'connecting') {
        await client.connect();
      }
      await client.ping();
      let aofEnabled = false;
      try {
        const info = await client.info('persistence');
        aofEnabled = /aof_enabled:1/.test(info);
      } catch {
        aofEnabled = false;
      }
      return { connected: true, host: this.host, aofEnabled };
    } catch (err) {
      return {
        connected: false,
        host: this.host,
        error: err instanceof Error ? err.message : 'Unable to reach local Redis',
      };
    }
  }

  async loadState(): Promise<Record<string, unknown> | null> {
    const health = await this.connect();
    if (!health.connected || !this.client) return null;

    const pipeline = this.client.pipeline();
    for (const key of COLLECTION_KEYS) {
      pipeline.get(`${REDIS_PREFIX}${key}`);
    }
    pipeline.get(`${REDIS_PREFIX}receipt:seq`);

    const results = await pipeline.exec();
    if (!results) return null;

    const state: Record<string, unknown> = {};
    let hasAnyData = false;

    COLLECTION_KEYS.forEach((key, index) => {
      const [err, raw] = results[index] ?? [];
      if (!err && typeof raw === 'string') {
        try {
          state[key] = JSON.parse(raw);
          hasAnyData = true;
        } catch {
          // Ignore malformed entry
        }
      }
    });

    const [seqErr, seqRaw] = results[COLLECTION_KEYS.length] ?? [];
    if (!seqErr && typeof seqRaw === 'string') {
      const parsed = Number.parseInt(seqRaw, 10);
      if (Number.isFinite(parsed)) {
        state.receiptSeq = parsed;
        hasAnyData = true;
      }
    }

    return hasAnyData ? state : null;
  }

  async saveState(state: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
    const health = await this.connect();
    if (!health.connected || !this.client) {
      return { ok: false, error: health.error || 'Redis disconnected' };
    }

    const pipeline = this.client.pipeline();
    for (const key of COLLECTION_KEYS) {
      if (key in state) {
        pipeline.set(`${REDIS_PREFIX}${key}`, JSON.stringify(state[key]));
      }
    }
    if (typeof state.receiptSeq === 'number') {
      pipeline.set(`${REDIS_PREFIX}receipt:seq`, String(state.receiptSeq));
    }

    await pipeline.exec();
    return { ok: true };
  }

  async nextReceiptSeq(): Promise<number | null> {
    const health = await this.connect();
    if (!health.connected || !this.client) return null;
    return this.client.incr(`${REDIS_PREFIX}receipt:seq`);
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        this.client.disconnect();
      }
      this.client = null;
    }
  }
}

export const posRedis = new PosRedisClient();
