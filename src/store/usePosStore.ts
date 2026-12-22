import { create } from 'zustand';
import type {
  AppNotification,
  AuditLog,
  CallLog,
  Customer,
  DailyExpense,
  DeliveryStop,
  DeliveryTrip,
  GpsLocation,
  MedicalBatchNote,
  OfflineQueuedOrder,
  Order,
  OrderChannel,
  OrderItem,
  PaymentMethod,
  PaymentRecord,
  PosSettings,
  PosStateData,
  Product,
  StockAdjustmentRequest,
  StockMovement,
  User,
} from '@/types/pos';
import {
  calculateOrderTotals,
  canRolePerform,
  computeFinancialSummary,
  hasOrderSubmissionId,
  isProductReferencedInOrders,
} from '@/lib/domain';
import { loadPersistedState, resetPersistedState, savePersistedState } from '@/lib/repository';
import { createSeedState } from '@/lib/seed';
import { generateId, getTodayISO } from '@/lib/utils';

export interface CreateOrderInput {
  clientSubmissionId?: string;
  customerId: string;
  channel: OrderChannel;
  items: OrderItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  cashTendered?: number;
  referenceNo?: string;
  proofNote?: string;
  tripId?: string;
  linkedCallId?: string;
}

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
  syncOfflineQueue: () => ActionResult<{ syncedCount: number; skippedDuplicates: number }>;
  voidOrRefundOrder: (orderId: string, mode: 'voided' | 'refunded', reason: string) => ActionResult;

  // Products & Stock
  addProduct: (input: Omit<Product, 'id' | 'status'>) => ActionResult<Product>;
  updateProduct: (productId: string, patch: Partial<Product>, reason: string) => ActionResult;
  archiveOrDeleteProduct: (productId: string) => ActionResult<{ archived: boolean }>;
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
    referenceNo?: string;
    proofNote?: string;
  }) => ActionResult;
  addCustomer: (customer: Omit<Customer, 'id'>) => ActionResult<Customer>;
  updateCustomer: (customerId: string, patch: Partial<Customer>) => ActionResult;

  // Finance, Shift, Lock & Settings
  addExpense: (input: Omit<DailyExpense, 'id' | 'recordedBy' | 'createdAt'>) => ActionResult;
  openShift: (openingFloat: number) => ActionResult;
  closeShift: (shiftId: string, actualCash: number, bankDepositLogged: number) => ActionResult;
  lockDay: (date: string, notes?: string) => ActionResult;
  updateSettings: (patch: Partial<PosSettings>) => ActionResult;
  resetDemoData: () => void;
}

