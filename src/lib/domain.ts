import type {
  Customer,
  DailyExpense,
  DeliveryTrip,
  OnCallSchedule,
  Order,
  OrderItem,
  PaymentRecord,
  Product,
  Role,
  User,
} from '@/types/pos';
import { addDaysISO, getTodayISO } from './utils';

export type PermissionAction =
  | 'pos:create_order'
  | 'pos:void_refund'
  | 'pos:edit_prices'
  | 'spaces:view'
  | 'spaces:update_counts'
  | 'spaces:log_refill_batch'
  | 'delivery:view'
  | 'delivery:load_truck'
  | 'delivery:record_stop'
  | 'delivery:reconcile'
  | 'b2b:view'
  | 'b2b:manage_terms'
  | 'payments:verify'
  | 'shift:open_close'
  | 'day:lock'
  | 'reports:view_owner'
  | 'reports:export'
  | 'forecast:view'
  | 'audit:view'
  | 'users:manage_oncall';

const ROLE_PERMISSIONS: Record<Role, PermissionAction[]> = {
  owner: [
    'pos:create_order',
    'pos:void_refund',
    'pos:edit_prices',
    'spaces:view',
    'spaces:update_counts',
    'spaces:log_refill_batch',
    'delivery:view',
    'delivery:load_truck',
    'delivery:record_stop',
    'delivery:reconcile',
    'b2b:view',
    'b2b:manage_terms',
    'payments:verify',
    'shift:open_close',
    'day:lock',
    'reports:view_owner',
    'reports:export',
    'forecast:view',
    'audit:view',
    'users:manage_oncall',
  ],
  manager: [
    'pos:create_order',
    'spaces:view',
    'spaces:update_counts',
    'spaces:log_refill_batch',
    'delivery:view',
    'delivery:load_truck',
    'delivery:record_stop',
    'delivery:reconcile',
    'b2b:view',
    'payments:verify',
    'shift:open_close',
    'users:manage_oncall',
  ],
  assistant: [
    'pos:create_order',
    'spaces:view',
    'spaces:update_counts',
    'delivery:view',
    'delivery:load_truck',
    'b2b:view',
  ],
  on_call: [
    'pos:create_order',
    'spaces:view',
    'spaces:update_counts',
    'delivery:view',
    'delivery:load_truck',
  ],
  driver: ['delivery:view', 'delivery:record_stop'],
};

export function canRolePerform(role: Role, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}

export function getRoleLabel(role: Role): string {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'manager':
      return 'Staff Manager';
    case 'assistant':
      return 'Staff Assistant';
    case 'on_call':
      return 'On-Call Staff';
    case 'driver':
      return 'Delivery Driver';
  }
}

