import { create } from 'zustand';
import type {
  AppNotification,
  AuditLog,
  BusinessCategory,
  CallLog,
  CreateOrderInput,
  Customer,
  CustomRole,
  CustomUnit,
  CylinderUnit,
  DailyExpense,
  DeliveryStop,
  DeliveryTrip,
  ExpenseBudget,
  GpsLocation,
  MedicalBatchNote,
  ModulePermissionKey,
  MoneyAccount,
  MoneyMovement,
  MonthlyBudget,
  MonthlyTargetPlan,
  OfflineQueuedOrder,
  Order,
  PaymentMethod,
  PaymentRecord,
  PosSettings,
  PosStateData,
  Product,
  PurchaseRecord,
  SalesTarget,
  StockAdjustmentRequest,
  StockMovement,
  User,
  UserInvitation,
} from '@/types/pos';
import {
  calculateOrderTotals,
  canRolePerform,
  computeFinancialSummary,
  hasOrderSubmissionId,
  isProductReferencedInOrders,
  reconcileDeliveryTrip,
} from '@/lib/domain';
import { loadPersistedState, resetPersistedState, savePersistedState } from '@/lib/repository';
import { createSeedState } from '@/lib/seed';
import { generateId, getTodayISO } from '@/lib/utils';

export type { CreateOrderInput } from '@/types/pos';

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
  queuedOffline?: boolean;
}

interface PosStore extends PosStateData {
  hydrated: boolean;
  currentUser: User | null;
  isOnline: boolean;

  hydrate: () => void;
  loginWithCredentials: (username: string, password: string) => ActionResult<User>;
  logout: () => void;
  resetStaffPassword: (newPassword: string) => ActionResult;
  setOnlineStatus: (online: boolean) => void;

  createOrder: (input: CreateOrderInput) => ActionResult<Order>;
  approvePendingOrder: (orderId: string) => ActionResult;
  rejectPendingOrder: (orderId: string, reason: string) => ActionResult;
  syncOfflineQueue: () => ActionResult<{ syncedCount: number; skippedDuplicates: number }>;
  voidOrRefundOrder: (orderId: string, mode: 'voided' | 'refunded', reason: string) => ActionResult;

  // Products & Stock
  addProduct: (input: Omit<Product, 'id' | 'status'>) => ActionResult<Product>;
  updateProduct: (productId: string, patch: Partial<Product>, reason: string) => ActionResult;
  archiveOrDeleteProduct: (productId: string) => ActionResult<{ archived: boolean }>;
  addCylinderUnit: (unit: Omit<CylinderUnit, 'id'>) => ActionResult<CylinderUnit>;
  updateCylinderUnit: (unitId: string, patch: Partial<Omit<CylinderUnit, 'id'>>) => ActionResult;
  deleteCylinderUnit: (unitId: string) => ActionResult;
  submitStockAdjustmentRequest: (input: {
    productId: string;
    proposedFullQty: number;
    proposedEmptyQty: number;
    reason: string;
  }) => ActionResult;
  reviewStockAdjustmentRequest: (requestId: string, decision: 'approved' | 'rejected') => ActionResult;
  logRefillBatch: (input: {
    productId: string;
    quantityRefilled: number;
    batchLotNo: string;
    hydroTestExpiry: string;
    supplier: string;
  }) => ActionResult;

  // Deliveries & Live GPS
  dispatchDeliveryTrip: (input: {
    truckId: string;
    destinationName: string;
    destinationLat: number;
    destinationLng: number;
    loadedFull: Record<string, number>;
  }) => ActionResult<DeliveryTrip>;
  recordDeliveryStop: (
    tripId: string,
    input: Omit<DeliveryStop, 'id' | 'recordedAt' | 'recordedBy'>
  ) => ActionResult;
  reconcileTrip: (
    tripId: string,
    returnedFullActual: Record<string, number>,
    returnedEmptyActual: Record<string, number>
  ) => ActionResult;
  updateDeliveryStatus: (tripId: string, status: DeliveryTrip['status']) => ActionResult;
  simulateTruckGpsMove: (truckId: string) => void;
  setTruckGpsStaleDemo: (truckId: string, minutesAgo: number) => void;

  // Calls & Notifications
  logCall: (input: Omit<CallLog, 'id' | 'timestamp' | 'handledBy'>) => ActionResult<CallLog>;
  updateCallStatus: (callId: string, status: CallLog['status'], linkedOrderId?: string) => ActionResult;
  sendOwnerNotice: (title: string, message: string) => ActionResult;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;

  // B2B & Payments
  verifyPayment: (paymentId: string, decision: 'verified' | 'rejected') => ActionResult;
  settleCreditOrder: (input: {
    orderId: string;
    method: Exclude<PaymentMethod, 'credit'>;
    amount: number;
    referenceNo?: string;
    proofNote?: string;
  }) => ActionResult;
  addCustomer: (customer: Omit<Customer, 'id'>) => ActionResult<Customer>;
  updateCustomer: (customerId: string, patch: Partial<Customer>) => ActionResult;

  // Finance, Purchases, Money Accounts, Units, Targets, Budgets, Categories
  addExpense: (input: Omit<DailyExpense, 'id' | 'recordedBy' | 'createdAt'>) => ActionResult;
  markExpensePaid: (expenseId: string) => ActionResult;
  addPurchase: (input: Omit<PurchaseRecord, 'id' | 'recordedBy' | 'createdAt' | 'totalCost'>) => ActionResult;
  markPurchaseReceived: (purchaseId: string) => ActionResult;
  markPurchasePaid: (purchaseId: string) => ActionResult;
  addCustomUnit: (input: Omit<CustomUnit, 'id' | 'scope' | 'status'>) => ActionResult;
  deleteCustomUnit: (unitId: string) => ActionResult;
  addMoneyAccount: (input: Omit<MoneyAccount, 'id' | 'active'>) => ActionResult;
  recordMoneyInOut: (accountId: string, kind: 'money_in' | 'money_out', amount: number, reference: string) => ActionResult;
  setMoneyAccountBalance: (accountId: string, newBalance: number, reference: string) => ActionResult;
  transferMoney: (fromId: string, toId: string, amount: number, note?: string) => ActionResult;
  addSalesTarget: (input: Omit<SalesTarget, 'id'>) => ActionResult;
  deleteSalesTarget: (targetId: string) => ActionResult;
  upsertMonthlyTargetPlan: (
    input: Omit<MonthlyTargetPlan, 'id' | 'updatedAt'> & { id?: string }
  ) => ActionResult<MonthlyTargetPlan>;
  deleteMonthlyTargetPlan: (planId: string) => ActionResult;
  addExpenseBudget: (input: Omit<ExpenseBudget, 'id'>) => ActionResult;
  upsertMonthlyBudget: (
    input: Omit<MonthlyBudget, 'id' | 'updatedAt'> & { id?: string }
  ) => ActionResult<MonthlyBudget>;
  deleteMonthlyBudget: (budgetId: string) => ActionResult;
  addBusinessCategory: (input: Omit<BusinessCategory, 'id' | 'status'>) => ActionResult;
  updateBusinessCategory: (
    catId: string,
    patch: Partial<Omit<BusinessCategory, 'id'>>
  ) => ActionResult;
  deleteBusinessCategory: (catId: string) => ActionResult;
  openShift: (openingFloat: number) => ActionResult;
  closeShift: (shiftId: string, actualCash: number, bankDepositLogged: number) => ActionResult;
  lockDay: (date: string, notes?: string) => ActionResult;
  updateSettings: (patch: Partial<PosSettings>) => ActionResult;
  resetDemoData: () => void;

  // RBAC: Users, Roles & Invitations
  createRole: (name: string, permissions: ModulePermissionKey[]) => ActionResult<CustomRole>;
  updateRole: (roleId: string, name: string, permissions: ModulePermissionKey[]) => ActionResult;
  duplicateRole: (roleId: string) => ActionResult<CustomRole>;
  deleteRole: (roleId: string) => ActionResult;
  updateMemberRole: (userId: string, roleId: string) => ActionResult;
  toggleMemberActive: (userId: string) => ActionResult;
  inviteMember: (email: string, roleId: string) => ActionResult<UserInvitation>;
  resendInvitation: (invitationId: string) => ActionResult<UserInvitation>;
  revokeInvitation: (invitationId: string) => ActionResult;
  acceptInvitation: (invitationId: string, name: string, password: string) => ActionResult<User>;
}

function extractPersistable(s: PosStore): PosStateData {
  return {
    users: s.users,
    customRoles: s.customRoles,
    invitations: s.invitations,
    shifts: s.shifts,
    products: s.products,
    cylinderUnits: s.cylinderUnits,
    stockMovements: s.stockMovements,
    stockAdjustmentRequests: s.stockAdjustmentRequests,
    customers: s.customers,
    orders: s.orders,
    offlineQueue: s.offlineQueue,
    payments: s.payments,
    trucks: s.trucks,
    gpsLocations: s.gpsLocations,
    deliveries: s.deliveries,
    batches: s.batches,
    callLogs: s.callLogs,
    notifications: s.notifications,
    expenses: s.expenses,
    purchases: s.purchases,
    customUnits: s.customUnits,
    moneyAccounts: s.moneyAccounts,
    moneyMovements: s.moneyMovements,
    salesTargets: s.salesTargets,
    monthlyTargetPlans: s.monthlyTargetPlans,
    expenseBudgets: s.expenseBudgets,
    monthlyBudgets: s.monthlyBudgets,
    businessCategories: s.businessCategories,
    dailyLocks: s.dailyLocks,
    auditLogs: s.auditLogs,
    receiptSeq: s.receiptSeq,
    settings: s.settings,
  };
}

function makeAudit(
  user: User,
  action: string,
  entityType: string,
  details: string,
  entityId?: string
): AuditLog {
  return {
    id: generateId('aud'),
    timestamp: new Date().toISOString(),
    userId: user.id,
    userName: user.name,
    role: user.role,
    action,
    entityType,
    entityId,
    details,
  };
}

function isMoneyAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && Number(value.toFixed(2)) === value;
}

function defaultPaymentAccount(method: PaymentMethod) {
  if (method === 'cash' || method === 'cod') return 'acc_cash';
  if (method === 'bank_transfer' || method === 'card' || method === 'check') return 'acc_bank';
  return 'acc_gcash';
}

// Pending proof reserves the amount against the invoice, but does not credit an account yet.
function paymentStatusFor(total: number, submitted: number, pending: boolean): Order['paymentStatus'] {
  if (submitted < total) return submitted > 0 ? 'partially_paid' : 'unpaid_credit';
  return pending && submitted > 0 ? 'pending_verification' : 'paid';
}

function postVerifiedPayment(state: PosStateData, payment: PaymentRecord, user: User, timestamp: string) {
  const accountId = payment.accountId ?? defaultPaymentAccount(payment.method);
  const account = state.moneyAccounts.find((a) => a.id === accountId);
  if (!account) return null;
  const movement: MoneyMovement = {
    id: generateId('mm'),
    timestamp,
    accountId,
    accountName: account.name,
    movementType: 'payment',
    amount: payment.amount,
    reference: `Payment for receipt #${payment.receiptNumber}`,
    recordedBy: user.name,
  };
  return {
    moneyAccounts: state.moneyAccounts.map((a) =>
      a.id === accountId ? { ...a, balance: Number((a.balance + payment.amount).toFixed(2)) } : a
    ),
    moneyMovements: [movement, ...state.moneyMovements],
  };
}

