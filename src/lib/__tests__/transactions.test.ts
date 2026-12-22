import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPersistedState } from '@/lib/repository';
import { createSeedState } from '@/lib/seed';
import { getTodayISO } from '@/lib/utils';
import { usePosStore, type CreateOrderInput } from '@/store/usePosStore';

const current = usePosStore.getState;

function sale(changes: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customerId: 'c_walkin',
    channel: 'counter',
    items: [{
      productId: 'p_med_o2',
      productName: 'Medical Oxygen',
      cylinderSize: '50L',
      kind: 'cylinder_exchange',
      quantity: 1,
      unitPrice: 750,
      unitCost: 400,
      vatExempt: true,
      lineTotal: 750,
    }],
    discount: 0,
    paymentMethod: 'cash',
    cashTendered: 750,
    ...changes,
  };
}

beforeEach(() => {
  const data = createSeedState();
  const owner = data.users.find((user) => user.role === 'owner')!;
  usePosStore.setState({ ...data, currentUser: owner, isOnline: true });
});

afterEach(() => vi.unstubAllGlobals());

describe('Offline checkout', () => {
  it('keeps failed entries through a day lock and posts each order only once on retry', () => {
    current().setOnlineStatus(false);
    const input = sale({ clientSubmissionId: 'offline-1' });
    expect(current().createOrder(input).queuedOffline).toBe(true);
    expect(current().createOrder(input).ok).toBe(false);
    const queued = current().offlineQueue;
    const initialCount = current().orders.length;
    current().lockDay(getTodayISO());
    current().setOnlineStatus(true);
    expect(current().syncOfflineQueue().ok).toBe(false);
    expect(current().offlineQueue).toEqual(queued);
    expect(current().orders).toHaveLength(initialCount);
    usePosStore.setState({ dailyLocks: {} });
    expect(current().syncOfflineQueue().data?.syncedCount).toBe(1);
    expect(current().offlineQueue).toHaveLength(0);
    usePosStore.setState({ offlineQueue: queued });
    expect(current().syncOfflineQueue().data?.skippedDuplicates).toBe(1);
    expect(current().offlineQueue).toHaveLength(0);
    expect(current().orders).toHaveLength(initialCount + 1);
  });

  it('syncs valid sales even when another queued sale fails', () => {
    current().setOnlineStatus(false);
    current().createOrder(sale({ clientSubmissionId: 'valid' }));
    const [good] = current().offlineQueue;
    const bad = { ...good, customerId: 'missing', clientSubmissionId: 'retry' };
    usePosStore.setState({ offlineQueue: [good, bad], isOnline: true });
    expect(current().syncOfflineQueue()).toMatchObject({ ok: false, data: { syncedCount: 1 } });
    expect(current().offlineQueue).toEqual([bad]);
    expect(current().orders[0].clientSubmissionId).toBe('valid');
  });

  it('retains the queue and original inventory when storage fails', () => {
    current().setOnlineStatus(false);
    current().createOrder(sale());
    current().setOnlineStatus(true);
    const before = current();
    vi.stubGlobal('window', { localStorage: { setItem: () => { throw new Error('Storage full'); } } });
    expect(current().syncOfflineQueue().ok).toBe(false);
    expect(current()).toBe(before);
  });

  it.each([0, 750])('keeps a draft with %i tendered unpaid, including after sync', (cashTendered) => {
    const before = current();
    current().setOnlineStatus(false);
    const request = sale({ asDraft: true, cashTendered, customerNameOverride: 'Walk-In · Test' });
    expect(current().createOrder(request).queuedOffline).toBe(true);
    current().setOnlineStatus(true);
    expect(current().syncOfflineQueue().ok).toBe(true);
    const draft = current().orders[0];
    expect(draft).toMatchObject({ status: 'draft', amountPaid: 0, customerName: 'Walk-In · Test' });
    expect(current().products).toEqual(before.products);
    expect(current().payments).toEqual(before.payments);
    expect(current().moneyAccounts).toEqual(before.moneyAccounts);
    expect(current().shifts).toEqual(before.shifts);
    expect(current().notifications).toEqual(before.notifications);
    current().setOnlineStatus(false);
    expect(current().createOrder(sale({ resumingDraftId: draft.id })).queuedOffline).toBe(true);
    current().setOnlineStatus(true);
    expect(current().syncOfflineQueue().ok).toBe(true);
    expect(current().orders[0]).toMatchObject({ id: draft.id, receiptNumber: draft.receiptNumber, status: 'completed' });
    expect(current().createOrder(sale({ resumingDraftId: draft.id })).ok).toBe(false);
    expect(current().payments).toHaveLength(before.payments.length + 1);
  });

  it('retains the requested partial amount on a draft without collecting it', () => {
    const draft = current().createOrder(sale({
      asDraft: true, partialAmountPaid: 125, dueDate: '2027-01-30',
    })).data!;
    expect(draft).toMatchObject({ amountPaid: 0, draftPartialAmount: 125, dueDate: '2027-01-30' });
    const completed = current().createOrder(sale({
      resumingDraftId: draft.id, partialAmountPaid: draft.draftPartialAmount,
    })).data!;
    expect(completed.amountPaid).toBe(125);
    expect(completed.draftPartialAmount).toBeUndefined();
  });

  it('preserves pending approval and permits an explicit rejection without posting stock', () => {
    const before = current();
    current().setOnlineStatus(false);
    current().createOrder(sale({ pendingApproval: true, approvalReason: 'Discount review' }));
    current().setOnlineStatus(true);
    current().syncOfflineQueue();
    const pending = current().orders[0];
    expect(pending).toMatchObject({ status: 'pending_approval', approvalReason: 'Discount review' });
    expect(current().shifts).toEqual(before.shifts);
    expect(current().rejectPendingOrder(pending.id, '   ').ok).toBe(false);
    expect(current().orders[0].status).toBe('pending_approval');
    expect(current().rejectPendingOrder(pending.id, 'Incorrect discount').ok).toBe(true);
    expect(current().orders[0].status).toBe('voided');
    expect(current().products).toEqual(before.products);
    expect(current().payments).toEqual(before.payments);
  });
});

