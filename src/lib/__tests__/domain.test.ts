import { describe, expect, it } from 'vitest';
import {
  calculateOrderTotals,
  canRolePerform,
  computeFinancialSummary,
  findReceiptGaps,
  generateSalesForecast,
  getSpaceDiagnostics,
  isOnCallAllowedNow,
  reconcileDeliveryTrip,
} from '@/lib/domain';
import { createSeedState } from '@/lib/seed';

describe('POS Domain Engine', () => {
  const seed = createSeedState('2026-12-21');

  it('enforces role-based permissions accurately', () => {
    expect(canRolePerform('owner', 'day:lock')).toBe(true);
    expect(canRolePerform('owner', 'pos:void_refund')).toBe(true);
    expect(canRolePerform('manager', 'day:lock')).toBe(false);
    expect(canRolePerform('manager', 'pos:void_refund')).toBe(false);
    expect(canRolePerform('manager', 'payments:verify')).toBe(true);
    expect(canRolePerform('assistant', 'pos:create_order')).toBe(true);
    expect(canRolePerform('assistant', 'shift:open_close')).toBe(false);
    expect(canRolePerform('driver', 'delivery:record_stop')).toBe(true);
    expect(canRolePerform('driver', 'pos:create_order')).toBe(false);
  });

  it('blocks On-Call Staff outside scheduled shift hours', () => {
    const ocActive = seed.users.find((u) => u.id === 'u_oc1')!;
    const ocExpired = seed.users.find((u) => u.id === 'u_oc2')!;
    const now = new Date('2026-12-21T14:00:00');

    expect(isOnCallAllowedNow(ocActive, seed.onCallSchedules, now).allowed).toBe(true);
    expect(isOnCallAllowedNow(ocExpired, seed.onCallSchedules, now).allowed).toBe(false);
  });

  it('detects empty space overflow and missing/unaccounted tanks', () => {
    const medO2 = seed.products.find((p) => p.id === 'p_med_o2')!;
    const indO2 = seed.products.find((p) => p.id === 'p_ind_o2')!;

    // Medical Oxygen: 24/24 full, 0/24 empty -> balanced
    const medDiag = getSpaceDiagnostics(medO2);
    expect(medDiag.isEmptyOverflow).toBe(false);
    expect(medDiag.hasMissingTankAlert).toBe(false);

    // Industrial Oxygen: 5 full + 0 empty + 14 onTruck + 2 withCustomer = 21 / 24 -> 3 missing
    const indDiag = getSpaceDiagnostics(indO2);
    expect(indDiag.hasMissingTankAlert).toBe(true);
    expect(indDiag.missingTanks).toBe(3);

    // Overflow empty storage: 25 / 24
    const overflowDiag = getSpaceDiagnostics({ ...medO2, currentEmptyQty: 25 });
    expect(overflowDiag.isEmptyOverflow).toBe(true);
  });

  it('calculates order totals respecting VAT-exempt Medical Oxygen', () => {
    const totals = calculateOrderTotals(
      [
        {
          productId: 'p_med_o2',
          productName: 'Medical Oxygen',
          kind: 'swap_refill',
          quantity: 2,
          unitPrice: 750,
          unitCost: 420,
          vatExempt: true,
          lineTotal: 1500,
        },
        {
          productId: 'p_ind_o2',
          productName: 'Industrial Oxygen',
          kind: 'swap_refill',
          quantity: 1,
          unitPrice: 640,
          unitCost: 360,
          vatExempt: false,
          lineTotal: 640,
        },
      ],
      0,
      0.12,
      true
    );

    expect(totals.subtotal).toBe(2140);
    expect(totals.taxableSubtotal).toBe(640);
    expect(totals.vatAmount).toBe(76.8);
    expect(totals.grandTotal).toBe(2216.8);
    expect(totals.totalItemsSold).toBe(3);
  });

  it('detects sequential receipt number gaps', () => {
    expect(findReceiptGaps(seed.orders)).toEqual([]);
    const withGap = seed.orders.filter((o) => o.receiptNumber !== 1005);
    expect(findReceiptGaps(withGap)).toEqual([1005]);
  });

  it('reconciles morning truck load vs delivered vs returned counts', () => {
    const trip = {
      ...seed.deliveries[0],
      returnedFullActual: { p_ind_o2: 5, p_med_o2: 6 }, // expected ind_o2 left = 14 - 8 = 6 -> -1 short
      returnedEmptyActual: { p_ind_o2: 8, p_med_o2: 0 },
    };
    const rows = reconcileDeliveryTrip(trip, seed.products);
    const indRow = rows.find((r) => r.productId === 'p_ind_o2')!;
    expect(indRow.expectedFullLeft).toBe(6);
    expect(indRow.fullVariance).toBe(-1);
    expect(indRow.emptyVariance).toBe(0);
  });

  it('computes net income and 14-day sales forecast with refill recommendations', () => {
    const fin = computeFinancialSummary(seed.orders, seed.payments, seed.expenses);
    expect(fin.grossSales).toBeGreaterThan(0);
    expect(fin.netIncome).toBeLessThan(fin.grossSales);

    const forecast = generateSalesForecast(
      seed.orders,
      seed.products,
      seed.customers,
      0.2,
      14,
      '2026-12-21'
    );
    expect(forecast.dailyPoints).toHaveLength(14);
    expect(forecast.next7DaysRevenue).toBeGreaterThan(0);
    expect(forecast.refillRecommendations.length).toBeGreaterThan(0);
  });
});
