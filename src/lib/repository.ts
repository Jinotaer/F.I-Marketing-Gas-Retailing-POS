import type { PosStateData } from '@/types/pos';
import { createSeedState } from './seed';

const STORAGE_KEY = 'fi_marketing_pos_v5_0_state';

export function loadPersistedState(): PosStateData {
  if (typeof window !== 'undefined') {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as PosStateData;
        if (
          Array.isArray(parsed.products) &&
          Array.isArray(parsed.cylinderUnits) &&
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.customRoles) &&
          Array.isArray(parsed.invitations) &&
          Array.isArray(parsed.monthlyBudgets) &&
          Array.isArray(parsed.monthlyTargetPlans) &&
          Array.isArray(parsed.trucks) &&
          Array.isArray(parsed.moneyMovements) &&
          Array.isArray(parsed.purchases)
        ) {
          return parsed;
        }
      } catch {
        // Re-seed if malformed
      }
    }
  }
  const seeded = createSeedState();
  savePersistedState(seeded);
  return seeded;
}

export function savePersistedState(state: PosStateData): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function resetPersistedState(): PosStateData {
  const seeded = createSeedState();
  savePersistedState(seeded);
  return seeded;
}