function extractPersistable(s: PosStore): PosStateData {
  return {
    users: s.users,
    shifts: s.shifts,
    products: s.products,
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

const initialSeed = createSeedState();

export const usePosStore = create<PosStore>((set, get) => {
  const persist = () => {
    savePersistedState(extractPersistable(get()));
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

      if (
        (input.paymentMethod === 'bank_transfer' ||
          input.paymentMethod === 'e_wallet' ||
          input.paymentMethod === 'cod') &&
        !input.referenceNo?.trim()
      ) {
        return {
          ok: false,
          error: 'A reference/receipt number is required for COD, Bank Transfer, or E-Wallet payments.',
        };
      }

      const totals = calculateOrderTotals(
        input.items,
        input.discount,
        state.settings.vatRate,
        state.settings.vatEnabled
      );

      if (input.paymentMethod === 'cash' && (input.cashTendered ?? 0) < totals.grandTotal) {
        return { ok: false, error: 'Cash tendered is less than the grand total.' };
      }

      const submissionId = input.clientSubmissionId ?? generateId('sub');

      // Duplicate submission protection
      if (hasOrderSubmissionId(submissionId, state.orders)) {
        return { ok: false, error: 'Duplicate submission prevented (order already synchronized).' };
      }

      // If offline, queue locally with idempotency key
      if (!state.isOnline) {
        const queued: OfflineQueuedOrder = {
          clientSubmissionId: submissionId,
          queuedAt: new Date().toISOString(),
          customerId: customer.id,
          customerName: customer.name,
          channel: input.channel,
          items: input.items,
          discount: input.discount,
          paymentMethod: input.paymentMethod,
          cashTendered: input.cashTendered,
          referenceNo: input.referenceNo,
          proofNote: input.proofNote,
          estimatedTotal: totals.grandTotal,
          linkedCallId: input.linkedCallId,
        };
        set({ offlineQueue: [queued, ...state.offlineQueue] });
        persist();
        return { ok: true, queuedOffline: true };
      }

      const receiptNumber = state.receiptSeq;
      const nowIso = new Date().toISOString();
      const orderId = generateId('ord');

      const paymentStatus: Order['paymentStatus'] =
        input.paymentMethod === 'cash'
          ? 'paid'
          : input.paymentMethod === 'credit'
          ? 'unpaid_credit'
          : 'pending_verification';

      const newOrder: Order = {
        id: orderId,
        clientSubmissionId: submissionId,
        receiptNumber,
        date: today,
        createdAt: nowIso,
        createdBy: user.id,
        customerId: customer.id,
        customerName: customer.name,
        channel: input.channel,
        items: input.items,
        totalItemsSold: totals.totalItemsSold,
        subtotal: totals.subtotal,
        discount: input.discount,
        vatAmount: totals.vatAmount,
        grandTotal: totals.grandTotal,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        status: 'completed',
        tripId: input.tripId,
        linkedCallId: input.linkedCallId,
      };

      const newMovements: StockMovement[] = [];
      const updatedProducts = state.products.map((prod) => {
        const matchingItems = input.items.filter((i) => i.productId === prod.id);
        if (matchingItems.length === 0 || !prod.trackCylinderSpace) return prod;

        let currentFullQty = prod.currentFullQty;
        let currentEmptyQty = prod.currentEmptyQty;
        let withCustomerQty = prod.withCustomerQty;

        for (const item of matchingItems) {
          if (item.kind === 'swap_refill') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
            currentEmptyQty += item.quantity;
            newMovements.push({
              id: generateId('mov'),
              timestamp: nowIso,
              productId: prod.id,
              productName: prod.name,
              movementType: 'sale_swap',
              fullDelta: -item.quantity,
              emptyDelta: item.quantity,
              source: `Receipt #${receiptNumber}`,
              referenceId: orderId,
              recordedBy: user.name,
            });
          } else if (item.kind === 'new_tank_deposit' || item.kind === 'rental') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
            withCustomerQty += item.quantity;
            newMovements.push({
              id: generateId('mov'),
              timestamp: nowIso,
              productId: prod.id,
              productName: prod.name,
              movementType: 'sale_new_tank',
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

      const newPayments = [...state.payments];
      if (input.paymentMethod !== 'credit') {
        const pay: PaymentRecord = {
          id: generateId('pay'),
          orderId,
          receiptNumber,
          customerId: customer.id,
          method: input.paymentMethod,
          amount: totals.grandTotal,
          cashTendered: input.cashTendered,
          changeDue:
            input.paymentMethod === 'cash' && input.cashTendered !== undefined
              ? Number((input.cashTendered - totals.grandTotal).toFixed(2))
              : undefined,
          referenceNo: input.referenceNo?.trim() || undefined,
          proofNote: input.proofNote?.trim() || undefined,
          verificationStatus: input.paymentMethod === 'cash' ? 'verified' : 'pending',
          verifiedBy: input.paymentMethod === 'cash' ? user.id : undefined,
          verifiedAt: input.paymentMethod === 'cash' ? nowIso : undefined,
          createdAt: nowIso,
          createdBy: user.id,
        };
        newPayments.unshift(pay);
      }

      const updatedShifts = state.shifts.map((sh) => {
        if (sh.status === 'open' && sh.date === today && input.paymentMethod === 'cash') {
          return { ...sh, expectedCash: Number((sh.expectedCash + totals.grandTotal).toFixed(2)) };
        }
        return sh;
      });

      const updatedCalls = input.linkedCallId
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
        title: `Sale Confirmed: Receipt #${receiptNumber}`,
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

      set({
        orders: [newOrder, ...state.orders],
        payments: newPayments,
        products: updatedProducts,
        stockMovements: [...newMovements, ...state.stockMovements],
        shifts: updatedShifts,
        callLogs: updatedCalls,
        notifications: [saleNotif, ...state.notifications],
        receiptSeq: receiptNumber + 1,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: newOrder };
    },

    syncOfflineQueue: () => {
      const state = get();
      if (!state.isOnline) {
        return { ok: false, error: 'Cannot synchronize while offline. Reconnect first.' };
      }
      const queue = [...state.offlineQueue].reverse(); // FIFO
      let syncedCount = 0;
      let skippedDuplicates = 0;

      for (const item of queue) {
        if (hasOrderSubmissionId(item.clientSubmissionId, get().orders)) {
          skippedDuplicates++;
          continue;
        }
        const res = get().createOrder({
          clientSubmissionId: item.clientSubmissionId,
          customerId: item.customerId,
          channel: item.channel,
          items: item.items,
          discount: item.discount,
          paymentMethod: item.paymentMethod,
          cashTendered: item.cashTendered,
          referenceNo: item.referenceNo,
          proofNote: item.proofNote,
          linkedCallId: item.linkedCallId,
        });
        if (res.ok && !res.queuedOffline) {
          syncedCount++;
        }
      }

      set({ offlineQueue: [] });
      persist();
      return { ok: true, data: { syncedCount, skippedDuplicates } };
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
          if (item.kind === 'swap_refill') {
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
          } else if (item.kind === 'new_tank_deposit' || item.kind === 'rental') {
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
      if (!trip || trip.status === 'reconciled') {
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

      set({
        products: updatedProducts,
        stockMovements: [...newMovs, ...state.stockMovements],
        deliveries: updatedDeliveries,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    simulateTruckGpsMove: (truckId) => {
      const state = get();
      const history = state.gpsLocations.filter((g) => g.truckId === truckId);
      const last = history[history.length - 1];
      const activeTrip = state.deliveries.find((d) => d.truckId === truckId && d.status !== 'reconciled');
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

      const nowIso = new Date().toISOString();
      const updatedPayments = state.payments.map((p) =>
        p.id === paymentId
          ? { ...p, verificationStatus: decision, verifiedBy: user.name, verifiedAt: nowIso }
          : p
      );
      const updatedOrders = state.orders.map((o) =>
        o.id === target.orderId
          ? { ...o, paymentStatus: decision === 'verified' ? ('paid' as const) : ('unpaid_credit' as const) }
          : o
      );

      const log = makeAudit(
        user,
        decision === 'verified' ? 'VERIFY_PAYMENT' : 'REJECT_PAYMENT',
        'payment',
        `${decision.toUpperCase()} payment for Receipt #${target.receiptNumber}.`,
        paymentId
      );

      set({ payments: updatedPayments, orders: updatedOrders, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    settleCreditOrder: ({ orderId, method, referenceNo, proofNote }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'payments:verify')) {
        return { ok: false, error: 'Only the Owner can settle B2B credit invoices.' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };

      const nowIso = new Date().toISOString();
      const isCash = method === 'cash';
      const newPay: PaymentRecord = {
        id: generateId('pay'),
        orderId: order.id,
        receiptNumber: order.receiptNumber,
        customerId: order.customerId,
        method,
        amount: order.grandTotal,
        referenceNo: referenceNo?.trim() || undefined,
        proofNote: proofNote?.trim() || 'B2B statement settlement',
        verificationStatus: isCash ? 'verified' : 'pending',
        verifiedBy: isCash ? user.name : undefined,
        verifiedAt: isCash ? nowIso : undefined,
        createdAt: nowIso,
        createdBy: user.id,
      };

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? { ...o, paymentStatus: isCash ? ('paid' as const) : ('pending_verification' as const) }
          : o
      );
      const log = makeAudit(
        user,
        'SETTLE_B2B_CREDIT',
        'order',
        `Recorded B2B settlement for Receipt #${order.receiptNumber}.`,
        orderId
      );

      set({
        payments: [newPay, ...state.payments],
        orders: updatedOrders,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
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
      const log = makeAudit(
        user,
        'ADD_EXPENSE',
        'expense',
        `Recorded ${exp.category} expense (${state.settings.currencySymbol}${exp.amount.toFixed(2)}): ${exp.description}`,
        exp.id
      );
      set({ expenses: [exp, ...state.expenses], auditLogs: [log, ...state.auditLogs] });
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
  };
});
