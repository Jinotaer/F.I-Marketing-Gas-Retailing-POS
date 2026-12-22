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
          // Older trip screens used "reconciled" for completion without recording returns.
          for (const trip of parsed.deliveries ?? []) {
            if (trip.status === 'reconciled' && !trip.reconciledAt && !trip.reconciledBy &&
                !trip.returnedFullActual && !trip.returnedEmptyActual) {
              trip.status = 'completed';
            }
          }
          // Earlier demo data omitted the submitted amount on the invoice awaiting proof.
          for (const order of parsed.orders ?? []) {
            if (order.paymentStatus !== 'pending_verification' || order.amountPaid !== 0) continue;
            const proof = parsed.payments?.find((p) => p.orderId === order.id && p.verificationStatus === 'pending');
            if (proof && proof.amount === order.grandTotal) order.amountPaid = proof.amount;
          }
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

export function savePersistedState(state: PosStateData): boolean {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      return false;
    }
  }
  return true;
}

export function resetPersistedState(): PosStateData {
  const seeded = createSeedState();
  savePersistedState(seeded);
  return seeded;
}
