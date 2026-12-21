import { create } from 'zustand';
import type {
  AuditLog,
  Customer,
  DailyExpense,
  DeliveryStop,
  DeliveryTrip,
  MedicalBatchNote,
  OnCallSchedule,
  Order,
  OrderChannel,
  OrderItem,
  PaymentMethod,
  PaymentRecord,
  PosSettings,
  PosStateData,
  Product,
  User,
} from '@/types/pos';
import {
  calculateOrderTotals,
  canRolePerform,
  computeFinancialSummary,
  isOnCallAllowedNow,
} from '@/lib/domain';
import {
  allocateReceiptNumber,
  detectPersistenceStatus,
  loadPersistedState,
  resetPersistedState,
  savePersistedState,
  type PersistenceStatus,
} from '@/lib/repository';
import { createSeedState } from '@/lib/seed';
import { generateId, getTodayISO } from '@/lib/utils';

export interface CreateOrderInput {
  customerId: string;
  channel: OrderChannel;
  items: OrderItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  cashTendered?: number;
  referenceNo?: string;
  proofNote?: string;
  tripId?: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface PosStore extends PosStateData {
  hydrated: boolean;
  currentUser: User | null;
  persistenceStatus: PersistenceStatus;

  hydrate: () => Promise<void>;
  loginWithPin: (pin: string) => ActionResult<User>;
  logout: () => void;

  createOrder: (input: CreateOrderInput) => Promise<ActionResult<Order>>;
  voidOrRefundOrder: (
    orderId: string,
    mode: 'voided' | 'refunded',
    reason: string
  ) => ActionResult;

  updateProductSpaces: (
    productId: string,
    patch: Partial<
      Pick<
        Product,
        'currentFullQty' | 'maxFullCapacity' | 'currentEmptyQty' | 'maxEmptyCapacity' | 'withCustomerQty'
      >
    >,
    reason: string
  ) => ActionResult;
  updateProductPricing: (
    productId: string,
    patch: Partial<Pick<Product, 'sellPrice' | 'costPrice' | 'depositPrice' | 'rentalPrice' | 'vatExempt'>>
  ) => ActionResult;
  addProduct: (input: Omit<Product, 'id'>) => ActionResult<Product>;
  logRefillBatch: (input: {
    productId: string;
    quantityRefilled: number;
    batchLotNo: string;
    hydroTestExpiry: string;
    supplier: string;
  }) => ActionResult;

  createDeliveryTrip: (input: {
    driverId: string;
    truckPlate: string;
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

  verifyPayment: (paymentId: string, decision: 'verified' | 'rejected') => ActionResult;
  settleCreditOrder: (input: {
    orderId: string;
    method: Exclude<PaymentMethod, 'credit'>;
    referenceNo?: string;
    proofNote?: string;
  }) => ActionResult;
  addCustomer: (customer: Omit<Customer, 'id'>) => ActionResult<Customer>;
  updateCustomer: (customerId: string, patch: Partial<Customer>) => ActionResult;

  addExpense: (input: Omit<DailyExpense, 'id' | 'recordedBy' | 'createdAt'>) => ActionResult;
  openShift: (openingFloat: number) => ActionResult;
  closeShift: (shiftId: string, actualCash: number, bankDepositLogged: number) => ActionResult;
  lockDay: (date: string, notes?: string) => ActionResult;
  upsertOnCallSchedule: (schedule: Omit<OnCallSchedule, 'id'> & { id?: string }) => ActionResult;
  updateSettings: (patch: Partial<PosSettings>) => ActionResult;
  resetDemoData: () => Promise<void>;
}

function extractPersistable(s: PosStore): PosStateData {
  return {
    users: s.users,
    onCallSchedules: s.onCallSchedules,
    shifts: s.shifts,
    products: s.products,
    customers: s.customers,
    orders: s.orders,
    payments: s.payments,
    deliveries: s.deliveries,
    batches: s.batches,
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
    void savePersistedState(extractPersistable(get()));
  };

  return {
    ...initialSeed,
    hydrated: false,
    currentUser: null,
    persistenceStatus: {
      mode: 'browser-localstorage',
      redisConnected: false,
      message: 'Initializing storage...',
    },

    hydrate: async () => {
      const [data, status] = await Promise.all([loadPersistedState(), detectPersistenceStatus()]);
      set({
        ...data,
        hydrated: true,
        persistenceStatus: status,
      });
    },

    loginWithPin: (pin: string) => {
      const state = get();
      const user = state.users.find((u) => u.pin === pin.trim());
      if (!user) {
        return { ok: false, error: 'Invalid PIN. Please check your individual staff PIN.' };
      }
      if (!user.active) {
        return { ok: false, error: 'This staff account is deactivated.' };
      }
      const onCallCheck = isOnCallAllowedNow(user, state.onCallSchedules);
      if (!onCallCheck.allowed) {
        return { ok: false, error: onCallCheck.reason };
      }

      const log = makeAudit(user, 'LOGIN', 'user', `${user.name} (${user.role}) signed in via PIN.`, user.id);
      set({
        currentUser: user,
        auditLogs: [log, ...state.auditLogs],
      });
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

    createOrder: async (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'pos:create_order')) {
        return { ok: false, error: 'You do not have permission to create sales orders.' };
      }

      const today = getTodayISO();
      if (state.dailyLocks[today]) {
        return {
          ok: false,
          error: `Records for ${today} are LOCKED by the Owner. New sales cannot be posted to a locked day.`,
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

      const receiptNumber = await allocateReceiptNumber(state.receiptSeq);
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
      };

      // Update cylinder spaces automatically
      const updatedProducts = state.products.map((prod) => {
        const matchingItems = input.items.filter((i) => i.productId === prod.id);
        if (matchingItems.length === 0 || !prod.trackCylinderSpace) return prod;

        let currentFullQty = prod.currentFullQty;
        let currentEmptyQty = prod.currentEmptyQty;
        let withCustomerQty = prod.withCustomerQty;

        for (const item of matchingItems) {
          if (item.kind === 'swap_refill') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
            currentEmptyQty = currentEmptyQty + item.quantity;
          } else if (item.kind === 'new_tank_deposit' || item.kind === 'rental') {
            currentFullQty = Math.max(0, currentFullQty - item.quantity);
            withCustomerQty = withCustomerQty + item.quantity;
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

      // Update open shift expected cash if paid in cash
      const updatedShifts = state.shifts.map((sh) => {
        if (sh.status === 'open' && sh.date === today && input.paymentMethod === 'cash') {
          return { ...sh, expectedCash: Number((sh.expectedCash + totals.grandTotal).toFixed(2)) };
        }
        return sh;
      });

      const log = makeAudit(
        user,
        'CREATE_ORDER',
        'order',
        `Receipt #${receiptNumber} (${customer.name}) — ${totals.totalItemsSold} item(s), Total ${state.settings.currencySymbol}${totals.grandTotal.toFixed(2)} via ${input.paymentMethod}.`,
        orderId
      );

      set({
        orders: [newOrder, ...state.orders],
        payments: newPayments,
        products: updatedProducts,
        shifts: updatedShifts,
        receiptSeq: receiptNumber + 1,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: newOrder };
    },

    voidOrRefundOrder: (orderId, mode, reason) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'pos:void_refund')) {
        return { ok: false, error: 'Only the Owner can approve voids or refunds.' };
      }
      if (!reason.trim()) {
        return { ok: false, error: 'Please provide a reason for the void/refund.' };
      }

      const target = state.orders.find((o) => o.id === orderId);
      if (!target) return { ok: false, error: 'Order not found.' };
      if (target.status !== 'completed') {
        return { ok: false, error: 'Order is already voided or refunded.' };
      }

      // Restore cylinder spaces when voiding/refunding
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
        `${mode.toUpperCase()} Receipt #${target.receiptNumber} (${state.settings.currencySymbol}${target.grandTotal.toFixed(2)}). Reason: ${reason.trim()}`,
        orderId
      );

      set({
        orders: updatedOrders,
        products: updatedProducts,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    updateProductSpaces: (productId, patch, reason) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'spaces:update_counts')) {
        return { ok: false, error: 'Permission denied for space updates.' };
      }
      const existing = state.products.find((p) => p.id === productId);
      if (!existing) return { ok: false, error: 'Product not found.' };

      const updated = state.products.map((p) => (p.id === productId ? { ...p, ...patch } : p));
      const next = updated.find((p) => p.id === productId)!;

      const log = makeAudit(
        user,
        'UPDATE_SPACES',
        'product',
        `${existing.name}: Full ${existing.currentFullQty}/${existing.maxFullCapacity} -> ${next.currentFullQty}/${next.maxFullCapacity}, Empty ${existing.currentEmptyQty}/${existing.maxEmptyCapacity} -> ${next.currentEmptyQty}/${next.maxEmptyCapacity}. Note: ${reason || 'Manual count check'}`,
        productId
      );

      set({ products: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    updateProductPricing: (productId, patch) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'pos:edit_prices')) {
        return { ok: false, error: 'Only the Owner can edit product prices.' };
      }
      const existing = state.products.find((p) => p.id === productId);
      if (!existing) return { ok: false, error: 'Product not found.' };

      const updated = state.products.map((p) => (p.id === productId ? { ...p, ...patch } : p));
      const log = makeAudit(
        user,
        'EDIT_PRICE',
        'product',
        `Updated pricing/tax for ${existing.name}: ${JSON.stringify(patch)}`,
        productId
      );
      set({ products: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    addProduct: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'spaces:log_refill_batch')) {
        return { ok: false, error: 'Only Owner or Staff Manager can add new products.' };
      }
      if (!input.name.trim()) {
        return { ok: false, error: 'Product name is required.' };
      }
      const created: Product = {
        ...input,
        id: generateId('prod'),
        name: input.name.trim(),
        sku: input.sku.trim().toUpperCase() || `SKU-${Date.now().toString(36).toUpperCase()}`,
        unitLabel: input.unitLabel.trim() || 'Unit',
      };
      const log = makeAudit(
        user,
        'ADD_PRODUCT',
        'product',
        `Added product ${created.name} (${created.sku}) — Full ${created.currentFullQty}/${created.maxFullCapacity}, Empty ${created.currentEmptyQty}/${created.maxEmptyCapacity}, Price ${state.settings.currencySymbol}${created.sellPrice.toFixed(2)}.`,
        created.id
      );
      set({
        products: [...state.products, created],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: created };
    },

    logRefillBatch: ({ productId, quantityRefilled, batchLotNo, hydroTestExpiry, supplier }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'spaces:log_refill_batch')) {
        return { ok: false, error: 'Only Owner or Staff Manager can log refill batches.' };
      }
      if (quantityRefilled <= 0) {
        return { ok: false, error: 'Refill quantity must be greater than zero.' };
      }
      const prod = state.products.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Product not found.' };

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
        createdAt: new Date().toISOString(),
      };

      const log = makeAudit(
        user,
        'LOG_REFILL_BATCH',
        'batch',
        `Refilled ${quantityRefilled}x ${prod.name} (Lot: ${batch.batchLotNo}, Hydro-Test Exp: ${hydroTestExpiry || 'N/A'}).`,
        batch.id
      );

      set({
        products: updatedProducts,
        batches: [batch, ...state.batches],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    createDeliveryTrip: ({ driverId, truckPlate, loadedFull }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'delivery:load_truck')) {
        return { ok: false, error: 'Permission denied to create truck load sheet.' };
      }

      const driver = state.users.find((u) => u.id === driverId);
      if (!driver) return { ok: false, error: 'Selected driver not found.' };

      const cleanLoad: Record<string, number> = {};
      let totalLoaded = 0;
      for (const [pid, qty] of Object.entries(loadedFull)) {
        if (qty > 0) {
          cleanLoad[pid] = qty;
          totalLoaded += qty;
        }
      }
      if (totalLoaded === 0) {
        return { ok: false, error: 'Enter at least one full cylinder loaded onto the truck.' };
      }

      const updatedProducts = state.products.map((p) => {
        const qty = cleanLoad[p.id] ?? 0;
        if (qty <= 0 || !p.trackCylinderSpace) return p;
        return {
          ...p,
          currentFullQty: Math.max(0, p.currentFullQty - qty),
          onTruckQty: p.onTruckQty + qty,
        };
      });

      const trip: DeliveryTrip = {
        id: generateId('trip'),
        date: getTodayISO(),
        driverId: driver.id,
        driverName: driver.name,
        truckPlate: truckPlate.trim() || 'TRUCK-01',
        loadedFull: cleanLoad,
        stops: [],
        status: 'in_transit',
        createdAt: new Date().toISOString(),
        createdBy: user.id,
      };

      const log = makeAudit(
        user,
        'LOAD_TRUCK',
        'delivery_trip',
        `Morning load-out for ${driver.name} (${trip.truckPlate}): ${totalLoaded} full cylinders dispatched.`,
        trip.id
      );

      set({
        products: updatedProducts,
        deliveries: [trip, ...state.deliveries],
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true, data: trip };
    },

    recordDeliveryStop: (tripId, input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'delivery:record_stop')) {
        return { ok: false, error: 'Permission denied to record delivery stops.' };
      }
      const trip = state.deliveries.find((t) => t.id === tripId);
      if (!trip) return { ok: false, error: 'Delivery trip not found.' };
      if (trip.status === 'reconciled') {
        return { ok: false, error: 'Trip is already reconciled and closed.' };
      }
      if (
        (input.paymentMethod === 'cod' ||
          input.paymentMethod === 'bank_transfer' ||
          input.paymentMethod === 'e_wallet') &&
        !input.paymentRef?.trim()
      ) {
        return {
          ok: false,
          error: 'Payment proof / receipt reference is required (drivers cannot mark cash paid without proof).',
        };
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

      const deliveredCount = Object.values(input.deliveredFull).reduce((a, b) => a + b, 0);
      const emptyCount = Object.values(input.pickedUpEmpty).reduce((a, b) => a + b, 0);

      const log = makeAudit(
        user,
        'RECORD_DELIVERY_STOP',
        'delivery_trip',
        `Stop at ${input.customerName}: Delivered ${deliveredCount} full, picked up ${emptyCount} empty. Signature: ${input.customerSignature || 'Pending'}.`,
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
        return { ok: false, error: 'Only Owner or Staff Manager can reconcile end-of-day truck returns.' };
      }
      const trip = state.deliveries.find((t) => t.id === tripId);
      if (!trip) return { ok: false, error: 'Trip not found.' };
      if (trip.status === 'reconciled') {
        return { ok: false, error: 'Trip is already reconciled.' };
      }

      const updatedProducts = state.products.map((p) => {
        if (!p.trackCylinderSpace) return p;
        const loaded = trip.loadedFull[p.id] ?? 0;
        const retFull = returnedFullActual[p.id] ?? 0;
        const retEmpty = returnedEmptyActual[p.id] ?? 0;
        const deliv = trip.stops.reduce((s, st) => s + (st.deliveredFull[p.id] ?? 0), 0);
        const picked = trip.stops.reduce((s, st) => s + (st.pickedUpEmpty[p.id] ?? 0), 0);

        if (loaded === 0 && retFull === 0 && retEmpty === 0 && deliv === 0) return p;

        // Cylinders delivered minus empties picked up remain with customer (if net positive)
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
              reconciledAt: new Date().toISOString(),
              reconciledBy: user.name,
            }
          : t
      );

      const log = makeAudit(
        user,
        'RECONCILE_TRIP',
        'delivery_trip',
        `Reconciled truck ${trip.truckPlate} (${trip.driverName}). Returned full & empty counts checked into warehouse.`,
        tripId
      );

      set({
        products: updatedProducts,
        deliveries: updatedDeliveries,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    verifyPayment: (paymentId, decision) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'payments:verify')) {
        return { ok: false, error: 'Only Owner or Staff Manager can verify payment proofs.' };
      }
      const target = state.payments.find((p) => p.id === paymentId);
      if (!target) return { ok: false, error: 'Payment record not found.' };

      const nowIso = new Date().toISOString();
      const updatedPayments = state.payments.map((p) =>
        p.id === paymentId
          ? { ...p, verificationStatus: decision, verifiedBy: user.name, verifiedAt: nowIso }
          : p
      );

      const updatedOrders = state.orders.map((o) => {
        if (o.id !== target.orderId) return o;
        return {
          ...o,
          paymentStatus:
            decision === 'verified' ? ('paid' as const) : ('unpaid_credit' as const),
        };
      });

      const log = makeAudit(
        user,
        decision === 'verified' ? 'VERIFY_PAYMENT' : 'REJECT_PAYMENT',
        'payment',
        `${decision.toUpperCase()} payment for Receipt #${target.receiptNumber} (${state.settings.currencySymbol}${target.amount.toFixed(2)}, Ref: ${target.referenceNo ?? 'N/A'}).`,
        paymentId
      );

      set({
        payments: updatedPayments,
        orders: updatedOrders,
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    settleCreditOrder: ({ orderId, method, referenceNo, proofNote }) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'payments:verify')) {
        return { ok: false, error: 'Only Owner or Staff Manager can settle B2B credit invoices.' };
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
        `Recorded B2B settlement for Receipt #${order.receiptNumber} (${order.customerName}) via ${method}.`,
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
      const log = makeAudit(
        user,
        'ADD_CUSTOMER',
        'customer',
        `Added customer ${created.name} (${created.creditTerms}).`,
        created.id
      );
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
      const existing = state.customers.find((c) => c.id === customerId);
      if (!existing) return { ok: false, error: 'Customer not found.' };

      const updated = state.customers.map((c) => (c.id === customerId ? { ...c, ...patch } : c));
      const log = makeAudit(
        user,
        'UPDATE_CUSTOMER',
        'customer',
        `Updated B2B profile/pricing for ${existing.name}.`,
        customerId
      );
      set({ customers: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    addExpense: (input) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'shift:open_close')) {
        return { ok: false, error: 'Only Owner or Staff Manager can record daily expenses.' };
      }
      if (state.dailyLocks[input.date]) {
        return { ok: false, error: `Date ${input.date} is locked by the Owner.` };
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
        return { ok: false, error: 'Only Owner or Staff Manager can open shifts.' };
      }
      const today = getTodayISO();
      const hasOpen = state.shifts.some((s) => s.status === 'open');
      if (hasOpen) return { ok: false, error: 'Close the current open shift before opening a new one.' };

      const shift = {
        id: generateId('shift'),
        date: today,
        openedBy: user.name,
        openedAt: new Date().toISOString(),
        openingFloat,
        expectedCash: openingFloat,
        bankDepositLogged: 0,
        status: 'open' as const,
      };
      const log = makeAudit(
        user,
        'OPEN_SHIFT',
        'shift',
        `Opened shift with ${state.settings.currencySymbol}${openingFloat.toFixed(2)} opening float.`,
        shift.id
      );
      set({ shifts: [shift, ...state.shifts], auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    closeShift: (shiftId, actualCash, bankDepositLogged) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'shift:open_close')) {
        return { ok: false, error: 'Only Owner or Staff Manager can close shifts.' };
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
        `Closed shift: Expected ${state.settings.currencySymbol}${target.expectedCash.toFixed(2)}, Actual ${state.settings.currencySymbol}${actualCash.toFixed(2)}, Variance ${variance >= 0 ? '+' : ''}${variance.toFixed(2)}, Bank Deposit ${state.settings.currencySymbol}${bankDepositLogged.toFixed(2)}.`,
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
      if (state.dailyLocks[date]) {
        return { ok: false, error: `${date} is already locked.` };
      }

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

      const log = makeAudit(
        user,
        'LOCK_DAY',
        'daily_lock',
        `Locked ${date}: Gross ${state.settings.currencySymbol}${summary.grossSales.toFixed(2)}, Net ${state.settings.currencySymbol}${summary.netIncome.toFixed(2)}, Items ${summary.totalItemsSold}.`,
        date
      );

      set({
        dailyLocks: { ...state.dailyLocks, [date]: lock },
        auditLogs: [log, ...state.auditLogs],
      });
      persist();
      return { ok: true };
    },

    upsertOnCallSchedule: (schedule) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !canRolePerform(user.role, 'users:manage_oncall')) {
        return { ok: false, error: 'Only Owner or Staff Manager can manage On-Call schedules.' };
      }

      let updated: OnCallSchedule[];
      if (schedule.id) {
        updated = state.onCallSchedules.map((s) =>
          s.id === schedule.id ? ({ ...schedule, id: schedule.id } as OnCallSchedule) : s
        );
      } else {
        updated = [{ ...schedule, id: generateId('sch') }, ...state.onCallSchedules];
      }

      const targetUser = state.users.find((u) => u.id === schedule.userId);
      const log = makeAudit(
        user,
        'SCHEDULE_ONCALL',
        'on_call_schedule',
        `Scheduled ${targetUser?.name ?? schedule.userId} for ${schedule.date} (${schedule.startTime}–${schedule.endTime}).`
      );
      set({ onCallSchedules: updated, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    updateSettings: (patch) => {
      const state = get();
      const user = state.currentUser;
      if (!user || user.role !== 'owner') {
        return { ok: false, error: 'Only the Owner can modify system settings.' };
      }
      const next = { ...state.settings, ...patch };
      const log = makeAudit(user, 'UPDATE_SETTINGS', 'settings', `Updated settings: ${JSON.stringify(patch)}`);
      set({ settings: next, auditLogs: [log, ...state.auditLogs] });
      persist();
      return { ok: true };
    },

    resetDemoData: async () => {
      const fresh = await resetPersistedState();
      set({ ...fresh, currentUser: null });
    },
  };
});
