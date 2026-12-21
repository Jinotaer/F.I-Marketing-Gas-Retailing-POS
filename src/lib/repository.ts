import type { PosStateData } from '@/types/pos';
import { createSeedState } from './seed';

const STORAGE_KEY = 'fi_marketing_pos_state_v1';

export interface PersistenceStatus {
  mode: 'electron-redis' | 'browser-localstorage';
  redisConnected: boolean;
  redisHost?: string;
  aofEnabled?: boolean;
  message: string;
}

export async function detectPersistenceStatus(): Promise<PersistenceStatus> {
  if (typeof window !== 'undefined' && window.posApi?.isElectron) {
    const health = await window.posApi.redisHealth();
    if (health.connected) {
      return {
        mode: 'electron-redis',
        redisConnected: true,
        redisHost: health.host,
        aofEnabled: health.aofEnabled,
        message: health.aofEnabled
          ? `Connected to Redis (${health.host}, AOF ON)`
          : `Connected to Redis (${health.host}, AOF OFF — enable appendonly yes for production)`,
      };
    }
    return {
      mode: 'browser-localstorage',
      redisConnected: false,
      redisHost: health.host,
      message: `Redis unreachable (${health.error ?? 'offline'}) — using localStorage fallback`,
    };
  }

  return {
    mode: 'browser-localstorage',
    redisConnected: false,
    message: 'Browser Preview Mode (localStorage) — launch Electron for Redis 8 persistence',
  };
}

export async function loadPersistedState(): Promise<PosStateData> {
  if (typeof window !== 'undefined' && window.posApi?.isElectron) {
    try {
      const fromRedis = await window.posApi.loadState();
      if (fromRedis && Array.isArray(fromRedis.products) && Array.isArray(fromRedis.users)) {
        return fromRedis as unknown as PosStateData;
      }
    } catch {
      // Fallback to localStorage below
    }
  }

  if (typeof window !== 'undefined') {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as PosStateData;
        if (Array.isArray(parsed.products) && Array.isArray(parsed.users)) {
          return parsed;
        }
      } catch {
        // Re-seed if corrupted
      }
    }
  }

  const seeded = createSeedState();
  await savePersistedState(seeded);
  return seeded;
}

export async function savePersistedState(state: PosStateData): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  if (typeof window !== 'undefined' && window.posApi?.isElectron) {
    try {
      await window.posApi.saveState(state as unknown as Record<string, unknown>);
    } catch {
      // Fallback already written to localStorage
    }
  }
}

export async function allocateReceiptNumber(currentSeq: number): Promise<number> {
  if (typeof window !== 'undefined' && window.posApi?.isElectron) {
    try {
      const next = await window.posApi.nextReceiptSeq();
      if (typeof next === 'number' && next > 0) {
        return Math.max(next, currentSeq);
      }
    } catch {
      // Fallback to local sequence
    }
  }
  return currentSeq;
}

export async function resetPersistedState(): Promise<PosStateData> {
  const seeded = createSeedState();
  await savePersistedState(seeded);
  return seeded;
}