function validatePayment(input: CreateOrderInput, total: number): string | undefined {
  if (input.asDraft) return;
  if (input.splitPayments) {
    const legs = input.splitPayments;
    if (legs.length < 2 || legs.some((leg) => !isMoneyAmount(leg.amount))) {
      return 'Enter at least two split payments with positive amounts and up to two decimal places.';
    }
    const paidCents = legs.reduce((sum, leg) => sum + Math.round(leg.amount * 100), 0);
    if (input.partialAmountPaid !== undefined || paidCents !== Math.round(total * 100)) {
      return 'Split payments must add up to the grand total.';
    }
    return;
  }

  const partial = input.partialAmountPaid;
  if (partial !== undefined && (!isMoneyAmount(partial) || partial >= total || input.paymentMethod === 'credit')) {
    return 'Enter an initial payment above zero and below the total using a payment method other than credit.';
  }
  if (['bank_transfer', 'e_wallet', 'cod'].includes(input.paymentMethod) && !input.referenceNo?.trim()) {
    return 'Enter the reference number for this payment.';
  }
  const tendered = input.cashTendered ?? 0;
  if (input.paymentMethod === 'cash' && (!Number.isFinite(tendered) || Number(tendered.toFixed(2)) !== tendered || tendered < (partial ?? total))) {
    return 'Enter cash that covers the amount due, with at most two decimal places.';
  }
}

const initialSeed = createSeedState();