describe('Payment validation and accounting', () => {
  it('accepts a partial cash payment and counts only the paid portion in the drawer', () => {
    const before = current().shifts.find((shift) => shift.status === 'open')!;
    expect(current().createOrder(sale({ partialAmountPaid: 100, cashTendered: 99 })).ok).toBe(false);
    current().setOnlineStatus(false);
    const partial = sale({ partialAmountPaid: 100, cashTendered: 120, dueDate: '2027-02-01' });
    expect(current().createOrder(partial).queuedOffline).toBe(true);
    current().setOnlineStatus(true);
    current().syncOfflineQueue();
    expect(current().orders[0]).toMatchObject({ amountPaid: 100, paymentStatus: 'partially_paid', dueDate: partial.dueDate });
    expect(current().payments[0]).toMatchObject({ amount: 100, changeDue: 20 });
    expect(current().shifts.find((shift) => shift.id === before.id)?.expectedCash).toBe(before.expectedCash + 100);
  });

  it('requires positive split amounts that cover the total exactly, with cash in either position', () => {
    const before = current().shifts.find((shift) => shift.status === 'open')!;
    const split = (amount: number) => sale({
      paymentMethod: 'card',
      cashTendered: undefined,
      splitPayments: [{ method: 'card', amount: 650 }, { method: 'cash', amount }],
    });
    for (const invalid of [0, -1, 99, 100.001, 101, NaN]) {
      expect(current().createOrder(split(invalid)).ok).toBe(false);
    }
    expect(current().createOrder(split(100)).data?.paymentStatus).toBe('paid');
    expect(current().shifts.find((shift) => shift.id === before.id)?.expectedCash).toBe(before.expectedCash + 100);
    const reversed = split(100);
    reversed.paymentMethod = 'cash';
    reversed.splitPayments?.reverse();
    current().setOnlineStatus(false);
    expect(current().createOrder(reversed).queuedOffline).toBe(true);
    current().setOnlineStatus(true);
    current().syncOfflineQueue();
    expect(current().orders[0].splitPayments).toEqual(reversed.splitPayments);
  });

  it('credits a verified partial payment once and leaves the rest outstanding', () => {
    const order = current().createOrder(sale({
      partialAmountPaid: 100, paymentMethod: 'gcash', accountId: 'acc_gcash',
    })).data!;
    const balance = () => current().moneyAccounts.find((account) => account.id === 'acc_gcash')!.balance;
    const before = balance();
    const proof = current().payments[0];
    expect(current().verifyPayment(proof.id, 'verified').ok).toBe(true);
    expect(current().orders[0]).toMatchObject({ id: order.id, paymentStatus: 'partially_paid', amountPaid: 100 });
    expect(current().verifyPayment(proof.id, 'verified').ok).toBe(false);
    expect(balance()).toBe(before + 100);
  });

  it('keeps mixed payments pending until proof review and reopens only the rejected amount', () => {
    const order = current().createOrder(sale({ partialAmountPaid: 100 })).data!;
    const pay = (amount: number, method: 'gcash' | 'cash') =>
      current().settleCreditOrder({ orderId: order.id, amount, method });
    expect(pay(250, 'gcash').ok).toBe(true);
    const proof = current().payments[0];
    expect(pay(400, 'cash').ok).toBe(true);
    expect(current().orders[0].paymentStatus).toBe('pending_verification');
    expect(current().verifyPayment(proof.id, 'rejected').ok).toBe(true);
    expect(current().orders[0]).toMatchObject({ amountPaid: 500, paymentStatus: 'partially_paid' });
    expect(pay(250, 'cash').ok).toBe(true);
    expect(current().orders[0]).toMatchObject({ amountPaid: 750, paymentStatus: 'paid' });
  });

  it('does not show a successful settlement when device storage is full', () => {
    const order = current().createOrder(sale({ partialAmountPaid: 100 })).data!;
    const before = current();
    vi.stubGlobal('window', { localStorage: { setItem: () => { throw new Error('Storage full'); } } });
    expect(current().settleCreditOrder({ orderId: order.id, amount: 650, method: 'cash' }).ok).toBe(false);
    expect(current()).toBe(before);
  });

  it('rejects invalid amounts without mutating a receivable, and supports an exact final cent', () => {
    const order = current().createOrder(sale({ partialAmountPaid: 100, cashTendered: 100 })).data!;
    const pay = (amount: number) => current().settleCreditOrder({ orderId: order.id, amount, method: 'cash' });
    const before = current();
    for (const invalid of [0, -1, NaN, Infinity, 1.234, 650.01, Number('oops'), undefined as unknown as number]) {
      expect(pay(invalid).ok).toBe(false);
      expect(current()).toBe(before);
    }
    expect(pay(649.99).ok).toBe(true);
    expect(current().orders[0].paymentStatus).toBe('partially_paid');
    expect(pay(0.01).ok).toBe(true);
    expect(current().orders[0]).toMatchObject({ paymentStatus: 'paid', amountPaid: 750 });
    expect(pay(0.01).ok).toBe(false);
  });
});