export function isOnCallAllowedNow(
  user: User,
  schedules: OnCallSchedule[],
  now = new Date()
): { allowed: boolean; reason?: string; activeSchedule?: OnCallSchedule } {
  if (user.role !== 'on_call') return { allowed: true };
  if (!user.active) return { allowed: false, reason: 'Account is deactivated.' };

  const today = getTodayISO(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const matching = schedules.find((s) => {
    if (!s.active || s.userId !== user.id || s.date !== today) return false;
    const [sh, sm] = s.startTime.split(':').map(Number);
    const [eh, em] = s.endTime.split(':').map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;
    return currentMinutes >= startMin && currentMinutes <= endMin;
  });

  if (!matching) {
    return {
      allowed: false,
      reason: 'Temporary PIN expired or outside scheduled shift hours.',
    };
  }
  return { allowed: true, activeSchedule: matching };
}

export interface SpaceDiagnostics {
  fullRatio: number;
  emptyRatio: number;
  isEmptyOverflow: boolean;
  isLowFullStock: boolean;
  accountedTotal: number;
  missingTanks: number;
  hasMissingTankAlert: boolean;
  capacityUnconfigured: boolean;
}

export function getSpaceDiagnostics(product: Product): SpaceDiagnostics {
  if (!product.trackCylinderSpace || (product.maxFullCapacity === 0 && product.maxEmptyCapacity === 0)) {
    return {
      fullRatio: 0,
      emptyRatio: 0,
      isEmptyOverflow: false,
      isLowFullStock: false,
      accountedTotal: product.currentFullQty + product.currentEmptyQty,
      missingTanks: 0,
      hasMissingTankAlert: false,
      capacityUnconfigured: product.trackCylinderSpace,
    };
  }

  const fullRatio = product.maxFullCapacity > 0 ? product.currentFullQty / product.maxFullCapacity : 0;
  const emptyRatio = product.maxEmptyCapacity > 0 ? product.currentEmptyQty / product.maxEmptyCapacity : 0;
  const isEmptyOverflow = product.maxEmptyCapacity > 0 && product.currentEmptyQty > product.maxEmptyCapacity;
  const isLowFullStock =
    product.maxFullCapacity > 0 &&
    product.currentFullQty <= Math.max(3, Math.ceil(product.maxFullCapacity * 0.25));

  const accountedTotal =
    product.currentFullQty + product.currentEmptyQty + product.onTruckQty + product.withCustomerQty;
  const missingTanks = Math.max(0, product.maxFullCapacity - accountedTotal);
  const hasMissingTankAlert = missingTanks > 0;

  return {
    fullRatio,
    emptyRatio,
    isEmptyOverflow,
    isLowFullStock,
    accountedTotal,
    missingTanks,
    hasMissingTankAlert,
    capacityUnconfigured: false,
  };
}

export function calculateOrderTotals(
  items: OrderItem[],
  discount: number,
  vatRate: number,
  vatEnabled: boolean
): {
  subtotal: number;
  taxableSubtotal: number;
  vatAmount: number;
  grandTotal: number;
  totalItemsSold: number;
} {
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const totalItemsSold = items.reduce((sum, item) => sum + item.quantity, 0);
  const clampedDiscount = Math.max(0, Math.min(discount, subtotal));

  const rawTaxable = items
    .filter((i) => !i.vatExempt)
    .reduce((sum, item) => sum + item.lineTotal, 0);

  const discountRatio = subtotal > 0 ? (subtotal - clampedDiscount) / subtotal : 0;
  const taxableSubtotal = rawTaxable * discountRatio;
  const vatAmount = vatEnabled ? Number((taxableSubtotal * vatRate).toFixed(2)) : 0;
  const grandTotal = Number((subtotal - clampedDiscount + vatAmount).toFixed(2));

  return {
    subtotal: Number(subtotal.toFixed(2)),
    taxableSubtotal: Number(taxableSubtotal.toFixed(2)),
    vatAmount,
    grandTotal,
    totalItemsSold,
  };
}

export function findReceiptGaps(orders: Order[]): number[] {
  if (orders.length < 2) return [];
  const nums = Array.from(new Set(orders.map((o) => o.receiptNumber))).sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < nums.length; i++) {
    for (let missing = nums[i - 1] + 1; missing < nums[i]; missing++) {
      gaps.push(missing);
    }
  }
  return gaps;
}

export interface TripProductReconciliation {
  productId: string;
  productName: string;
  loadedFull: number;
  deliveredFull: number;
  expectedFullLeft: number;
  actualFullReturned: number;
  fullVariance: number; // actual - expected (<0 shortage, >0 overage)
  pickedUpEmpty: number;
  actualEmptyReturned: number;
  emptyVariance: number;
}

export function reconcileDeliveryTrip(
  trip: DeliveryTrip,
  products: Product[]
): TripProductReconciliation[] {
  const involvedIds = new Set<string>();
  Object.keys(trip.loadedFull).forEach((id) => involvedIds.add(id));
  trip.stops.forEach((s) => {
    Object.keys(s.deliveredFull).forEach((id) => involvedIds.add(id));
    Object.keys(s.pickedUpEmpty).forEach((id) => involvedIds.add(id));
  });
  Object.keys(trip.returnedFullActual ?? {}).forEach((id) => involvedIds.add(id));
  Object.keys(trip.returnedEmptyActual ?? {}).forEach((id) => involvedIds.add(id));

  return Array.from(involvedIds).map((productId) => {
    const prod = products.find((p) => p.id === productId);
    const loadedFull = trip.loadedFull[productId] ?? 0;
    const deliveredFull = trip.stops.reduce((sum, s) => sum + (s.deliveredFull[productId] ?? 0), 0);
    const expectedFullLeft = loadedFull - deliveredFull;
    const actualFullReturned = trip.returnedFullActual?.[productId] ?? expectedFullLeft;
    const fullVariance = actualFullReturned - expectedFullLeft;

    const pickedUpEmpty = trip.stops.reduce((sum, s) => sum + (s.pickedUpEmpty[productId] ?? 0), 0);
    const actualEmptyReturned = trip.returnedEmptyActual?.[productId] ?? pickedUpEmpty;
    const emptyVariance = actualEmptyReturned - pickedUpEmpty;

    return {
      productId,
      productName: prod?.name ?? productId,
      loadedFull,
      deliveredFull,
      expectedFullLeft,
      actualFullReturned,
      fullVariance,
      pickedUpEmpty,
      actualEmptyReturned,
      emptyVariance,
    };
  });
}