export const usePosStore = create<PosStore>((set, get) => {
  const persist = () => {
    savePersistedState(extractPersistable(get()));
  };

  // Save related changes together before updating the UI, including any queue removal.
  const saveTransaction = (changes: Partial<PosStateData>) => {
    if (!savePersistedState({ ...extractPersistable(get()), ...changes })) return false;
    set(changes);
    return true;
  };

  return {
    ...initialSeed,
    hydrated: false,
    currentUser: null,
    isOnline: true,

    hydrate: () => {
      const data = loadPersistedState();
      set({ ...data, hydrated: true });
    },

    loginWithCredentials: (username, password) => {
      const state = get();
      const user = state.users.find(
        (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
      );
      if (!user) {
        return { ok: false, error: 'Invalid username or password.' };
      }
      if (!user.active) {
        return { ok: false, error: 'This account is currently deactivated.' };
      }
      const log = makeAudit(user, 'LOGIN', 'user', `${user.name} (${user.role}) signed in.`, user.id);
      set({ currentUser: user, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: user };
    },

    logout: () => {
      const state = get();
      if (state.currentUser) {
        const log = makeAudit(
          state.currentUser,
          'LOGOUT',
          'user',
          `${state.currentUser.name} signed out.`,
          state.currentUser.id
        );
        set({ currentUser: null, auditLogs: [log, ...state.auditLogs] });
        persist();
      } else {
        set({ currentUser: null });
      }
    },

    resetStaffPassword: (newPassword) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'settings:manage')) {
        return { ok: false, error: 'Only the Owner can reset staff credentials.' };
      }
      if (newPassword.trim().length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }
      const updatedUsers = state.users.map((u) =>
        u.role === 'staff_manager' ? { ...u, password: newPassword.trim() } : u
      );
      const log = makeAudit(user, 'RESET_CREDENTIALS', 'user', 'Owner updated Staff Manager password.');
      set({ users: updatedUsers, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    setOnlineStatus: (online) => {
      set({ isOnline: online });
    },

    createOrder: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'pos:create_order')) {
        return { ok: false, error: 'You do not have permission to create sales orders.' };
      }

      const today = getTodayISO();
      if (state.dailyLocks[today]) {
        return {
          ok: false,
          error: `Records for ${today} are LOCKED by the Owner. New sales cannot be posted.`,
        };
      }

      if (input.items.length === 0) {
        return { ok: false, error: 'Add at least one product to the cart.' };
      }

      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Selected customer not found.' };

      if (input.paymentMethod === 'credit' && customer.creditTerms === 'walk_in') {
        return { ok: false, error: 'Walk-in customers cannot purchase on B2B credit.' };
      }

      const totals = calculateOrderTotals(
        input.items,
        input.discount,
        state.settings.vatRate,
        state.settings.vatEnabled
      );

      const paymentError = validatePayment(input, totals.grandTotal);
      if (paymentError) return { ok: false, error: paymentError };

      const submissionId = input.clientSubmissionId ?? generateId('sub');
      if (hasOrderSubmissionId(submissionId, state.orders)) {
        return { ok: false, error: 'This order was already synchronized.' };
      }
      const existingDraft = input.resumingDraftId
        ? state.orders.find((o) => o.id === input.resumingDraftId && o.status === 'draft')
        : undefined;
      if (input.resumingDraftId && !existingDraft) {
        return { ok: false, error: 'This draft has already been processed or removed.' };
      }
      if (existingDraft && state.offlineQueue.some((item) =>
        item.resumingDraftId === existingDraft.id && item.clientSubmissionId !== submissionId
      )) {
        return { ok: false, error: 'This draft already has a queued change. Sync it before continuing.' };
      }

      if (!state.isOnline) {
        if (state.offlineQueue.some((item) => item.clientSubmissionId === submissionId)) {
          return { ok: false, error: 'This order is already queued.' };
        }
        const queued: OfflineQueuedOrder = {
          ...input,
          clientSubmissionId: submissionId,
          queuedAt: new Date().toISOString(),
          customerName: input.customerNameOverride || customer.name,
          estimatedTotal: totals.grandTotal,
        };
        if (!saveTransaction({ offlineQueue: [queued, ...state.offlineQueue] })) {
          return { ok: false, error: 'Could not save this order offline. Check device storage and retry.' };
        }
        return { ok: true, queuedOffline: true };
      }

      const receiptNumber = existingDraft ? existingDraft.receiptNumber : state.receiptSeq;
      const nowIso = new Date().toISOString();
      const orderId = existingDraft ? existingDraft.id : generateId('ord');

      const isImmediateMethod = (m: PaymentMethod) => m === 'cash' || m === 'card';
      const splitLegs = input.splitPayments && input.splitPayments.length > 0 ? input.splitPayments : null;
      const skipInventoryAndCash = input.asDraft || input.pendingApproval;
      const totalPaidNow = skipInventoryAndCash || (!splitLegs && input.paymentMethod === 'credit')
        ? 0
        : input.partialAmountPaid ?? totals.grandTotal;
      const needsVerification = splitLegs
        ? splitLegs.some((leg) => !isImmediateMethod(leg.method))
        : !isImmediateMethod(input.paymentMethod);
      const paymentStatus = skipInventoryAndCash
        ? 'unpaid_credit'
        : paymentStatusFor(totals.grandTotal, totalPaidNow, needsVerification);

      const orderStatus: Order['status'] = input.asDraft
        ? 'draft'
        : input.pendingApproval
        ? 'pending_approval'
        : 'completed';

      const newOrder: Order = {
        id: orderId,
        clientSubmissionId: submissionId,
        receiptNumber,
        date: today,
        createdAt: nowIso,
        createdBy: user.id,
        customerId: customer.id,
        customerName: input.customerNameOverride?.trim() || customer.name,
        channel: input.channel,
        items: input.items,
        totalItemsSold: totals.totalItemsSold,
        subtotal: totals.subtotal,
        discount: input.discount,
        discountInfo: input.discountInfo,
        vatAmount: totals.vatAmount,
        grandTotal: totals.grandTotal,
        amountPaid: totalPaidNow,
        draftPartialAmount: input.asDraft ? input.partialAmountPaid : undefined,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        splitPayments: splitLegs ?? undefined,
        purchaseOrder: input.purchaseOrder,
        dueDate: input.dueDate ?? input.purchaseOrder?.dueDate,
        status: orderStatus,
        approvalReason: input.approvalReason,
        tripId: input.tripId,
        linkedCallId: input.linkedCallId,
      };

      const newMovements: StockMovement[] = [];
      const updatedProducts = skipInventoryAndCash
        ? state.products
        : state.products.map((prod) => {
            const matchingItems = input.items.filter((i) => i.productId === prod.id);
            if (matchingItems.length === 0 || !prod.trackCylinderSpace) return prod;

            let currentFullQty = prod.currentFullQty;
            let currentEmptyQty = prod.currentEmptyQty;
            let withCustomerQty = prod.withCustomerQty;

            for (const item of matchingItems) {
              if (item.kind === 'cylinder_exchange' || item.kind === 'cylinder_refill') {
                currentFullQty = Math.max(0, currentFullQty - item.quantity);
                currentEmptyQty += item.quantity;
                newMovements.push({
                  id: generateId('mov'),
                  timestamp: nowIso,
                  productId: prod.id,
                  productName: prod.name,
                  movementType: item.kind === 'cylinder_exchange' ? 'sale_exchange' : 'sale_refill',
                  fullDelta: -item.quantity,
                  emptyDelta: item.quantity,
                  source: `Receipt #${receiptNumber}`,
                  referenceId: orderId,
                  recordedBy: user.name,
                });
              } else if (item.kind === 'cylinder_purchase') {
                currentFullQty = Math.max(0, currentFullQty - item.quantity);
                newMovements.push({
                  id: generateId('mov'),
                  timestamp: nowIso,
                  productId: prod.id,
                  productName: prod.name,
                  movementType: 'sale_purchase',
                  fullDelta: -item.quantity,
                  emptyDelta: 0,
                  source: `Receipt #${receiptNumber}`,
                  referenceId: orderId,
                  recordedBy: user.name,
                });
              } else if (item.kind === 'cylinder_rental_deposit') {
                currentFullQty = Math.max(0, currentFullQty - item.quantity);
                withCustomerQty += item.quantity;
                newMovements.push({
                  id: generateId('mov'),
                  timestamp: nowIso,
                  productId: prod.id,
                  productName: prod.name,
                  movementType: 'sale_rental',
                  fullDelta: -item.quantity,
                  emptyDelta: 0,
                  source: `Receipt #${receiptNumber}`,
                  referenceId: orderId,
                  recordedBy: user.name,
                });
              }
            }
            return { ...prod, currentFullQty, currentEmptyQty, withCustomerQty };
          });

      const targetAccountId = input.accountId ?? defaultPaymentAccount(input.paymentMethod);
      let updatedMoneyAccounts = state.moneyAccounts;
      const newMoneyMovs: MoneyMovement[] = [];
      const newPayments = [...state.payments];

      if (!skipInventoryAndCash) {
        if (splitLegs) {
          for (const leg of splitLegs) {
            if (leg.amount <= 0) continue;
            const legAccId = leg.accountId ?? defaultPaymentAccount(leg.method);
            const legAcc = updatedMoneyAccounts.find((a) => a.id === legAccId);
            if (legAcc && isImmediateMethod(leg.method)) {
              updatedMoneyAccounts = updatedMoneyAccounts.map((a) =>
                a.id === legAcc.id ? { ...a, balance: Number((a.balance + leg.amount).toFixed(2)) } : a
              );
              newMoneyMovs.push({
                id: generateId('mm'),
                timestamp: nowIso,
                accountId: legAcc.id,
                accountName: legAcc.name,
                movementType: 'payment',
                amount: leg.amount,
                reference: `Receipt #${receiptNumber} (${leg.method}) · ${newOrder.customerName}`,
                recordedBy: user.name,
              });
            }
            newPayments.unshift({
              id: generateId('pay'),
              orderId,
              receiptNumber,
              customerId: customer.id,
              method: leg.method,
              accountId: legAccId,
              amount: leg.amount,
              referenceNo: leg.referenceNo?.trim() || undefined,
              verificationStatus: isImmediateMethod(leg.method) ? 'verified' : 'pending',
              verifiedBy: isImmediateMethod(leg.method) ? user.id : undefined,
              verifiedAt: isImmediateMethod(leg.method) ? nowIso : undefined,
              createdAt: nowIso,
              createdBy: user.id,
            });
          }
        } else if (totalPaidNow > 0) {
          const acc = updatedMoneyAccounts.find((a) => a.id === targetAccountId);
          if (acc && isImmediateMethod(input.paymentMethod)) {
            updatedMoneyAccounts = updatedMoneyAccounts.map((a) =>
              a.id === acc.id ? { ...a, balance: Number((a.balance + totalPaidNow).toFixed(2)) } : a
            );
            newMoneyMovs.push({
              id: generateId('mm'),
              timestamp: nowIso,
              accountId: acc.id,
              accountName: acc.name,
              movementType: 'payment',
              amount: totalPaidNow,
              reference: `Receipt #${receiptNumber} · ${newOrder.customerName}`,
              recordedBy: user.name,
            });
          }
          newPayments.unshift({
            id: generateId('pay'),
            orderId,
            receiptNumber,
            customerId: customer.id,
            method: input.paymentMethod,
            accountId: targetAccountId,
            amount: totalPaidNow,
            cashTendered: input.cashTendered,
            changeDue:
              input.paymentMethod === 'cash' && input.cashTendered !== undefined
                ? Number(Math.max(0, input.cashTendered - totalPaidNow).toFixed(2))
                : undefined,
            referenceNo: input.referenceNo?.trim() || undefined,
            proofNote: input.proofNote?.trim() || undefined,
            verificationStatus: isImmediateMethod(input.paymentMethod) ? 'verified' : 'pending',
            verifiedBy: isImmediateMethod(input.paymentMethod) ? user.id : undefined,
            verifiedAt: isImmediateMethod(input.paymentMethod) ? nowIso : undefined,
            createdAt: nowIso,
            createdBy: user.id,
          });
        }
      }

      const cashReceived = splitLegs
        ? splitLegs.filter((leg) => leg.method === 'cash').reduce((sum, leg) => sum + leg.amount, 0)
        : input.paymentMethod === 'cash' ? totalPaidNow : 0;
      const updatedShifts = skipInventoryAndCash || !cashReceived
        ? state.shifts
        : state.shifts.map((sh) =>
            sh.status === 'open' && sh.date === today
              ? { ...sh, expectedCash: Number((sh.expectedCash + cashReceived).toFixed(2)) }
              : sh
          );

      const updatedCalls = !skipInventoryAndCash && input.linkedCallId
        ? state.callLogs.map((c) =>
            c.id === input.linkedCallId
              ? { ...c, status: 'converted' as const, linkedOrderId: orderId }
              : c
          )
        : state.callLogs;

      // Automatic Owner notification on confirmed sale
      const itemSummary = input.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ');
      const saleNotif: AppNotification = {
        id: generateId('notif'),
        timestamp: nowIso,
        senderName: user.name,
        senderRole: user.role,
        recipientRole: 'owner',
        type: 'sale',
        title: input.pendingApproval ? `Approval needed for order #${receiptNumber}` : `Sale Confirmed: Receipt #${receiptNumber}`,
        message: `${customer.name}: ${itemSummary} (${state.settings.currencySymbol}${totals.grandTotal.toFixed(2)}, ${paymentStatus.replace('_', ' ')}).`,
        read: user.role === 'owner',
        entityId: orderId,
      };

      const log = makeAudit(
        user,
        'CREATE_ORDER',
        'order',
        `Receipt #${receiptNumber} (${customer.name}): ${totals.totalItemsSold} item(s), Total ${state.settings.currencySymbol}${totals.grandTotal.toFixed(2)} via ${input.paymentMethod}.`,
        orderId
      );

      const nextOrders = existingDraft
        ? state.orders.map((o) => (o.id === existingDraft.id ? newOrder : o))
        : [newOrder, ...state.orders];

      const saved = saveTransaction({
        offlineQueue: state.offlineQueue.filter((item) => item.clientSubmissionId !== submissionId),
        orders: nextOrders,
        payments: newPayments,
        products: updatedProducts,
        stockMovements: [...newMovements, ...state.stockMovements],
        moneyAccounts: updatedMoneyAccounts,
        moneyMovements: [...newMoneyMovs, ...state.moneyMovements],
        shifts: updatedShifts,
        callLogs: updatedCalls,
        notifications: input.asDraft ? state.notifications : [saleNotif, ...state.notifications],
        receiptSeq: existingDraft ? state.receiptSeq : receiptNumber + 1,
        auditLogs: [log, ...state.auditLogs],
      });
      if (!saved) return { ok: false, error: 'Could not save this order. Check device storage and retry.' };
      return { ok: true, data: newOrder };
    },

    approvePendingOrder: (orderId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can approve pending credit or discount orders.' };
      }
      const target = state.orders.find((o) => o.id === orderId && o.status === 'pending_approval');
      if (!target) return { ok: false, error: 'Pending approval order not found.' };
      const nowIso = new Date().toISOString();

      const updatedProducts = state.products.map((prod) => {
        const matchingItems = target.items.filter((i) => i.productId === prod.id);
        if (matchingItems.length === 0 || !prod.trackCylinderSpace) return prod;
        let currentFullQty = prod.currentFullQty;
        let currentEmptyQty = prod.currentEmptyQty;
        let withCustomerQty = prod.withCustomerQty;
        for (const item of matchingItems) {
          if (item.kind === 'cylinder_exchange' || item.kind === 'cylinder_refill') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
            currentEmptyQty += item.quantity;
          } else if (item.kind === 'cylinder_purchase') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
          } else if (item.kind === 'cylinder_rental_deposit') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
            withCustomerQty += item.quantity;
          }
        }
        return { ...prod, currentFullQty, currentEmptyQty, withCustomerQty };
      });

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'completed' as const,
              approvedBy: user.name,
              discountInfo: o.discountInfo ? { ...o.discountInfo, approvedBy: user.name } : undefined,
            }
          : o
      );
      const log = makeAudit(
        user,
        'APPROVE_ORDER',
        'order',
        `Approved pending order #${target.receiptNumber} (${target.customerName}, ${state.settings.currencySymbol}${target.grandTotal.toFixed(2)}).`,
        orderId
      );
      const notif: AppNotification = {
        id: generateId('ntf'),
        timestamp: nowIso,
        senderName: user.name,
        senderRole: user.role,
        recipientRole: 'staff_manager',
        type: 'owner_notice',
        title: `Order #${target.receiptNumber} Approved`,
        message: `Owner approved ${target.customerName} (${state.settings.currencySymbol}${target.grandTotal.toFixed(2)}).`,
        read: false,
        entityId: orderId,
      };
      set({
        orders: updatedOrders,
        products: updatedProducts,
        notifications: [notif, ...state.notifications],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    rejectPendingOrder: (orderId, reason) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can reject pending orders.' };
      }
      const target = state.orders.find((o) => o.id === orderId && o.status === 'pending_approval');
      if (!target) return { ok: false, error: 'Pending order not found.' };
      if (!reason.trim()) return { ok: false, error: 'Enter a reason for rejecting this order.' };
      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? { ...o, status: 'voided' as const, voidOrRefundReason: reason.trim() }
          : o
      );
      const log = makeAudit(
        user,
        'REJECT_ORDER',
        'order',
        `Rejected pending order #${target.receiptNumber}: ${reason.trim()}.`,
        orderId
      );
      const saved = saveTransaction({ orders: updatedOrders, auditLogs: [log, ...state.auditLogs] });
      return saved ? { ok: true } : { ok: false, error: 'Could not save changes. Check device storage and retry.' };
    },

    addCylinderUnit: (unit) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can register serialized cylinders.' };
      }
      const serial = unit.serialNo.trim().toUpperCase();
      if (!serial) return { ok: false, error: 'Serial / QR code is required.' };
      if (state.cylinderUnits.some((c) => c.serialNo.toUpperCase() === serial)) {
        return { ok: false, error: `Cylinder serial "${serial}" already exists.` };
      }
      const created: CylinderUnit = { ...unit, id: generateId('cyl'), serialNo: serial };
      const log = makeAudit(
        user,
        'ADD_CYLINDER_UNIT',
        'cylinder',
        `Registered cylinder ${serial} (${created.productName} ${created.cylinderSize}, status: ${created.status}).`,
        created.id
      );
      set({
        cylinderUnits: [created, ...state.cylinderUnits],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: created };
    },

    updateCylinderUnit: (unitId, patch) => {
      const state = get();
      const user = state.currentUser;
      if (!user) return { ok: false, error: 'Unauthorized.' };
      const target = state.cylinderUnits.find((c) => c.id === unitId);
      if (!target) return { ok: false, error: 'Cylinder record not found.' };
      const updated = state.cylinderUnits.map((c) => (c.id === unitId ? { ...c, ...patch } : c));
      const log = makeAudit(
        user,
        'UPDATE_CYLINDER_UNIT',
        'cylinder',
        `Updated cylinder ${target.serialNo} (status: ${patch.status ?? target.status}).`,
        unitId
      );
      set({ cylinderUnits: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    deleteCylinderUnit: (unitId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can delete cylinder records.' };
      }
      set({ cylinderUnits: state.cylinderUnits.filter((c) => c.id !== unitId) });
      persist();
      return { ok: true };
    },

    updateDeliveryStatus: (tripId, status) => {
      const state = get();
      const user = state.currentUser;
      if (!user) return { ok: false, error: 'Unauthorized.' };
      const trip = state.deliveries.find((d) => d.id === tripId);
      if (!trip) return { ok: false, error: 'Delivery trip not found.' };
      if (status === 'reconciled' || trip.status === 'reconciled') {
        return { ok: false, error: 'Only the return review can finalize a trip. Finalized trips are locked.' };
      }
      if (trip.status === status) return { ok: true };
      const updated = state.deliveries.map((d) => (d.id === tripId ? { ...d, status } : d));
      const notifs = [...state.notifications];
      if (status === 'completed') {
        notifs.unshift({
          id: generateId('ntf'),
          timestamp: new Date().toISOString(),
          senderName: user.name,
          senderRole: user.role,
          recipientRole: 'owner',
          type: 'gps_alert',
          title: `Delivery Completed: ${trip.truckPlate}`,
          message: `Trip to ${trip.destinationName} marked completed by ${user.name}. Return counts await review.`,
          read: false,
          entityId: tripId,
        });
      }
      const log = makeAudit(
        user,
        'UPDATE_DELIVERY_STATUS',
        'delivery',
        `Changed delivery trip ${trip.truckPlate} (${trip.destinationName}) status to ${status}.`,
        tripId
      );
      const saved = saveTransaction({ deliveries: updated, notifications: notifs, auditLogs: [log, ...state.auditLogs] });
      return saved ? { ok: true } : { ok: false, error: 'Could not save changes. Check device storage and retry.' };
    },

    syncOfflineQueue: () => {
      const state = get();
      if (!state.isOnline) {
        return { ok: false, error: 'Cannot synchronize while offline. Reconnect first.' };
      }
      let syncedCount = 0;
      let skippedDuplicates = 0;
      let firstError: string | undefined;
      for (const item of [...state.offlineQueue].reverse()) {
        const current = get();
        if (hasOrderSubmissionId(item.clientSubmissionId, current.orders)) {
          const remaining = current.offlineQueue.filter((q) => q.clientSubmissionId !== item.clientSubmissionId);
          if (!saveTransaction({ offlineQueue: remaining })) {
            firstError ??= 'Check device storage.';
            break;
          }
          skippedDuplicates++;
          continue;
        }
        const result = current.createOrder(item);
        if (result.ok && !result.queuedOffline) syncedCount++;
        else firstError ??= result.error ?? 'Could not sync order.';
      }

      const data = { syncedCount, skippedDuplicates };
      const pending = get().offlineQueue.length;
      if (pending) {
        return { ok: false, data, error: `${pending} still queued for retry. ${firstError}` };
      }
      return { ok: true, data };
    },

    voidOrRefundOrder: (orderId, mode, reason) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'pos:void_refund')) {
        return { ok: false, error: 'Only the Owner can approve voids or refunds.' };
      }
      if (!reason.trim()) return { ok: false, error: 'Provide a reason for the void or refund.' };

      const target = state.orders.find((o) => o.id === orderId);
      if (!target || target.status !== 'completed') {
        return { ok: false, error: 'Order not found or already voided/refunded.' };
      }

      const nowIso = new Date().toISOString();
      const restoreMovements: StockMovement[] = [];
      const updatedProducts = state.products.map((prod) => {
        const matchingItems = target.items.filter((i) => i.productId === prod.id);
        if (matchingItems.length === 0 || !prod.trackCylinderSpace) return prod;
        let currentFullQty = prod.currentFullQty;
        let currentEmptyQty = prod.currentEmptyQty;
        let withCustomerQty = prod.withCustomerQty;

        for (const item of matchingItems) {
          if (item.kind === 'cylinder_exchange' || item.kind === 'cylinder_refill') {
            currentFullQty += item.quantity;
            currentEmptyQty = Math.max(0, currentEmptyQty - item.quantity);
            restoreMovements.push({
              id: generateId('mov'),
              timestamp: nowIso,
              productId: prod.id,
              productName: prod.name,
              movementType: 'void_restore',
              fullDelta: item.quantity,
              emptyDelta: -item.quantity,
              source: `${mode.toUpperCase()} #${target.receiptNumber}`,
              referenceId: orderId,
              recordedBy: user.name,
            });
          } else if (item.kind === 'cylinder_purchase') {
            currentFullQty += item.quantity;
          } else if (item.kind === 'cylinder_rental_deposit') {
            currentFullQty += item.quantity;
            withCustomerQty = Math.max(0, withCustomerQty - item.quantity);
          }
        }
        return { ...prod, currentFullQty, currentEmptyQty, withCustomerQty };
      });

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? { ...o, status: mode, voidOrRefundReason: reason.trim(), approvedBy: user.name }
          : o
      );

      const log = makeAudit(
        user,
        mode === 'voided' ? 'VOID_ORDER' : 'REFUND_ORDER',
        'order',
        `${mode.toUpperCase()} Receipt #${target.receiptNumber}. Reason: ${reason.trim()}`,
        orderId
      );

      set({
        orders: updatedOrders,
        products: updatedProducts,
        stockMovements: [...restoreMovements, ...state.stockMovements],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    addProduct: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can add product master records.' };
      }
      if (!input.name.trim()) return { ok: false, error: 'Product name is required.' };

      const created: Product = {
        ...input,
        id: generateId('prod'),
        status: 'active',
        name: input.name.trim(),
        sku: input.sku.trim().toUpperCase() || `SKU-${Date.now().toString(36).toUpperCase()}`,
        unitLabel: input.unitLabel.trim() || 'Unit',
      };
      const log = makeAudit(
        user,
        'ADD_PRODUCT',
        'product',
        `Added product ${created.name} (${created.sku}), Price ${state.settings.currencySymbol}${created.sellPrice.toFixed(2)}.`,
        created.id
      );
      set({ products: [...state.products, created], auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: created };
    },

    updateProduct: (productId, patch, reason) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can edit product settings, prices, or stock directly.' };
      }
      const existing = state.products.find((p) => p.id === productId);
      if (!existing) return { ok: false, error: 'Product not found.' };

      const updated = state.products.map((p) => (p.id === productId ? { ...p, ...patch } : p));
      const next = updated.find((p) => p.id === productId)!;

      const movements = [...state.stockMovements];
      if (
        next.currentFullQty !== existing.currentFullQty ||
        next.currentEmptyQty !== existing.currentEmptyQty
      ) {
        movements.unshift({
          id: generateId('mov'),
          timestamp: new Date().toISOString(),
          productId,
          productName: next.name,
          movementType: 'owner_adjustment',
          fullDelta: next.currentFullQty - existing.currentFullQty,
          emptyDelta: next.currentEmptyQty - existing.currentEmptyQty,
          source: reason || 'Owner manual adjustment',
          recordedBy: user.name,
        });
      }

      const log = makeAudit(
        user,
        'UPDATE_PRODUCT',
        'product',
        `Updated ${existing.name}: Full ${existing.currentFullQty}->${next.currentFullQty}, Empty ${existing.currentEmptyQty}->${next.currentEmptyQty}, Price ${existing.sellPrice}->${next.sellPrice}. Note: ${reason || 'Owner edit'}`,
        productId
      );

      set({
        products: updated,
        stockMovements: movements,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    archiveOrDeleteProduct: (productId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can archive or delete products.' };
      }
      const prod = state.products.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Product not found.' };

      const referenced = isProductReferencedInOrders(productId, state.orders);
      if (referenced) {
        const updated = state.products.map((p) =>
          p.id === productId ? { ...p, status: 'archived' as const } : p
        );
        const log = makeAudit(
          user,
          'ARCHIVE_PRODUCT',
          'product',
          `Archived ${prod.name} (preserved because it is referenced in sales history).`,
          productId
        );
        set({ products: updated, auditLogs: [log, ...state.auditLogs] });
        persist();
        return { ok: true, data: { archived: true } };
      }

      const updated = state.products.filter((p) => p.id !== productId);
      const log = makeAudit(user, 'DELETE_PRODUCT', 'product', `Deleted unused product ${prod.name}.`, productId);
      set({ products: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: { archived: false } };
    },

    submitStockAdjustmentRequest: ({ productId, proposedFullQty, proposedEmptyQty, reason }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'spaces:request_adjustment')) {
        return { ok: false, error: 'Permission denied.' };
      }
      const prod = state.products.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Product not found.' };
      if (!reason.trim()) return { ok: false, error: 'Provide a reason for the count adjustment request.' };

      const nowIso = new Date().toISOString();
      const req: StockAdjustmentRequest = {
        id: generateId('adj'),
        productId,
        productName: prod.name,
        requestedBy: user.name,
        requestedAt: nowIso,
        currentFullQty: prod.currentFullQty,
        proposedFullQty,
        currentEmptyQty: prod.currentEmptyQty,
        proposedEmptyQty,
        reason: reason.trim(),
        status: 'pending',
      };

      const notif: AppNotification = {
        id: generateId('notif'),
        timestamp: nowIso,
        senderName: user.name,
        senderRole: user.role,
        recipientRole: 'owner',
        type: 'adjustment_request',
        title: `Stock Count Request: ${prod.name}`,
        message: `${user.name} requested Full ${prod.currentFullQty}->${proposedFullQty}, Empty ${prod.currentEmptyQty}->${proposedEmptyQty}. Reason: ${reason.trim()}`,
        read: false,
        entityId: req.id,
      };

      const log = makeAudit(
        user,
        'REQUEST_STOCK_ADJUSTMENT',
        'stock_adjustment',
        `Requested adjustment for ${prod.name}: Full ${proposedFullQty}, Empty ${proposedEmptyQty}.`,
        req.id
      );

      set({
        stockAdjustmentRequests: [req, ...state.stockAdjustmentRequests],
        notifications: [notif, ...state.notifications],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    reviewStockAdjustmentRequest: (requestId, decision) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'spaces:approve_adjustments')) {
        return { ok: false, error: 'Only the Owner can approve or reject stock adjustment requests.' };
      }
      const req = state.stockAdjustmentRequests.find((r) => r.id === requestId);
      if (!req || req.status !== 'pending') {
        return { ok: false, error: 'Pending request not found.' };
      }

      const nowIso = new Date().toISOString();
      let updatedProducts = state.products;
      const movements = [...state.stockMovements];

      if (decision === 'approved') {
        updatedProducts = state.products.map((p) => {
          if (p.id !== req.productId) return p;
          movements.unshift({
            id: generateId('mov'),
            timestamp: nowIso,
            productId: p.id,
            productName: p.name,
            movementType: 'owner_adjustment',
            fullDelta: req.proposedFullQty - p.currentFullQty,
            emptyDelta: req.proposedEmptyQty - p.currentEmptyQty,
            source: `Approved Staff Request (${req.reason})`,
            referenceId: req.id,
            recordedBy: user.name,
          });
          return {
            ...p,
            currentFullQty: req.proposedFullQty,
            currentEmptyQty: req.proposedEmptyQty,
          };
        });
      }

      const updatedReqs = state.stockAdjustmentRequests.map((r) =>
        r.id === requestId
          ? { ...r, status: decision, reviewedBy: user.name, reviewedAt: nowIso }
          : r
      );

      const notif: AppNotification = {
        id: generateId('notif'),
        timestamp: nowIso,
        senderName: user.name,
        senderRole: 'owner',
        recipientRole: 'staff_manager',
        type: 'owner_notice',
        title: `Stock Request ${decision.toUpperCase()}: ${req.productName}`,
        message: `Owner ${decision} your count adjustment for ${req.productName} (Full ${req.proposedFullQty}, Empty ${req.proposedEmptyQty}).`,
        read: false,
        entityId: req.id,
      };

      const log = makeAudit(
        user,
        decision === 'approved' ? 'APPROVE_STOCK_ADJUSTMENT' : 'REJECT_STOCK_ADJUSTMENT',
        'stock_adjustment',
        `${decision.toUpperCase()} stock request for ${req.productName}.`,
        req.id
      );

      set({
        products: updatedProducts,
        stockMovements: movements,
        stockAdjustmentRequests: updatedReqs,
        notifications: [notif, ...state.notifications],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    logRefillBatch: ({ productId, quantityRefilled, batchLotNo, hydroTestExpiry, supplier }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'spaces:log_refill_batch')) {
        return { ok: false, error: 'Only the Owner can log refill batches.' };
      }
      if (quantityRefilled <= 0) return { ok: false, error: 'Refill quantity must be greater than zero.' };
      const prod = state.products.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Product not found.' };

      const nowIso = new Date().toISOString();
      const updatedProducts = state.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              currentFullQty: p.currentFullQty + quantityRefilled,
              currentEmptyQty: Math.max(0, p.currentEmptyQty - quantityRefilled),
            }
          : p
      );

      const batch: MedicalBatchNote = {
        id: generateId('batch'),
        date: getTodayISO(),
        productId,
        productName: prod.name,
        quantityRefilled,
        batchLotNo: batchLotNo.trim() || 'N/A',
        hydroTestExpiry,
        supplier: supplier.trim() || 'Gas Refill Plant',
        recordedBy: user.name,
        createdAt: nowIso,
      };

      const mov: StockMovement = {
        id: generateId('mov'),
        timestamp: nowIso,
        productId,
        productName: prod.name,
        movementType: 'refill_batch',
        fullDelta: quantityRefilled,
        emptyDelta: -Math.min(prod.currentEmptyQty, quantityRefilled),
        source: `Refill Batch ${batch.batchLotNo}`,
        referenceId: batch.id,
        recordedBy: user.name,
      };

      const log = makeAudit(
        user,
        'LOG_REFILL_BATCH',
        'batch',
        `Refilled ${quantityRefilled}x ${prod.name} (Lot: ${batch.batchLotNo}).`,
        batch.id
      );

      set({
        products: updatedProducts,
        batches: [batch, ...state.batches],
        stockMovements: [mov, ...state.stockMovements],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    dispatchDeliveryTrip: ({ truckId, destinationName, destinationLat, destinationLng, loadedFull }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'delivery:dispatch')) {
        return { ok: false, error: 'Only the Owner can create and dispatch delivery trips.' };
      }
      const truck = state.trucks.find((t) => t.id === truckId);
      if (!truck) return { ok: false, error: 'Truck not found.' };

      const cleanLoad: Record<string, number> = {};
      let totalLoaded = 0;
      for (const [pid, qty] of Object.entries(loadedFull)) {
        if (qty > 0) {
          cleanLoad[pid] = qty;
          totalLoaded += qty;
        }
      }
      if (totalLoaded === 0) return { ok: false, error: 'Enter at least one cylinder to load.' };

      const nowIso = new Date().toISOString();
      const newMovs: StockMovement[] = [];
      const updatedProducts = state.products.map((p) => {
        const qty = cleanLoad[p.id] ?? 0;
        if (qty <= 0 || !p.trackCylinderSpace) return p;
        newMovs.push({
          id: generateId('mov'),
          timestamp: nowIso,
          productId: p.id,
          productName: p.name,
          movementType: 'truck_load',
          fullDelta: -qty,
          emptyDelta: 0,
          source: `Dispatch ${truck.plateNumber}`,
          recordedBy: user.name,
        });
        return {
          ...p,
          currentFullQty: Math.max(0, p.currentFullQty - qty),
          onTruckQty: p.onTruckQty + qty,
        };
      });

      const trip: DeliveryTrip = {
        id: generateId('trip'),
        date: getTodayISO(),
        truckId: truck.id,
        truckPlate: truck.plateNumber,
        driverName: truck.driverLabel,
        destinationName: destinationName.trim() || 'Assigned Delivery Route',
        destinationLat,
        destinationLng,
        loadedFull: cleanLoad,
        stops: [],
        status: 'in_transit',
        createdAt: nowIso,
        createdBy: user.id,
      };

      const log = makeAudit(
        user,
        'DISPATCH_DELIVERY',
        'delivery_trip',
        `Dispatched ${truck.plateNumber} to ${trip.destinationName} with ${totalLoaded} full cylinders.`,
        trip.id
      );

      set({
        products: updatedProducts,
        stockMovements: [...newMovs, ...state.stockMovements],
        deliveries: [trip, ...state.deliveries],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: trip };
    },

    recordDeliveryStop: (tripId, input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'delivery:record_counts')) {
        return { ok: false, error: 'Permission denied to record delivery stops.' };
      }
      const trip = state.deliveries.find((t) => t.id === tripId);
      if (!trip || ['reconciled', 'completed', 'cancelled'].includes(trip.status)) {
        return { ok: false, error: 'Active delivery trip not found.' };
      }
      if (
        (input.paymentMethod === 'cod' ||
          input.paymentMethod === 'bank_transfer' ||
          input.paymentMethod === 'e_wallet') &&
        !input.paymentRef?.trim()
      ) {
        return { ok: false, error: 'Payment proof / reference number is required.' };
      }

      const stop: DeliveryStop = {
        ...input,
        id: generateId('stop'),
        recordedAt: new Date().toISOString(),
        recordedBy: user.id,
      };

      const updatedDeliveries = state.deliveries.map((t) =>
        t.id === tripId ? { ...t, stops: [...t.stops, stop] } : t
      );

      const log = makeAudit(
        user,
        'RECORD_DELIVERY_STOP',
        'delivery_trip',
        `Recorded stop at ${input.customerName} on trip ${trip.truckPlate}.`,
        tripId
      );

      set({ deliveries: updatedDeliveries, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    reconcileTrip: (tripId, returnedFullActual, returnedEmptyActual) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'delivery:reconcile')) {
        return { ok: false, error: 'Only the Owner can finalize and reconcile truck returns.' };
      }
      const trip = state.deliveries.find((t) => t.id === tripId);
      if (!trip || trip.status === 'reconciled') {
        return { ok: false, error: 'Open trip not found.' };
      }

      const rows = reconcileDeliveryTrip(trip, state.products);
      const validCount = (value: number) => Number.isSafeInteger(value) && value >= 0;
      const completeCounts = (counts: Record<string, number>) =>
        Object.keys(counts).length === rows.length && rows.every((row) => validCount(counts[row.productId]));
      if (!rows.length || !completeCounts(returnedFullActual) || !completeCounts(returnedEmptyActual)) {
        return { ok: false, error: 'Enter whole, non-negative full and empty counts for every product.' };
      }

      const nowIso = new Date().toISOString();
      const newMovs: StockMovement[] = [];
      const updatedProducts = state.products.map((p) => {
        if (!p.trackCylinderSpace) return p;
        const loaded = trip.loadedFull[p.id] ?? 0;
        const retFull = returnedFullActual[p.id] ?? 0;
        const retEmpty = returnedEmptyActual[p.id] ?? 0;
        const deliv = trip.stops.reduce((s, st) => s + (st.deliveredFull[p.id] ?? 0), 0);
        const picked = trip.stops.reduce((s, st) => s + (st.pickedUpEmpty[p.id] ?? 0), 0);
        if (loaded === 0 && retFull === 0 && retEmpty === 0 && deliv === 0) return p;

        if (retFull > 0 || retEmpty > 0) {
          newMovs.push({
            id: generateId('mov'),
            timestamp: nowIso,
            productId: p.id,
            productName: p.name,
            movementType: 'truck_return',
            fullDelta: retFull,
            emptyDelta: retEmpty,
            source: `Truck Return ${trip.truckPlate}`,
            referenceId: tripId,
            recordedBy: user.name,
          });
        }

        const netLeftWithCustomers = Math.max(0, deliv - picked);
        return {
          ...p,
          currentFullQty: p.currentFullQty + retFull,
          currentEmptyQty: p.currentEmptyQty + retEmpty,
          onTruckQty: Math.max(0, p.onTruckQty - loaded),
          withCustomerQty: p.withCustomerQty + netLeftWithCustomers,
        };
      });

      const updatedDeliveries = state.deliveries.map((t) =>
        t.id === tripId
          ? {
              ...t,
              returnedFullActual,
              returnedEmptyActual,
              status: 'reconciled' as const,
              reconciledAt: nowIso,
              reconciledBy: user.name,
            }
          : t
      );

      const log = makeAudit(
        user,
        'RECONCILE_TRIP',
        'delivery_trip',
        `Reconciled truck ${trip.truckPlate} returns without double-deducting inventory.`,
        tripId
      );

      const saved = saveTransaction({
        products: updatedProducts,
        stockMovements: [...newMovs, ...state.stockMovements],
        deliveries: updatedDeliveries,
        auditLogs: [log, ...state.auditLogs],
      });
      if (!saved) return { ok: false, error: 'Could not save return counts. Check device storage and retry.' };
      return { ok: true };
    },

    simulateTruckGpsMove: (truckId) => {
      const state = get();
      const history = state.gpsLocations.filter((g) => g.truckId === truckId);
      const last = history[history.length - 1];
      const activeTrip = state.deliveries.find((d) => d.truckId === truckId && !['completed', 'reconciled', 'cancelled'].includes(d.status));
      const targetLat = activeTrip?.destinationLat ?? 14.5868;
      const targetLng = activeTrip?.destinationLng ?? 121.0742;

      const curLat = last?.lat ?? 14.6185;
      const curLng = last?.lng ?? 121.0321;
      const nextLat = Number((curLat + (targetLat - curLat) * 0.35).toFixed(5));
      const nextLng = Number((curLng + (targetLng - curLng) * 0.35).toFixed(5));

      const ping: GpsLocation = {
        id: generateId('gps'),
        truckId,
        lat: nextLat,
        lng: nextLng,
        speedKph: Math.floor(24 + Math.random() * 18),
        headingLabel: activeTrip
          ? `En route to ${activeTrip.destinationName}`
          : 'Returning to Main Depot',
        timestamp: new Date().toISOString(),
      };

      set({ gpsLocations: [...state.gpsLocations, ping] });
      persist();
    },

    setTruckGpsStaleDemo: (truckId, minutesAgo) => {
      const state = get();
      const history = state.gpsLocations.filter((g) => g.truckId === truckId);
      const last = history[history.length - 1];
      if (!last) return;
      const fakeTime = new Date(Date.now() - minutesAgo * 60000).toISOString();
      const updated = state.gpsLocations.map((g) =>
        g.id === last.id ? { ...g, timestamp: fakeTime } : g
      );
      set({ gpsLocations: updated });
      persist();
    },

    logCall: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'calls:manage')) {
        return { ok: false, error: 'Permission denied.' };
      }
      const created: CallLog = {
        ...input,
        id: generateId('call'),
        timestamp: new Date().toISOString(),
        handledBy: input.status === 'missed' ? 'Missed Call' : user.name,
      };
      const log = makeAudit(
        user,
        'LOG_CALL',
        'call_log',
        `${created.status.toUpperCase()} call from ${created.callerName} (${created.phone}): ${created.requestedItems}`,
        created.id
      );
      set({ callLogs: [created, ...state.callLogs], auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: created };
    },

    updateCallStatus: (callId, status, linkedOrderId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'calls:manage')) {
        return { ok: false, error: 'Permission denied.' };
      }
      const updated = state.callLogs.map((c) =>
        c.id === callId
          ? {
              ...c,
              status,
              handledBy: status === 'missed' ? c.handledBy : user.name,
              linkedOrderId: linkedOrderId ?? c.linkedOrderId,
            }
          : c
      );
      set({ callLogs: updated });
      persist();
      return { ok: true };
    },

    sendOwnerNotice: (title, message) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'notifications:send_staff')) {
        return { ok: false, error: 'Only the Owner can send notices to the Staff POS.' };
      }
      if (!title.trim() || !message.trim()) {
        return { ok: false, error: 'Title and message are required.' };
      }
      const notif: AppNotification = {
        id: generateId('notif'),
        timestamp: new Date().toISOString(),
        senderName: user.name,
        senderRole: 'owner',
        recipientRole: 'staff_manager',
        type: 'owner_notice',
        title: title.trim(),
        message: message.trim(),
        read: false,
      };
      const log = makeAudit(user, 'SEND_NOTICE', 'notification', `Sent notice to Staff POS: "${title.trim()}"`, notif.id);
      set({
        notifications: [notif, ...state.notifications],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    markNotificationRead: (notificationId) => {
      const state = get();
      set({
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
      });
      persist();
    },

    markAllNotificationsRead: () => {
      const state = get();
      const role = state.currentUser?.role;
      if (!role) return;
      set({
        notifications: state.notifications.map((n) =>
          n.recipientRole === role || n.recipientRole === 'all' ? { ...n, read: true } : n
        ),
      });
      persist();
    },

    verifyPayment: (paymentId, decision) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'payments:verify')) {
        return { ok: false, error: 'Only the Owner can verify payment proofs.' };
      }
      const target = state.payments.find((p) => p.id === paymentId);
      if (!target) return { ok: false, error: 'Payment record not found.' };
      if (target.verificationStatus !== 'pending') return { ok: false, error: 'Payment already reviewed.' };
      const order = state.orders.find((o) => o.id === target.orderId && o.status === 'completed');
      if (!order) return { ok: false, error: 'No active invoice for this payment.' };

      const nowIso = new Date().toISOString();
      const updatedPayments = state.payments.map((p) =>
        p.id === paymentId
          ? { ...p, verificationStatus: decision, verifiedBy: user.name, verifiedAt: nowIso }
          : p
      );
      const submitted = decision === 'verified'
        ? order.amountPaid
        : Math.max(0, Number((order.amountPaid - target.amount).toFixed(2)));
      const pending = updatedPayments.some((p) => p.orderId === order.id && p.verificationStatus === 'pending');
      const paymentStatus = paymentStatusFor(order.grandTotal, submitted, pending);
      const updatedOrders = state.orders.map((o) =>
        o.id === order.id ? { ...o, amountPaid: submitted, paymentStatus } : o
      );
      const funds = decision === 'verified' ? postVerifiedPayment(state, target, user, nowIso) : {};
      if (!funds) return { ok: false, error: 'Payment account not found.' };

      const log = makeAudit(
        user,
        decision === 'verified' ? 'VERIFY_PAYMENT' : 'REJECT_PAYMENT',
        'payment',
        `${decision.toUpperCase()} payment for Receipt #${target.receiptNumber}.`,
        paymentId
      );

      const saved = saveTransaction({
        ...funds,
        payments: updatedPayments,
        orders: updatedOrders,
        auditLogs: [log, ...state.auditLogs],
      });
      return saved ? { ok: true } : { ok: false, error: 'Could not save verification. Check device storage and retry.' };
    },

    settleCreditOrder: ({ orderId, method, amount, referenceNo, proofNote }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'payments:verify')) {
        return { ok: false, error: 'Only the Owner can settle B2B credit invoices.' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };

      const remainingBefore = Math.max(0, Number((order.grandTotal - (order.amountPaid ?? 0)).toFixed(2)));
      if (order.status !== 'completed' || remainingBefore <= 0) {
        return { ok: false, error: 'This invoice has no outstanding balance.' };
      }
      if (!isMoneyAmount(amount) || amount > remainingBefore) {
        return { ok: false, error: 'Enter a positive payment up to the outstanding balance, with at most two decimal places.' };
      }
      const payAmt = amount;

      const nowIso = new Date().toISOString();
      const isImmediate = method === 'cash' || method === 'card';
      const newPaidTotal = Number(((order.amountPaid ?? 0) + payAmt).toFixed(2));
      const fullySettled = payAmt === remainingBefore;

      const newPay: PaymentRecord = {
        id: generateId('pay'),
        orderId: order.id,
        receiptNumber: order.receiptNumber,
        customerId: order.customerId,
        method,
        accountId: defaultPaymentAccount(method),
        amount: payAmt,
        referenceNo: referenceNo?.trim() || undefined,
        proofNote: proofNote?.trim() || (fullySettled ? 'Full B2B statement settlement' : 'Partial credit payment'),
        verificationStatus: isImmediate ? 'verified' : 'pending',
        verifiedBy: isImmediate ? user.name : undefined,
        verifiedAt: isImmediate ? nowIso : undefined,
        createdAt: nowIso,
        createdBy: user.id,
      };

      const pending = !isImmediate || state.payments.some((p) =>
        p.orderId === order.id && p.verificationStatus === 'pending'
      );
      const nextStatus = paymentStatusFor(order.grandTotal, newPaidTotal, pending);

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? { ...o, amountPaid: newPaidTotal, paymentStatus: nextStatus }
          : o
      );

      const funds = isImmediate ? postVerifiedPayment(state, newPay, user, nowIso) : {};
      if (!funds) return { ok: false, error: 'Payment account not found.' };

      const log = makeAudit(
        user,
        'SETTLE_B2B_CREDIT',
        'order',
        `Recorded ${fullySettled ? 'full' : 'partial'} AR payment (${state.settings.currencySymbol}${payAmt.toFixed(2)}) for Receipt #${order.receiptNumber}.`,
        orderId
      );

      const saved = saveTransaction({
        ...funds,
        payments: [newPay, ...state.payments],
        orders: updatedOrders,
        auditLogs: [log, ...state.auditLogs],
      });
      return saved ? { ok: true } : { ok: false, error: 'Could not save payment. Check device storage and retry.' };
    },

    addCustomer: (customer) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'b2b:manage_terms')) {
        return { ok: false, error: 'Only the Owner can create B2B credit accounts.' };
      }
      const created: Customer = { ...customer, id: generateId('cust') };
      const log = makeAudit(user, 'ADD_CUSTOMER', 'customer', `Added B2B customer ${created.name}.`, created.id);
      set({ customers: [...state.customers, created], auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: created };
    },

    updateCustomer: (customerId, patch) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'b2b:manage_terms')) {
        return { ok: false, error: 'Only the Owner can modify B2B credit terms or custom prices.' };
      }
      const updated = state.customers.map((c) => (c.id === customerId ? { ...c, ...patch } : c));
      const log = makeAudit(user, 'UPDATE_CUSTOMER', 'customer', `Updated B2B profile for ${customerId}.`, customerId);
      set({ customers: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    addExpense: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can record operating expenses.' };
      }
      if (state.dailyLocks[input.date]) {
        return { ok: false, error: `Date ${input.date} is locked.` };
      }
      const exp: DailyExpense = {
        ...input,
        id: generateId('exp'),
        recordedBy: user.name,
        createdAt: new Date().toISOString(),
      };
      const paidNow =
        input.paymentStatus === 'paid'
          ? exp.amount
          : input.paymentStatus === 'partially_paid'
          ? Math.min(exp.amount, Math.max(0, input.amountPaid ?? 0))
          : 0;
      const expWithPaid: DailyExpense = { ...exp, amountPaid: paidNow };
      const log = makeAudit(
        user,
        'ADD_EXPENSE',
        'expense',
        `Recorded ${exp.categoryName ?? exp.category} expense (${state.settings.currencySymbol}${exp.amount.toFixed(2)}): ${exp.description}`,
        exp.id
      );
      const updatedAccounts =
        paidNow > 0 && input.accountId
          ? state.moneyAccounts.map((a) =>
              a.id === input.accountId ? { ...a, balance: Number((a.balance - paidNow).toFixed(2)) } : a
            )
          : state.moneyAccounts;

      const expAcc = state.moneyAccounts.find((a) => a.id === input.accountId);
      const expMovs: MoneyMovement[] =
        paidNow > 0 && expAcc
          ? [
              {
                id: generateId('mm'),
                timestamp: exp.createdAt,
                accountId: expAcc.id,
                accountName: expAcc.name,
                movementType: 'money_out',
                amount: -paidNow,
                reference: `Expense: ${exp.description}`,
                recordedBy: user.name,
              },
            ]
          : [];

      set({
        expenses: [expWithPaid, ...state.expenses],
        moneyAccounts: updatedAccounts,
        moneyMovements: [...expMovs, ...state.moneyMovements],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    markExpensePaid: (expenseId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can mark expenses paid.' };
      }
      const exp = state.expenses.find((e) => e.id === expenseId);
      if (!exp || exp.paymentStatus === 'paid') return { ok: false, error: 'Unpaid expense not found.' };
      const alreadyPaid = exp.amountPaid ?? 0;
      const remaining = Math.max(0, Number((exp.amount - alreadyPaid).toFixed(2)));
      const acc = state.moneyAccounts.find((a) => a.id === (exp.accountId ?? 'acc_cash'));
      const updatedExpenses = state.expenses.map((e) =>
        e.id === expenseId ? { ...e, amountPaid: e.amount, paymentStatus: 'paid' as const } : e
      );
      const updatedAccounts =
        acc && remaining > 0
          ? state.moneyAccounts.map((a) =>
              a.id === acc.id ? { ...a, balance: Number((a.balance - remaining).toFixed(2)) } : a
            )
          : state.moneyAccounts;
      const movs: MoneyMovement[] =
        acc && remaining > 0
          ? [
              {
                id: generateId('mm'),
                timestamp: new Date().toISOString(),
                accountId: acc.id,
                accountName: acc.name,
                movementType: 'money_out',
                amount: -remaining,
                reference: `Paid Expense: ${exp.description}`,
                recordedBy: user.name,
              },
            ]
          : [];
      set({
        expenses: updatedExpenses,
        moneyAccounts: updatedAccounts,
        moneyMovements: [...movs, ...state.moneyMovements],
      });
      persist();
      return { ok: true };
    },

    addPurchase: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can record supplier purchases.' };
      }
      const totalCost = Number((input.quantity * input.unitCost).toFixed(2));
      const nowIso = new Date().toISOString();
      const paidNow = Math.min(totalCost, Math.max(0, input.amountPaid));
      const purchase: PurchaseRecord = {
        ...input,
        id: generateId('pur'),
        totalCost,
        amountPaid: paidNow,
        recordedBy: user.name,
        createdAt: nowIso,
      };

      const acc = state.moneyAccounts.find((a) => a.id === input.accountId);
      const updatedAccounts =
        paidNow > 0 && acc
          ? state.moneyAccounts.map((a) =>
              a.id === acc.id ? { ...a, balance: Number((a.balance - paidNow).toFixed(2)) } : a
            )
          : state.moneyAccounts;

      const movs: MoneyMovement[] =
        paidNow > 0 && acc
          ? [
              {
                id: generateId('mm'),
                timestamp: nowIso,
                accountId: acc.id,
                accountName: acc.name,
                movementType: 'money_out',
                amount: -paidNow,
                reference: `Purchase ${purchase.referenceNo ?? ''} · ${purchase.supplierName}`,
                recordedBy: user.name,
              },
            ]
          : [];

      let updatedProducts = state.products;
      if (input.status === 'received') {
        updatedProducts = state.products.map((p) =>
          p.id === input.productId && p.trackCylinderSpace
            ? {
                ...p,
                currentFullQty: p.currentFullQty + input.quantity,
                currentEmptyQty: Math.max(0, p.currentEmptyQty - input.quantity),
              }
            : p
        );
      }

      const log = makeAudit(
        user,
        'ADD_PURCHASE',
        'purchase',
        `Logged purchase from ${purchase.supplierName}: ${purchase.quantity}x ${purchase.productName} (${state.settings.currencySymbol}${totalCost.toFixed(2)}).`,
        purchase.id
      );

      set({
        purchases: [purchase, ...state.purchases],
        moneyAccounts: updatedAccounts,
        moneyMovements: [...movs, ...state.moneyMovements],
        products: updatedProducts,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    markPurchaseReceived: (purchaseId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can receive purchases.' };
      }
      const pur = state.purchases.find((p) => p.id === purchaseId);
      if (!pur || pur.status === 'received') return { ok: false, error: 'Pending purchase not found.' };

      const updatedPurchases = state.purchases.map((p) =>
        p.id === purchaseId ? { ...p, status: 'received' as const } : p
      );
      const updatedProducts = state.products.map((p) =>
        p.id === pur.productId && p.trackCylinderSpace
          ? {
              ...p,
              currentFullQty: p.currentFullQty + pur.quantity,
              currentEmptyQty: Math.max(0, p.currentEmptyQty - pur.quantity),
            }
          : p
      );
      const log = makeAudit(
        user,
        'RECEIVE_PURCHASE',
        'purchase',
        `Received ${pur.quantity}x ${pur.productName} from ${pur.supplierName}.`,
        purchaseId
      );
      set({
        purchases: updatedPurchases,
        products: updatedProducts,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    markPurchasePaid: (purchaseId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can mark purchases paid.' };
      }
      const pur = state.purchases.find((p) => p.id === purchaseId);
      if (!pur || pur.paymentStatus === 'paid') return { ok: false, error: 'Unpaid purchase not found.' };
      const remaining = Math.max(0, Number((pur.totalCost - pur.amountPaid).toFixed(2)));
      const acc = state.moneyAccounts.find((a) => a.id === pur.accountId);

      const updatedPurchases = state.purchases.map((p) =>
        p.id === purchaseId
          ? { ...p, amountPaid: p.totalCost, paymentStatus: 'paid' as const }
          : p
      );
      const updatedAccounts =
        remaining > 0 && acc
          ? state.moneyAccounts.map((a) =>
              a.id === acc.id ? { ...a, balance: Number((a.balance - remaining).toFixed(2)) } : a
            )
          : state.moneyAccounts;
      const movs: MoneyMovement[] =
        remaining > 0 && acc
          ? [
              {
                id: generateId('mm'),
                timestamp: new Date().toISOString(),
                accountId: acc.id,
                accountName: acc.name,
                movementType: 'money_out',
                amount: -remaining,
                reference: `Settled Purchase ${pur.referenceNo ?? pur.id} · ${pur.supplierName}`,
                recordedBy: user.name,
              },
            ]
          : [];
      set({
        purchases: updatedPurchases,
        moneyAccounts: updatedAccounts,
        moneyMovements: [...movs, ...state.moneyMovements],
      });
      persist();
      return { ok: true };
    },

    addCustomUnit: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can manage custom units.' };
      }
      const created: CustomUnit = { ...input, id: generateId('unit'), scope: 'custom', status: 'active' };
      set({ customUnits: [...state.customUnits, created] });
      persist();
      return { ok: true };
    },

    deleteCustomUnit: (unitId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can manage custom units.' };
      }
      set({ customUnits: state.customUnits.filter((u) => u.id !== unitId) });
      persist();
      return { ok: true };
    },

    addMoneyAccount: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'settings:manage')) {
        return { ok: false, error: 'Only the Owner can add money accounts.' };
      }
      const created: MoneyAccount = { ...input, id: generateId('acc'), active: true };
      const existing = input.isDefault
        ? state.moneyAccounts.map((a) => ({ ...a, isDefault: false }))
        : state.moneyAccounts;
      const log = makeAudit(user, 'ADD_ACCOUNT', 'money_account', `Added money account ${created.name}.`, created.id);
      set({ moneyAccounts: [...existing, created], auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    recordMoneyInOut: (accountId, kind, amount, reference) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'settings:manage')) {
        return { ok: false, error: 'Only the Owner can record Money In / Money Out.' };
      }
      if (amount <= 0) return { ok: false, error: 'Amount must be greater than zero.' };
      const acc = state.moneyAccounts.find((a) => a.id === accountId);
      if (!acc) return { ok: false, error: 'Account not found.' };

      const delta = kind === 'money_in' ? amount : -amount;
      const updatedAccounts = state.moneyAccounts.map((a) =>
        a.id === accountId ? { ...a, balance: Number((a.balance + delta).toFixed(2)) } : a
      );
      const mov: MoneyMovement = {
        id: generateId('mm'),
        timestamp: new Date().toISOString(),
        accountId: acc.id,
        accountName: acc.name,
        movementType: kind,
        amount: delta,
        reference: reference.trim() || (kind === 'money_in' ? 'Manual Money In' : 'Manual Money Out'),
        recordedBy: user.name,
      };
      const log = makeAudit(user, kind.toUpperCase(), 'money_account', `${mov.reference}: ${delta}`);
      set({
        moneyAccounts: updatedAccounts,
        moneyMovements: [mov, ...state.moneyMovements],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    setMoneyAccountBalance: (accountId, newBalance, reference) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'settings:manage')) {
        return { ok: false, error: 'Only the Owner can set account balances.' };
      }
      const acc = state.moneyAccounts.find((a) => a.id === accountId);
      if (!acc) return { ok: false, error: 'Account not found.' };
      const diff = Number((newBalance - acc.balance).toFixed(2));
      const updatedAccounts = state.moneyAccounts.map((a) =>
        a.id === accountId ? { ...a, balance: Number(newBalance.toFixed(2)) } : a
      );
      const mov: MoneyMovement = {
        id: generateId('mm'),
        timestamp: new Date().toISOString(),
        accountId: acc.id,
        accountName: acc.name,
        movementType: 'set_balance',
        amount: diff,
        reference: reference.trim() || `Balance checkpoint set to ${state.settings.currencySymbol}${newBalance.toFixed(2)}`,
        recordedBy: user.name,
      };
      const log = makeAudit(user, 'SET_BALANCE', 'money_account', `Set ${acc.name} balance to ${newBalance.toFixed(2)}.`);
      set({
        moneyAccounts: updatedAccounts,
        moneyMovements: [mov, ...state.moneyMovements],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    transferMoney: (fromId, toId, amount, note) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'settings:manage')) {
        return { ok: false, error: 'Only the Owner can transfer funds.' };
      }
      if (fromId === toId || amount <= 0) {
        return { ok: false, error: 'Choose two different accounts and an amount greater than zero.' };
      }
      const fromAcc = state.moneyAccounts.find((a) => a.id === fromId);
      const toAcc = state.moneyAccounts.find((a) => a.id === toId);
      if (!fromAcc || !toAcc) return { ok: false, error: 'Account not found.' };

      const nowIso = new Date().toISOString();
      const updated = state.moneyAccounts.map((a) => {
        if (a.id === fromId) return { ...a, balance: Number((a.balance - amount).toFixed(2)) };
        if (a.id === toId) return { ...a, balance: Number((a.balance + amount).toFixed(2)) };
        return a;
      });
      const movs: MoneyMovement[] = [
        {
          id: generateId('mm'),
          timestamp: nowIso,
          accountId: toAcc.id,
          accountName: toAcc.name,
          movementType: 'transfer',
          amount,
          reference: `Transfer from ${fromAcc.name}${note ? ` · ${note}` : ''}`,
          recordedBy: user.name,
        },
        {
          id: generateId('mm'),
          timestamp: nowIso,
          accountId: fromAcc.id,
          accountName: fromAcc.name,
          movementType: 'transfer',
          amount: -amount,
          reference: `Transfer to ${toAcc.name}${note ? ` · ${note}` : ''}`,
          recordedBy: user.name,
        },
      ];
      const log = makeAudit(
        user,
        'TRANSFER_FUNDS',
        'money_account',
        `Transferred ${state.settings.currencySymbol}${amount.toFixed(2)} from ${fromAcc.name} to ${toAcc.name}.`
      );
      set({
        moneyAccounts: updated,
        moneyMovements: [...movs, ...state.moneyMovements],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    addSalesTarget: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can set sales targets.' };
      }
      set({ salesTargets: [{ ...input, id: generateId('tgt') }, ...state.salesTargets] });
      persist();
      return { ok: true };
    },

    deleteSalesTarget: (targetId) => {
      const state = get();
      set({ salesTargets: state.salesTargets.filter((t) => t.id !== targetId) });
      persist();
      return { ok: true };
    },

    upsertMonthlyTargetPlan: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can manage monthly targets.' };
      }
      const period = `${input.year}-${String(input.month).padStart(2, '0')}`;
      const existing = input.id
        ? state.monthlyTargetPlans.find((p) => p.id === input.id)
        : state.monthlyTargetPlans.find((p) => p.period === period);
      const record: MonthlyTargetPlan = {
        id: existing?.id ?? generateId('mtp'),
        period,
        month: input.month,
        year: input.year,
        metrics: input.metrics,
        updatedAt: new Date().toISOString(),
      };
      const next = existing
        ? state.monthlyTargetPlans.map((p) => (p.id === existing.id ? record : p))
        : [record, ...state.monthlyTargetPlans];
      const log = makeAudit(
        user,
        existing ? 'UPDATE_MONTHLY_TARGETS' : 'CREATE_MONTHLY_TARGETS',
        'monthly_target',
        `Saved monthly targets for ${period}.`,
        record.id
      );
      set({ monthlyTargetPlans: next, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: record };
    },

    deleteMonthlyTargetPlan: (planId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can delete monthly targets.' };
      }
      set({ monthlyTargetPlans: state.monthlyTargetPlans.filter((p) => p.id !== planId) });
      persist();
      return { ok: true };
    },

    addExpenseBudget: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can manage budgets.' };
      }
      const exists = state.expenseBudgets.find((b) => b.category === input.category);
      const updated = exists
        ? state.expenseBudgets.map((b) =>
            b.category === input.category ? { ...b, monthlyLimit: input.monthlyLimit, label: input.label } : b
          )
        : [{ ...input, id: generateId('bdg') }, ...state.expenseBudgets];
      set({ expenseBudgets: updated });
      persist();
      return { ok: true };
    },

    upsertMonthlyBudget: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can manage monthly budgets.' };
      }
      const period = `${input.year}-${String(input.month).padStart(2, '0')}`;
      const existingById = input.id ? state.monthlyBudgets.find((b) => b.id === input.id) : undefined;
      const existingByPeriod = state.monthlyBudgets.find(
        (b) => b.period === period && b.id !== input.id
      );
      if (existingByPeriod && !existingById) {
        return {
          ok: false,
          error: `A budget already exists for ${period}. Edit the existing budget instead.`,
        };
      }
      const nowIso = new Date().toISOString();
      const record: MonthlyBudget = {
        id: existingById?.id ?? generateId('mb'),
        period,
        month: input.month,
        year: input.year,
        overallExpenseBudget: input.overallExpenseBudget,
        overallPurchaseBudget: input.overallPurchaseBudget,
        categoryAllocations: input.categoryAllocations,
        updatedAt: nowIso,
      };
      const next = existingById
        ? state.monthlyBudgets.map((b) => (b.id === existingById.id ? record : b))
        : [record, ...state.monthlyBudgets];
      const log = makeAudit(
        user,
        existingById ? 'UPDATE_MONTHLY_BUDGET' : 'CREATE_MONTHLY_BUDGET',
        'monthly_budget',
        `${existingById ? 'Updated' : 'Created'} monthly budget for ${period} (${record.categoryAllocations.length} category allocations).`,
        record.id
      );
      set({ monthlyBudgets: next, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true, data: record };
    },

    deleteMonthlyBudget: (budgetId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'reports:view_owner')) {
        return { ok: false, error: 'Only the Owner can delete monthly budgets.' };
      }
      const target = state.monthlyBudgets.find((b) => b.id === budgetId);
      const log = makeAudit(
        user,
        'DELETE_MONTHLY_BUDGET',
        'monthly_budget',
        `Deleted monthly budget for ${target?.period ?? budgetId}.`,
        budgetId
      );
      set({
        monthlyBudgets: state.monthlyBudgets.filter((b) => b.id !== budgetId),
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    addBusinessCategory: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can manage business categories.' };
      }
      set({
        businessCategories: [
          ...state.businessCategories,
          { ...input, id: generateId('cat'), status: 'active' },
        ],
      });
      persist();
      return { ok: true };
    },

    updateBusinessCategory: (catId, patch) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'products:manage')) {
        return { ok: false, error: 'Only the Owner can edit business categories.' };
      }
      const updatedCats = state.businessCategories.map((c) =>
        c.id === catId ? { ...c, ...patch } : c
      );
      // Sync category name / kind changes to connected Monthly Budgets
      const updatedBudgets = state.monthlyBudgets.map((mb) => ({
        ...mb,
        categoryAllocations: mb.categoryAllocations
          .filter((a) => {
            if (a.categoryId !== catId) return true;
            if (patch.kind && patch.kind !== 'expenses' && patch.kind !== 'purchases') return false;
            return true;
          })
          .map((a) =>
            a.categoryId === catId
              ? {
                  ...a,
                  categoryName: patch.name ?? a.categoryName,
                  kind:
                    patch.kind === 'expenses' || patch.kind === 'purchases'
                      ? patch.kind
                      : a.kind,
                }
              : a
          ),
      }));
      set({ businessCategories: updatedCats, monthlyBudgets: updatedBudgets });
      persist();
      return { ok: true };
    },

    deleteBusinessCategory: (catId) => {
      const state = get();
      const updatedBudgets = state.monthlyBudgets.map((mb) => ({
        ...mb,
        categoryAllocations: mb.categoryAllocations.filter((a) => a.categoryId !== catId),
      }));
      set({
        businessCategories: state.businessCategories.filter((c) => c.id !== catId),
        monthlyBudgets: updatedBudgets,
      });
      persist();
      return { ok: true };
    },

    openShift: (openingFloat) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'shift:open_close')) {
        return { ok: false, error: 'Permission denied.' };
      }
      if (state.shifts.some((s) => s.status === 'open')) {
        return { ok: false, error: 'Close the active shift before opening a new one.' };
      }
      const shift = {
        id: generateId('shift'),
        date: getTodayISO(),
        openedBy: user.name,
        openedAt: new Date().toISOString(),
        openingFloat,
        expectedCash: openingFloat,
        bankDepositLogged: 0,
        status: 'open' as const,
      };
      const log = makeAudit(user, 'OPEN_SHIFT', 'shift', `Opened shift with ${state.settings.currencySymbol}${openingFloat.toFixed(2)}.`, shift.id);
      set({ shifts: [shift, ...state.shifts], auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    closeShift: (shiftId, actualCash, bankDepositLogged) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'shift:open_close')) {
        return { ok: false, error: 'Permission denied.' };
      }
      const target = state.shifts.find((s) => s.id === shiftId);
      if (!target || target.status === 'closed') return { ok: false, error: 'Open shift not found.' };

      const variance = Number((actualCash - target.expectedCash).toFixed(2));
      const updated = state.shifts.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              closedBy: user.name,
              closedAt: new Date().toISOString(),
              actualCash,
              variance,
              bankDepositLogged,
              status: 'closed' as const,
            }
          : s
      );
      const log = makeAudit(
        user,
        'CLOSE_SHIFT',
        'shift',
        `Closed shift: Expected ${target.expectedCash.toFixed(2)}, Actual ${actualCash.toFixed(2)}, Variance ${variance.toFixed(2)}.`,
        shiftId
      );
      set({ shifts: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    lockDay: (date, notes) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'day:lock')) {
        return { ok: false, error: 'Only the Owner can lock daily records.' };
      }
      if (state.dailyLocks[date]) return { ok: false, error: `${date} is already locked.` };

      const summary = computeFinancialSummary(state.orders, state.payments, state.expenses, date, date);
      const lock = {
        date,
        lockedBy: user.name,
        lockedAt: new Date().toISOString(),
        grossSales: summary.grossSales,
        netIncome: summary.netIncome,
        cashCollected: summary.cashCollected,
        unpaidCredit: summary.unpaidCredit,
        totalItemsSold: summary.totalItemsSold,
        notes: notes?.trim() || undefined,
      };

      const log = makeAudit(user, 'LOCK_DAY', 'daily_lock', `Locked daily records for ${date}.`, date);
      set({
        dailyLocks: { ...state.dailyLocks, [date]: lock },
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    updateSettings: (patch) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'settings:manage')) {
        return { ok: false, error: 'Only the Owner can modify system settings.' };
      }
      const next = { ...state.settings, ...patch };
      const log = makeAudit(user, 'UPDATE_SETTINGS', 'settings', `Updated system settings.`);
      set({ settings: next, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    resetDemoData: () => {
      const fresh = resetPersistedState();
      set({ ...fresh, currentUser: null, isOnline: true });
    },

    createRole: (name, permissions) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can create roles.' };
      }
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: 'Role name is required.' };
      if (state.customRoles.some((r) => r.name.toLowerCase() === trimmed.toLowerCase())) {
        return { ok: false, error: `A role named "${trimmed}" already exists.` };
      }
      const created: CustomRole = {
        id: generateId('role'),
        name: trimmed,
        isSystem: false,
        permissions: Array.from(new Set(permissions)),
      };
      const log = makeAudit(
        user,
        'CREATE_ROLE',
        'role',
        `Created custom role "${trimmed}" with ${created.permissions.length} permission(s).`,
        created.id
      );
      set({
        customRoles: [...state.customRoles, created],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: created };
    },

    updateRole: (roleId, name, permissions) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can edit roles.' };
      }
      const target = state.customRoles.find((r) => r.id === roleId);
      if (!target) return { ok: false, error: 'Role not found.' };
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: 'Role name is required.' };
      const updated = state.customRoles.map((r) =>
        r.id === roleId ? { ...r, name: trimmed, permissions: Array.from(new Set(permissions)) } : r
      );
      const log = makeAudit(
        user,
        'UPDATE_ROLE',
        'role',
        `Updated role "${trimmed}" (${permissions.length} permissions).`,
        roleId
      );
      set({ customRoles: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    duplicateRole: (roleId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can duplicate roles.' };
      }
      const source = state.customRoles.find((r) => r.id === roleId);
      if (!source) return { ok: false, error: 'Source role not found.' };
      let copyName = `${source.name} (Custom)`;
      let n = 2;
      while (state.customRoles.some((r) => r.name.toLowerCase() === copyName.toLowerCase())) {
        copyName = `${source.name} (Custom ${n++})`;
      }
      const dup: CustomRole = {
        id: generateId('role'),
        name: copyName,
        isSystem: false,
        permissions: [...source.permissions],
      };
      const log = makeAudit(
        user,
        'DUPLICATE_ROLE',
        'role',
        `Duplicated role "${source.name}" into "${copyName}".`,
        dup.id
      );
      set({
        customRoles: [...state.customRoles, dup],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: dup };
    },

    deleteRole: (roleId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can delete roles.' };
      }
      const target = state.customRoles.find((r) => r.id === roleId);
      if (!target) return { ok: false, error: 'Role not found.' };
      if (target.id === 'role_owner') return { ok: false, error: 'The primary Owner role cannot be deleted.' };
      if (state.users.some((u) => u.roleId === roleId)) {
        return { ok: false, error: 'Reassign members on this role before deleting it.' };
      }
      const log = makeAudit(user, 'DELETE_ROLE', 'role', `Deleted role "${target.name}".`, roleId);
      set({
        customRoles: state.customRoles.filter((r) => r.id !== roleId),
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    updateMemberRole: (userId, roleId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can change member roles.' };
      }
      const target = state.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Member not found.' };
      if (target.id === 'u_owner' && roleId !== 'role_owner') {
        return { ok: false, error: 'Primary Owner account must retain the Owner role.' };
      }
      const roleDef = state.customRoles.find((r) => r.id === roleId);
      if (!roleDef) return { ok: false, error: 'Selected role not found.' };

      const baseRole = roleId === 'role_owner' || roleId === 'role_admin' ? 'owner' : 'staff_manager';
      const updatedUsers = state.users.map((u) =>
        u.id === userId ? { ...u, roleId, role: baseRole as User['role'] } : u
      );
      const log = makeAudit(
        user,
        'UPDATE_MEMBER_ROLE',
        'user',
        `Assigned ${target.name} to role "${roleDef.name}".`,
        userId
      );
      set({ users: updatedUsers, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    toggleMemberActive: (userId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can change member status.' };
      }
      if (userId === user.id || userId === 'u_owner') {
        return { ok: false, error: 'You cannot deactivate the primary Owner account.' };
      }
      const target = state.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Member not found.' };
      const nextActive = !target.active;
      const updatedUsers = state.users.map((u) =>
        u.id === userId ? { ...u, active: nextActive } : u
      );
      const log = makeAudit(
        user,
        nextActive ? 'ACTIVATE_MEMBER' : 'DEACTIVATE_MEMBER',
        'user',
        `${nextActive ? 'Activated' : 'Deactivated'} member ${target.name}.`,
        userId
      );
      set({ users: updatedUsers, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    inviteMember: (email, roleId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can invite members.' };
      }
      const normalized = email.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      if (state.users.some((u) => u.username.toLowerCase() === normalized)) {
        return { ok: false, error: 'A member with this email already exists.' };
      }
      const roleDef = state.customRoles.find((r) => r.id === roleId);
      if (!roleDef) return { ok: false, error: 'Please choose a role.' };

      const now = Date.now();
      const expiresAt = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
      const inv: UserInvitation = {
        id: generateId('inv'),
        email: normalized,
        roleId,
        roleName: roleDef.name,
        status: 'pending',
        token: Math.random().toString(36).slice(2, 12).toUpperCase(),
        createdAt: new Date(now).toISOString(),
        expiresAt,
      };
      const log = makeAudit(
        user,
        'INVITE_MEMBER',
        'invitation',
        `Invited ${normalized} as "${roleDef.name}" (expires in 7 days).`,
        inv.id
      );
      set({
        invitations: [inv, ...state.invitations],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: inv };
    },

    resendInvitation: (invitationId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can resend invitations.' };
      }
      const target = state.invitations.find((i) => i.id === invitationId);
      if (!target) return { ok: false, error: 'Invitation not found.' };
      const now = Date.now();
      const renewed: UserInvitation = {
        ...target,
        status: 'pending',
        token: Math.random().toString(36).slice(2, 12).toUpperCase(),
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
      const log = makeAudit(
        user,
        'RESEND_INVITATION',
        'invitation',
        `Regenerated invite link for ${target.email}.`,
        invitationId
      );
      set({
        invitations: state.invitations.map((i) => (i.id === invitationId ? renewed : i)),
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: renewed };
    },

    revokeInvitation: (invitationId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can revoke invitations.' };
      }
      const target = state.invitations.find((i) => i.id === invitationId);
      if (!target) return { ok: false, error: 'Invitation not found.' };
      const log = makeAudit(
        user,
        'REVOKE_INVITATION',
        'invitation',
        `Revoked invitation for ${target.email}.`,
        invitationId
      );
      set({
        invitations: state.invitations.map((i) =>
          i.id === invitationId ? { ...i, status: 'revoked' as const } : i
        ),
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    acceptInvitation: (invitationId, name, password) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can activate demo invitations.' };
      }
      const inv = state.invitations.find((i) => i.id === invitationId && i.status === 'pending');
      if (!inv) return { ok: false, error: 'Pending invitation not found.' };
      if (!name.trim() || password.trim().length < 6) {
        return { ok: false, error: 'Name and a password of at least 6 characters are required.' };
      }
      const baseRole = inv.roleId === 'role_owner' || inv.roleId === 'role_admin' ? 'owner' : 'staff_manager';
      const newUser: User = {
        id: generateId('u'),
        name: name.trim(),
        username: inv.email,
        password: password.trim(),
        role: baseRole,
        roleId: inv.roleId,
        active: true,
      };
      const log = makeAudit(
        user,
        'ACCEPT_INVITATION',
        'user',
        `Activated invited member ${newUser.name} (${newUser.username}) as "${inv.roleName}".`,
        newUser.id
      );
      set({
        users: [...state.users, newUser],
        invitations: state.invitations.map((i) =>
          i.id === invitationId ? { ...i, status: 'accepted' as const } : i
        ),
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: newUser };
    },
  };
});
