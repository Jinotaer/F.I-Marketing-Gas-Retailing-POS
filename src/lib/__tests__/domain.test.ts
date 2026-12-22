import { describe, expect, it } from 'vitest';
import {
  calculateOrderTotals,
  canRolePerform,
  computeFinancialSummary,
  findReceiptGaps,
  generateSalesForecast,
  getGpsStatus,
  getSpaceDiagnostics,
  hasOrderSubmissionId,
  isProductReferencedInOrders,
  reconcileDeliveryTrip,
} from '@/lib/domain';
import { createSeedState } from '@/lib/seed';

describe('F.I Marketing v4.0 Domain Engine', () => {
  const seed = createSeedState('2026-12-22');

  it('enforces strict 2-account RBAC (Owner vs Staff Manager)', () => {
    expect(seed.users).toHaveLength(2);
    expect(canRolePerform('owner', 'products:manage')).toBe(true);
    expect(canRolePerform('owner', 'spaces:approve_adjustments')).toBe(true);
    expect(canRolePerform('owner', 'gps:view_map')).toBe(true);
    expect(canRolePerform('owner', 'day:lock')).toBe(true);

    expect(canRolePerform('staff_manager', 'pos:create_order')).toBe(true);
    expect(canRolePerform('staff_manager', 'calls:manage')).toBe(true);
    expect(canRolePerform('staff_manager', 'spaces:request_adjustment')).toBe(true);
    expect(canRolePerform('staff_manager', 'products:manage')).toBe(false);
    expect(canRolePerform('staff_manager', 'pos:void_refund')).toBe(false);
    expect(canRolePerform('staff_manager', 'spaces:approve_adjustments')).toBe(false);
    expect(canRolePerform('staff_manager', 'reports:view_owner')).toBe(false);
  });

  it('classifies GPS freshness as online, stale, or offline', () => {
    const now = Date.now();
    const base = seed.gpsLocations[0];
    expect(getGpsStatus({ ...base, timestamp: new Date(now - 2 * 60000).toISOString() }, now).status).toBe('online');
    expect(getGpsStatus({ ...base, timestamp: new Date(now - 15 * 60000).toISOString() }, now).status).toBe('stale');
    expect(getGpsStatus({ ...base, timestamp: new Date(now - 45 * 60000).toISOString() }, now).status).toBe('offline');
    expect(getGpsStatus(undefined, now).status).toBe('offline');
  });

  it('protects products referenced in sales for archiving and prevents duplicate offline submissions', () => {
    expect(isProductReferencedInOrders('p_med_o2', seed.orders)).toBe(true);
    expect(isProductReferencedInOrders('p_lpg', seed.orders)).toBe(false);

    const ordersWithSub = [{ ...seed.orders[0], clientSubmissionId: 'sub_abc123' }];
    expect(hasOrderSubmissionId('sub_abc123', ordersWithSub)).toBe(true);
    expect(hasOrderSubmissionId('sub_other', ordersWithSub)).toBe(false);
  });

  it('detects empty space overflow and missing/unaccounted tanks', () => {
    const medO2 = seed.products.find((p) => p.id === 'p_med_o2')!;
    const indO2 = seed.products.find((p) => p.id === 'p_ind_o2')!;

    expect(getSpaceDiagnostics(medO2).isEmptyOverflow).toBe(false);
    expect(getSpaceDiagnostics(indO2).hasMissingTankAlert).toBe(true);
    expect(getSpaceDiagnostics(indO2).missingTanks).toBe(3);
    expect(getSpaceDiagnostics({ ...medO2, currentEmptyQty: 25 }).isEmptyOverflow).toBe(true);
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
    expect(totals.vatAmount).toBe(76.8);
    expect(totals.grandTotal).toBe(2216.8);
  });

  it('detects sequential receipt number gaps and reconciles truck trips', () => {
    expect(findReceiptGaps(seed.orders)).toEqual([]);
    const withGap = seed.orders.filter((o) => o.receiptNumber !== 1005);
    expect(findReceiptGaps(withGap)).toEqual([1005]);

    const trip = {
      ...seed.deliveries[0],
      returnedFullActual: { p_ind_o2: 5, p_med_o2: 6 },
      returnedEmptyActual: { p_ind_o2: 8, p_med_o2: 0 },
    };
    const rows = reconcileDeliveryTrip(trip, seed.products);
    const indRow = rows.find((r) => r.productId === 'p_ind_o2')!;
    expect(indRow.expectedFullLeft).toBe(6);
    expect(indRow.fullVariance).toBe(-1);
  });

  it('computes net income and 14-day sales forecast estimates', () => {
    const fin = computeFinancialSummary(seed.orders, seed.payments, seed.expenses);
    expect(fin.grossSales).toBeGreaterThan(0);
    expect(fin.netIncome).toBeLessThan(fin.grossSales);

    const forecast = generateSalesForecast(
      seed.orders,
      seed.products,
      seed.customers,
      0.2,
      14,
      '2026-12-22'
    );
    expect(forecast.dailyPoints).toHaveLength(14);
    expect(forecast.refillRecommendations.length).toBeGreaterThan(0);
  });
});