describe('Delivery completion and return review', () => {
  it('reopens legacy completed trips only if a return review was never recorded', () => {
    const data = createSeedState();
    const trip = data.deliveries[0];
    data.deliveries = [
      { ...trip, status: 'reconciled' },
      { ...trip, id: 'reviewed', status: 'reconciled', reconciledAt: new Date().toISOString() },
    ];
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(data) } });
    expect(loadPersistedState().deliveries.map((d) => d.status)).toEqual(['completed', 'reconciled']);
  });

  it('requires explicit counts and posts inventory only once', () => {
    const before = current();
    const trip = before.deliveries[0];
    expect(current().updateDeliveryStatus(trip.id, 'reconciled').ok).toBe(false);
    expect(current().updateDeliveryStatus(trip.id, 'completed').ok).toBe(true);
    expect(current().deliveries[0].status).toBe('completed');
    const full = { p_ind_o2: 6, p_med_o2: 6 };
    const empty = { p_ind_o2: 8, p_med_o2: 0 };
    expect(current().reconcileTrip(trip.id, full, {}).ok).toBe(false);
    expect(current().reconcileTrip(trip.id, full, { ...empty, p_ind_o2: -1 }).ok).toBe(false);
    expect(current().reconcileTrip(trip.id, { ...full, p_med_o2: 0.5 }, empty).ok).toBe(false);
    expect(current().products).toEqual(before.products);
    expect(current().reconcileTrip(trip.id, full, empty).ok).toBe(true);
    const after = current();
    expect(after.deliveries[0]).toMatchObject({ status: 'reconciled', returnedFullActual: full, returnedEmptyActual: empty });
    expect(after.stockMovements.length).toBe(before.stockMovements.length + 2);
    expect(current().updateDeliveryStatus(trip.id, 'completed').ok).toBe(false);
    expect(current().reconcileTrip(trip.id, full, empty).ok).toBe(false);
    expect(current()).toBe(after);
  });
});