export interface FinancialSummary {
  orderCount: number;
  totalItemsSold: number;
  grossSales: number;
  cogs: number;
  operatingExpenses: number;
  refundedAmount: number;
  netIncome: number;
  cashCollected: number;
  pendingVerification: number;
  unpaidCredit: number;
  productsSold: Record<string, { name: string; quantity: number; revenue: number }>;
  expensesByCategory: Record<DailyExpense['category'], number>;
}

export function computeFinancialSummary(
  orders: Order[],
  payments: PaymentRecord[],
  expenses: DailyExpense[],
  startDate?: string,
  endDate?: string
): FinancialSummary {
  const inRange = (d: string) => (!startDate || d >= startDate) && (!endDate || d <= endDate);

  const rangeOrders = orders.filter((o) => inRange(o.date) && o.status !== 'voided');
  const completedOrders = rangeOrders.filter((o) => o.status === 'completed');
  const refundedOrders = rangeOrders.filter((o) => o.status === 'refunded');
  const rangeExpenses = expenses.filter((e) => inRange(e.date));

  const orderIds = new Set(completedOrders.map((o) => o.id));
  const rangePayments = payments.filter((p) => orderIds.has(p.orderId));

  let grossSales = 0;
  let cogs = 0;
  let totalItemsSold = 0;
  const productsSold: FinancialSummary['productsSold'] = {};

  for (const order of completedOrders) {
    grossSales += order.grandTotal;
    totalItemsSold += order.totalItemsSold;
    for (const item of order.items) {
      cogs += item.unitCost * item.quantity;
      if (!productsSold[item.productId]) {
        productsSold[item.productId] = { name: item.productName, quantity: 0, revenue: 0 };
      }
      productsSold[item.productId].quantity += item.quantity;
      productsSold[item.productId].revenue += item.lineTotal;
    }
  }

  const refundedAmount = refundedOrders.reduce((sum, o) => sum + o.grandTotal, 0);

  const expensesByCategory: FinancialSummary['expensesByCategory'] = {
    refill_cost: 0,
    wages_on_call: 0,
    truck_fuel: 0,
    truck_repairs: 0,
    other: 0,
  };
  for (const exp of rangeExpenses) {
    expensesByCategory[exp.category] += exp.amount;
  }
  const operatingExpenses =
    expensesByCategory.wages_on_call +
    expensesByCategory.truck_fuel +
    expensesByCategory.truck_repairs +
    expensesByCategory.other +
    expensesByCategory.refill_cost;

  const cashCollected = rangePayments
    .filter((p) => p.verificationStatus === 'verified' && p.method !== 'credit')
    .reduce((sum, p) => sum + p.amount, 0);

  const pendingVerification = rangePayments
    .filter((p) => p.verificationStatus === 'pending')
    .reduce((sum, p) => sum + p.amount, 0);

  const unpaidCredit = completedOrders
    .filter((o) => o.paymentStatus === 'unpaid_credit')
    .reduce((sum, o) => sum + o.grandTotal, 0);

  const netIncome = Number((grossSales - cogs - operatingExpenses - refundedAmount).toFixed(2));

  return {
    orderCount: completedOrders.length,
    totalItemsSold,
    grossSales: Number(grossSales.toFixed(2)),
    cogs: Number(cogs.toFixed(2)),
    operatingExpenses: Number(operatingExpenses.toFixed(2)),
    refundedAmount: Number(refundedAmount.toFixed(2)),
    netIncome,
    cashCollected: Number(cashCollected.toFixed(2)),
    pendingVerification: Number(pendingVerification.toFixed(2)),
    unpaidCredit: Number(unpaidCredit.toFixed(2)),
    productsSold,
    expensesByCategory,
  };
}

export interface ForecastDayPoint {
  date: string;
  dayName: string;
  expectedRevenue: number;
  expectedUnits: number;
  scheduledB2BUnits: number;
}

export interface RefillRecommendation {
  productId: string;
  productName: string;
  currentFull: number;
  maxFull: number;
  predictedNext7Days: number;
  suggestedRefillOrder: number;
  risk: 'critical' | 'warning' | 'healthy';
}

