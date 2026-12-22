import { describe, expect, it } from 'vitest';
import {
  calculateDiscountAmount,
  calculateOrderTotals,
  canRolePerform,
  computeArAging,
  computeFinancialSummary,
  CYLINDER_STATUS_META,
  findReceiptGaps,
  generateSalesForecast,
  getGpsStatus,
  getSpaceDiagnostics,
  hasOrderSubmissionId,
  hasUserPermission,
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

  it('restricts catalog strictly to gas products with cylinder size, capacity, and pricing', () => {
    expect(seed.products.length).toBeGreaterThan(0);
    for (const p of seed.products) {
      expect(['medical_oxygen', 'industrial_oxygen', 'other_gas']).toContain(p.category);
      expect(p.cylinderSize.length).toBeGreaterThan(0);
      expect(p.sellPrice).toBeGreaterThan(0);
      expect(p.purchasePrice).toBeGreaterThan(0);
      expect(p.rentalDepositPrice).toBeGreaterThan(0);
      expect(p.maxFullCapacity).toBeGreaterThan(0);
    }
  });

  it('calculates order totals respecting VAT-exempt Medical Oxygen and all 4 gas transaction types', () => {
    const totals = calculateOrderTotals(
      [
        {
          productId: 'p_med_o2',
          productName: 'Medical Oxygen',
          cylinderSize: '50L Tank',
          kind: 'cylinder_exchange',
          quantity: 2,
          unitPrice: 750,
          unitCost: 420,
          vatExempt: true,
          lineTotal: 1500,
        },
        {
          productId: 'p_ind_o2',
          productName: 'Industrial Oxygen',
          cylinderSize: '50L Tank',
          kind: 'cylinder_refill',
          quantity: 1,
          unitPrice: 640,
          unitCost: 360,
          vatExempt: false,
          lineTotal: 640,
        },
        {
          productId: 'p_n2',
          productName: 'Nitrogen (N2)',
          cylinderSize: '50L Tank',
          kind: 'cylinder_purchase',
          quantity: 1,
          unitPrice: 6800,
          unitCost: 520,
          vatExempt: false,
          lineTotal: 6800,
        },
        {
          productId: 'p_co2',
          productName: 'Carbon Dioxide (CO2)',
          cylinderSize: '25kg Tank',
          kind: 'cylinder_rental_deposit',
          quantity: 1,
          unitPrice: 3200,
          unitCost: 540,
          vatExempt: false,
          lineTotal: 3200,
        },
      ],
      0,
      0.12,
      true
    );
    expect(totals.subtotal).toBe(12140);
    expect(totals.vatAmount).toBe(1276.8);
    expect(totals.grandTotal).toBe(13416.8);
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

  it('seeds all 8 GrowNegosyo system roles and evaluates dynamic module permissions', () => {
    expect(seed.customRoles).toHaveLength(8);
    const ownerUser = seed.users.find((u) => u.role === 'owner')!;
    const staffUser = seed.users.find((u) => u.role === 'staff_manager')!;
    expect(hasUserPermission(ownerUser, seed.customRoles, 'users:manage')).toBe(true);
    expect(hasUserPermission(ownerUser, seed.customRoles, 'delivery:gps_map')).toBe(true);
    expect(hasUserPermission(staffUser, seed.customRoles, 'sales:create')).toBe(true);
    expect(hasUserPermission(staffUser, seed.customRoles, 'users:manage')).toBe(false);
    expect(hasUserPermission(staffUser, seed.customRoles, 'reports:view')).toBe(false);
  });

  it('computes fixed/percent discounts with 10% staff limit and classifies AR aging buckets', () => {
    const okDisc = calculateDiscountAmount(2000, 'percent', 10);
    expect(okDisc.amount).toBe(200);
    expect(okDisc.exceedsStaffLimit).toBe(false);

    const highDisc = calculateDiscountAmount(2000, 'fixed', 300);
    expect(highDisc.effectivePct).toBe(15);
    expect(highDisc.exceedsStaffLimit).toBe(true);

    const aging = computeArAging(
      [
        { ...seed.orders[0], status: 'completed', grandTotal: 1000, amountPaid: 200, dueDate: '2026-12-30' },
        { ...seed.orders[0], id: 'o2', status: 'completed', grandTotal: 500, amountPaid: 0, dueDate: '2026-12-01' },
        { ...seed.orders[0], id: 'o3', status: 'completed', grandTotal: 900, amountPaid: 0, dueDate: '2026-09-01' },
      ],
      '2026-12-22'
    );
    expect(aging.current).toBe(800);
    expect(aging.days1To30).toBe(500);
    expect(aging.over90).toBe(900);
    expect(aging.overdueCount).toBe(2);
  });

  it('defines all 11 cylinder inventory statuses and seeds serialized cylinders', () => {
    expect(Object.keys(CYLINDER_STATUS_META)).toHaveLength(11);
    expect(seed.cylinderUnits.length).toBeGreaterThanOrEqual(8);
    expect(seed.trucks.length).toBeGreaterThanOrEqual(2);
  });
});
