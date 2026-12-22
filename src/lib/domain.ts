import type {
  Customer,
  CustomRole,
  CylinderUnitStatus,
  DailyExpense,
  DeliveryTrip,
  GpsLocation,
  ModulePermissionKey,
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
  | 'products:manage'
  | 'spaces:view'
  | 'spaces:approve_adjustments'
  | 'spaces:request_adjustment'
  | 'spaces:log_refill_batch'
  | 'delivery:view'
  | 'delivery:dispatch'
  | 'delivery:record_counts'
  | 'delivery:reconcile'
  | 'gps:view_map'
  | 'calls:manage'
  | 'notifications:send_staff'
  | 'b2b:view'
  | 'b2b:manage_terms'
  | 'payments:verify'
  | 'shift:open_close'
  | 'day:lock'
  | 'reports:view_owner'
  | 'reports:export'
  | 'forecast:view'
  | 'audit:view'
  | 'settings:manage';

const ROLE_PERMISSIONS: Record<Role, PermissionAction[]> = {
  owner: [
    'pos:create_order',
    'pos:void_refund',
    'products:manage',
    'spaces:view',
    'spaces:approve_adjustments',
    'spaces:log_refill_batch',
    'delivery:view',
    'delivery:dispatch',
    'delivery:record_counts',
    'delivery:reconcile',
    'gps:view_map',
    'calls:manage',
    'notifications:send_staff',
    'b2b:view',
    'b2b:manage_terms',
    'payments:verify',
    'shift:open_close',
    'day:lock',
    'reports:view_owner',
    'reports:export',
    'forecast:view',
    'audit:view',
    'settings:manage',
  ],
  staff_manager: [
    'pos:create_order',
    'spaces:view',
    'spaces:request_adjustment',
    'delivery:view',
    'delivery:record_counts',
    'calls:manage',
    'b2b:view',
    'shift:open_close',
  ],
};

export function canRolePerform(role: Role, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}

export const CYLINDER_STATUS_META: Record<
  CylinderUnitStatus,
  { label: string; dot: string }
> = {
  full: { label: 'Full', dot: 'bg-emerald-500' },
  empty: { label: 'Empty', dot: 'bg-slate-400' },
  reserved: { label: 'Reserved', dot: 'bg-indigo-500' },
  sold: { label: 'Sold', dot: 'bg-sky-500' },
  borrowed: { label: 'Borrowed / Rented', dot: 'bg-violet-500' },
  returned: { label: 'Returned', dot: 'bg-teal-500' },
  refilling: { label: 'Undergoing Refilling', dot: 'bg-[#0684C6]' },
  in_transit: { label: 'In Transit', dot: 'bg-cyan-500' },
  damaged: { label: 'Damaged', dot: 'bg-rose-500' },
  missing: { label: 'Missing', dot: 'bg-red-600' },
  maintenance: { label: 'Maintenance / Inspection', dot: 'bg-amber-500' },
};

export const STAFF_MAX_DISCOUNT_PCT = 10;

export function calculateDiscountAmount(
  subtotal: number,
  mode: 'fixed' | 'percent',
  value: number
): { amount: number; effectivePct: number; exceedsStaffLimit: boolean } {
  const safeSub = Math.max(0, subtotal);
  const safeVal = Math.max(0, value);
  const raw = mode === 'percent' ? (safeSub * Math.min(100, safeVal)) / 100 : safeVal;
  const amount = Number(Math.min(safeSub, raw).toFixed(2));
  const effectivePct = safeSub > 0 ? Number(((amount / safeSub) * 100).toFixed(2)) : 0;
  return {
    amount,
    effectivePct,
    exceedsStaffLimit: effectivePct > STAFF_MAX_DISCOUNT_PCT,
  };
}

export interface ArAgingBuckets {
  current: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  over90: number;
  totalReceivable: number;
  overdueCount: number;
}

export function computeArAging(orders: Order[], todayIso = getTodayISO()): ArAgingBuckets {
  const buckets: ArAgingBuckets = {
    current: 0,
    days1To30: 0,
    days31To60: 0,
    days61To90: 0,
    over90: 0,
    totalReceivable: 0,
    overdueCount: 0,
  };
  const todayMs = new Date(`${todayIso}T00:00:00`).getTime();

  for (const o of orders) {
    if (o.status !== 'completed') continue;
    const remaining = Number(Math.max(0, o.grandTotal - (o.amountPaid ?? 0)).toFixed(2));
    if (remaining <= 0) continue;
    buckets.totalReceivable = Number((buckets.totalReceivable + remaining).toFixed(2));

    const dueIso = o.dueDate ?? addDaysISO(o.date, 30);
    const dueMs = new Date(`${dueIso}T00:00:00`).getTime();
    const daysPastDue = Math.floor((todayMs - dueMs) / 86400000);

    if (daysPastDue <= 0) {
      buckets.current = Number((buckets.current + remaining).toFixed(2));
    } else {
      buckets.overdueCount += 1;
      if (daysPastDue <= 30) buckets.days1To30 = Number((buckets.days1To30 + remaining).toFixed(2));
      else if (daysPastDue <= 60) buckets.days31To60 = Number((buckets.days31To60 + remaining).toFixed(2));
      else if (daysPastDue <= 90) buckets.days61To90 = Number((buckets.days61To90 + remaining).toFixed(2));
      else buckets.over90 = Number((buckets.over90 + remaining).toFixed(2));
    }
  }
  return buckets;
}

export function getRoleLabel(role: Role): string {
  return role === 'owner' ? 'Owner (Web Admin)' : 'Staff Manager (POS)';
}

export interface PermissionGroupDef {
  id: string;
  label: string;
  permissions: { key: ModulePermissionKey; label: string }[];
}

export const MODULE_PERMISSION_GROUPS: PermissionGroupDef[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    permissions: [{ key: 'dashboard:view', label: 'View Dashboard & KPIs' }],
  },
  {
    id: 'pos',
    label: 'POS Mode',
    permissions: [
      { key: 'pos:open', label: 'Access POS Mode' },
      { key: 'pos:draft', label: 'Save & Resume Drafts' },
      { key: 'pos:discount', label: 'Apply Discounts' },
      { key: 'pos:offline_sync', label: 'Sync Offline Queue' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales & Receipts',
    permissions: [
      { key: 'sales:view', label: 'View Sales' },
      { key: 'sales:create', label: 'Create Gas Sale' },
      { key: 'sales:edit', label: 'Edit Sale' },
      { key: 'sales:void', label: 'Cancel / void' },
      { key: 'sales:return', label: 'Return / refund' },
    ],
  },
  {
    id: 'delivery',
    label: 'Truck GPS & Deliveries',
    permissions: [
      { key: 'delivery:view', label: 'View Deliveries' },
      { key: 'delivery:gps_map', label: 'Live Truck GPS Map' },
      { key: 'delivery:dispatch', label: 'Dispatch Truck' },
      { key: 'delivery:record_counts', label: 'Record Counts' },
      { key: 'delivery:reconcile', label: 'Reconcile Trips' },
    ],
  },
  {
    id: 'purchases',
    label: 'Purchases',
    permissions: [
      { key: 'purchases:view', label: 'View' },
      { key: 'purchases:create', label: 'Create' },
      { key: 'purchases:edit', label: 'Edit' },
      { key: 'purchases:void', label: 'Mark Paid / Void' },
    ],
  },
  {
    id: 'expenses',
    label: 'Expenses',
    permissions: [
      { key: 'expenses:view', label: 'View' },
      { key: 'expenses:create', label: 'Create' },
      { key: 'expenses:edit', label: 'Edit' },
      { key: 'expenses:void', label: 'Mark Paid / Void' },
    ],
  },
  {
    id: 'inventory',
    label: 'Products & Inventory',
    permissions: [
      { key: 'inventory:view', label: 'View Gas Catalog' },
      { key: 'inventory:create', label: 'Add Gas Product' },
      { key: 'inventory:edit', label: 'Edit Gas Product' },
      { key: 'inventory:archive', label: 'Archive / restore' },
      { key: 'inventory:adjust', label: 'Adjust & Approve Stock' },
    ],
  },
  {
    id: 'units',
    label: 'Custom Units',
    permissions: [
      { key: 'units:view', label: 'View units' },
      { key: 'units:manage', label: 'Manage units' },
    ],
  },
  {
    id: 'accounts',
    label: 'Money Accounts',
    permissions: [
      { key: 'accounts:view', label: 'View Accounts' },
      { key: 'accounts:record', label: 'Record Money In / Out' },
      { key: 'accounts:correct', label: 'Set / Correct Balance' },
      { key: 'accounts:transfer', label: 'Transfer Funds' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports & Forecast',
    permissions: [
      { key: 'reports:view', label: 'View Financial Reports' },
      { key: 'reports:export', label: 'Export Reports' },
      { key: 'reports:forecast', label: 'Sales Forecast' },
    ],
  },
  {
    id: 'targets_budgets',
    label: 'Targets & Budgets',
    permissions: [
      { key: 'targets:view', label: 'View targets' },
      { key: 'targets:manage', label: 'Manage targets' },
      { key: 'budgets:view', label: 'View budgets' },
      { key: 'budgets:manage', label: 'Manage budgets' },
    ],
  },
  {
    id: 'contacts',
    label: 'Contacts & B2B Billing',
    permissions: [
      { key: 'contacts:view', label: 'View Contacts' },
      { key: 'contacts:manage', label: 'Manage B2B & Suppliers' },
      { key: 'contacts:verify_payments', label: 'Verify Payment Proofs' },
    ],
  },
  {
    id: 'categories',
    label: 'Business Categories',
    permissions: [
      { key: 'categories:view', label: 'View categories' },
      { key: 'categories:manage', label: 'Manage categories' },
    ],
  },
  {
    id: 'calls_notifications',
    label: 'Calls & Notifications',
    permissions: [
      { key: 'calls:manage', label: 'View & Log Calls' },
      { key: 'notifications:view', label: 'View Notices' },
      { key: 'notifications:send', label: 'Send Staff Notices' },
    ],
  },
  {
    id: 'admin',
    label: 'Shifts, Users, Audit & Settings',
    permissions: [
      { key: 'shift:manage', label: 'Open / Close Cash Shift' },
      { key: 'users:manage', label: 'Users & Roles' },
      { key: 'audit:view', label: 'View Audit Trail' },
      { key: 'day:lock', label: 'Lock Daily Records' },
      { key: 'settings:manage', label: 'Manage Settings' },
    ],
  },
];

export const ALL_MODULE_PERMISSIONS: ModulePermissionKey[] = MODULE_PERMISSION_GROUPS.flatMap(
  (g) => g.permissions.map((p) => p.key)
);

export function getUserRoleDefinition(
  user: User | null | undefined,
  customRoles: CustomRole[]
): CustomRole | undefined {
  if (!user) return undefined;
  if (user.roleId) {
    const found = customRoles.find((r) => r.id === user.roleId);
    if (found) return found;
  }
  const fallbackId = user.role === 'owner' ? 'role_owner' : 'role_staff';
  return customRoles.find((r) => r.id === fallbackId);
}

export function hasUserPermission(
  user: User | null | undefined,
  customRoles: CustomRole[],
  perm: ModulePermissionKey
): boolean {
  if (!user) return false;
  const roleDef = getUserRoleDefinition(user, customRoles);
  if (roleDef) return roleDef.permissions.includes(perm);
  return user.role === 'owner';
}

export type GpsFreshness = 'online' | 'stale' | 'offline';

export function getGpsStatus(
  latest: GpsLocation | undefined,
  nowMs = Date.now()
): { status: GpsFreshness; minutesAgo: number | null; label: string } {
  if (!latest) {
    return { status: 'offline', minutesAgo: null, label: 'Offline (No GPS Signal)' };
  }
  const diffMin = Math.max(0, Math.round((nowMs - new Date(latest.timestamp).getTime()) / 60000));
  if (diffMin <= 5) {
    return {
      status: 'online',
      minutesAgo: diffMin,
      label: diffMin === 0 ? 'Online · Just now' : `Online · ${diffMin}m ago`,
    };
  }
  if (diffMin <= 30) {
    return { status: 'stale', minutesAgo: diffMin, label: `Stale · ${diffMin}m ago` };
  }
  return { status: 'offline', minutesAgo: diffMin, label: `Offline · Last seen ${diffMin}m ago` };
}

export function isProductReferencedInOrders(productId: string, orders: Order[]): boolean {
  return orders.some((o) => o.items.some((i) => i.productId === productId));
}

export function hasOrderSubmissionId(clientSubmissionId: string | undefined, orders: Order[]): boolean {
  if (!clientSubmissionId) return false;
  return orders.some((o) => o.clientSubmissionId === clientSubmissionId);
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
  fullVariance: number;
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
    wages: 0,
    truck_fuel: 0,
    truck_repairs: 0,
    other: 0,
  };
  for (const exp of rangeExpenses) {
    expensesByCategory[exp.category] += exp.amount;
  }
  const operatingExpenses =
    expensesByCategory.wages +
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
    .filter((p) => p.status === 'active' && p.trackCylinderSpace && p.maxFullCapacity > 0)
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