export function generateSalesForecast(
  orders: Order[],
  products: Product[],
  customers: Customer[],
  safetyBufferPct = 0.2,
  horizonDays = 14,
  todayIso = getTodayISO()
): {
  dailyPoints: ForecastDayPoint[];
  tomorrowSummary: ForecastDayPoint;
  next7DaysRevenue: number;
  next7DaysUnits: number;
  refillRecommendations: RefillRecommendation[];
} {
  const completed = orders.filter((o) => o.status === 'completed');

  // Group historical sales by day-of-week (0..6)
  const dowTotals: Record<number, { rev: number; units: number; days: Set<string> }> = {};
  for (let d = 0; d < 7; d++) {
    dowTotals[d] = { rev: 0, units: 0, days: new Set() };
  }

  const productDailyTotals: Record<string, number> = {};
  const uniqueDates = new Set<string>();

  for (const o of completed) {
    uniqueDates.add(o.date);
    const [y, m, day] = o.date.split('-').map(Number);
    const dow = new Date(y, m - 1, day).getDay();
    dowTotals[dow].rev += o.grandTotal;
    dowTotals[dow].units += o.totalItemsSold;
    dowTotals[dow].days.add(o.date);

    for (const item of o.items) {
      productDailyTotals[item.productId] = (productDailyTotals[item.productId] ?? 0) + item.quantity;
    }
  }

  const totalObservedDays = Math.max(1, uniqueDates.size);
  const overallAvgRev =
    completed.reduce((s, o) => s + o.grandTotal, 0) / totalObservedDays || 12000;
  const overallAvgUnits =
    completed.reduce((s, o) => s + o.totalItemsSold, 0) / totalObservedDays || 15;

  // Weekly scheduled B2B units distributed across Mon/Wed/Fri
  const weeklyScheduledUnits = customers.reduce((sum, c) => {
    if (!c.scheduledWeeklyOrder) return sum;
    return sum + Object.values(c.scheduledWeeklyOrder).reduce((a, b) => a + b, 0);
  }, 0);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dailyPoints: ForecastDayPoint[] = [];

  for (let i = 1; i <= horizonDays; i++) {
    const date = addDaysISO(todayIso, i);
    const [y, m, day] = date.split('-').map(Number);
    const dow = new Date(y, m - 1, day).getDay();
    const bucket = dowTotals[dow];
    const hasHistory = bucket.days.size > 0;
    const baseRev = hasHistory ? bucket.rev / bucket.days.size : overallAvgRev;
    const baseUnits = hasHistory ? bucket.units / bucket.days.size : overallAvgUnits;
    const isDeliveryDay = dow === 1 || dow === 3 || dow === 5;
    const scheduledB2BUnits = isDeliveryDay ? Math.round(weeklyScheduledUnits / 3) : 0;

    dailyPoints.push({
      date,
      dayName: dayNames[dow],
      expectedRevenue: Math.round(baseRev + scheduledB2BUnits * 450),
      expectedUnits: Math.max(1, Math.round(baseUnits + scheduledB2BUnits * 0.4)),
      scheduledB2BUnits,
    });
  }

  const next7 = dailyPoints.slice(0, 7);
  const next7DaysRevenue = next7.reduce((s, d) => s + d.expectedRevenue, 0);
  const next7DaysUnits = next7.reduce((s, d) => s + d.expectedUnits, 0);

  const refillRecommendations: RefillRecommendation[] = products
    .filter((p) => p.trackCylinderSpace && p.maxFullCapacity > 0)
    .map((p) => {
      const avgDaily = (productDailyTotals[p.id] ?? 0) / totalObservedDays;
      const scheduledWeekly = customers.reduce(
        (sum, c) => sum + (c.scheduledWeeklyOrder?.[p.id] ?? 0),
        0
      );
      const predictedNext7Days = Math.max(1, Math.ceil(avgDaily * 7 + scheduledWeekly * 0.5));
      const targetWithBuffer = Math.ceil(predictedNext7Days * (1 + safetyBufferPct));
      const suggestedRefillOrder = Math.max(0, targetWithBuffer - p.currentFullQty);

      let risk: RefillRecommendation['risk'] = 'healthy';
      if (p.currentFullQty <= Math.ceil(predictedNext7Days * 0.35)) {
        risk = 'critical';
      } else if (p.currentFullQty < predictedNext7Days) {
        risk = 'warning';
      }

      return {
        productId: p.id,
        productName: p.name,
        currentFull: p.currentFullQty,
        maxFull: p.maxFullCapacity,
        predictedNext7Days,
        suggestedRefillOrder,
        risk,
      };
    });

  return {
    dailyPoints,
    tomorrowSummary: dailyPoints[0],
    next7DaysRevenue,
    next7DaysUnits,
    refillRecommendations,
  };
}
